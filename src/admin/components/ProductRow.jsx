import { formatPrice, normalizeVariants, priceRangeLabel } from '../../shared/price.js'
import { previewSrc } from '../api/media.js'

// Giá hiển thị từ dữ liệu thô trong file JSON của sản phẩm.
const priceText = (data) =>
  data.variants?.length
    ? priceRangeLabel({ variants: normalizeVariants(data.variants) })
    : formatPrice(data.price)

// Một dòng sản phẩm (ảnh, tên, danh mục · giá, nhãn) dùng ở tab Sản phẩm và Tổng quan.
export default function ProductRow({ product, className, onClick, children }) {
  const { data } = product
  const price = priceText(data)
  return (
    <button type="button" className={className} onClick={onClick}>
      <span className="qt-item-img">
        {data.cover ? <img src={previewSrc(data.cover)} alt="" loading="lazy" /> : <span aria-hidden="true">一</span>}
      </span>
      <span className="qt-item-info">
        <strong>{data.title}</strong>
        <small>
          {data.category || 'Chưa có danh mục'}
          {price ? ` · ${price}` : ''}
        </small>
      </span>
      {data.variants?.length > 0 && <span className="qt-tag soft">{data.variants.length} phân loại</span>}
      {data.featured && <span className="qt-tag">Nổi bật</span>}
      {(data.soldOut || (data.variants?.length > 0 && data.variants.every((v) => v.soldOut))) && (
        <span className="qt-tag sold-out">Hết hàng</span>
      )}
      {children}
    </button>
  )
}
