import Icon from './Icon.jsx'

// Giỏ hàng khi chưa đăng nhập (giỏ mở nhanh + trang Giỏ hàng).
export default function LoginToBuy({ onLeave }) {
  return (
    <div className="empty">
      <h2>Đăng nhập để mua hàng</h2>
      <p>Bạn cần có tài khoản để thêm hàng vào giỏ, dùng voucher và đặt hàng.</p>
      <div className="empty-actions">
        <a href="#/login?next=cart" className="btn" onClick={onLeave}>
          Đăng nhập <Icon name="arrow" size={18} />
        </a>
        <a href="#/register?next=cart" className="btn btn-outline" onClick={onLeave}>
          Tạo tài khoản
        </a>
      </div>
    </div>
  )
}
