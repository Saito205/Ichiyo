import { site } from '../../shared/content.js'
import Icon from '../components/Icon.jsx'
import ProductImage from '../components/ProductImage.jsx'

// Đường dẫn không có trong cửa hàng (gõ sai, link cũ đã bỏ): báo nhẹ nhàng và chỉ đường quay lại.
export default function NotFound() {
  return (
    <section className="wrap not-found">
      <div className="not-found-card">
        {site.logo && (
          <ProductImage className="not-found-logo" src={site.logo} alt="" sizes="200px" />
        )}
        <p className="not-found-code" aria-hidden="true">404</p>
        <h1>Ơ, trang này không có rồi</h1>
        <p className="page-intro">Có thể link đã cũ hoặc bị gõ nhầm. Mình quay lại xem đồ xinh nha!</p>
        <div className="empty-actions">
          <a href="#/products" className="btn">
            Xem sản phẩm <Icon name="arrow" size={18} />
          </a>
          <a href="#/" className="btn btn-outline">
            Về trang chủ
          </a>
        </div>
      </div>
    </section>
  )
}
