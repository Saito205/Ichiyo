import { useState } from 'react'
import { formatPrice, SHIPPING_FEE } from '../../shared/price.js'
import { accountsEnabled, fullAddress, useAuth } from '../../shared/auth.js'
import { isValidPhone, placeOrder, rememberOrder } from '../../shared/orders.js'
import Icon from './Icon.jsx'

const empty = { name: '', phone: '', address: '', note: '' }

// Kiểm tra trước khi gửi (máy chủ kiểm tra lại lần nữa).
function validate(form) {
  if (form.name.trim().length < 2) return 'Hãy nhập họ tên người nhận.'
  if (!isValidPhone(form.phone)) return 'Số điện thoại chưa đúng (10 hoặc 11 số, bắt đầu bằng 0).'
  if (form.address.trim().length < 10) return 'Hãy nhập địa chỉ nhận hàng đầy đủ (số nhà, đường, phường/xã, tỉnh/thành).'
  return ''
}

// Form đặt hàng ở cuối giỏ: gửi đơn lên Supabase, thành công thì báo mã đơn cho trang giỏ hàng.
export default function OrderForm({ items, totalPrice, onPlaced }) {
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { status, profile } = useAuth()
  // Đã đăng nhập: điền sẵn thông tin từ hồ sơ (chỉ vào ô còn trống, khách vẫn sửa được cho đơn này).
  const [filledFor, setFilledFor] = useState(null)
  if (profile && filledFor !== profile.id) {
    setFilledFor(profile.id)
    setForm((prev) => ({
      ...prev,
      name: prev.name || profile.full_name,
      phone: prev.phone || profile.phone,
      address: prev.address || fullAddress(profile),
    }))
  }
  const soldOut = items.filter((p) => p.soldOut)
  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm((prev) => ({ ...prev, [key]: e.target.value })),
  })

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    const problem = soldOut.length
      ? `Bỏ món đang hết hàng khỏi giỏ trước khi đặt: ${soldOut.map((p) => p.title).join(', ')}.`
      : validate(form)
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      const code = await placeOrder({
        ...form,
        items: items.map((p) => ({
          slug: p.slug,
          variantId: p.variantId || '',
          title: p.title,
          variant: p.variant?.label || '',
          quantity: p.quantity,
          price: p.unitPrice || 0,
        })),
        total: totalPrice + SHIPPING_FEE, // tiền hàng + phí ship
      })
      rememberOrder(code, form.phone)
      onPlaced({ code, total: totalPrice + SHIPPING_FEE })
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <form className="order-form" onSubmit={submit} noValidate>
      <div className="order-form-head">
        <h2>Đặt hàng</h2>
        <p>Điền thông tin nhận hàng. Phí ship cố định {formatPrice(SHIPPING_FEE)} mỗi đơn. Tiệm sẽ liên hệ xác nhận cách thanh toán.</p>
        {accountsEnabled && status === 'guest' && (
          <p className="order-account-hint">
            <Icon name="user" size={16} />
            <span>
              <a href="#/login?next=cart">Đăng nhập</a> hoặc <a href="#/register?next=cart">đăng ký</a> để điền sẵn địa chỉ và lưu đơn vào tài khoản.
            </span>
          </p>
        )}
        {profile && (
          <p className="order-account-hint">
            <Icon name="check" size={16} />
            <span>Đã điền sẵn từ tài khoản của bạn, đơn sẽ được lưu vào tài khoản.</span>
          </p>
        )}
      </div>
      <div className="order-fields">
        <label className="order-field">
          <span>Họ tên người nhận</span>
          <input autoComplete="name" maxLength={80} required {...field('name')} />
        </label>
        <label className="order-field">
          <span>Số điện thoại</span>
          <input type="tel" inputMode="tel" autoComplete="tel" maxLength={15} required {...field('phone')} />
        </label>
        <label className="order-field wide">
          <span>Địa chỉ nhận hàng</span>
          <input autoComplete="street-address" maxLength={300} required {...field('address')} placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" />
        </label>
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
          Tổng cộng (gồm ship): <strong>{formatPrice(totalPrice + SHIPPING_FEE)}</strong>
        </span>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Đang gửi đơn…' : 'Đặt hàng'} {!busy && <Icon name="arrow" size={18} />}
        </button>
      </div>
      <p className="order-privacy">Thông tin chỉ dùng để giao hàng và liên hệ về đơn này.</p>
    </form>
  )
}

// Thông báo sau khi đặt thành công (giỏ hàng đã được làm trống).
export function OrderPlaced({ code, total }) {
  return (
    <div className="order-placed" role="status">
      <span className="order-placed-icon" aria-hidden="true">
        <Icon name="check" size={28} />
      </span>
      <h2>Đặt hàng thành công!</h2>
      <p>
        Mã đơn của bạn: <strong className="order-code">{code}</strong>
      </p>
      {total > 0 && <p>Tổng cộng: {formatPrice(total)} (đã gồm phí ship {formatPrice(SHIPPING_FEE)})</p>}
      <p>Tiệm sẽ liên hệ với bạn để xác nhận đơn. Bạn lưu lại mã đơn để tra cứu khi cần nhé.</p>
      <div className="order-placed-actions">
        <a href="#/order" className="btn">
          Tra cứu đơn hàng
        </a>
        <a href="#/products" className="text-link">
          Tiếp tục xem sản phẩm
        </a>
      </div>
    </div>
  )
}
