import { useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth.js'
import { formatPrice, shippingOf } from '../../shared/price.js'
import {
  ORDER_STATUSES,
  getOrder,
  isValidPhone,
  myOrders,
  ordersEnabled,
  paymentLabel,
  recentOrders,
  statusLabel,
} from '../../shared/orders.js'
import { paragraphs } from '../../shared/text.js'
import Icon from '../components/Icon.jsx'
import { SendCodeNotice } from '../components/PaymentModal.jsx'

const dateTime = (value) =>
  value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''

// Các bước của đơn (Đã hủy hiện riêng).
const steps = ORDER_STATUSES.filter(([key]) => key !== 'da_huy')

// Chi tiết 1 đơn: tiến trình, lời nhắn của tiệm, món hàng, tổng tiền.
function OrderDetail({ order }) {
  const current = steps.findIndex(([key]) => key === order.status)
  const waitingCod = order.status === 'moi' && (order.payment_method || 'cod') === 'cod'
  return (
    <>
      {order.status === 'da_huy' ? (
        <p className="lookup-cancelled">Đơn này đã được hủy.</p>
      ) : (
        <ol className="order-steps" aria-label="Tiến trình đơn hàng">
          {steps.map(([key, label], i) => (
            <li key={key} className={i <= current ? 'done' : ''} aria-current={i === current ? 'step' : undefined}>
              <span className="order-step-dot" aria-hidden="true">
                {i < current || (i === current && i === steps.length - 1) ? <Icon name="check" size={14} /> : i + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
      )}

      {waitingCod && <SendCodeNotice code={order.code} />}

      {order.shop_note && (
        <div className="lookup-note">
          <strong>Lời nhắn từ tiệm</strong>
          {paragraphs(order.shop_note).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      )}

      <dl className="lookup-meta">
        <div>
          <dt>Thanh toán</dt>
          <dd>{paymentLabel(order.payment_method)}</dd>
        </div>
        {order.address && (
          <div>
            <dt>Giao tới</dt>
            <dd>
              {order.customer_name} · {order.phone} · {order.address}
            </dd>
          </div>
        )}
      </dl>

      <ul className="lookup-items">
        {order.items.map((item, i) => (
          <li key={i}>
            <span>
              {item.title}
              {item.variant && <small> ({item.variant})</small>} × {item.quantity}
            </span>
            {item.price > 0 && <strong>{formatPrice(item.price * item.quantity)}</strong>}
          </li>
        ))}
      </ul>
      {shippingOf(order) > 0 && <p className="lookup-total">Phí ship: {formatPrice(shippingOf(order))}</p>}
      {order.total > 0 && (
        <p className="lookup-total">
          Tổng cộng: <strong>{formatPrice(order.total)}</strong>
        </p>
      )}
    </>
  )
}

const StatusBadge = ({ status }) => <span className={`order-badge status-${status}`}>{statusLabel(status)}</span>

// ---------- Đơn hàng của tôi (khách đã đăng nhập) ----------
function MyOrders({ userId }) {
  const [state, setState] = useState({ for: null, orders: [], error: '' })
  const [open, setOpen] = useState(null)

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
                <OrderDetail order={order} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// ---------- Tra cứu bằng mã đơn + SĐT (không cần đăng nhập) ----------
function Lookup() {
  const [form, setForm] = useState(() => recentOrders()[0] || { code: '', phone: '' })
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const recent = recentOrders()

  const lookup = async (code, phone) => {
    if (!code.trim() || !isValidPhone(phone)) {
      setError('Hãy nhập mã đơn và số điện thoại bạn đã dùng khi đặt hàng.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const found = await getOrder(code, phone)
      setOrder(found)
      if (!found) setError('Không tìm thấy đơn. Kiểm tra lại mã đơn và số điện thoại nhé.')
    } catch (e) {
      setOrder(null)
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form
        className="lookup-form"
        onSubmit={(e) => {
          e.preventDefault()
          lookup(form.code, form.phone)
        }}
      >
        <label className="order-field">
          <span>Mã đơn</span>
          <input
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="Ví dụ: IY7K2QXM"
            maxLength={12}
            autoCapitalize="characters"
          />
        </label>
        <label className="order-field">
          <span>Số điện thoại</span>
          <input
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            maxLength={15}
          />
        </label>
        <button type="submit" className="btn" disabled={busy}>
          <Icon name="search" size={18} /> {busy ? 'Đang tìm…' : 'Tra cứu'}
        </button>
      </form>
      {recent.length > 1 && (
        <p className="lookup-recent">
          Đơn đã đặt trên máy này:{' '}
          {recent.map((o) => (
            <button
              key={o.code}
              type="button"
              className="lookup-chip"
              onClick={() => {
                setForm(o)
                lookup(o.code, o.phone)
              }}
            >
              {o.code}
            </button>
          ))}
        </p>
      )}
      {error && (
        <p className="order-error" role="alert">
          {error}
        </p>
      )}
      {order && (
        <div className="lookup-result">
          <div className="lookup-result-head">
            <div>
              <span className="eyebrow">Đơn {order.code}</span>
              <h2>{statusLabel(order.status)}</h2>
            </div>
            <span className="lookup-date">Đặt lúc {dateTime(order.created_at)}</span>
          </div>
          <OrderDetail order={order} />
        </div>
      )}
    </>
  )
}

// Trang Đơn hàng: đã đăng nhập → danh sách đơn của mình + tra cứu; chưa đăng nhập → tra cứu.
export default function OrderLookup() {
  const { status, user } = useAuth()
  const signedIn = status === 'user'

  return (
    <section className="wrap lookup-page">
      <div className="page-heading">
        <span className="eyebrow">Đơn hàng</span>
        <h1>{signedIn ? 'Đơn hàng của tôi' : 'Tra cứu đơn hàng'}</h1>
        {!signedIn && (
          <p className="page-intro">
            Nhập mã đơn và số điện thoại bạn đã dùng khi đặt hàng.{' '}
            {ordersEnabled && (
              <>
                Hoặc <a href="#/login?next=order">đăng nhập</a> để xem tất cả đơn của bạn.
              </>
            )}
          </p>
        )}
      </div>

      {!ordersEnabled ? (
        <div className="empty">
          <h2>Chưa hỗ trợ tra cứu</h2>
          <p>Bạn nhắn tin cho tiệm để hỏi tình trạng đơn nhé.</p>
        </div>
      ) : signedIn ? (
        <>
          <MyOrders userId={user.id} />
          <section className="lookup-other">
            <h2>Tra cứu đơn khác</h2>
            <p className="account-muted">Đơn đặt khi chưa đăng nhập: nhập mã đơn và số điện thoại đã dùng.</p>
            <Lookup />
          </section>
        </>
      ) : status === 'loading' ? (
        <div className="empty">Đang tải…</div>
      ) : (
        <Lookup />
      )}
    </section>
  )
}
