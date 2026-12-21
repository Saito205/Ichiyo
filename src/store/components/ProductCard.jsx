import { useState } from 'react'
import { hasVariants, isFullySoldOut, priceRangeLabel, stockOf, totalStock } from '../../shared/price.js'
import { useCart } from '../cart.js'
import { productHref } from '../routes.js'
import Icon from './Icon.jsx'
import ProductImage, { FeaturedBadge, SoldOutBadge } from './ProductImage.jsx'
import QtyStepper from './QtyStepper.jsx'
import VariantDialog from './VariantDialog.jsx'

// Nút giỏ hàng ở góc thẻ: bấm là thêm thẳng vào giỏ (không mở trang chi tiết).
// - Sản phẩm có từ 2 phân loại: mở bảng chọn phân loại rồi mới thêm. Chỉ có 1 phân loại thì thêm ngay.
// - Không phân loại: thêm ngay, sau đó đổi thành bộ chọn số lượng.
function CardCartButton({ product }) {
  const { getQuantity, getProductQuantity, add, increment, decrement, setQuantity } = useCart()
  const { slug, title } = product
  const [picking, setPicking] = useState(false)

  if (hasVariants(product)) {
    const qty = getProductQuantity(slug)
    const variant = isFullySoldOut(product) ? null : product.variants.find((v) => !v.soldOut)
    const choose = product.variants.length > 1
    const inCart = qty > 0 ? `, đã có ${qty} trong giỏ` : ''
    return (
      <>
        <button
          type="button"
          className={`card-cart ${qty > 0 ? 'on' : ''}`}
          aria-label={
            !variant
              ? `${title} đã hết hàng`
              : choose
                ? `Chọn phân loại ${title}${inCart}`
                : `Thêm ${title} (${variant.label}) vào giỏ${inCart}`
          }
          title={!variant ? 'Hết hàng' : choose ? 'Chọn phân loại' : `Thêm vào giỏ: ${variant.label}`}
          disabled={!variant}
          onClick={() => (choose ? setPicking(true) : add(slug, 1, variant.id))}
        >
          {qty > 0 ? <span className="card-cart-count">{qty}</span> : <Icon name="cart" size={20} />}
        </button>
        {picking && <VariantDialog product={product} onClose={() => setPicking(false)} />}
      </>
    )
  }

  const qty = getQuantity(slug)
  const soldOut = isFullySoldOut(product)
  const stock = stockOf(product)
  const atMax = soldOut || (stock !== null && qty >= stock)
  if (qty > 0) {
    return (
      <QtyStepper
        variant="card"
        value={qty}
        label={`Số lượng ${title}`}
        onMinus={() => decrement(slug)}
        onPlus={() => increment(slug)}
        onSet={(n) => setQuantity(slug, n)}
        minus={{
          label: qty === 1 ? `Xóa ${title} khỏi giỏ` : `Giảm số lượng ${title}`,
          title: qty === 1 ? 'Xóa khỏi giỏ' : 'Giảm số lượng',
        }}
        plus={{
          label: `Tăng số lượng ${title}`,
          title: soldOut ? 'Hết hàng' : atMax ? `Tiệm chỉ còn ${stock}` : 'Tăng số lượng',
          disabled: atMax,
        }}
      />
    )
  }
  return (
    <button
      type="button"
      className="card-cart"
      aria-label={soldOut ? `${title} đã hết hàng` : `Thêm ${title} vào giỏ`}
      title={soldOut ? 'Hết hàng' : 'Thêm vào giỏ'}
      disabled={soldOut}
      onClick={() => add(slug, 1)}
    >
      <Icon name="cart" size={20} />
    </button>
  )
}

// hideFeatured: bỏ nhãn "Nổi bật" khi cả danh sách đều là món nổi bật (tab Nổi bật ở trang chủ).
export default function ProductCard({ product, hideFeatured = false }) {
  const priceLabel = priceRangeLabel(product)
  const soldOut = isFullySoldOut(product)
  const stock = totalStock(product)
  return (
    <article className={`card ${soldOut ? 'sold-out' : ''}`}>
      <a className="card-open" href={productHref(product.slug)} aria-label={`Xem chi tiết ${product.title}`}>
        <div className="card-media">
          <ProductImage src={product.cover} thumb loading="lazy" />
          {soldOut ? <SoldOutBadge /> : product.featured && !hideFeatured && <FeaturedBadge />}
        </div>
        <div className="card-body">
          {product.category && <span className="card-cat">{product.category}</span>}
          <h3>{product.title}</h3>
          {priceLabel && <div className="card-price">{priceLabel}</div>}
          {soldOut ? (
            <span className="card-stock out">Hết hàng</span>
          ) : (
            stock !== null && <span className={`card-stock ${stock <= 5 ? 'low' : ''}`}>{stock <= 5 ? 'Sắp hết hàng' : 'Còn hàng'}</span>
          )}
          {product.summary && <p>{product.summary}</p>}
        </div>
      </a>
      <CardCartButton product={product} />
    </article>
  )
}
