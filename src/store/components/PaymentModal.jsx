import { useState } from 'react'
import { site } from '../../shared/content.js'
import { PAYMENT_METHODS } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { safeUrl } from '../../shared/url.js'
import useModalDialog from '../../shared/useModalDialog.js'
import Icon from './Icon.jsx'

const hints = {
  cod: 'Trả tiền mặt khi nhận hàng. Tiệm duyệt đơn sau khi bạn gửi mã đơn.',
  qr: 'Hiện mã VietQR (điền sẵn số tiền + mã đơn) ngay sau khi đặt. Tiệm xác nhận đơn khi nhận được tiền.',
}

// Zalo / Facebook của tiệm (lấy từ Cài đặt → Liên hệ); kênh nào trống thì không hiện.
function shopChannels() {
  return [
    ['zalo', 'Zalo', 'chat'],
    ['facebook', 'Facebook', 'facebook'],
  ]
    .map(([key, label, icon]) => ({ key, label, icon, href: safeUrl(site.contact?.[key]) }))
    .filter((c) => c.href)
}

// Nút mở Zalo / Facebook của tiệm (không hiện gì nếu tiệm chưa điền link).
export function ShopChannelLinks() {
  const channels = shopChannels()
  if (channels.length === 0) return null
  return (
    <div className="pay-notice-links">
      {channels.map((c) => (
        <a key={c.key} href={c.href} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small">
          <Icon name={c.icon} size={16} /> Nhắn {c.label}
        </a>
      ))}
    </div>
  )
}

// Lời nhắc gửi mã đơn cho tiệm (đơn COD cần tiệm duyệt).
export function SendCodeNotice({ code }) {
  return (
    <div className="pay-notice" role="note">
      <p>
        <Icon name="info" size={18} />
        <span>
          {code ? (
            <>
              Vui lòng gửi mã đơn <strong>{code}</strong> cho tiệm
            </>
          ) : (
            'Sau khi đặt, bạn gửi mã đơn cho tiệm'
          )}{' '}
          qua Zalo hoặc Facebook để tiệm xác nhận đơn.
        </span>
      </p>
      {code && <ShopChannelLinks />}
    </div>
  )
}

// Cửa sổ chọn phương thức thanh toán trước khi gửi đơn.
export default function PaymentModal({ total, busy, error, onConfirm, onClose }) {
  const dialogRef = useModalDialog()
  const [method, setMethod] = useState('')

  return (
    <dialog
      ref={dialogRef}
      className="modal pay-modal"
      aria-labelledby="pay-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(e) => e.target === dialogRef.current && !busy && onClose()}
    >
      <form
        className="pay-body"
        onSubmit={(e) => {
          e.preventDefault()
          if (method) onConfirm(method)
        }}
      >
        <h2 id="pay-title">Chọn phương thức thanh toán</h2>
        <p className="pay-total">
          Tổng cộng: <strong>{formatPrice(total)}</strong>
        </p>
        <fieldset className="pay-options" aria-label="Phương thức thanh toán">
          {PAYMENT_METHODS.map(([key, label]) => (
            <label key={key} className={`pay-option ${method === key ? 'on' : ''}`}>
              <input
                type="radio"
                name="payment"
                value={key}
                checked={method === key}
                disabled={busy}
                onChange={() => setMethod(key)}
              />
              <span>
                <strong>{label}</strong>
                <small>{hints[key]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {method === 'cod' && <p className="pay-cod-warn">Sau khi đặt, bạn gửi mã đơn cho tiệm qua Zalo hoặc Facebook để tiệm xác nhận đơn.</p>}
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <div className="account-actions">
          <button type="button" className="btn btn-outline" disabled={busy} onClick={onClose}>
            Quay lại
          </button>
          <button type="submit" className="btn" disabled={!method || busy}>
            {busy ? 'Đang gửi đơn…' : 'Xác nhận đặt hàng'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
