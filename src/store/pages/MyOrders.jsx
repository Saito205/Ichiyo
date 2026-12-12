import { useEffect, useState } from 'react'
import { accountsEnabled, useAuth } from '../../shared/auth.js'
import { myOrders } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { dateTime } from '../../shared/text.js'
import Icon from '../components/Icon.jsx'
import OrderDetail, { StatusBadge } from '../components/OrderDetail.jsx'

// Danh sách đơn của khách đang đăng nhập. Database chỉ trả về đơn có user_id = chính khách đó.
function OrderList({ userId }) {
  const [state, setState] = useState({ for: null, orders: [], error: '' })
  // Bấm 1 đơn ở trang Tài khoản: "#/my-orders?code=…" mở sẵn đơn đó.
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('code'))

  useEffect(() => {
    let alive = true
    myOrders(userId).then(
      (orders) => alive && setState({ for: userId, orders, error: '' }),
      (e) => alive && setState({ for: userId, orders: [], error: e.message }),
    )
    return () => {
      alive = false
    }
  }, [userId])

  const replace = (next) =>
    setState((s) => ({ ...s, orders: s.orders.map((o) => (o.code === next.code ? next : o)) }))

  if (state.for !== userId) return <div className="empty">Đang tải đơn hàng…</div>
  if (state.error) {
    return (
      <p className="order-error" role="alert">
        {state.error}
      </p>
    )
  }
  if (state.orders.length === 0) {
    return (
      <div className="empty">
        <h2>Bạn chưa có đơn hàng nào</h2>
        <p>Đơn bạn đặt khi đã đăng nhập sẽ hiện ở đây.</p>
        <div className="empty-actions">
          <a href="#/products" className="btn">
            Xem sản phẩm
          </a>
        </div>
      </div>
    )
  }

  return (
    <ul className="my-orders">
      {state.orders.map((order) => {
        const isOpen = open === order.code
        const count = order.items.reduce((sum, item) => sum + (item.quantity || 0), 0)
        return (
          <li key={order.code} className={`my-order ${isOpen ? 'open' : ''}`}>
            <button
              type="button"
              className="my-order-head"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : order.code)}
            >
              <span className="my-order-main">
                <strong>{order.code}</strong>
                <small>
                  {dateTime(order.created_at)} · {count} món
                </small>
              </span>
              <StatusBadge status={order.status} />
              <span className="my-order-total">{formatPrice(order.total)}</span>
              <span className="my-order-chevron" aria-hidden="true">
                <Icon name="right" size={18} />
              </span>
            </button>
            {isOpen && (
              <div className="my-order-body">
                <OrderDetail order={order} phone={order.phone} onChanged={replace} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function MyOrders() {
  const { status, user } = useAuth()

  let body
  if (!accountsEnabled) body = <div className="empty">Tiệm chưa mở chức năng tài khoản.</div>
  else if (status === 'loading') body = <div className="empty">Đang tải…</div>
  else if (status !== 'user') {
    body = (
      <div className="empty">
        <h2>Bạn chưa đăng nhập</h2>
        <p>Đăng nhập để xem các đơn của bạn, hoặc tra cứu đơn bằng mã đơn và số điện thoại.</p>
        <div className="empty-actions">
          <a href="#/login" className="btn">
            Đăng nhập
          </a>
          <a href="#/order" className="btn btn-outline">
            Tra cứu đơn
          </a>
        </div>
      </div>
    )
  } else body = <OrderList userId={user.id} />

  return (
    <section className="wrap lookup-page">
      <div className="page-heading" data-en="MY ORDERS">
        <h1>Đơn hàng của tôi</h1>
      </div>
      {body}
    </section>
  )
}
