import { homeProducts } from '../../shared/catalog.js'
import { products, site } from '../../shared/content.js'
import { paragraphs } from '../../shared/text.js'
import { Bush, Flower, SectionHead, Sparkle } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import ProductCarousel from '../components/ProductCarousel.jsx'
import ProductImage from '../components/ProductImage.jsx'

const picks = homeProducts(products)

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
              <a href="#/guide" className="g-pill-link">
                Cách mua hàng
              </a>
            </div>
          </div>
          <div className="hero-art">
            <span className="hero-disc" aria-hidden="true" />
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

        <section className="wrap home-steps" aria-labelledby="home-steps-title">
          <SectionHead num="02" id="home-steps-title" title="Mua ở tiệm thế nào?" en="HOW TO SHOP">
            <a className="g-pill-link" href="#/guide">
              Xem hướng dẫn <Icon name="arrow" size={16} />
            </a>
          </SectionHead>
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
            <SectionHead num="03" id="home-about-title" title={site.aboutTitle || 'Về Ichiyo'} en="ABOUT US" />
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
