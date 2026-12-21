import { useState } from 'react'
import { formatPrice } from '../../shared/price.js'
import { accountsEnabled, fullAddress, useAuth } from '../../shared/auth.js'
import { isValidPhone, placeOrder } from '../../shared/orders.js'
import Icon from './Icon.jsx'
import PaymentModal, { SendCodeNotice } from './PaymentModal.jsx'
import QrPayment from './QrPayment.jsx'

const empty = { name: '', phone: '', address: '', note: '' }
const OTHER = 'other' // lựa chọn "Giao tới địa chỉ khác"

// Kiểm tra trước khi gửi (máy chủ kiểm tra lại lần nữa). Trả về [ô bị sai, lời nhắn] hoặc null.
function validate(form) {
  if (form.name.trim().length < 2) return ['name', 'Hãy nhập họ tên người nhận.']
  if (!isValidPhone(form.phone)) return ['phone', 'Số điện thoại chưa đúng (10 hoặc 11 số, bắt đầu bằng 0).']
  if (form.address.trim().length < 10)
    return ['address', 'Hãy nhập địa chỉ nhận hàng đầy đủ (số nhà, đường, phường/xã, tỉnh/thành).']
  return null
}

// Form đặt hàng ở cuối giỏ: gửi đơn lên Supabase, thành công thì báo mã đơn cho trang giỏ hàng.
export default function OrderForm({ items, totalPrice, shipping, onPlaced }) {
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [badField, setBadField] = useState('') // ô đang bị sai: tô đỏ cho khách thấy
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(false) // đang mở cửa sổ chọn cách thanh toán
  const [payError, setPayError] = useState('')
  const { status, profile, addresses } = useAuth()
  // Đã đăng nhập: điền sẵn họ tên + SĐT từ hồ sơ (chỉ vào ô còn trống, khách vẫn sửa được cho đơn này).
  const [filledFor, setFilledFor] = useState(null)
  if (profile && filledFor !== profile.id) {
    setFilledFor(profile.id)
    setForm((prev) => ({
      ...prev,
      name: prev.name || profile.full_name,
      phone: prev.phone || profile.phone,
    }))
  }
  // Chọn 1 mục trong sổ thông tin giao hàng (tên + SĐT + địa chỉ; chọn sẵn mục mặc định) hoặc nhập thông tin khác.
  const saved = status === 'user' ? addresses : []
  const [choice, setChoice] = useState(null)
  const picked =
    choice === OTHER ? null : saved.find((a) => a.id === choice) || saved.find((a) => a.is_default) || saved[0]
  const useSaved = Boolean(picked)
  const orderForm = useSaved
    ? {
        ...form,
        name: picked.recipient_name || profile?.full_name || '',
        phone: picked.recipient_phone || profile?.phone || '',
        address: fullAddress(picked),
      }
    : form
  const soldOut = items.filter((p) => p.soldOut)
  // Giỏ cũ có thể nhiều hơn số tiệm còn (tiệm vừa cập nhật tồn kho).
  const overStock = items.filter((p) => !p.soldOut && p.stock !== null && p.stock !== undefined && p.quantity > p.stock)
  const field = (key) => ({
    name: key,
    value: form[key],
    'aria-invalid': badField === key || undefined,
    onChange: (e) => {
      setForm((prev) => ({ ...prev, [key]: e.target.value }))
      if (badField === key) setBadField('')
    },
  })

  // Bấm "Đặt hàng": kiểm tra thông tin rồi mở cửa sổ chọn cách thanh toán.
  const submit = (event) => {
    event.preventDefault()
    if (busy) return
    const problem = soldOut.length
      ? `Bỏ món đang hết hàng khỏi giỏ trước khi đặt: ${soldOut.map((p) => p.title).join(', ')}.`
      : overStock.length
        ? `Không đủ hàng: ${overStock.map((p) => `${p.title} (còn ${p.stock})`).join(', ')}. Giảm số lượng rồi đặt lại.`
        : null
    const invalid = problem ? null : validate(orderForm)
    setError(problem || invalid?.[1] || '')
    setBadField(invalid?.[0] || '')
    if (invalid && !useSaved) {
      // Lời nhắn nằm cuối form: đưa khách lên đúng ô cần sửa.
      const input = event.currentTarget.querySelector(`[name="${invalid[0]}"]`)
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      input?.focus({ preventScroll: true })
    }
    if (problem || invalid) return
    setPayError('')
    setPaying(true)
  }

  const confirm = async (payment) => {
    if (busy) return
    setBusy(true)
    setPayError('')
    try {
      const code = await placeOrder({
        ...orderForm,
        payment,
        items: items.map((p) => ({
          slug: p.slug,
          variantId: p.variantId || '',
          title: p.title,
          variant: p.variant?.label || '',
          quantity: p.quantity,
          price: p.unitPrice || 0,
        })),
        total: totalPrice + shipping, // tiền hàng + phí ship
      })
      onPlaced({ code, total: totalPrice + shipping, shipping, payment })
    } catch (e) {
      setPayError(e.message)
      setBusy(false)
    }
  }

  return (
    <>
      <form className="order-form" onSubmit={submit} noValidate>
        <div className="order-form-head">
          <h2>Đặt hàng</h2>
          <p>Điền thông tin nhận hàng, sau đó chọn cách thanh toán.</p>
          {accountsEnabled && status === 'guest' && (
            <p className="order-account-hint">
              <Icon name="user" size={16} />
              <span>
                <a href="#/login?next=cart">Đăng nhập</a> hoặc <a href="#/register?next=cart">đăng ký</a> để điền sẵn
                địa chỉ và lưu đơn vào tài khoản.
              </span>
            </p>
          )}
          {status === 'user' && (
            <p className="order-account-hint">
              <Icon name="check" size={16} />
              <span>Chọn địa chỉ đã lưu hoặc nhập địa chỉ khác.</span>
            </p>
          )}
        </div>
        <div className="order-fields">
          {saved.length > 0 && (
            <fieldset className="order-address-choice wide">
              <legend>
                <span>Giao tới</span>
                <a href="#/account">
                  <Icon name="pin" size={16} /> Quản lý địa chỉ
                </a>
              </legend>
              {saved.map((a) => (
                <label key={a.id} className={`order-address-option ${picked?.id === a.id ? 'on' : ''}`}>
                  <input
                    type="radio"
                    name="order-address"
                    checked={picked?.id === a.id}
                    onChange={() => setChoice(a.id)}
                  />
                  <span>
                    {a.is_default && <span className="address-badge">Mặc định</span>}
                    <strong className="order-address-who">
                      {a.recipient_name || profile?.full_name} · {a.recipient_phone || profile?.phone}
                    </strong>
                    {fullAddress(a)}
                  </span>
                </label>
              ))}
              <label className={`order-address-option ${useSaved ? '' : 'on'}`}>
                <input type="radio" name="order-address" checked={!useSaved} onChange={() => setChoice(OTHER)} />
                <span>Nhập thông tin giao hàng khác</span>
              </label>
            </fieldset>
          )}
          {!useSaved && (
            <>
              <label className="order-field">
                <span>Họ tên người nhận</span>
                <input autoComplete="name" maxLength={80} placeholder="Ví dụ: Nguyễn Thị Mây" required {...field('name')} />
              </label>
              <label className="order-field">
                <span>Số điện thoại</span>
                <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} placeholder="Ví dụ: 0912 345 678" required {...field('phone')} />
              </label>
            </>
          )}
          {!useSaved && (
            <label className="order-field wide">
              <span>Địa chỉ nhận hàng</span>
              <input
                autoComplete="street-address"
                maxLength={300}
                required
                {...field('address')}
                placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
              />
            </label>
          )}
          <label className="order-field wide">
            <span>Ghi chú (không bắt buộc)</span>
            <textarea rows={2} maxLength={500} {...field('note')} />
          </label>
        </div>
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <div className="order-submit">
          <span>
            Tổng cộng: <strong>{formatPrice(totalPrice + shipping)}</strong>
          </span>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Đang gửi đơn…' : 'Đặt hàng'} {!busy && <Icon name="arrow" size={18} />}
          </button>
        </div>
        <p className="order-privacy">Thông tin chỉ dùng để giao hàng và liên hệ về đơn này.</p>
      </form>
      {/* Để ngoài form đặt hàng: form lồng trong form sẽ bị trình duyệt gửi đi. */}
      {paying && (
        <PaymentModal
          total={totalPrice + shipping}
          busy={busy}
          error={payError}
          onConfirm={confirm}
          onClose={() => setPaying(false)}
        />
      )}
    </>
  )
}

