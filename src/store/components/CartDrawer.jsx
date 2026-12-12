import { accountsEnabled, useAuth } from '../../shared/auth.js'
import { newestFirst } from '../../shared/catalog.js'
import { products } from '../../shared/content.js'
import { formatPrice, hasVariants, isFullySoldOut, priceRangeLabel } from '../../shared/price.js'
import useModalDialog from '../../shared/useModalDialog.js'
import { useCartLines } from '../cartLines.js'
import { productHref } from '../routes.js'
import useUndo from '../useUndo.jsx'
import Icon from './Icon.jsx'
import ProductImage from './ProductImage.jsx'
import QtyStepper from './QtyStepper.jsx'

const STEPS = ['Giỏ hàng', 'Thông tin', 'Thanh toán']

function Line({ item, cart, withUndo }) {
  const { slug, variantId, variant, quantity, soldOut, stock, title } = item
  const name = variant ? `${title} (${variant.label})` : title
  const atMax = soldOut || (stock !== null && quantity >= stock)
  const href = productHref(slug, variantId)
  return (
    <li className="cd-item">
      <a className="cd-thumb" href={href} aria-label={`Xem chi tiết ${title}`}>
        <ProductImage src={item.cover} thumb />
      </a>
      <div className="cd-info">
        <a className="cd-name" href={href}>
          {title}
        </a>
        {variant && <span className="cd-variant">{variant.label}</span>}
        {soldOut && <span className="cart-sold-out">Hết hàng</span>}
        <div className="cd-row">
          <span className="cd-price">{formatPrice(item.unitPrice) || 'Liên hệ'}</span>
          <QtyStepper
            value={quantity}
            label={`Số lượng ${name}`}
            onMinus={() =>
              quantity === 1
                ? withUndo(`Đã xóa “${title}”`, () => cart.remove(slug, variantId))
                : cart.decrement(slug, variantId)
            }
            onPlus={() => cart.increment(slug, variantId)}
            onSet={(n) => cart.setQuantity(slug, n, variantId)}
            minus={{ label: quantity === 1 ? `Xóa ${name} khỏi giỏ` : `Giảm số lượng ${name}` }}
            plus={{
              label: `Tăng số lượng ${name}`,
              title: atMax && !soldOut ? `Tiệm chỉ còn ${stock}` : undefined,
              disabled: atMax,
            }}
          />
        </div>
      </div>
    </li>
  )
}

// Gợi ý 1 món chưa có trong giỏ, còn hàng (ưu tiên món nổi bật, rồi món mới).
function suggestion(items) {
  const inCart = new Set(items.map((i) => i.slug))
  return products
    .filter((p) => !inCart.has(p.slug) && !isFullySoldOut(p) && priceRangeLabel(p))
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || newestFirst(a, b))[0]
}

function Suggestion({ product, onAdd }) {
  const href = productHref(product.slug)
  return (
    <div className="cd-extra">
      <a className="cd-thumb" href={href} aria-label={`Xem chi tiết ${product.title}`}>
        <ProductImage src={product.cover} thumb />
      </a>
      <div>
        <span className="v2-en">GỢI Ý MUA KÈM</span>
        <a className="cd-name" href={href}>
          {product.title} · {priceRangeLabel(product)}
        </a>
      </div>
      <button
        type="button"
        className="cd-add"
        aria-label={`Thêm ${product.title} vào giỏ`}
        onClick={() => onAdd(product.slug, 1, hasVariants(product) ? product.variants.find((v) => !v.soldOut)?.id : '')}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  )
}

// Giỏ hàng mở nhanh: máy tính trượt từ bên phải, điện thoại trượt từ dưới lên.
export default function CartDrawer({ onClose }) {
  const dialogRef = useModalDialog()
  const close = () => dialogRef.current?.close()
  const cart = useCartLines()
  const { status } = useAuth()
  const [withUndo, undoToast] = useUndo()
  const { items, count, totalPrice, shipping } = cart
  const extra = items.length ? suggestion(items) : null

  return (
    <dialog
      ref={dialogRef}
      className="cart-drawer"
      aria-labelledby="cart-drawer-title"
      onClose={onClose}
      // Bấm ra vùng nền tối (chính là thẻ <dialog>) thì đóng.
      onClick={(e) => e.target === dialogRef.current && close()}
    >
      <div className="cd-panel">
        <div className="cd-head">
          <div>
            <span className="v2-en" aria-hidden="true">
              MY CART
            </span>
            <h2 id="cart-drawer-title">Giỏ hàng{count > 0 && ` (${count} món)`}</h2>
          </div>
          <button type="button" className="cd-close" aria-label="Đóng giỏ hàng" onClick={close}>
            <Icon name="close" size={18} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty">
            <h2>Giỏ hàng đang trống</h2>
            <p>Bấm “Thêm vào giỏ” ở sản phẩm bạn thích.</p>
            <a href="#/products" className="btn" onClick={close}>
              Xem sản phẩm <Icon name="arrow" size={18} />
            </a>
          </div>
        ) : (
          <>
            <ol className="cd-steps" aria-label="Các bước đặt hàng">
              {STEPS.map((label, i) => (
                <li key={label} aria-current={i === 0 ? 'step' : undefined}>
                  <span>{i + 1}</span> {label}
                </li>
              ))}
            </ol>
            <div className="cd-scroll">
              <ul className="cd-items">
                {items.map((item) => (
                  <Line key={`${item.slug}::${item.variantId}`} item={item} cart={cart} withUndo={withUndo} />
                ))}
              </ul>
              {extra && <Suggestion product={extra} onAdd={cart.add} />}
            </div>
            <div className="cd-summary">
              <dl>
                <div>
                  <dt>Tạm tính ({count} món)</dt>
                  <dd>{totalPrice > 0 ? formatPrice(totalPrice) : 'Liên hệ'}</dd>
                </div>
                <div>
                  <dt>Phí ship</dt>
                  <dd>{formatPrice(shipping)}</dd>
                </div>
                <div className="cd-grand">
                  <dt>Tổng cộng</dt>
                  <dd>{formatPrice(totalPrice + shipping)}</dd>
                </div>
              </dl>
              <a href="#/cart?step=info" className="btn">
                Đặt hàng <Icon name="arrow" size={18} />
              </a>
              <a href="#/cart" className="btn btn-outline cd-full">
                Xem giỏ hàng đầy đủ
              </a>
              {accountsEnabled && status === 'guest' && (
                <p className="cd-note">
                  Không cần tài khoản · <a href="#/login?next=cart">Đăng nhập để điền sẵn địa chỉ</a>
                </p>
              )}
            </div>
          </>
        )}
        {undoToast}
      </div>
    </dialog>
  )
}
