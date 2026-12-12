import { useId } from 'react'
import { formatPrice } from '../../shared/price.js'

// Các nút chọn phân loại (trang chi tiết + bảng chọn nhanh).
// lockSoldOut: không cho chọn loại hết hàng (trang chi tiết thì cho, để khách xin báo khi có hàng).
export default function VariantPicker({ product, value, onChange, getQuantity, lockSoldOut = false }) {
  const labelId = useId()
  return (
    <div className="pd-variants">
      <span className="pd-label" id={labelId}>
        Phân loại
      </span>
      <div className="variant-picker" role="radiogroup" aria-labelledby={labelId}>
        {product.variants.map((v) => {
          const inCart = getQuantity(product.slug, v.id)
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={v.id === value}
              className={`variant-chip ${v.id === value ? 'on' : ''} ${v.soldOut ? 'sold-out' : ''}`}
              disabled={lockSoldOut && v.soldOut}
              onClick={() => onChange(v.id)}
            >
              <span className="variant-chip-label">{v.label}</span>
              <span className="variant-chip-price">{v.soldOut ? 'Hết hàng' : formatPrice(v.price)}</span>
              {inCart > 0 && <span className="variant-chip-count">Trong giỏ ×{inCart}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
