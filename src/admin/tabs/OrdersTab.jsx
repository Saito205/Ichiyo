import { useCallback, useEffect, useMemo, useState } from 'react'
import { ORDER_STATUSES, getSupabase, ordersEnabled, statusLabel } from '../../shared/orders.js'
import { formatPrice, normalizeVariants, shippingOf, unitPriceOf } from '../../shared/price.js'
import AdminIcon from '../components/AdminIcon.jsx'

// Tab Đơn hàng: đăng nhập bằng tài khoản Supabase của tiệm (khác với đăng nhập GitHub để sửa nội dung).
// Quyền xem / sửa đơn do bảng admins trong Supabase quyết định (xem supabase/orders.sql).

const dateTime = (value) =>
  new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

function LoginBox({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onLogin(email.trim(), password)
    } catch (err) {
      setError(/invalid/i.test(err.message) ? 'Sai email hoặc mật khẩu.' : err.message)
      setBusy(false)
    }
  }
  return (
    <form className="ad-card ad-orders-login" onSubmit={submit}>
      <h3>Đăng nhập quản lý đơn hàng</h3>
      <p className="ad-hint">Dùng tài khoản đã tạo trong Supabase → Authentication → Users.</p>
      <label className="ad-field">
        <span className="ad-label">Email</span>
        <input className="ad-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="ad-field">
        <span className="ad-label">Mật khẩu</span>
        <input className="ad-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="ad-error">{error}</p>}
      <button type="submit" className="ad-btn" disabled={busy}>
        {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </button>
    </form>
  )
}

