import { accountsEnabled, useAuth } from '../../shared/auth.js'
import useHash from '../../shared/useHash.js'
import QrPayment from '../components/QrPayment.jsx'
import { payCodeFromHash } from '../routes.js'

// Trang thanh toán chuyển khoản của 1 đơn: "#/pay/<mã đơn>".
export default function Pay() {
  const { status } = useAuth()
  const code = payCodeFromHash(useHash())

  let body
  if (!accountsEnabled) body = <div className="empty">Tiệm chưa mở chức năng tài khoản.</div>
  else if (status === 'loading') body = <div className="empty">Đang tải…</div>
  else if (status !== 'user') {
    body = (
      <div className="empty">
        <h2>Bạn chưa đăng nhập</h2>
        <p>Đăng nhập bằng tài khoản đã đặt đơn để xem mã QR thanh toán.</p>
        <div className="empty-actions">
          <a href="#/login" className="btn">
            Đăng nhập
          </a>
        </div>
      </div>
    )
  } else if (!code) {
    body = (
      <div className="empty">
        <p>Chọn đơn cần thanh toán trong Đơn hàng của tôi.</p>
        <div className="empty-actions">
          <a href="#/my-orders" className="btn">
            Đơn hàng của tôi
          </a>
        </div>
      </div>
    )
  } else body = <QrPayment key={code} code={code} />

  return (
    <section className="wrap lookup-page">
      <div className="page-heading">
        <span className="eyebrow">Chuyển khoản</span>
        <h1>Thanh toán đơn {code}</h1>
      </div>
      {body}
    </section>
  )
}
