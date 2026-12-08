import { hasVariants, isFullySoldOut, priceRangeLabel, stockOf, totalStock } from '../../shared/price.js'
import { useCart } from '../cart.js'
import Icon from './Icon.jsx'
import ProductImage, { FeaturedBadge, SoldOutBadge } from './ProductImage.jsx'
import QtyStepper from './QtyStepper.jsx'

// Nút giỏ hàng ở góc thẻ: bấm là thêm thẳng vào giỏ (không mở cửa sổ chi tiết).
// - Sản phẩm có phân loại: thêm 1 phân loại đầu tiên còn hàng; muốn loại khác thì mở chi tiết để chọn.
// - Không phân loại: thêm ngay, sau đó đổi thành bộ chọn số lượng.
function CardCartButton({ product }) {
  const { getQuantity, getProductQuantity, add, increment, decrement, setQuantity } = useCart()
  const { slug, title } = product

  if (hasVariants(product)) {
    const qty = getProductQuantity(slug)
    const variant = product.variants.find((v) => !v.soldOut)
    return (
      <button
        type="button"
        className={`card-cart ${qty > 0 ? 'on' : ''}`}
        aria-label={
          variant
            ? `Thêm ${title} (${variant.label}) vào giỏ${qty > 0 ? `, đã có ${qty} trong giỏ` : ''}`
            : `${title} đã hết hàng`
        }
        title={variant ? `Thêm vào giỏ: ${variant.label}` : 'Hết hàng'}
        disabled={!variant}
        onClick={() => add(slug, 1, variant.id)}
      >
        {qty > 0 ? <span className="card-cart-count">{qty}</span> : <Icon name="cart" size={20} />}
      </button>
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

export default function ProductCard({ product, onOpen }) {
  const priceLabel = priceRangeLabel(product)
  const soldOut = isFullySoldOut(product)
  const stock = totalStock(product)
  return (
    <article className={`card ${soldOut ? 'sold-out' : ''}`}>
      <button
        type="button"
        className="card-open"
        onClick={onOpen}
        aria-label={`Xem chi tiết ${product.title}`}
      >
        <div className="card-media">
          <ProductImage src={product.cover} thumb loading="lazy" />
          {soldOut ? <SoldOutBadge /> : product.featured && <FeaturedBadge />}
        </div>
        <div className="card-body">
          {product.category && <span className="card-cat">{product.category}</span>}
          <h3>{product.title}</h3>
          {priceLabel && <div className="card-price">{priceLabel}</div>}
          {soldOut ? (
            <span className="card-stock out">Hết hàng</span>
          ) : (
            stock !== null && <span className={`card-stock ${stock <= 5 ? 'low' : ''}`}>Còn {stock} sản phẩm</span>
          )}
          {product.summary && <p>{product.summary}</p>}
        </div>
      </button>
      <CardCartButton product={product} />
    </article>
  )
}
