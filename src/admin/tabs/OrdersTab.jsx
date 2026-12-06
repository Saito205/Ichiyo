import { useCallback, useEffect, useMemo, useState } from 'react'
import { ORDER_STATUSES, getSupabase, ordersEnabled, statusLabel } from '../../shared/orders.js'
import { formatPrice, normalizeVariants, shippingOf, unitPriceOf } from '../../shared/price.js'
import { searchText } from '../../shared/text.js'
import AdminIcon from '../components/AdminIcon.jsx'

// Tab Đơn hàng: dùng luôn phiên đăng nhập tài khoản quản lý ở cửa hàng (nút "Trang quản trị" trong menu avatar).
// Database chỉ cho tài khoản có trong bảng admins xem / sửa đơn, nên khi chưa có phiên đó mới hiện ô đăng nhập.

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
    <form className="qt-card qt-orders-login" onSubmit={submit}>
      <h3>Đăng nhập quản lý đơn hàng</h3>
      <p className="qt-hint">Dùng tài khoản đã tạo trong Supabase → Authentication → Users.</p>
      <label className="qt-field">
        <span className="qt-label">Email</span>
        <input className="qt-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="qt-field">
        <span className="qt-label">Mật khẩu</span>
        <input className="qt-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="qt-error">{error}</p>}
      <button type="submit" className="qt-btn" disabled={busy}>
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
    <article className={`qt-card qt-order status-${order.status}`}>
      <header className="qt-order-head">
        <div>
          <strong className="qt-order-code">{order.code}</strong>
          <span className="qt-hint"> · {dateTime(order.created_at)}</span>
          <span className={`qt-tag pay-${order.payment_method || 'cod'}`}>{order.payment_method === 'qr' ? 'QR' : 'COD'}</span>
        </div>
        <select
          className={`qt-input qt-order-status status-${order.status}`}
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

      <div className="qt-order-body">
        <dl className="qt-order-customer">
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

        {order.status === 'cho_duyet_huy' && (
          <div className="qt-order-cancel">
            <strong>Khách xin hủy đơn</strong>
            <p>{order.cancel_reason ? `Lý do: ${order.cancel_reason}` : 'Khách không ghi lý do.'}</p>
            <div className="qt-order-cancel-actions">
              <button type="button" className="qt-btn danger" disabled={busy} onClick={() => run(() => onStatus(order, 'da_huy'))}>
                Đồng ý hủy
              </button>
              <button
                type="button"
                className="qt-btn ghost"
                disabled={busy}
                onClick={() => run(() => onStatus(order, order.cancel_from || 'da_xac_nhan'))}
              >
                Không hủy, giữ đơn
              </button>
            </div>
          </div>
        )}

        <ul className="qt-order-items">
          {checked.map((item, i) => (
            <li key={i}>
              <span>
                {item.title}
                {item.variant && <em> ({item.variant})</em>} × {item.quantity}
                {item.current === null && <span className="qt-tag sold-out">Không còn trên web</span>}
                {item.current !== null && item.current !== item.price && (
                  <span className="qt-tag warn">Giá hiện tại {formatPrice(item.current) || 'Liên hệ'}</span>
                )}
              </span>
              <strong>{item.price > 0 ? formatPrice(item.price * item.quantity) : 'Liên hệ'}</strong>
            </li>
          ))}
        </ul>
        <p className="qt-order-total">
          {shippingOf(order) > 0 && <>Phí ship: {formatPrice(shippingOf(order))} · </>}
          Tổng cộng: <strong>{formatPrice(order.total) || '0 ₫'}</strong>
        </p>
        {(mismatch || missing) && (
          <p className="qt-order-warn">Giá trong đơn khác giá hiện tại trên web. Kiểm tra lại trước khi báo giá cho khách.</p>
        )}

        <label className="qt-field qt-order-note">
          <span className="qt-label">Lời nhắn cho khách (khách thấy khi tra cứu đơn, ví dụ mã vận đơn)</span>
          <textarea className="qt-input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="qt-order-actions">
          <button type="button" className="qt-btn danger" disabled={busy} onClick={() => run(() => onDelete(order))}>
            <AdminIcon name="trash" /> Xóa đơn
          </button>
          <button
            type="button"
            className="qt-btn ghost"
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
  const [q, setQ] = useState('')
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

  if (!ordersEnabled) return <div className="qt-empty">Chưa cấu hình Supabase (file .env).</div>
  if (error && !orders) {
    return (
      <div className="qt-empty qt-error-box" role="alert">
        <p>{error}</p>
        <button type="button" className="qt-btn" onClick={load}>
          Thử lại
        </button>
      </div>
    )
  }
  if (session === undefined) return <div className="qt-empty">Đang kiểm tra đăng nhập…</div>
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
      <div className="qt-card qt-orders-login">
        <h3>Tài khoản này chưa có quyền quản lý đơn</h3>
        <p className="qt-hint">
          Vào Supabase → SQL Editor và chạy câu lệnh sau để cấp quyền cho tài khoản {session.user.email}:
        </p>
        <pre className="qt-code">{`insert into public.admins (user_id) values ('${session.user.id}');`}</pre>
        <button type="button" className="qt-btn ghost" onClick={logout}>
          <AdminIcon name="logout" /> Đăng xuất
        </button>
      </div>
    )
  }
  if (!orders) return <div className="qt-empty">Đang tải đơn hàng…</div>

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
  // Cần xử lý: đơn chưa gửi hàng và đơn khách xin hủy.
  const active = orders.filter((o) => ['cho_xac_nhan', 'da_xac_nhan', 'cho_duyet_huy'].includes(o.status))
  const byStatus = filter === 'all' ? orders : filter === 'active' ? active : orders.filter((o) => o.status === filter)
  // Tìm theo mã đơn, tên, SĐT, địa chỉ (không dấu). Có chữ tìm thì tìm trong tất cả đơn.
  const keyword = searchText(q)
  const shown = keyword
    ? orders.filter((o) => searchText(`${o.code} ${o.customer_name} ${o.phone} ${o.address}`).includes(keyword))
    : byStatus
  const filters = [
    ['active', 'Cần xử lý', active.length],
    ...ORDER_STATUSES.map(([key, label]) => [key, label, counts[key]]),
    ['all', 'Tất cả', orders.length],
  ]

  return (
    <div className="qt-orders">
      <div className="qt-orders-bar">
        <div className="qt-orders-filters" role="group" aria-label="Lọc đơn theo trạng thái">
          {filters.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              className={`${key in counts ? `status-${key}` : ''} ${filter === key && !keyword ? 'on' : ''}`}
              aria-pressed={filter === key && !keyword}
              onClick={() => {
                setFilter(key)
                setQ('')
              }}
            >
              {label} <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="qt-orders-tools">
          <label className="qt-search">
            <AdminIcon name="search" />
            <input
              type="search"
              placeholder="Tìm mã đơn, tên, SĐT…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Tìm đơn hàng"
            />
          </label>
          <button type="button" className="qt-btn ghost" onClick={load}>
            <AdminIcon name="refresh" /> Tải lại
          </button>
        </div>
      </div>
      {error && <p className="qt-error">{error}</p>}
      {shown.length ? (
        <div className="qt-order-list">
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
        <div className="qt-empty">{keyword ? `Không tìm thấy đơn nào khớp "${q.trim()}".` : 'Không có đơn nào ở mục này.'}</div>
      )}
    </div>
  )
}
