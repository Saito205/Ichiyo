import { useState } from 'react'
import { dateTime } from '../../shared/text.js'
import { getOrder, isValidPhone, ordersEnabled, statusLabel } from '../../shared/orders.js'
import Icon from '../components/Icon.jsx'
import OrderDetail from '../components/OrderDetail.jsx'

// Tra cứu đơn: ai cũng dùng được (không cần đăng nhập), nhưng phải nhập ĐÚNG cả mã đơn và SĐT đã dùng khi đặt.
// Không có đường dẫn nào mở thẳng 1 đơn; form không điền sẵn đơn của người khác.
export default function OrderLookup() {
  const [form, setForm] = useState({ code: '', phone: '' })
  const [found, setFound] = useState(null) // { order, phone }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const lookup = async (e) => {
    e.preventDefault()
    if (!form.code.trim() || !isValidPhone(form.phone)) {
      setError('Hãy nhập mã đơn và số điện thoại bạn đã dùng khi đặt hàng.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const order = await getOrder(form.code, form.phone)
      setFound(order ? { order, phone: form.phone } : null)
      if (!order) setError('Không tìm thấy đơn. Kiểm tra lại mã đơn và số điện thoại.')
    } catch (err) {
      setFound(null)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wrap lookup-page">
      <div className="page-heading" data-en="ORDER TRACKING">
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
          <form className="lookup-form" onSubmit={lookup}>
            <label className="order-field">
              <span>Mã đơn</span>
              <input
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="Ví dụ: IY7K2QXM"
                maxLength={12}
                autoCapitalize="characters"
                autoComplete="off"
              />
            </label>
            <label className="order-field">
              <span>Số điện thoại</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                maxLength={15}
                placeholder="Số đã dùng khi đặt hàng"
              />
            </label>
            <button type="submit" className="btn" disabled={busy}>
              <Icon name="search" size={18} /> {busy ? 'Đang tìm…' : 'Tra cứu'}
            </button>
          </form>
          {error && (
            <p className="order-error" role="alert">
              {error}
            </p>
          )}
          {found && (
            <div className="lookup-result">
              <div className="lookup-result-head">
                <div>
                  <span className="eyebrow">Đơn {found.order.code}</span>
                  <h2>{statusLabel(found.order.status)}</h2>
                </div>
                <span className="lookup-date">Đặt lúc {dateTime(found.order.created_at)}</span>
              </div>
              <OrderDetail
                order={found.order}
                phone={found.phone}
                onChanged={(order) => setFound((f) => ({ ...f, order }))}
              />
            </div>
          )}
        </>
      )}
    </section>
  )
}
