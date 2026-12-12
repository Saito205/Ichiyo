import { useEffect, useRef, useState } from 'react'
import { newestFirst } from '../../shared/catalog.js'
import { copyText } from '../../shared/clipboard.js'
import { findProduct, products, site } from '../../shared/content.js'
import {
  findVariant,
  formatPrice,
  hasVariants,
  isFullySoldOut,
  isSoldOut,
  priceRangeLabel,
  stockOf,
  unitPriceOf,
} from '../../shared/price.js'
import { paragraphs } from '../../shared/text.js'
import { safeUrl } from '../../shared/url.js'
import { useCart } from '../cart.js'
import { SectionHead } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import Lightbox from '../components/Lightbox.jsx'
import ProductCard from '../components/ProductCard.jsx'
import ProductImage from '../components/ProductImage.jsx'
import QtyStepper, { MAX_QTY } from '../components/QtyStepper.jsx'
import { productSlugFromHash, productVariantFromHash } from '../routes.js'

// Ảnh sản phẩm: dải ảnh vuốt ngang. Máy tính có ảnh nhỏ bên trái, điện thoại có chấm tròn bên dưới.
function Gallery({ product }) {
  const [active, setActive] = useState(0)
  const [viewing, setViewing] = useState(false)
  const strip = useRef(null)
  const images = [product.cover, ...(product.gallery ?? [])].filter(Boolean)
  if (!images.length) {
    return (
      <div className="pd-gallery">
        <div className="pd-stage">
          <ProductImage src="" />
        </div>
      </div>
    )
  }
  const goTo = (i) => {
    const el = strip.current
    el?.scrollTo({ left: i * el.clientWidth, behavior: 'instant' })
    setActive(i)
  }
  const onScroll = (e) => {
    const { scrollLeft, clientWidth } = e.currentTarget
    if (clientWidth) setActive(Math.min(images.length - 1, Math.round(scrollLeft / clientWidth)))
  }
  return (
    <div className="pd-gallery">
      {images.length > 1 && (
        <div className="pd-thumbs">
          {images.map((img, i) => (
            <button
              key={img + i}
              type="button"
              className={`thumb ${i === active ? 'on' : ''}`}
              aria-label={`Ảnh ${i + 1}`}
              aria-current={i === active}
              onClick={() => goTo(i)}
            >
              <ProductImage src={img} thumb />
            </button>
          ))}
        </div>
      )}
      <div className="pd-stage">
        <div className="pd-strip" ref={strip} onScroll={onScroll}>
          {images.map((img, i) => (
            <button
              key={img + i}
              type="button"
              className="pd-slide"
              aria-label={`Xem ảnh ${i + 1} cỡ lớn`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setViewing(true)}
            >
              <ProductImage
                src={img}
                alt={i === 0 ? product.title : ''}
                loading={i === 0 ? 'eager' : 'lazy'}
                sizes="(max-width: 900px) 100vw, 600px"
              />
            </button>
          ))}
        </div>
        <span className="stage-zoom" aria-hidden="true">
          <Icon name="zoom" size={18} />
        </span>
      </div>
      {images.length > 1 && (
        <div className="pd-dots" aria-hidden="true">
          {images.map((img, i) => (
            <span key={img + i} className={i === active ? 'on' : ''} />
          ))}
        </div>
      )}
      {viewing && <Lightbox images={images} start={active} title={product.title} onClose={() => setViewing(false)} />}
    </div>
  )
}

