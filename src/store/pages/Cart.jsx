import { useCallback, useEffect, useRef, useState } from 'react'
import { products } from '../../shared/content.js'
import { accountsEnabled, useAuth } from '../../shared/auth.js'
import { ordersEnabled } from '../../shared/orders.js'
import { cartShipping, findVariant, formatPrice, isSoldOut, stockOf, unitPriceOf } from '../../shared/price.js'
import { loadStock } from '../../shared/stock.js'
import { cartSnapshot, restoreCart, useCart } from '../cart.js'
import Icon from '../components/Icon.jsx'
import OrderForm, { OrderPlaced } from '../components/OrderForm.jsx'
import ProductImage from '../components/ProductImage.jsx'
import QtyStepper from '../components/QtyStepper.jsx'
import SendOrder from '../components/SendOrder.jsx'

function CartItem({ item, index, onOpen, onMinus, onPlus, onSet, onRemove }) {
  const { variant, quantity, unitPrice, soldOut, stock } = item
  const atMax = soldOut || (stock !== null && quantity >= stock)
  const priceLabel = variant ? formatPrice(unitPrice) : formatPrice(item.price)
  const name = variant ? `${item.title} (${variant.label})` : item.title

  return (
    <li className="cart-item">
      <span className="cart-index" aria-hidden="true">
        {index + 1}
      </span>
      <button
        type="button"
        className="cart-thumb"
        onClick={() => onOpen(item)}
        aria-label={`Xem chi tiết ${item.title}`}
      >
        <ProductImage src={item.cover} thumb />
      </button>
      <div className="cart-info">
        {item.category && <span className="card-cat">{item.category}</span>}
        <h2>{item.title}</h2>
        {variant && (
          <span className="cart-variant">
            Phân loại: <strong>{variant.label}</strong>
          </span>
        )}
        {soldOut && <span className="cart-sold-out">Hết hàng</span>}
        {!soldOut && atMax && <span className="cart-stock-note">Chỉ còn {stock}</span>}
        {priceLabel && (
          <div className="cart-item-price">
            <span>{priceLabel}</span>
            {unitPrice > 0 && quantity > 1 && (
              <span className="cart-item-subtotal">
                {' '}
                × {quantity} = <strong>{formatPrice(unitPrice * quantity)}</strong>
              </span>
            )}
          </div>
        )}
        {item.summary && <p>{item.summary}</p>}
      </div>

      <div className="cart-actions">
        <QtyStepper
          value={quantity}
          label={`Số lượng ${name}`}
          onMinus={onMinus}
          onPlus={onPlus}
          onSet={onSet}
          minus={{
            label: quantity === 1 ? `Xóa ${name} khỏi giỏ` : `Giảm số lượng ${name}`,
            title: quantity === 1 ? 'Xóa khỏi giỏ' : 'Giảm số lượng',
          }}
          plus={{
            label: `Tăng số lượng ${name}`,
            title: soldOut ? 'Hết hàng' : atMax ? `Tiệm chỉ còn ${stock}` : 'Tăng số lượng',
            disabled: atMax,
          }}
        />
        <button
          type="button"
          className="cart-remove"
          onClick={onRemove}
          aria-label={`Xóa ${name} khỏi giỏ`}
        >
          <Icon name="trash" size={18} />
          <span>Xóa</span>
        </button>
      </div>
    </li>
  )
}

// Thanh báo "Đã xóa … · Hoàn tác" ở cuối màn hình, tự ẩn sau vài giây.
function UndoToast({ undo, onUndo, onClose }) {
  const timer = useRef(null)
  useEffect(() => {
    if (!undo) return
    clearTimeout(timer.current)
    timer.current = setTimeout(onClose, 6000)
    return () => clearTimeout(timer.current)
  }, [undo, onClose])
  if (!undo) return null
  return (
    <div className="undo-toast" role="status">
      <Icon name="check" size={18} />
      <span>{undo.text}</span>
      <button type="button" onClick={onUndo}>
        Hoàn tác
      </button>
    </div>
  )
}