function OrderCard({ order, priceOf, onStatus, onNote, onDelete }) {
  const [note, setNote] = useState(order.shop_note)
  const [busy, setBusy] = useState(false)
  const run = async (task) => {
    setBusy(true)
    try {
      await task()
    } finally {
      setBusy(false)
    }
  }
  // So giá lúc khách đặt với giá hiện tại trên web (phát hiện giá cũ hoặc bị sửa).
  const checked = order.items.map((item) => ({ ...item, current: priceOf(item.slug, item.variantId) }))
  const mismatch = checked.some((item) => item.current !== null && item.current !== item.price)
  const missing = checked.some((item) => item.current === null)

  return (
    <article className={`ad-card ad-order status-${order.status}`}>
      <header className="ad-order-head">
        <div>
          <strong className="ad-order-code">{order.code}</strong>
          <span className="ad-hint"> · {dateTime(order.created_at)}</span>
        </div>
        <select
          className="ad-input ad-order-status"
          value={order.status}
          disabled={busy}
          aria-label={`Trạng thái đơn ${order.code}`}
          onChange={(e) => run(() => onStatus(order, e.target.value))}
        >
          {ORDER_STATUSES.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </header>

      <div className="ad-order-body">
        <dl className="ad-order-customer">
          <div>
            <dt>Người nhận</dt>
            <dd>{order.customer_name}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd>
              <a href={`tel:${order.phone}`}>{order.phone}</a>
            </dd>
          </div>
          <div className="wide">
            <dt>Địa chỉ</dt>
            <dd>{order.address}</dd>
          </div>
          {order.note && (
            <div className="wide">
              <dt>Ghi chú của khách</dt>
              <dd>{order.note}</dd>
            </div>
          )}
        </dl>

        <ul className="ad-order-items">
          {checked.map((item, i) => (
            <li key={i}>
              <span>
                {item.title}
                {item.variant && <em> ({item.variant})</em>} × {item.quantity}
                {item.current === null && <span className="ad-tag sold-out">Không còn trên web</span>}
                {item.current !== null && item.current !== item.price && (
                  <span className="ad-tag warn">Giá hiện tại {formatPrice(item.current) || 'Liên hệ'}</span>
                )}
              </span>
              <strong>{item.price > 0 ? formatPrice(item.price * item.quantity) : 'Liên hệ'}</strong>
            </li>
          ))}
        </ul>
        <p className="ad-order-total">
          {shippingOf(order) > 0 && <>Phí ship: {formatPrice(shippingOf(order))} · </>}
          Tổng cộng: <strong>{formatPrice(order.total) || '0 ₫'}</strong>
        </p>
        {(mismatch || missing) && (
          <p className="ad-order-warn">Giá trong đơn khác giá hiện tại trên web. Kiểm tra lại trước khi báo giá cho khách.</p>
        )}

        <label className="ad-field ad-order-note">
          <span className="ad-label">Lời nhắn cho khách (khách thấy khi tra cứu đơn, ví dụ mã vận đơn)</span>
          <textarea className="ad-input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="ad-order-actions">
          <button type="button" className="ad-btn danger" disabled={busy} onClick={() => run(() => onDelete(order))}>
            <AdminIcon name="trash" /> Xóa đơn
          </button>
          <button
            type="button"
            className="ad-btn ghost"
            disabled={busy || note === order.shop_note}
            onClick={() => run(() => onNote(order, note))}
          >
            Lưu lời nhắn
          </button>
        </div>
      </div>
    </article>
  )
}

export default function OrdersTab({ products, onNotify }) {
  const [supabase, setSupabase] = useState(null)
  const [session, setSession] = useState(undefined) // undefined = đang kiểm tra
  const [isAdmin, setIsAdmin] = useState(null)
  const [orders, setOrders] = useState(null)
  const [filter, setFilter] = useState('active')
  const [error, setError] = useState('')

  // Giá hiện tại của một dòng hàng (null nếu sản phẩm / phân loại không còn).
  const priceOf = useMemo(() => {
    const map = new Map(products.map((p) => [p.slug, { ...p.data, variants: normalizeVariants(p.data.variants) }]))
    return (slug, variantId) => {
      const product = map.get(slug)
      if (!product) return null
      if (product.variants.length && !product.variants.some((v) => v.id === variantId)) return null
      return unitPriceOf(product, variantId)
    }
  }, [products])

  useEffect(() => {
    if (!ordersEnabled) return undefined
    let unsubscribe = () => {}
    let cancelled = false
    getSupabase().then((client) => {
      if (cancelled) return
      setSupabase(client)
      client.auth.getSession().then(({ data }) => !cancelled && setSession(data.session))
      const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next))
      unsubscribe = () => data.subscription.unsubscribe()
    }, (e) => setError(e.message))
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const load = useCallback(async () => {
    if (!supabase) return
    setError('')
    const { data, error: err } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500)
    if (err) setError(`Không tải được đơn hàng: ${err.message}`)
    else setOrders(data)
  }, [supabase])

  // Đăng nhập xong: kiểm tra quyền rồi tải đơn.
  const userId = session?.user?.id
  useEffect(() => {
    if (!supabase || !userId) return undefined
    let cancelled = false
    supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) setError(`Không kiểm tra được quyền: ${err.message}`)
        setIsAdmin(Boolean(data))
        if (data) load()
      })
    return () => {
      cancelled = true
    }
  }, [supabase, userId, load])

  if (!ordersEnabled) return <div className="ad-empty">Chưa cấu hình Supabase (file .env).</div>
  if (error && !orders) {
    return (
      <div className="ad-empty ad-error-box" role="alert">
        <p>{error}</p>
        <button type="button" className="ad-btn" onClick={load}>
          Thử lại
        </button>
      </div>
    )
  }
  if (session === undefined) return <div className="ad-empty">Đang kiểm tra đăng nhập…</div>
  if (!session) {
    return (
      <LoginBox
        onLogin={async (email, password) => {
          const { error: err } = await supabase.auth.signInWithPassword({ email, password })
          if (err) throw err
        }}
      />
    )
  }

  const logout = () => {
    supabase.auth.signOut()
    setOrders(null)
    setIsAdmin(null)
  }
  if (isAdmin === false) {
    return (
      <div className="ad-card ad-orders-login">
        <h3>Tài khoản này chưa có quyền quản lý đơn</h3>
        <p className="ad-hint">
          Vào Supabase → SQL Editor và chạy câu lệnh sau để cấp quyền cho tài khoản {session.user.email}:
        </p>
        <pre className="ad-code">{`insert into public.admins (user_id) values ('${session.user.id}');`}</pre>
        <button type="button" className="ad-btn ghost" onClick={logout}>
          <AdminIcon name="logout" /> Đăng xuất
        </button>
      </div>
    )
  }
  if (!orders) return <div className="ad-empty">Đang tải đơn hàng…</div>

  const update = async (order, change, message) => {
    const { error: err } = await supabase.from('orders').update(change).eq('id', order.id)
    if (err) return onNotify(`Không lưu được: ${err.message}`, 'error')
    setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, ...change } : o)))
    onNotify(message)
  }
  const remove = async (order) => {
    if (!window.confirm(`Xóa hẳn đơn ${order.code}? Không khôi phục được. (Muốn giữ lại thì chọn trạng thái "Đã hủy".)`)) return
    const { error: err } = await supabase.from('orders').delete().eq('id', order.id)
    if (err) return onNotify(`Không xóa được: ${err.message}`, 'error')
    setOrders((list) => list.filter((o) => o.id !== order.id))
    onNotify(`Đã xóa đơn ${order.code}.`)
  }

  const counts = Object.fromEntries(ORDER_STATUSES.map(([key]) => [key, orders.filter((o) => o.status === key).length]))
  const active = orders.filter((o) => !['hoan_thanh', 'da_huy'].includes(o.status))
  const shown = filter === 'all' ? orders : filter === 'active' ? active : orders.filter((o) => o.status === filter)
  const filters = [
    ['active', 'Cần xử lý', active.length],
    ...ORDER_STATUSES.map(([key, label]) => [key, label, counts[key]]),
    ['all', 'Tất cả', orders.length],
  ]

  return (
    <div className="ad-orders">
      <div className="ad-orders-bar">
        <div className="ad-orders-filters" role="group" aria-label="Lọc đơn theo trạng thái">
          {filters.map(([key, label, n]) => (
            <button key={key} type="button" className={filter === key ? 'on' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="ad-orders-tools">
          <button type="button" className="ad-btn ghost" onClick={load}>
            <AdminIcon name="refresh" /> Tải lại
          </button>
          <button type="button" className="ad-btn ghost" onClick={logout} title={session.user.email}>
            <AdminIcon name="logout" /> Đăng xuất
          </button>
        </div>
      </div>
      {error && <p className="ad-error">{error}</p>}
      {shown.length ? (
        <div className="ad-order-list">
          {shown.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              priceOf={priceOf}
              onStatus={(order, status) => update(order, { status }, `Đơn ${order.code}: ${statusLabel(status)}.`)}
              onNote={(order, shop_note) => update(order, { shop_note }, `Đã lưu lời nhắn cho đơn ${order.code}.`)}
              onDelete={remove}
            />
          ))}
        </div>
      ) : (
        <div className="ad-empty">Không có đơn nào ở mục này.</div>
      )}
    </div>
  )
}