function VariantPicker({ product, value, onChange, getQuantity }) {
  return (
    <div className="pd-variants">
      <span className="pd-label" id="pd-variant-label">
        Phân loại
      </span>
      <div className="variant-picker" role="radiogroup" aria-labelledby="pd-variant-label">
        {product.variants.map((v) => {
          const inCart = getQuantity(product.slug, v.id)
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={v.id === value}
              className={`variant-chip ${v.id === value ? 'on' : ''} ${v.soldOut ? 'sold-out' : ''}`}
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

// Nút chép link riêng của sản phẩm để gửi cho bạn bè / khách.
function CopyLinkButton({ slug }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = () => {
    // Link trang chia sẻ (public/p/<mã>.html): dán lên Facebook / Zalo hiện đúng ảnh, tên, giá sản phẩm.
    const url = new URL(`p/${encodeURIComponent(slug)}.html`, window.location.origin + window.location.pathname).href
    copyText(url).then((ok) => {
      if (!ok) return
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2500)
    })
  }
  return (
    <button type="button" className="text-link share-link" onClick={copy}>
      <Icon name={copied ? 'check' : 'link'} size={18} /> {copied ? 'Đã chép link' : 'Sao chép link'}
    </button>
  )
}

// Nhắn tiệm về món này: Zalo / Facebook nếu tiệm đã điền link, không thì mở email có sẵn tên sản phẩm.
function askHref(title) {
  const c = site.contact ?? {}
  return (
    safeUrl(c.zalo) ||
    safeUrl(c.facebook) ||
    (c.email?.trim() ? `mailto:${c.email.trim()}?subject=${encodeURIComponent(`Hỏi về ${title}`)}` : '')
  )
}

// Phân loại mặc định: loại khách đã chọn trong giỏ (mở từ giỏ hàng), nếu không thì loại còn hàng đầu tiên.
function initialVariant(product) {
  const wanted = productVariantFromHash(window.location.hash)
  if (wanted && findVariant(product, wanted)) return wanted
  const variants = product.variants || []
  return (variants.find((v) => !v.soldOut) || variants[0])?.id || ''
}

// Món cùng danh mục trước, rồi tới món mới; bỏ món hết hàng.
function relatedTo(product) {
  const sameShelf = (p) => Number(p.categoryId === product.categoryId)
  return products
    .filter((p) => p.slug !== product.slug && !isFullySoldOut(p))
    .sort((a, b) => sameShelf(b) - sameShelf(a) || newestFirst(a, b))
    .slice(0, 5)
}

function Detail({ product }) {
  const { getQuantity, add } = useCart()
  const [pickQty, setPickQty] = useState(1)
  const [variantId, setVariantId] = useState(() => initialVariant(product))
  const [added, setAdded] = useState('')
  const withVariants = hasVariants(product)
  const variant = withVariants ? findVariant(product, variantId) : null
  const cartQty = getQuantity(product.slug, variantId)
  const soldOut = isSoldOut(product, variantId)
  const stock = stockOf(product, variantId) // null = không theo dõi
  const left = stock === null ? MAX_QTY : Math.max(0, stock - cartQty) // còn thêm được bao nhiêu
  const qty = Math.min(pickQty, Math.max(1, left))
  const unitPrice = unitPriceOf(product, variantId)
  const priceLabel = (withVariants && formatPrice(unitPrice)) || priceRangeLabel(product)
  const blocked = soldOut || left === 0
  const link = safeUrl(product.link)
  const ask = askHref(product.title)
  const description = paragraphs(product.description)
  const related = relatedTo(product)

  useEffect(() => {
    if (!added) return undefined
    const timer = setTimeout(() => setAdded(''), 3000)
    return () => clearTimeout(timer)
  }, [added])

  const addNow = () => {
    add(product.slug, qty, variantId)
    setAdded(`Đã thêm ${qty} món vào giỏ`)
    setPickQty(1)
  }
  // Mua ngay: bỏ vào giỏ rồi tới thẳng phần điền thông tin (đã hết số còn lại thì chỉ mở giỏ).
  const buyNow = () => {
    if (!blocked) add(product.slug, qty, variantId)
    window.location.hash = '#/cart?step=info'
  }
  const addLabel = soldOut ? 'Hết hàng' : left === 0 ? 'Đã lấy hết số còn lại' : 'Thêm vào giỏ'
  const stepper = (
    <QtyStepper
      value={qty}
      label="Chọn số lượng muốn thêm"
      onMinus={() => setPickQty(Math.max(1, qty - 1))}
      onPlus={() => setPickQty(Math.min(left, qty + 1))}
      onSet={(n) => setPickQty(Math.min(Math.max(1, left), n))}
      minus={{ label: 'Giảm số lượng', disabled: qty <= 1 }}
      plus={{ label: 'Tăng số lượng', disabled: blocked || qty >= left }}
    />
  )

  return (
    <section className="wrap pd-page">
      <nav className="pd-crumbs" aria-label="Đường dẫn">
        <a href="#/">Trang chủ</a>
        {product.category && (
          <>
            <span aria-hidden="true">›</span>
            <a href={product.categoryId ? `#/products?cat=${encodeURIComponent(product.categoryId)}` : '#/products'}>
              {product.category}
            </a>
          </>
        )}
        <span aria-hidden="true">›</span>
        <span aria-current="page">{product.title}</span>
      </nav>

      <div className="pd-main">
        <Gallery product={product} />
        <div className="pd-info">
          <div className="pd-tags">
            {product.category && <span className="pd-tag">{product.category}</span>}
            {soldOut ? (
              <span className="pd-tag out">Hết hàng</span>
            ) : (
              stock !== null && (
                <span className={`pd-tag ${stock <= 5 ? 'low' : 'ok'}`}>
                  <Icon name="check" size={14} /> Còn {stock}
                  {stock <= 5 && ', sắp hết'}
                </span>
              )
            )}
          </div>
          <h1>{product.title}</h1>
          {priceLabel && (
            <p className="pd-price">
              <strong>{priceLabel}</strong>
              {variant && <span className="pd-tag pink">{variant.label}</span>}
            </p>
          )}
          {product.summary && <p className="pd-summary">{product.summary}</p>}
          {withVariants && (
            <VariantPicker
              product={product}
              value={variantId}
              getQuantity={getQuantity}
              onChange={(id) => {
                setVariantId(id)
                setPickQty(1)
              }}
            />
          )}
          {soldOut && (
            <p className="sold-out-note" role="status">
              {withVariants && !product.soldOut ? 'Phân loại này đã hết hàng.' : 'Sản phẩm này đã hết hàng.'} Nhắn tiệm
              để hỏi ngày có hàng lại.
            </p>
          )}
          <div className="pd-buy">
            {stepper}
            <button type="button" className="btn pd-add" disabled={blocked} onClick={addNow}>
              <Icon name="cart" size={18} /> {addLabel}
            </button>
            {!soldOut && (
              <button type="button" className="btn btn-outline" onClick={buyNow}>
                Mua ngay
              </button>
            )}
          </div>
          <p className="pd-status" role="status">
            {added || (cartQty > 0 ? `Trong giỏ đang có ${cartQty} món này` : '')}
          </p>
          <div className="pd-links">
            <CopyLinkButton slug={product.slug} />
            {ask && (
              <a href={ask} target="_blank" rel="noreferrer" className="text-link">
                <Icon name="chat" size={18} /> Hỏi tiệm về món này
              </a>
            )}
            {link && (
              <a href={link} target="_blank" rel="noreferrer" className="text-link">
                <Icon name="external" size={18} /> Xem thêm
              </a>
            )}
          </div>
        </div>
      </div>

      {description.length > 0 && (
        <details className="pd-desc" open>
          <summary>
            <h2>Mô tả sản phẩm</h2>
          </summary>
          <div>
            {description.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
          </div>
        </details>
      )}

      {related.length > 0 && (
        <section className="pd-related" aria-labelledby="pd-related-title">
          <SectionHead flower id="pd-related-title" title="Có thể bạn cũng thích" en="YOU MAY ALSO LIKE" />
          <div className="home-grid">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Điện thoại: thanh mua hàng dính đáy màn hình (thay cho thanh điều hướng) */}
      <div className="pd-bar">
        {stepper}
        <button type="button" className="btn" disabled={blocked} onClick={addNow}>
          {addLabel}
          {!blocked && unitPrice > 0 && ` · ${formatPrice(unitPrice * qty)}`}
        </button>
      </div>
    </section>
  )
}

export default function ProductDetail() {
  // Trang dựng lại mỗi khi đổi sản phẩm (key trong StoreApp) nên chỉ cần đọc đường dẫn 1 lần.
  const [slug] = useState(() => productSlugFromHash(window.location.hash))
  const product = findProduct(slug)
  if (product) return <Detail product={product} />
  return (
    <section className="wrap pd-page">
      <p className="missing-product" role="alert">
        Sản phẩm trong link này không còn trên web (có thể tiệm đã gỡ hoặc đổi tên).
        <a href="#/products" className="text-link">
          Xem các sản phẩm khác
        </a>
      </p>
    </section>
  )
}
