import { site } from '../../shared/content.js'
import { safeUrl } from '../../shared/url.js'
import { Bush } from './Garden.jsx'
import ProductImage from './ProductImage.jsx'

// [khóa trong site.contact, tạo đường link, chữ hiển thị]
const links = [
  ['email', (v) => `mailto:${v.trim()}`, (v) => v],
  ['phone', (v) => `tel:${v.replace(/[^\d+]/g, '')}`, (v) => v],
  ['zalo', safeUrl, () => 'Zalo'],
  ['facebook', safeUrl, () => 'Facebook'],
  ['instagram', safeUrl, () => 'Instagram'],
  ['tiktok', safeUrl, () => 'TikTok'],
]

export default function Footer() {
  const c = site.contact ?? {}
  // Bỏ các liên hệ trống hoặc liên kết không hợp lệ.
  const items = links
    .filter(([key]) => c[key]?.trim())
    .map(([key, href, label]) => ({ key, href: href(c[key]), label: label(c[key]) }))
    .filter((item) => item.href)

  return (
    <footer className="site-footer">
      <Bush className="footer-bush l" />
      <Bush className="footer-bush r" />
      <div className="wrap">
        <div className="footer-brand">
          {site.logo ? <ProductImage src={site.logo} alt={site.name || 'Ichiyo'} sizes="200px" /> : <strong>{site.name || 'Ichiyo'}</strong>}
          <span aria-hidden="true">CUTE PACKING STATION</span>
        </div>
        {(items.length > 0 || c.address) && (
          <ul className="contacts">
            {items.map((item) => (
              <li key={item.key}>
                <a href={item.href} target="_blank" rel="noreferrer">
                  {item.label}
                </a>
              </li>
            ))}
            {c.address && (
              <li>
                <span>{c.address}</span>
              </li>
            )}
          </ul>
        )}
        {site.footer && <p className="copyright">{site.footer}</p>}
      </div>
    </footer>
  )
}
