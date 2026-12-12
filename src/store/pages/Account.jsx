import { useEffect, useState } from 'react'
import { addressProblem, emptyAddress } from '../../shared/address.js'
import {
  accountsEnabled,
  addressValue,
  collapseSpaces,
  deleteAddress,
  fullAddress,
  initialOf,
  nameProblem,
  phoneAvailable,
  phoneProblem,
  saveAddress,
  setDefaultAddress,
  signOut,
  updateProfile,
  useAuth,
} from '../../shared/auth.js'
import { findProduct } from '../../shared/content.js'
import { cleanPhone, myOrders } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import AddressPicker from '../components/AddressPicker.jsx'
import { Flower, Sparkle } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import { StatusBadge } from '../components/OrderDetail.jsx'
import ProductImage from '../components/ProductImage.jsx'
import SocialLinks from '../components/SocialLinks.jsx'
import { goHome } from '../routes.js'
import { CardTitle } from './accountShared.jsx'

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
// profile = null: tài khoản mới đăng ký, chưa có họ tên + SĐT -> nút "Thêm" để khách tự điền.
function ProfileCard({ profile }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState('')
  const { busy, error, setError, run } = useTask()

  const start = () => {
    setForm({ fullName: profile?.full_name || '', phone: profile?.phone || '' })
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
      if (cleanPhone(form.phone) !== profile?.phone && !(await phoneAvailable(form.phone))) {
        throw new Error('Số điện thoại này đã được tài khoản khác dùng.')
      }
      await updateProfile(form)
    })
    if (ok) {
      setEditing(false)
      setSaved('Đã lưu.')
    }
  }

  return (
    <section className="account-card" id="account-profile">
      <div className="account-card-head">
        <CardTitle icon="user" tint="yellow">
          Thông tin cá nhân
        </CardTitle>
        {!editing && (
          <button type="button" className="btn btn-outline btn-small" onClick={start}>
            {profile ? (
              <>
                <Icon name="edit" size={16} /> Sửa
              </>
            ) : (
              <>
                <Icon name="plus" size={16} /> Thêm
              </>
            )}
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
            <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} placeholder="Ví dụ: 0912 345 678" {...field('phone')} />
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
      ) : !profile ? (
        <p className="account-empty-note">
          Bạn chưa thêm họ tên và số điện thoại. Thêm ngay để đặt hàng nhanh hơn, hoặc điền khi đặt hàng trong giỏ.
        </p>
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
      <SocialLinks profile={profile} />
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
      onDone(initial ? 'Đã lưu địa chỉ.' : 'Đã thêm địa chỉ.')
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
          <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} placeholder="Ví dụ: 0912 345 678" {...recipient('recipientPhone')} />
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
    <section className="account-card" id="account-addresses">
      <div className="account-card-head">
        <CardTitle icon="pin" tint="pink">
          Thông tin giao hàng
        </CardTitle>
        {editing === null && addresses.length < MAX_ADDRESSES && (
          <button
            type="button"
            className="btn btn-outline btn-small"
            onClick={() => {
              setMessage('')
              setEditing('new')
            }}
          >
            <Icon name="plus" size={16} /> Thêm địa chỉ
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
                <div className="address-item-text">
                  <p className="address-recipient">
                    {a.recipient_name || profile.full_name}
                    {a.is_default && <span className="address-badge">Mặc định</span>}
                  </p>
                  <p>{a.recipient_phone || profile.phone}</p>
                  <p className="address-full">{fullAddress(a)}</p>
                </div>
                <div className="address-item-actions">
                  {a.is_default ? (
                    <span className="address-note">Tự điền khi đặt hàng</span>
                  ) : (
                    <button
                      type="button"
                      className="text-link"
                      disabled={busy || editing !== null}
                      onClick={() => act(() => setDefaultAddress(a.id), 'Đã đặt làm mặc định.')}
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

// ---------- Đơn gần đây: 2 đơn mới nhất, bấm vào là sang trang Đơn hàng của tôi ----------
function RecentOrders({ userId }) {
  const [state, setState] = useState({ for: null, orders: [], error: '' })
  useEffect(() => {
    let alive = true
    myOrders(userId, 2).then(
      (orders) => alive && setState({ for: userId, orders, error: '' }),
      (e) => alive && setState({ for: userId, orders: [], error: e.message }),
    )
    return () => {
      alive = false
    }
  }, [userId])

  return (
    <section className="account-card">
      <div className="account-card-head">
        <CardTitle icon="orders" tint="aqua">
          Đơn gần đây
        </CardTitle>
        {state.orders.length > 0 && (
          <a href="#/my-orders" className="text-link">
            Xem tất cả
          </a>
        )}
      </div>
      {state.for !== userId ? (
        <p className="account-muted">Đang tải đơn hàng…</p>
      ) : state.error ? (
        <p className="order-error" role="alert">
          {state.error}
        </p>
      ) : state.orders.length === 0 ? (
        <p className="account-muted">Bạn chưa có đơn hàng nào.</p>
      ) : (
        <ul className="recent-orders">
          {state.orders.map((order) => (
            <li key={order.code}>
              <a href={`#/my-orders?code=${encodeURIComponent(order.code)}`}>
                <span className="recent-thumb">
                  <ProductImage src={findProduct(order.items[0]?.slug)?.cover} thumb loading="lazy" />
                </span>
                <span className="recent-text">
                  <strong>{order.code}</strong>
                  <small>
                    {new Date(order.created_at).toLocaleDateString('vi-VN')} ·{' '}
                    {order.items.reduce((sum, item) => sum + (item.quantity || 0), 0)} món
                  </small>
                </span>
                <StatusBadge status={order.status} />
                <span className="recent-total">{formatPrice(order.total)}</span>
                <Icon name="right" size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const logOut = () => signOut().finally(goHome)
const jumpTo = (id) => document.getElementById(id)?.scrollIntoView()

function Hero({ name, email }) {
  return (
    <div className="account-hero">
      <span className="account-hero-avatar" aria-hidden="true">
        {initialOf(name, email)}
      </span>
      <div>
        <span className="v2-en" aria-hidden="true">
          MY ACCOUNT
        </span>
        <h1>Chào {name || 'bạn'}</h1>
        <p>{email}</p>
      </div>
      <Flower className="deco f1" size={60} />
      <Flower className="deco f2" size={36} />
      <Sparkle className="deco s1" size={26} />
      <Sparkle className="deco s2" size={18} />
    </div>
  )
}

export default function Account() {
  const { status, user, profile, addresses, isAdmin } = useAuth()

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
  } else if (!profile && isAdmin) {
    // Tài khoản quản lý: không có hồ sơ khách, địa chỉ hay đơn hàng.
    body = (
      <>
        <Hero name="" email={user.email} />
        <div className="account-card">
          <p className="account-muted">Đây là tài khoản quản lý của tiệm.</p>
          <div className="empty-actions">
            <a href="#/admin" className="btn">
              Trang quản trị
            </a>
            <a href="#/security" className="btn btn-outline">
              Đăng nhập & bảo mật
            </a>
          </div>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <Hero name={profile?.full_name} email={user.email} />
        <div className="account-grid">
          {/* Máy tính mới có menu bên trái; điện thoại dùng ngăn kéo mở từ avatar */}
          <nav className="account-side" aria-label="Mục trong trang tài khoản">
            <button type="button" className="on" onClick={() => jumpTo('account-profile')}>
              <span className="menu-ico yellow">
                <Icon name="user" size={18} />
              </span>
              Thông tin cá nhân
            </button>
            <button type="button" onClick={() => jumpTo('account-addresses')}>
              <span className="menu-ico pink">
                <Icon name="pin" size={18} />
              </span>
              Thông tin giao hàng
            </button>
            <a href="#/my-orders">
              <span className="menu-ico aqua">
                <Icon name="orders" size={18} />
              </span>
              Đơn hàng của tôi
            </a>
            <button type="button" className="account-logout" onClick={logOut}>
              <span className="menu-ico gray">
                <Icon name="logout" size={18} />
              </span>
              Đăng xuất
            </button>
          </nav>
          <div className="account-col">
            <ProfileCard profile={profile} />
            <AddressBook addresses={addresses} profile={profile || { full_name: '', phone: '' }} />
            <RecentOrders userId={user.id} />
            <button type="button" className="account-logout account-logout-mobile" onClick={logOut}>
              <Icon name="logout" size={18} /> Đăng xuất
            </button>
          </div>
        </div>
      </>
    )
  }

  return <section className="wrap account-page">{body}</section>
}
