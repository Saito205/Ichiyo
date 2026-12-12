// Tạo các file ảnh phụ từ nội dung website, chạy tự động mỗi khi `npm run dev` / `npm run build`
// (kể cả khi GitHub Actions build sau mỗi lần lưu ở trang quản trị). Kết quả nằm trong
// public/generated/ (không cần commit, đã có trong .gitignore):
//   thumbs/<tên ảnh>.webp  ảnh rộng 640px cho thẻ sản phẩm, carousel, giỏ hàng, logo, ảnh nhỏ trên điện thoại
//   large/<tên ảnh>.webp   ảnh tối đa 1000×1000px cho cửa sổ chi tiết sản phẩm và ảnh lớn trang chủ
//   favicon-48.png, icon-192.png, apple-touch-icon.png   biểu tượng tab / màn hình chính, từ logo
//   share.jpg               ảnh 1200×630 hiện khi dán link web lên Facebook / Zalo / Messenger
//   share/<tên ảnh>.jpg     ảnh 1200×630 của từng sản phẩm (từ ảnh đại diện)
// và public/p/<mã sản phẩm>.html: trang chia sẻ của từng sản phẩm. Facebook / Zalo không đọc phần
// sau dấu # trong link, nên link "…/p/<mã>.html" mang sẵn tên, giá, ảnh của sản phẩm; khách bấm vào
// thì tự chuyển sang "…/#/products/<mã>" (cũng không cần commit, đã có trong .gitignore).
// Đồng thời gắn tiêu đề, mô tả, thẻ chia sẻ (Open Graph) và biểu tượng vào index.html.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { formatPrice, lowestPrice, normalizeShipping, normalizeVariants, parsePrice, parseWeight } from '../src/shared/price.js'

// Các cỡ ảnh: thư mục -> [rộng tối đa, cao tối đa (0 = không giới hạn), chất lượng]. Ảnh gốc chỉ dùng khi xem toàn màn hình.
const SIZES = { thumbs: [640, 0, 78], large: [1000, 1000, 75] }
const IMAGE_RE = /\.(webp|jpe?g|png)$/i

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return {}
  }
}
const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const isNewer = (src, out) => fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs
// Đường dẫn trong content ("/uploads/a.webp") -> file trong public/.
const publicFile = (root, p) => (p && !/^(https?:|data:)/.test(p) ? path.join(root, 'public', p.replace(/^\/+/, '')) : '')

