import { useRef, useState } from 'react'
import { categoryFor, homeProducts, newestFirst } from '../../shared/catalog.js'
import { categories, findProduct, products, site } from '../../shared/content.js'
import { hasVariants, isFullySoldOut, priceRangeLabel } from '../../shared/price.js'
import { useCart } from '../cart.js'
import { Flower, SectionHead, Sparkle } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import ProductCard from '../components/ProductCard.jsx'
import ProductImage from '../components/ProductImage.jsx'
import VariantDialog from '../components/VariantDialog.jsx'
import { productHref } from '../routes.js'

const HOME_COUNT = 5

// Danh mục có hàng: ảnh bìa lấy từ món nổi bật (nếu có) hoặc món mới nhất của danh mục.
const shelves = categories
  .map((c) => {
    const list = products.filter((p) => categoryFor(p, categories)?.id === c.id && p.cover).sort(newestFirst)
    const cover = (list.find((p) => p.featured) || list[0])?.cover
    return { ...c, count: list.length, cover }
  })
  .filter((c) => c.count > 0)

const newest = () => products.filter((p) => !isFullySoldOut(p)).sort(newestFirst)

// Món giới thiệu: chọn trong content/site.json (spotlight: { slug, title }).
// Món đó hết hàng hoặc bị gỡ thì tự lấy món mới nhất còn hàng.
function spotlightProduct() {
  const chosen = findProduct(site.spotlight?.slug || '')
  return chosen?.cover && !isFullySoldOut(chosen) ? chosen : newest().find((p) => p.cover)
}

// Nhóm Nổi bật bỏ món đang ở khung giới thiệu bên dưới, để một món không hiện 2 lần liền nhau.
const TABS = [
  ['featured', 'Nổi bật', () => homeProducts(products.filter((p) => p !== spotlightProduct()))],
  ['newest', 'Mới về', newest],
]

// Sản phẩm: chỉ 2 nhóm Nổi bật / Mới về.
function Picks({ num }) {
  const [tab, setTab] = useState('featured')
  const list = TABS.find(([key]) => key === tab)[2]().slice(0, HOME_COUNT)
  return (
    <section className="home-block" aria-labelledby="home-picks-title">
      <SectionHead num={num} id="home-picks-title" title="Được yêu thích" en="LOVED BY YOU">
        <div className="home-tabs" role="group" aria-label="Chọn nhóm sản phẩm">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
              {key === 'featured' && <Flower size={15} color="currentColor" center="var(--sun)" />}
              {label}
            </button>
          ))}
        </div>
      </SectionHead>
      <div className="home-grid">
        {list.map((p) => (
          <ProductCard key={p.slug} product={p} hideFeatured={tab === 'featured'} />
        ))}
      </div>
      <p className="home-more">
        <a href="#/products" className="btn btn-outline">
          Xem tất cả {products.length} sản phẩm <Icon name="arrow" size={18} />
        </a>
      </p>
    </section>
  )
}

function Spotlight() {
  const { add } = useCart()
  const [picking, setPicking] = useState(false)
  const product = spotlightProduct()
  if (!product) return null
  const title = (product.slug === site.spotlight?.slug && site.spotlight?.title) || product.title
  const price = priceRangeLabel(product)
  const photos = [product.cover, ...(product.gallery ?? [])].filter(Boolean).slice(0, 2)
  const choose = product.variants.length > 1 // nhiều phân loại: hỏi khách muốn loại nào
  const variantId = hasVariants(product) ? product.variants.find((v) => !v.soldOut)?.id : ''
  return (
    <section className="spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight-copy">
        <span className="spotlight-tag">MỚI VỀ</span>
        <h2 id="spotlight-title">{title}</h2>
        {title !== product.title && <p>{product.title}</p>}
        <div className="hero-actions">
          <button type="button" className="btn" onClick={() => (choose ? setPicking(true) : add(product.slug, 1, variantId))}>
            Thêm vào giỏ{price && ` · ${price}`}
          </button>
          <a href={productHref(product.slug)} className="text-link">
            Xem chi tiết <Icon name="arrow" size={18} />
          </a>
        </div>
      </div>
      {picking && <VariantDialog product={product} onClose={() => setPicking(false)} />}
      <a className="spotlight-photos" href={productHref(product.slug)} tabIndex={-1} aria-hidden="true">
        {photos.map((src) => (
          <ProductImage key={src} src={src} loading="lazy" sizes="(max-width: 700px) 40vw, 300px" />
        ))}
      </a>
    </section>
  )
}

export default function Home() {
  const shelfRef = useRef(null)
  const showShelves = shelves.length > 1
  return (
    <div className="wrap home-page">
      <section className="hero">
        <div className="hero-copy">
          {site.tagline && (
            <p className="hero-tag">
              <Flower size={16} color="var(--sun-deep)" center="#fff" /> {site.tagline}
            </p>
          )}
          <h1>{site.heroTitle || `Chào mừng đến với ${site.name || 'Ichiyo'}`}</h1>
          {site.heroText && <p className="hero-text">{site.heroText}</p>}
          <div className="hero-actions">
            <a href="#/products" className="btn">
              Xem sản phẩm <Icon name="arrow" size={18} />
            </a>
            {showShelves && (
              <button type="button" className="btn btn-outline" onClick={() => shelfRef.current?.scrollIntoView()}>
                Xem danh mục
              </button>
            )}
          </div>
        </div>
        <div className="hero-art">
          <ProductImage className="hero-img" src={site.heroImage} sizes="(max-width: 700px) 70vw, 440px" />
          <Flower className="hero-deco f1" size={46} />
          <Flower className="hero-deco f2" size={30} />
          <Sparkle className="hero-deco s1" size={28} />
          <Sparkle className="hero-deco s2" size={20} />
        </div>
      </section>

      {showShelves && (
        <section className="home-block" ref={shelfRef} aria-labelledby="home-shelves-title">
          <SectionHead num="01" id="home-shelves-title" title="Danh mục" en="SHOP BY CATEGORY">
            <a href="#/products" className="btn btn-outline head-link">
              Xem tất cả <Icon name="arrow" size={16} />
            </a>
          </SectionHead>
          <ul className="shelf-grid">
            {shelves.map((c) => (
              <li key={c.id}>
                <a className="shelf-card" href={`#/products?cat=${encodeURIComponent(c.id)}`}>
                  <span className="shelf-media">
                    <ProductImage src={c.cover} thumb loading="lazy" />
                  </span>
                  <span className="shelf-body">
                    <span className="shelf-name">{c.name}</span>
                    <span className="shelf-count">{c.count} món</span>
                  </span>
                  <span className="shelf-go" aria-hidden="true">
                    <Icon name="arrow" size={18} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Picks num={showShelves ? '02' : '01'} />
      <Spotlight />
    </div>
  )
}
