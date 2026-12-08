// Nạp nội dung website từ thư mục content/ (đóng gói sẵn lúc build).
// Trang quản trị sửa các file này qua GitHub → website build lại → dữ liệu mới xuất hiện ở đây.
import { categoryFor, normalizeCatalog } from './catalog.js'
import { normalizeGuide } from './guide.js'
import { normalizeVariants, parseStock } from './price.js'

const first = (files) => Object.values(files)[0]?.default

const productFiles = import.meta.glob('/content/products/*.json', { eager: true })
const rawProducts = Object.entries(productFiles).map(([path, mod]) => ({
  ...mod.default,
  slug: path.split('/').pop().replace(/\.json$/, ''),
}))

export const site = first(import.meta.glob('/content/site.json', { eager: true })) ?? {}
export const catalog = normalizeCatalog(
  first(import.meta.glob('/content/catalog.json', { eager: true })),
  rawProducts,
)
export const categories = catalog.categories
export const guide = normalizeGuide(first(import.meta.glob('/content/guide.json', { eager: true })))

export const products = rawProducts.map((p) => {
  const category = categoryFor(p, categories)
  const variants = normalizeVariants(p.variants)
  // Sản phẩm không phân loại: tồn kho 0 cũng tính là hết hàng.
  const stock = variants.length ? null : parseStock(p.stock)
  return {
    ...p,
    categoryId: category?.id || '',
    category: category?.name || p.category || '',
    variants,
    stock,
    soldOut: !!p.soldOut || stock === 0,
    manualSoldOut: !!p.soldOut,
  }
})

// Gắn số tồn kho lấy từ máy chủ (shared/stock.js) vào sản phẩm: key "slug|variantId" -> số còn.
// Món không có trong bảng = không theo dõi số lượng. Tồn kho 0 = hết hàng.
export function applyStock(stockMap) {
  for (const p of products) {
    if (p.variants.length) {
      for (const v of p.variants) {
        v.stock = stockMap.get(`${p.slug}|${v.id}`) ?? null
        v.soldOut = v.manualSoldOut || v.stock === 0
      }
    } else {
      p.stock = stockMap.get(`${p.slug}|`) ?? null
      p.soldOut = p.manualSoldOut || p.stock === 0
    }
  }
}

// Mã cũ của các sản phẩm đã đổi tên file: link cũ và giỏ hàng cũ vẫn tìm được đúng sản phẩm.
const RENAMED = {
  'san-pham-mau-1': 'bia-lanh-trang-74-105mm-day-1-5mm',
  'san-pham-mau-2': 'sleeve-singba-58-88-trong-suot-cat-min-nham',
  'san-pham-mau-3': 'sleeve-singba-65-91-trong-suot-cat-min-nham',
}
export const currentSlug = (slug) => RENAMED[slug] || slug
const bySlug = new Map(products.map((p) => [p.slug, p]))
export const findProduct = (slug) => bySlug.get(currentSlug(slug))

// Đường dẫn ảnh trong content ("/uploads/a.webp") -> URL đúng khi web chạy trong thư mục con.
export function asset(path) {
  if (!path) return ''
  if (/^(https?:|data:)/.test(path)) return path
  return import.meta.env.BASE_URL + path.replace(/^\/+/, '')
}