export default function Cart({ onOpen }) {
  const { items: cartItems, count, increment, decrement, setQuantity, remove, clear } = useCart()
  const { status } = useAuth()
  const [placed, setPlaced] = useState(null) // đơn vừa đặt thành công
  const [undo, setUndo] = useState(null) // { text, snapshot }: lần xóa gần nhất, để khách bấm Hoàn tác
  const closeUndo = useCallback(() => setUndo(null), [])
  // Xóa nhưng giữ lại ảnh chụp giỏ trước đó để có thể hoàn tác.
  const withUndo = (text, action) => {
    const snapshot = cartSnapshot()
    action()
    setUndo({ text, snapshot })
  }
  // Ghép từng dòng giỏ với thông tin sản phẩm hiện tại.
  const items = cartItems
    .map(({ slug, variantId, quantity }) => {
      const product = products.find((p) => p.slug === slug)
      if (!product) return null
      const variant = findVariant(product, variantId)
      return {
        ...product,
        quantity,
        variantId,
        variant,
        unitPrice: unitPriceOf(product, variantId),
        soldOut: isSoldOut(product, variantId),
        stock: stockOf(product, variantId),
      }
    })
    .filter(Boolean)
  const totalPrice = items.reduce((sum, p) => sum + p.unitPrice * p.quantity, 0)
  const shipping = cartShipping(items) // tính theo cân nặng, khách chỉ thấy số tiền

  return (
    <section className="wrap cart-page">
      <div className="page-heading" data-en="MY CART">
        <h1>Giỏ hàng</h1>
        <p className="page-intro">
          {ordersEnabled
            ? 'Chỉnh số lượng, điền địa chỉ nhận hàng rồi bấm Đặt hàng.'
            : 'Chỉnh số lượng rồi bấm “Sao chép đơn hàng” để gửi cho tiệm.'}
        </p>
      </div>

      {placed ? (
        <OrderPlaced code={placed.code} total={placed.total} shipping={placed.shipping} payment={placed.payment} />
      ) : accountsEnabled && status !== 'user' ? (
        <div className="empty">
          <h2>{status === 'loading' ? 'Đang tải giỏ hàng…' : 'Đăng nhập để xem giỏ hàng'}</h2>
          {status !== 'loading' && (
            <>
              <p>Mỗi tài khoản có giỏ hàng riêng.</p>
              <div className="empty-actions">
                <a href="#/login" className="btn">
                  Đăng nhập
                </a>
                <a href="#/register" className="btn btn-outline">
                  Đăng ký
                </a>
              </div>
            </>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="empty">
          <h2>Giỏ hàng đang trống</h2>
          <p>Bấm “Thêm vào giỏ” ở sản phẩm bạn thích.</p>
          <a href="#/products" className="btn">
            Xem sản phẩm <Icon name="arrow" size={18} />
          </a>
        </div>
      ) : (
        <>
          <div className="results-heading">
            <p className="count" role="status">
              {items.length} mặt hàng · Tổng cộng {count} món
            </p>
            <button
              type="button"
              className="reset-filters"
              onClick={() => withUndo(`Đã xóa ${items.length} mặt hàng`, clear)}
            >
              <Icon name="trash" size={16} />
              Xóa tất cả
            </button>
          </div>
          <ol className="cart-list">
            {items.map((p, i) => (
              <CartItem
                key={`${p.slug}::${p.variantId}`}
                item={p}
                index={i}
                onOpen={onOpen}
                onMinus={() =>
                  p.quantity === 1
                    ? withUndo(`Đã xóa “${p.title}”`, () => decrement(p.slug, p.variantId))
                    : decrement(p.slug, p.variantId)
                }
                onPlus={() => increment(p.slug, p.variantId)}
                onSet={(qty) => setQuantity(p.slug, qty, p.variantId)}
                onRemove={() => withUndo(`Đã xóa “${p.title}”`, () => remove(p.slug, p.variantId))}
              />
            ))}
          </ol>

          <div className="cart-footer">
            <a href="#/products" className="text-link cart-more">
              <Icon name="plus" size={16} /> Thêm sản phẩm khác
            </a>
            <dl className="cart-total" role="status">
              <div>
                <dt>Tạm tính ({count} món)</dt>
                <dd>{totalPrice > 0 ? formatPrice(totalPrice) : 'Liên hệ'}</dd>
              </div>
              <div>
                <dt>Phí ship</dt>
                <dd>{formatPrice(shipping)}</dd>
              </div>
              <div className="cart-grand">
                <dt>Tổng cộng</dt>
                <dd>{formatPrice(totalPrice + shipping)}</dd>
              </div>
            </dl>
          </div>
          {ordersEnabled && (
            <OrderForm
              items={items}
              totalPrice={totalPrice}
              shipping={shipping}
              onPlaced={(order) => {
                clear()
                loadStock({ force: true })
                setPlaced(order)
                window.scrollTo({ top: 0, behavior: 'instant' })
              }}
            />
          )}
          <SendOrder items={items} count={count} totalPrice={totalPrice} shipping={shipping} alternative={ordersEnabled} />
        </>
      )}
      <UndoToast
        undo={placed ? null : undo}
        onClose={closeUndo}
        onUndo={() => {
          restoreCart(undo.snapshot)
          setUndo(null)
        }}
      />
    </section>
  )
}
