import { useState } from 'react'
import { addressProblem, emptyAddress } from '../../shared/address.js'
import {
  accountsEnabled,
  addressValue,
  changeEmail,
  deleteAddress,
  fullAddress,
  isValidEmail,
  nameProblem,
  phoneAvailable,
  phoneProblem,
  saveAddress,
  setDefaultAddress,
  updateProfile,
  useAuth,
} from '../../shared/auth.js'
import { cleanPhone } from '../../shared/orders.js'
import AddressPicker from '../components/AddressPicker.jsx'
import Icon from '../components/Icon.jsx'

const MAX_ADDRESSES = 10

// Chạy 1 thao tác lưu: báo đang lưu / lỗi.
function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (task) => {
    setBusy(true)
    setError('')
    try {
      await task()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

// ---------- Thông tin cá nhân ----------
function ProfileCard({ user, profile }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState('')
  const { busy, error, setError, run } = useTask()

  const start = () => {
    setForm({ fullName: profile.full_name, phone: profile.phone, email: user.email })
    setSaved('')
    setError('')
    setEditing(true)
  }
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  const submit = async (e) => {
    e.preventDefault()
    const problem =
      nameProblem(form.fullName) ||
      phoneProblem(form.phone) ||
      (isValidEmail(form.email) ? '' : 'Email chưa đúng định dạng (ví dụ: ten@gmail.com).')
    if (problem) return setError(problem)
    const ok = await run(async () => {
      if (cleanPhone(form.phone) !== profile.phone && !(await phoneAvailable(form.phone))) {
        throw new Error('Số điện thoại này đã được tài khoản khác dùng.')
      }
      await updateProfile(form)
      await changeEmail(form.email)
    })
    if (ok) {
      setEditing(false)
      setSaved('Đã lưu thông tin của bạn.')
    }
  }

  return (
    <section className="account-card">
      <div className="account-card-head">
        <div>
          <h2>Thông tin cá nhân</h2>
          <p>Dùng để tiệm liên hệ và điền sẵn khi đặt hàng.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-outline btn-small" onClick={start}>
            <Icon name="edit" size={16} /> Sửa
          </button>
        )}
      </div>

      {editing ? (
        <form className="account-form" onSubmit={submit} noValidate>
          <label className="order-field">
            <span>Họ và tên</span>
            <input autoComplete="name" maxLength={50} {...field('fullName')} />
          </label>
          <label className="order-field">
            <span>Số điện thoại</span>
            <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} {...field('phone')} />
          </label>
          <label className="order-field">
            <span>Email đăng nhập</span>
            <input type="email" autoComplete="email" maxLength={120} {...field('email')} />
          </label>
          {error && (
            <p className="order-error" role="alert">
              {error}
            </p>
          )}
          <div className="account-actions">
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setEditing(false)}>
              Hủy
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      ) : (
        <dl className="account-info">
          <div>
            <dt>Họ và tên</dt>
            <dd>{profile.full_name}</dd>
          </div>
          <div>
            <dt>Số điện thoại</dt>
            <dd>{profile.phone}</dd>
          </div>
          <div>
            <dt>Email đăng nhập</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Mật khẩu</dt>
            <dd className="account-muted">Được mã hóa, không hiển thị</dd>
          </div>
        </dl>
      )}
      {saved && !editing && (
        <p className="account-saved" role="status">
          <Icon name="check" size={16} /> {saved}
        </p>
      )}
    </section>
  )
}

