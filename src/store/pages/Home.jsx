import { categoryFor, homeProducts, newestFirst } from '../../shared/catalog.js'
import { categories, products, site } from '../../shared/content.js'
import { paragraphs } from '../../shared/text.js'
import { Bush, Flower, SectionHead, Sparkle } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import ProductCarousel from '../components/ProductCarousel.jsx'
import ProductImage from '../components/ProductImage.jsx'

const picks = homeProducts(products)

// Danh mục có hàng: ảnh bìa lấy từ món nổi bật (nếu có) hoặc món mới nhất của danh mục.
const shelves = categories
  .map((c) => {
    const list = products.filter((p) => categoryFor(p, categories)?.id === c.id && p.cover).sort(newestFirst)
    const cover = (list.find((p) => p.featured) || list[0])?.cover
    return { ...c, count: list.length, cover }
  })
  .filter((c) => c.count > 0)

const steps = [
  { num: '01', title: 'Chọn món', text: 'Lướt sản phẩm, chọn mẫu và số lượng rồi thêm vào giỏ.', tag: 'Đồ gói xinh' },
  { num: '02', title: 'Đặt hàng', text: 'Điền tên, số điện thoại và địa chỉ nhận hàng trong giỏ.', tag: 'Nhanh gọn' },
  { num: '03', title: 'Thanh toán', text: 'Trả khi nhận hàng (COD) hoặc chuyển khoản qua mã QR.', tag: 'COD · QR' },
]

export default function Home({ onOpen }) {
  return (
    <div className="garden-home">
      <section className="hero">
        <Sparkle className="hero-spark s1" size={26} />
        <Sparkle className="hero-spark s2" size={16} color="var(--sun-deep)" />
        <Flower className="hero-flower f1" size={40} />
        <div className="wrap hero-grid">
          <div className="hero-copy">
            {site.tagline && (
              <p className="hero-tag">
                <Flower size={16} color="#fff" center="var(--sun)" /> {site.tagline}
              </p>
            )}
            <h1>{site.heroTitle || `Chào mừng đến với ${site.name || 'Ichiyo'}`}</h1>
            {site.heroText && <p className="hero-text">{site.heroText}</p>}
            <div className="hero-actions">
              <a href="#/products" className="btn">
                Xem sản phẩm <Icon name="arrow" size={18} />
              </a>
            </div>
          </div>
          <div className="hero-art">
            {site.heroImage ? (
              <div className="hero-frame">
                <ProductImage className="hero-img" src={site.heroImage} sizes="(max-width: 700px) 60vw, 40vw" />
              </div>
            ) : (
              <div className="hero-frame hero-frame-empty" aria-hidden="true">
                <span className="art-mark">一</span>
              </div>
            )}
            <Flower className="hero-flower f2" size={30} color="var(--lilac)" />
            <Sparkle className="hero-spark s3" size={20} color="var(--aqua)" />
          </div>
        </div>
        <Bush className="hero-bush b1" />
        <Bush className="hero-bush b2" />
      </section>

      <div className="garden-panel">
        <ProductCarousel products={picks} onOpen={onOpen} />

        {shelves.length > 1 && (
          <section className="wrap home-shelves" aria-labelledby="home-shelves-title">
            <SectionHead num="02" id="home-shelves-title" title="Danh mục" en="SHOP BY CATEGORY" />
            <ul className="shelf-grid">
              {shelves.map((c) => (
                <li key={c.id}>
                  <a className="shelf-card" href={`#/products?cat=${encodeURIComponent(c.id)}`}>
                    <span className="shelf-media">
                      <ProductImage src={c.cover} thumb loading="lazy" sizes="(max-width: 700px) 45vw, 280px" />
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

        <section className="wrap home-steps" aria-labelledby="home-steps-title">
          <SectionHead num={shelves.length > 1 ? '03' : '02'} id="home-steps-title" title="Mua ở tiệm thế nào?" en="HOW TO SHOP" />
          <ol className="step-cards">
            {steps.map((s) => (
              <li key={s.num} className="step-card">
                <span className="step-num" aria-hidden="true">{s.num}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <span className="g-tag">{s.tag}</span>
              </li>
            ))}
          </ol>
        </section>

        {(site.aboutTitle || site.aboutText) && (
          <section className="wrap about-section" aria-labelledby="home-about-title">
            <SectionHead num={shelves.length > 1 ? '04' : '03'} id="home-about-title" title={site.aboutTitle || 'Về Ichiyo'} en="ABOUT US" />
            <div className="about-card">
              {paragraphs(site.aboutText).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
