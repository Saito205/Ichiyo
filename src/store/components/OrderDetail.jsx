import { useState } from 'react'
import { formatPrice, shippingOf } from '../../shared/price.js'
import {
  ORDER_STATUSES,
  ORDER_STEPS,
  canRequestCancel,
  paymentLabel,
  requestCancel,
  statusLabel,
} from '../../shared/orders.js'
import { paragraphs } from '../../shared/text.js'
import Icon from './Icon.jsx'
import { SendCodeNotice } from './PaymentModal.jsx'

const steps = ORDER_STATUSES.filter(([key]) => ORDER_STEPS.includes(key))

export const StatusBadge = ({ status }) => <span className={`order-badge status-${status}`}>{statusLabel(status)}</span>

// Khách xin hủy đơn: cần lý do (không bắt buộc) → đơn chuyển sang "Chờ duyệt hủy".
function CancelRequest({ order, phone, onChanged }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!open) {
    return (
      <div className="order-cancel">
        <button type="button" className="text-link danger-link" onClick={() => setOpen(true)}>
          Xin hủy đơn này
        </button>
      </div>
    )
  }
  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await requestCancel(order.code, phone, reason.trim())
      onChanged({ ...order, status: 'cho_duyet_huy', cancel_reason: reason.trim() })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form className="order-cancel open" onSubmit={send}>
      <label className="order-field">
        <span>Lý do hủy (không bắt buộc)</span>
        <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <p className="account-muted">Tiệm sẽ xem và duyệt yêu cầu hủy của bạn.</p>
      {error && (
        <p className="order-error" role="alert">
          {error}
        </p>
      )}
      <div className="account-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setOpen(false)}>
          Không hủy
        </button>
        <button type="submit" className="btn btn-danger" disabled={busy}>
          {busy ? 'Đang gửi…' : 'Gửi yêu cầu hủy'}
        </button>
      </div>
    </form>
  )
}

// Chi tiết 1 đơn: tiến trình, lời nhắn của tiệm, món hàng, tổng tiền, nút xin hủy.
// phone: SĐT của đơn (cần để xin hủy). onChanged: cập nhật đơn sau khi xin hủy.
export default function OrderDetail({ order, phone, onChanged }) {
  const current = steps.findIndex(([key]) => key === order.status)
  const waitingCod = order.status === 'cho_xac_nhan' && (order.payment_method || 'cod') === 'cod'
  return (
    <>
      {order.status === 'da_huy' && <p className="lookup-cancelled">Đơn này đã được hủy.</p>}
      {order.status === 'cho_duyet_huy' && (
        <div className="lookup-cancelled pending">
          <strong>Bạn đã xin hủy đơn, đang chờ tiệm duyệt.</strong>
          {order.cancel_reason && <p>Lý do: {order.cancel_reason}</p>}
        </div>
      )}
      {current >= 0 && (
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
      {phone && onChanged && canRequestCancel(order) && <CancelRequest order={order} phone={phone} onChanged={onChanged} />}
    </>
  )
}
