import { site } from '../../shared/content.js'
import ProductImage from '../../store/components/ProductImage.jsx'

// Logo cửa hàng (giống thanh đầu trang bán hàng); chưa có logo thì dùng chữ 一.
export default function AdminBrand({ logo = site.logo, name = site.name || 'Ichiyo' }) {
  return logo ? (
    <ProductImage className="ad-logo" src={logo} alt={name} thumb />
  ) : (
    <span className="ad-mark" aria-hidden="true">
      一
    </span>
  )
}
