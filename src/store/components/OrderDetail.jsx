import { useState } from 'react'
import { formatPrice, shippingOf } from '../../shared/price.js'
import {
  ORDER_STATUSES,
  canRequestCancel,
  carrierLabel,
  orderSteps,
  paymentLabel,
  requestCancel,
  statusLabel,
} from '../../shared/orders.js'
import { dateTime, paragraphs } from '../../shared/text.js'
import useModalDialog from '../../shared/useModalDialog.js'
import Icon from './Icon.jsx'
import ReorderButton from './ReorderButton.jsx'
import { SendCodeNotice, ShopChannelLinks } from './PaymentModal.jsx'
import { payHref } from '../routes.js'

// Mã vận đơn + nút sao chép (để dán vào app Shopee / trang tra cứu của SPX).
function TrackingCode({ code }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Trình duyệt chặn sao chép: khách vẫn tự chọn chữ để sao chép được.
    }
  }
  return (
    <span className="tracking-code">
      <strong>{code}</strong>
      <button type="button" className="tracking-copy" onClick={copy}>
        {copied ? 'Đã sao chép' : 'Sao chép'}
      </button>
    </span>
  )
}

export const StatusBadge = ({ status }) => <span className={`order-badge status-${status}`}>{statusLabel(status)}</span>

// Báo sau khi gửi yêu cầu hủy: nhắn tiệm để tiệm biết (và hoàn tiền nếu đã chuyển khoản).
// paid: khách có thể đã chuyển khoản (đơn QR đã xác nhận, hoặc khách đã bấm "Tôi đã chuyển khoản").
function CancelSentModal({ order, paid, onClose }) {
  const dialogRef = useModalDialog()
  return (
    <dialog
      ref={dialogRef}
      className="modal pay-modal"
      aria-labelledby="cancel-sent-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === dialogRef.current && onClose()}
    >
      <div className="pay-body cancel-sent">
        <span className="order-placed-icon" aria-hidden="true">
          <Icon name="check" size={26} />
        </span>
        <h2 id="cancel-sent-title">Đã gửi yêu cầu hủy đơn {order.code}</h2>
        <p>
          Bạn nhắn cho tiệm qua Zalo hoặc Facebook (kèm mã đơn <strong>{order.code}</strong>) để tiệm biết và duyệt
          nhanh hơn{paid ? ', đồng thời gửi số tài khoản để tiệm hoàn lại tiền bạn đã chuyển khoản' : ''}.
        </p>
        {paid && <p className="pay-cod-warn">Đơn này đã thanh toán chuyển khoản: tiệm sẽ hoàn tiền sau khi duyệt hủy.</p>}
        <ShopChannelLinks />
        <div className="account-actions">
          <button type="button" className="btn" onClick={onClose}>
            Đã hiểu
          </button>
        </div>
      </div>
    </dialog>
  )
}

// Khách xin hủy đơn: lý do (không bắt buộc) → đơn chuyển sang "Chờ duyệt hủy".
// Chỉ hiện khi tiệm chưa gửi hàng (database cũng chặn hủy đơn đã gửi).
function CancelRequest({ order, phone, onChanged }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(null) // đơn sau khi xin hủy (đang hiện thông báo)

  if (sent) {
    const paid = order.payment_method === 'qr' && (order.status !== 'cho_thanh_toan' || Boolean(order.paid_claimed_at))
    return <CancelSentModal order={sent} paid={paid} onClose={() => onChanged(sent)} />
  }
  if (!open) {
    return (
      <div className="order-cancel">
        <button type="button" className="btn btn-outline btn-small cancel-btn" onClick={() => setOpen(true)}>
          <Icon name="close" size={16} /> Xin hủy đơn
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
      setSent({ ...order, status: 'cho_duyet_huy', cancel_reason: reason.trim() })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form className="order-cancel open" onSubmit={send}>
      <h3>Xin hủy đơn {order.code}</h3>
      <label className="order-field">
        <span>Lý do hủy (không bắt buộc)</span>
        <textarea
          rows={3}
          maxLength={300}
          value={reason}
          placeholder="Ví dụ: đặt nhầm món, muốn đổi địa chỉ…"
          onChange={(e) => setReason(e.target.value)}
        />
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
  const keys = orderSteps(order)
  const steps = ORDER_STATUSES.filter(([key]) => keys.includes(key))
  const current = steps.findIndex(([key]) => key === order.status)
  const waitingCod = order.status === 'cho_xac_nhan' && (order.payment_method || 'cod') === 'cod'
  return (
    <>
      {order.status === 'da_huy' && (
        <div className="lookup-cancelled">
          <strong>Đơn này đã được hủy.</strong>
          {order.shop_cancel_reason && <p>Lý do tiệm hủy: {order.shop_cancel_reason}</p>}
        </div>
      )}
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
      {order.status === 'cho_thanh_toan' && (
        <div className="pay-notice" role="note">
          <p>
            <Icon name="info" size={18} />
            <span>
              {order.paid_claimed_at
                ? `Bạn đã báo chuyển khoản lúc ${dateTime(order.paid_claimed_at)}. Tiệm sẽ xác nhận đơn khi thấy tiền về.`
                : 'Đơn đang chờ bạn chuyển khoản. Mở mã QR để quét bằng app ngân hàng.'}
            </span>
          </p>
          <div className="pay-notice-links">
            <a href={payHref(order.code)} className="btn btn-small">
              Mở mã QR thanh toán
            </a>
          </div>
        </div>
      )}

      {order.shop_note && (
        <div className="lookup-note">
          <strong>Lời nhắn từ tiệm</strong>
          {paragraphs(order.shop_note).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      )}

      <dl className="lookup-meta">
        {order.status === 'da_gui' && (
          <>
            <div>
              <dt>Đơn vị vận chuyển</dt>
              <dd>{carrierLabel(order.carrier)}</dd>
            </div>
            {order.tracking_code && (
              <div>
                <dt>Mã vận đơn</dt>
                <dd>
                  <TrackingCode code={order.tracking_code} />
                </dd>
              </div>
            )}
          </>
        )}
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
      {order.discount > 0 && (
        <p className="lookup-total">
          Voucher {order.voucher_code}: -{formatPrice(order.discount)}
        </p>
      )}
      {order.total > 0 && (
        <p className="lookup-total">
          Tổng cộng: <strong>{formatPrice(order.total)}</strong>
        </p>
      )}
      <ReorderButton items={order.items} />
      {phone && onChanged && canRequestCancel(order) && <CancelRequest order={order} phone={phone} onChanged={onChanged} />}
    </>
  )
}