async function makeSizes(root, outDir) {
  const uploads = path.join(root, 'public', 'uploads')
  if (!fs.existsSync(uploads)) return 0
  let made = 0
  for (const [dir, [width, height, quality]] of Object.entries(SIZES)) {
    fs.mkdirSync(path.join(outDir, dir), { recursive: true })
    for (const name of fs.readdirSync(uploads)) {
      if (!IMAGE_RE.test(name)) continue
      const src = path.join(uploads, name)
      const out = path.join(outDir, dir, name.replace(IMAGE_RE, '.webp'))
      if (isNewer(src, out)) continue
      await sharp(src).rotate().resize({ width, height: height || undefined, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toFile(out)
      made++
    }
  }
  return made
}

async function makeIcons(logo, outDir) {
  if (!logo || !fs.existsSync(logo)) return false
  const square = (size, background) =>
    sharp(logo).resize(size, size, { fit: 'contain', background }).png()
  const clear = { r: 0, g: 0, b: 0, alpha: 0 }
  await square(48, clear).toFile(path.join(outDir, 'favicon-48.png'))
  await square(192, clear).toFile(path.join(outDir, 'icon-192.png'))
  // Màn hình chính iPhone không hỗ trợ nền trong suốt.
  await sharp(logo)
    .resize(150, 150, { fit: 'contain', background: clear })
    .extend({ top: 15, bottom: 15, left: 15, right: 15, background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .png()
    .toFile(path.join(outDir, 'apple-touch-icon.png'))
  return true
}

async function makeShareImage(image, background, outFile) {
  if (!image || !fs.existsSync(image)) return false
  const art = await sharp(image).resize(1100, 560, { fit: 'contain', background }).toBuffer()
  await sharp({ create: { width: 1200, height: 630, channels: 3, background } })
    .composite([{ input: art, gravity: 'center' }])
    .jpeg({ quality: 85 })
    .toFile(outFile)
  return true
}

const productShareImage = (root, outDir, cover, background) => {
  const src = publicFile(root, cover)
  if (!src || !IMAGE_RE.test(src) || !fs.existsSync(src)) return null
  const name = `${path.basename(src).replace(IMAGE_RE, '')}.jpg`
  const out = path.join(outDir, 'share', name)
  return { name, job: isNewer(src, out) ? null : makeShareImage(src, background, out) }
}

// Trang chia sẻ của từng sản phẩm (xem chú thích đầu file).
// Bảng giá + cân nặng công khai (generated/prices.json) để database tự tính lại tổng tiền khi khách đặt hàng
// (supabase/price-check.sql): khách sửa giá trong trình duyệt cũng không đặt được đơn rẻ hơn giá thật.
// "_shipping": quy tắc phí ship (supabase/shop-settings.sql đọc để tính lại phí ship).
// { "<mã sản phẩm>": { p: giá, w: cân nặng kg (0 = chưa nhập), t: tên, s: 1 nếu tiệm tick Hết hàng,
//   v: { "<mã phân loại>": { p, w, t, s } } } } — t, s dùng cho thư báo có hàng lại (supabase/restock.sql).
function makePrices(root, outDir) {
  const productsDir = path.join(root, 'content', 'products')
  const prices = { _shipping: normalizeShipping(readJson(path.join(root, 'content', 'site.json')).shipping) }
  if (fs.existsSync(productsDir)) {
    for (const file of fs.readdirSync(productsDir)) {
      if (!file.endsWith('.json')) continue
      const p = readJson(path.join(productsDir, file))
      const variants = normalizeVariants(p.variants)
      prices[file.replace(/\.json$/, '')] = {
        p: parsePrice(p.price),
        w: parseWeight(p.weight),
        t: String(p.title || ''),
        ...(p.soldOut && { s: 1 }),
        v: Object.fromEntries(variants.map((v) => [v.id, { p: v.price, w: v.weight, t: v.label, ...(v.manualSoldOut && { s: 1 }) }])),
      }
    }
  }
  fs.writeFileSync(path.join(outDir, 'prices.json'), JSON.stringify(prices))
  return Object.keys(prices).length - 1
}

async function makeProductPages(root, outDir, site, siteUrl) {
  const dir = path.join(root, 'public', 'p')
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(path.join(outDir, 'share'), { recursive: true })
  const productsDir = path.join(root, 'content', 'products')
  if (!fs.existsSync(productsDir)) return 0
  const siteName = site.name || 'Ichiyo'
  const background = site.theme?.background || '#ffffff'
  let count = 0
  for (const file of fs.readdirSync(productsDir)) {
    if (!file.endsWith('.json')) continue
    const slug = file.replace(/\.json$/, '')
    const p = readJson(path.join(productsDir, file))
    if (!p.title) continue
    const image = productShareImage(root, outDir, p.cover, background)
    if (image?.job) await image.job
    const price = lowestPrice({ ...p, variants: normalizeVariants(p.variants) })
    const priceText = price ? `${normalizeVariants(p.variants).length > 1 ? 'Giá từ ' : 'Giá '}${formatPrice(price)}` : ''
    const about = String(p.summary || p.description || '').replace(/\s+/g, ' ').trim()
    const description = [priceText, about.length > 160 ? `${about.slice(0, 157)}…` : about].filter(Boolean).join(' · ') || site.tagline || siteName
    const target = `../#/products/${encodeURIComponent(slug)}`
    const url = `${siteUrl}p/${encodeURIComponent(slug)}.html`
    const title = `${p.title} | ${siteName}`
    const meta = [
      `<meta property="og:type" content="product" />`,
      `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
      `<meta property="og:title" content="${escapeHtml(p.title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      `<meta property="og:locale" content="vi_VN" />`,
      ...(image
        ? [
            `<meta property="og:image" content="${escapeHtml(`${siteUrl}generated/share/${image.name}`)}" />`,
            `<meta property="og:image:width" content="1200" />`,
            `<meta property="og:image:height" content="630" />`,
            `<meta name="twitter:card" content="summary_large_image" />`,
          ]
        : []),
    ]
    const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(url)}" />
    ${meta.join('\n    ')}
    <script>location.replace(${JSON.stringify(target)})</script>
  </head>
  <body style="font-family: sans-serif; padding: 24px">
    <p>Đang mở <a href="${escapeHtml(target)}">${escapeHtml(p.title)}</a>…</p>
  </body>
</html>
`
    fs.writeFileSync(path.join(dir, `${slug}.html`), html)
    count++
  }
  return count
}

export default function contentAssets({ siteUrl }) {
  let root = process.cwd()
  let state = { icons: false, share: false }
  const site = () => readJson(path.join(root, 'content', 'site.json'))

  return {
    name: 'ichiyo-content-assets',
    configResolved(config) {
      root = config.root
    },
    async buildStart() {
      const data = site()
      const outDir = path.join(root, 'public', 'generated')
      fs.mkdirSync(outDir, { recursive: true })
      makePrices(root, outDir) // bắt buộc: thiếu file này thì database không nhận đơn
      try {
        const resized = await makeSizes(root, outDir)
        const icons = await makeIcons(publicFile(root, data.logo), outDir)
        const share = await makeShareImage(
          publicFile(root, data.heroImage) || publicFile(root, data.logo),
          data.theme?.background || '#ffffff',
          path.join(outDir, 'share.jpg'),
        )
        await makeProductPages(root, outDir, data, siteUrl)
        state = { icons, share }
        if (resized) this.info?.(`đã tạo ${resized} ảnh thu nhỏ`)
      } catch (e) {
        // Không chặn build: web vẫn chạy bằng ảnh gốc / biểu tượng mặc định.
        this.warn(`Không tạo được ảnh phụ: ${e.message}`)
      }
    },
    transformIndexHtml(html) {
      const data = site()
      const title = data.name || 'Ichiyo'
      const description = data.tagline || data.heroText || 'Trưng bày sản phẩm Ichiyo'
      const tags = [
        `<meta name="description" content="${escapeHtml(description)}" />`,
        `<meta name="theme-color" content="${escapeHtml(data.theme?.primary || '#15804f')}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${escapeHtml(title)}" />`,
        `<meta property="og:title" content="${escapeHtml(title)}" />`,
        `<meta property="og:description" content="${escapeHtml(description)}" />`,
        `<meta property="og:url" content="${escapeHtml(siteUrl)}" />`,
        `<meta property="og:locale" content="vi_VN" />`,
      ]
      if (state.share) {
        tags.push(
          `<meta property="og:image" content="${escapeHtml(siteUrl)}generated/share.jpg" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
        )
      }
      const icons = state.icons
        ? [
            `<link rel="icon" type="image/png" sizes="48x48" href="./generated/favicon-48.png" />`,
            `<link rel="icon" type="image/png" sizes="192x192" href="./generated/icon-192.png" />`,
            `<link rel="apple-touch-icon" href="./generated/apple-touch-icon.png" />`,
          ]
        : [`<link rel="icon" type="image/svg+xml" href="./favicon.svg" />`]
      return html
        .replace(/<title>.*<\/title>/, `<title>${escapeHtml(title)}</title>`)
        .replace(/\s*<meta name="description"[^>]*>/, '')
        .replace(/\s*<link rel="icon"[^>]*>/, '')
        .replace('</head>', `    ${[...icons, ...tags].join('\n    ')}\n  </head>`)
    },
  }
}