// Thông báo sau khi đặt thành công (giỏ hàng đã được làm trống).
export function OrderPlaced({ code, total, shipping, payment }) {
  const { status } = useAuth()
  return (
    <div className="order-placed" role="status">
      <span className="order-placed-icon" aria-hidden="true">
        <Icon name="check" size={28} />
      </span>
      <h2>Đặt hàng thành công!</h2>
      <p>
        Mã đơn của bạn: <strong className="order-code">{code}</strong>
      </p>
      {total > 0 && (
        <p>
          Tổng cộng: {formatPrice(total)} (đã gồm phí ship {formatPrice(shipping)})
        </p>
      )}
      {payment === 'qr' ? (
        <>
          <p>Quét mã để chuyển khoản. Tiệm xác nhận khi nhận được tiền.</p>
          <div className="order-placed-pay">
            <QrPayment code={code} />
          </div>
        </>
      ) : (
        <>
          <p>Đơn đang chờ tiệm xác nhận. Lưu mã đơn để tra cứu.</p>
          <SendCodeNotice code={code} />
        </>
      )}
      <div className="order-placed-actions">
        <a href={status === 'user' ? '#/my-orders' : '#/order'} className="btn">
          Xem đơn hàng
        </a>
        <a href="#/products" className="text-link">
          Tiếp tục xem sản phẩm
        </a>
      </div>
    </div>
  )
}
