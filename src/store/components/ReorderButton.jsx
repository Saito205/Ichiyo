import { useState } from 'react'
import { currentSlug, findProduct } from '../../shared/content.js'
import { findVariant, hasVariants, isSoldOut, stockOf } from '../../shared/price.js'
import { needsLogin, setCartQuantity, useCart } from '../cart.js'
import Icon from './Icon.jsx'

// Bỏ lại các món của đơn cũ vào giỏ theo giá hiện tại. Bấm nhiều lần không bị cộng dồn.
// Trả về danh sách món không thêm được đủ (hết hàng, tiệm đã gỡ, còn ít hơn).
function putBack(items, getQuantity) {
  const missed = []
  let done = 0
  for (const item of items) {
    const name = item.variant ? `${item.title} (${item.variant})` : item.title
    const slug = currentSlug(item.slug)
    const product = findProduct(slug)
    const variantId = item.variantId || ''
    if (!product || (hasVariants(product) ? !findVariant(product, variantId) : variantId)) {
      missed.push(`${name}: tiệm không còn bán`)
      continue
    }
    if (isSoldOut(product, variantId)) {
      missed.push(`${name}: đang hết hàng`)
      continue
    }
    const want = Math.max(1, Math.floor(Number(item.quantity) || 1))
    const stock = stockOf(product, variantId)
    if (stock !== null && stock < want) missed.push(`${name}: chỉ còn ${stock}`)
    setCartQuantity(slug, Math.max(want, getQuantity(slug, variantId)), variantId, 'cart')
    done += 1
  }
  return { done, missed }
}

export default function ReorderButton({ items }) {
  const { getQuantity } = useCart()
  const [result, setResult] = useState(null)
  if (!items?.length) return null

  const reorder = () => {
    const next = putBack(items, getQuantity)
    if (needsLogin()) return // đã chuyển sang trang đăng nhập, các món được giữ lại
    if (next.missed.length) setResult(next)
    else window.location.hash = '#/cart'
  }
  return (
    <div className="reorder">
      <button type="button" className="btn btn-small" onClick={reorder}>
        <Icon name="cart" size={16} /> Mua lại
      </button>
      {result && (
        <div className="reorder-note" role="status">
          <p>{result.done ? `Đã thêm ${result.done} mặt hàng vào giỏ. Cần xem lại:` : 'Chưa thêm được món nào:'}</p>
          <ul>
            {result.missed.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
          <a href={result.done ? '#/cart' : '#/products'} className="text-link">
            {result.done ? 'Mở giỏ hàng' : 'Xem sản phẩm khác'} <Icon name="arrow" size={16} />
          </a>
        </div>
      )}
    </div>
  )
}
