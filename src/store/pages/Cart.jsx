import { useEffect, useState } from 'react'
import { ordersEnabled } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { loadStock } from '../../shared/stock.js'
import { useCartLines } from '../cartLines.js'
import Icon from '../components/Icon.jsx'
import OrderForm, { OrderPlaced } from '../components/OrderForm.jsx'
import ProductImage from '../components/ProductImage.jsx'
import QtyStepper from '../components/QtyStepper.jsx'
import SendOrder from '../components/SendOrder.jsx'
import { productHref } from '../routes.js'
import useUndo from '../useUndo.jsx'

function CartItem({ item, index, onMinus, onPlus, onSet, onRemove }) {
  const { variant, quantity, unitPrice, soldOut, stock } = item
  const atMax = soldOut || (stock !== null && quantity >= stock)
  const priceLabel = variant ? formatPrice(unitPrice) : formatPrice(item.price)
  const name = variant ? `${item.title} (${variant.label})` : item.title

  return (
    <li className="cart-item">
      <span className="cart-index" aria-hidden="true">
        {index + 1}
      </span>
      <a className="cart-thumb" href={productHref(item.slug, item.variantId)} aria-label={`Xem chi tiết ${item.title}`}>
        <ProductImage src={item.cover} thumb />
      </a>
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

export default function Cart() {
  const { items, count, totalPrice, shipping, increment, decrement, setQuantity, remove, clear } = useCartLines()
  const [placed, setPlaced] = useState(null) // đơn vừa đặt thành công
  const [withUndo, undoToast] = useUndo()

  // Bấm "Đặt hàng" ở giỏ mở nhanh / "Mua ngay": tới thẳng phần điền thông tin.
  useEffect(() => {
    if (!/[?&]step=info\b/.test(window.location.hash)) return undefined
    const timer = setTimeout(() => document.querySelector('.order-form')?.scrollIntoView({ behavior: 'instant' }), 60)
    return () => clearTimeout(timer)
  }, [])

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
      {!placed && undoToast}
    </section>
  )
}
