import { useState } from 'react'
import { addressProblem, emptyAddress } from '../../shared/address.js'
import {
  accountsEnabled,
  addressValue,
  changeEmail,
  changePassword,
  collapseSpaces,
  deleteAddress,
  fullAddress,
  isValidEmail,
  nameProblem,
  passwordProblem,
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
import PasswordInput from '../components/PasswordInput.jsx'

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
function ProfileCard({ profile }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState('')
  const { busy, error, setError, run } = useTask()

  const start = () => {
    setForm({ fullName: profile.full_name, phone: profile.phone })
    setSaved('')
    setError('')
    setEditing(true)
  }
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  const submit = async (e) => {
    e.preventDefault()
    const problem = nameProblem(form.fullName) || phoneProblem(form.phone)
    if (problem) return setError(problem)
    const ok = await run(async () => {
      if (cleanPhone(form.phone) !== profile.phone && !(await phoneAvailable(form.phone))) {
        throw new Error('Số điện thoại này đã được tài khoản khác dùng.')
      }
      await updateProfile(form)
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
          <p>Dùng để tiệm liên hệ với bạn.</p>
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

// ---------- Bảo mật: đổi email / mật khẩu (đều cần nhập mật khẩu hiện tại) ----------
function EmailForm({ user, onDone }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, setError, run } = useTask()
  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(email)) return setError('Email chưa đúng định dạng (ví dụ: ten@gmail.com).')
    if (!password) return setError('Hãy nhập mật khẩu hiện tại để xác nhận.')
    let pending = false
    if (await run(async () => (pending = await changeEmail(email, password)))) {
      onDone(
        pending
          ? `Đã gửi email xác nhận tới ${email.trim()}. Bạn bấm link trong email để hoàn tất đổi email.`
          : 'Đã đổi email đăng nhập.',
      )
    }
  }
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <p className="account-muted">Email hiện tại: {user.email}</p>
      <label className="order-field">
        <span>Email mới</span>
        <input type="email" autoComplete="email" inputMode="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <PasswordInput label="Mật khẩu hiện tại" value={password} onChange={setPassword} />
      {error && (
        <p className="order-error" role="alert">
          {error}
        </p>
      )}
      <div className="account-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onDone('')}>
          Hủy
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Đổi email'}
        </button>
      </div>
    </form>
  )
}

function PasswordForm({ onDone }) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const { busy, error, setError, run } = useTask()
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const submit = async (e) => {
    e.preventDefault()
    const problem =
      (form.current ? '' : 'Hãy nhập mật khẩu hiện tại.') ||
      passwordProblem(form.next) ||
      (form.next !== form.confirm ? 'Hai lần nhập mật khẩu mới chưa giống nhau.' : '')
    if (problem) return setError(problem)
    if (await run(() => changePassword(form.current, form.next))) onDone('Đã đổi mật khẩu.')
  }
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <PasswordInput label="Mật khẩu hiện tại" value={form.current} onChange={set('current')} />
      <PasswordInput label="Mật khẩu mới" value={form.next} onChange={set('next')} autoComplete="new-password" />
      <PasswordInput label="Nhập lại mật khẩu mới" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
      <p className="account-muted">
        Quên mật khẩu hiện tại? <a href="#/forgot-password">Đặt lại qua email</a>
      </p>
      {error && (
        <p className="order-error" role="alert">
          {error}
        </p>
      )}
      <div className="account-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onDone('')}>
          Hủy
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
      </div>
    </form>
  )
}

