import { useState } from 'react'
import { formatPrice, priceRangeLabel, stockOf, unitPriceOf } from '../../shared/price.js'
import useModalDialog from '../../shared/useModalDialog.js'
import { useCart } from '../cart.js'
import { productHref } from '../routes.js'
import Icon from './Icon.jsx'
import ProductImage from './ProductImage.jsx'
import QtyStepper, { MAX_QTY } from './QtyStepper.jsx'
import VariantPicker from './VariantPicker.jsx'

// Bấm nút giỏ ở món có nhiều phân loại: hỏi khách muốn loại nào rồi mới thêm (không tự chọn hộ để khỏi đặt nhầm).
export default function VariantDialog({ product, onClose }) {
  const dialogRef = useModalDialog()
  const close = () => dialogRef.current?.close()
  const { add, getQuantity } = useCart()
  const [variantId, setVariantId] = useState('')
  const [pickQty, setPickQty] = useState(1)

  const stock = variantId ? stockOf(product, variantId) : null // null = không theo dõi
  const left = stock === null ? MAX_QTY : Math.max(0, stock - getQuantity(product.slug, variantId))
  const qty = Math.min(pickQty, Math.max(1, left))
  const unitPrice = variantId ? unitPriceOf(product, variantId) : 0
  const blocked = !variantId || left === 0
  let label = 'Thêm vào giỏ'
  if (!variantId) label = 'Chọn phân loại'
  else if (left === 0) label = 'Đã lấy hết số còn lại'
  else if (unitPrice > 0) label += ` · ${formatPrice(unitPrice * qty)}`

  return (
    <dialog
      ref={dialogRef}
      className="modal variant-modal"
      aria-label={`Chọn phân loại ${product.title}`}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && close()}
    >
      <div className="vm-body">
        <div className="vm-head">
          <a className="cd-thumb" href={productHref(product.slug)} aria-label={`Xem chi tiết ${product.title}`}>
            <ProductImage src={product.cover} thumb />
          </a>
          <div>
            <h2>{product.title}</h2>
            <p className="vm-price">{formatPrice(unitPrice) || priceRangeLabel(product)}</p>
            {variantId && stock !== null && <p className="vm-stock">Còn {stock}</p>}
          </div>
          <button type="button" className="cd-close" aria-label="Đóng" onClick={close}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <VariantPicker
          product={product}
          value={variantId}
          getQuantity={getQuantity}
          lockSoldOut
          onChange={(id) => {
            setVariantId(id)
            setPickQty(1)
          }}
        />
        <div className="vm-buy">
          <QtyStepper
            value={qty}
            label="Chọn số lượng muốn thêm"
            onMinus={() => setPickQty(Math.max(1, qty - 1))}
            onPlus={() => setPickQty(Math.min(left, qty + 1))}
            onSet={(n) => setPickQty(Math.min(Math.max(1, left), n))}
            minus={{ label: 'Giảm số lượng', disabled: qty <= 1 }}
            plus={{ label: 'Tăng số lượng', disabled: blocked || qty >= left }}
          />
          <button
            type="button"
            className="btn"
            disabled={blocked}
            onClick={() => {
              add(product.slug, qty, variantId)
              close()
            }}
          >
            {label}
          </button>
        </div>
      </div>
    </dialog>
  )
}
