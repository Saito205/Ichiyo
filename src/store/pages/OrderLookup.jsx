import { useState } from 'react'
import { formatPrice, shippingOf } from '../../shared/price.js'
import { ORDER_STATUSES, getOrder, isValidPhone, ordersEnabled, recentOrders, statusLabel } from '../../shared/orders.js'
import { paragraphs } from '../../shared/text.js'
import Icon from '../components/Icon.jsx'

const dateTime = (value) =>
  value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''

// Các bước của đơn (Đã hủy hiện riêng).
const steps = ORDER_STATUSES.filter(([key]) => key !== 'da_huy')

function OrderResult({ order }) {
  const current = steps.findIndex(([key]) => key === order.status)
  return (
    <div className="lookup-result">
      <div className="lookup-result-head">
        <div>
          <span className="eyebrow">Đơn {order.code}</span>
          <h2>{statusLabel(order.status)}</h2>
        </div>
        <span className="lookup-date">Đặt lúc {dateTime(order.created_at)}</span>
      </div>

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

      {order.shop_note && (
        <div className="lookup-note">
          <strong>Lời nhắn từ tiệm</strong>
          {paragraphs(order.shop_note).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      )}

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
    </div>
  )
}

// Khách nhập mã đơn + số điện thoại đã dùng khi đặt để xem tình trạng đơn.
export default function OrderLookup() {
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
    <section className="wrap lookup-page">
      <div className="page-heading">
        <span className="eyebrow">Đơn hàng của bạn</span>
        <h1>Tra cứu đơn hàng</h1>
        <p className="page-intro">Nhập mã đơn và số điện thoại bạn đã dùng khi đặt hàng.</p>
      </div>

      {!ordersEnabled ? (
        <div className="empty">
          <h2>Chưa hỗ trợ tra cứu</h2>
          <p>Bạn nhắn tin cho tiệm để hỏi tình trạng đơn nhé.</p>
        </div>
      ) : (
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
          {order && <OrderResult order={order} />}
        </>
      )}
    </section>
  )
}