function SecurityCard({ user }) {
  const [editing, setEditing] = useState(null) // 'email' | 'password'
  const [saved, setSaved] = useState('')
  const done = (text) => {
    setEditing(null)
    setSaved(text)
  }
  const open = (key) => {
    setSaved('')
    setEditing(key)
  }
  return (
    <section className="account-card">
      <div className="account-card-head">
        <div>
          <h2>Đăng nhập & bảo mật</h2>
          <p>Bạn đăng nhập bằng email và mật khẩu.</p>
        </div>
      </div>
      {editing === 'email' ? (
        <EmailForm user={user} onDone={done} />
      ) : editing === 'password' ? (
        <PasswordForm onDone={done} />
      ) : (
        <dl className="security-list">
          <div className="security-row">
            <div>
              <dt>Email đăng nhập</dt>
              <dd>{user.email}</dd>
            </div>
            <button type="button" className="btn btn-outline btn-small" onClick={() => open('email')}>
              <Icon name="edit" size={16} /> Đổi email
            </button>
          </div>
          <div className="security-row">
            <div>
              <dt>Mật khẩu</dt>
              <dd>••••••••</dd>
            </div>
            <button type="button" className="btn btn-outline btn-small" onClick={() => open('password')}>
              <Icon name="edit" size={16} /> Đổi mật khẩu
            </button>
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

// ---------- Thêm / sửa 1 thông tin giao hàng ----------
function AddressForm({ initial, profile, onDone }) {
  const [value, setValue] = useState(() =>
    initial
      ? addressValue(initial)
      : { ...emptyAddress, recipientName: profile.full_name, recipientPhone: profile.phone },
  )
  const [problem, setProblem] = useState(null)
  const { busy, error, run } = useTask()
  const recipient = (key) => ({
    value: value[key] || '',
    'aria-invalid': problem?.[0] === key ? 'true' : undefined,
    onChange: (e) => setValue((v) => ({ ...v, [key]: e.target.value })),
  })

  const submit = async (e) => {
    e.preventDefault()
    const nameError = nameProblem(value.recipientName)
    const phoneError = phoneProblem(value.recipientPhone)
    const found = nameError
      ? ['recipientName', nameError.replace('Họ và tên', 'Tên người nhận')]
      : phoneError
        ? ['recipientPhone', phoneError]
        : addressProblem(value)
    setProblem(found)
    if (found) return
    const clean = { ...value, recipientName: collapseSpaces(value.recipientName) }
    if (await run(() => saveAddress(clean, initial?.id)))
      onDone(initial ? 'Đã cập nhật thông tin giao hàng.' : 'Đã thêm thông tin giao hàng mới.')
  }

  return (
    <form className="account-address-form" onSubmit={submit} noValidate>
      <div className="account-recipient">
        <label className="order-field">
          <span>Tên người nhận</span>
          <input autoComplete="name" maxLength={50} {...recipient('recipientName')} />
        </label>
        <label className="order-field">
          <span>SĐT người nhận</span>
          <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} {...recipient('recipientPhone')} />
        </label>
      </div>
      <AddressPicker
        legend={initial ? 'Sửa địa chỉ' : 'Địa chỉ nhận hàng'}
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
          {busy ? 'Đang lưu…' : 'Lưu thông tin'}
        </button>
      </div>
    </form>
  )
}

// ---------- Sổ thông tin giao hàng ----------
function AddressBook({ addresses, profile }) {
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
          <h2>Thông tin giao hàng</h2>
          <p>
            Lưu tên, SĐT và địa chỉ người nhận (tối đa {MAX_ADDRESSES}). Mục mặc định được tự điền khi đặt hàng.
          </p>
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
            <Icon name="plus" size={16} /> Thêm mới
          </button>
        )}
      </div>

      {editing === 'new' && <AddressForm profile={profile} onDone={done} />}

      {addresses.length === 0 && editing !== 'new' ? (
        <p className="account-muted">Bạn chưa lưu thông tin giao hàng nào.</p>
      ) : (
        <ul className="address-list">
          {addresses.map((a) =>
            editing === a.id ? (
              <li key={a.id}>
                <AddressForm initial={a} profile={profile} onDone={done} />
              </li>
            ) : (
              <li key={a.id} className={`address-item ${a.is_default ? 'is-default' : ''}`}>
                <span className="address-item-icon" aria-hidden="true">
                  <Icon name="pin" size={18} />
                </span>
                <div className="address-item-text">
                  {a.is_default && <span className="address-badge">Mặc định</span>}
                  <p className="address-recipient">
                    {a.recipient_name || profile.full_name} <small>· {a.recipient_phone || profile.phone}</small>
                  </p>
                  <p>{fullAddress(a)}</p>
                  <small>{a.address_type === 'old' ? 'Địa chỉ cũ (3 cấp)' : 'Địa chỉ mới (2 cấp)'}</small>
                </div>
                <div className="address-item-actions">
                  {!a.is_default && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={busy || editing !== null}
                      onClick={() => act(() => setDefaultAddress(a.id), 'Đã đổi mục mặc định.')}
                    >
                      Đặt làm mặc định
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={busy || editing !== null}
                    aria-label="Sửa thông tin giao hàng"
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
                    aria-label="Xóa thông tin giao hàng"
                    title="Xóa"
                    onClick={() =>
                      window.confirm('Xóa thông tin giao hàng này?') && act(() => deleteAddress(a.id), 'Đã xóa.')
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
          <a href="#/login" className="btn">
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
        <div className="account-col">
          <ProfileCard profile={profile} />
          <SecurityCard user={user} />
        </div>
        <AddressBook addresses={addresses} profile={profile} />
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