// ---------- Thêm / sửa 1 địa chỉ ----------
function AddressForm({ initial, onDone }) {
  const [value, setValue] = useState(initial ? addressValue(initial) : emptyAddress)
  const [problem, setProblem] = useState(null)
  const { busy, error, run } = useTask()

  const submit = async (e) => {
    e.preventDefault()
    const found = addressProblem(value)
    setProblem(found)
    if (found) return
    if (await run(() => saveAddress(value, initial?.id))) onDone(initial ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ mới.')
  }

  return (
    <form className="account-address-form" onSubmit={submit} noValidate>
      <AddressPicker
        legend={initial ? 'Sửa địa chỉ' : 'Thêm địa chỉ mới'}
        value={value}
        errors={{ [problem?.[0]]: true }}
        onChange={setValue}
      />
      {(problem || error) && (
        <p className="order-error" role="alert">
          {problem?.[1] || error}
        </p>
      )}
      <div className="account-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onDone('')}>
          Hủy
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu địa chỉ'}
        </button>
      </div>
    </form>
  )
}

// ---------- Sổ địa chỉ ----------
function AddressBook({ addresses }) {
  const [editing, setEditing] = useState(null) // 'new' | id địa chỉ đang sửa
  const [message, setMessage] = useState('')
  const { busy, error, run } = useTask()

  const done = (text) => {
    setEditing(null)
    setMessage(text)
  }
  const act = async (task, text) => {
    setMessage('')
    if (await run(task)) setMessage(text)
  }

  return (
    <section className="account-card">
      <div className="account-card-head">
        <div>
          <h2>Sổ địa chỉ</h2>
          <p>Địa chỉ mặc định được tự điền khi đặt hàng. Lưu tối đa {MAX_ADDRESSES} địa chỉ.</p>
        </div>
        {editing === null && addresses.length < MAX_ADDRESSES && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              setMessage('')
              setEditing('new')
            }}
          >
            <Icon name="plus" size={16} /> Thêm địa chỉ
          </button>
        )}
      </div>

      {editing === 'new' && <AddressForm onDone={done} />}

      {addresses.length === 0 && editing !== 'new' ? (
        <p className="account-muted">Bạn chưa lưu địa chỉ nào.</p>
      ) : (
        <ul className="address-list">
          {addresses.map((a) =>
            editing === a.id ? (
              <li key={a.id}>
                <AddressForm initial={a} onDone={done} />
              </li>
            ) : (
              <li key={a.id} className={`address-item ${a.is_default ? 'is-default' : ''}`}>
                <span className="address-item-icon" aria-hidden="true">
                  <Icon name="pin" size={18} />
                </span>
                <div className="address-item-text">
                  {a.is_default && <span className="address-badge">Mặc định</span>}
                  <p>{fullAddress(a)}</p>
                  <small>{a.address_type === 'old' ? 'Địa chỉ cũ (3 cấp)' : 'Địa chỉ mới (2 cấp)'}</small>
                </div>
                <div className="address-item-actions">
                  {!a.is_default && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={busy || editing !== null}
                      onClick={() => act(() => setDefaultAddress(a.id), 'Đã đổi địa chỉ mặc định.')}
                    >
                      Đặt làm mặc định
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={busy || editing !== null}
                    aria-label="Sửa địa chỉ"
                    title="Sửa"
                    onClick={() => {
                      setMessage('')
                      setEditing(a.id)
                    }}
                  >
                    <Icon name="edit" size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    disabled={busy || editing !== null}
                    aria-label="Xóa địa chỉ"
                    title="Xóa"
                    onClick={() =>
                      window.confirm('Xóa địa chỉ này?') && act(() => deleteAddress(a.id), 'Đã xóa địa chỉ.')
                    }
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      {error && (
        <p className="order-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="account-saved" role="status">
          <Icon name="check" size={16} /> {message}
        </p>
      )}
    </section>
  )
}

export default function Account() {
  const { status, user, profile, addresses } = useAuth()

  let body
  if (!accountsEnabled) body = <div className="empty">Tiệm chưa mở chức năng tài khoản.</div>
  else if (status === 'loading' || (status === 'user' && profile === undefined)) {
    body = <div className="empty">Đang tải thông tin tài khoản…</div>
  } else if (status !== 'user') {
    body = (
      <div className="empty">
        <h2>Bạn chưa đăng nhập</h2>
        <p>Đăng nhập để xem và sửa thông tin tài khoản.</p>
        <div className="empty-actions">
          <a href="#/login?next=account" className="btn">
            Đăng nhập
          </a>
        </div>
      </div>
    )
  } else if (!profile) {
    body = (
      <div className="empty">
        <h2>Tài khoản này chưa có hồ sơ khách hàng</h2>
        <p>Tài khoản quản lý ({user.email}) không dùng để mua hàng.</p>
      </div>
    )
  } else {
    body = (
      <div className="account-grid">
        <ProfileCard user={user} profile={profile} />
        <AddressBook addresses={addresses} />
      </div>
    )
  }

  return (
    <section className="wrap account-page">
      <div className="page-heading">
        <span className="eyebrow">Tài khoản</span>
        <h1>Tài khoản của tôi</h1>
      </div>
      {body}
    </section>
  )
}
