import { useState } from 'react'
import { normalizeCatalog, planCatalogUpdate } from '../shared/catalog.js'
import { normalizeShipping } from '../shared/price.js'
import { uniqueId } from '../shared/text.js'
import { REPO } from './api/config.js'
import * as gh from './api/github.js'
import { markUploaded, takeUploads } from './api/media.js'
import { adminRpc } from './api/supabase.js'
import { getSupabase } from '../shared/orders.js'

const sortProducts = (list) =>
  [...list].sort(
    (a, b) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.data.title.localeCompare(b.data.title),
  )
const productPath = (slug) => `content/products/${slug}.json`

// ---------- Tồn kho: nằm trên Supabase (supabase/stock.sql), không nằm trong file JSON ----------
// Map "slug|variantId" -> số còn; null nếu database chưa có bảng tồn kho.
async function loadStockMap() {
  try {
    const supabase = await getSupabase()
    const { data, error } = await supabase.from('product_stock').select('slug,variant_id,stock')
    if (error) return null
    return new Map(data.map((r) => [`${r.slug}|${r.variant_id || ''}`, r.stock]))
  } catch {
    return null
  }
}
// Gắn số tồn kho vào dữ liệu sản phẩm để hộp "Sửa sản phẩm" hiện ra ('' = không theo dõi).
const withStock = (slug, data, map) => ({
  ...data,
  stock: data.variants?.length ? '' : (map?.get(`${slug}|`) ?? ''),
  variants: (data.variants || []).map((v) => ({ ...v, stock: map?.get(`${slug}|${v.id}`) ?? '' })),
})
// Bỏ tồn kho trước khi ghi file JSON lên GitHub.
const withoutStock = (data) => {
  const rest = { ...data }
  delete rest.stock
  return {
    ...rest,
    variants: (rest.variants || []).map((v) => {
      const copy = { ...v }
      delete copy.stock
      return copy
    }),
  }
}
// Những dòng tồn kho đã đổi giữa bản cũ và bản mới: [{ variant_id, stock }] (stock null = thôi theo dõi).
function stockChanges(before, after) {
  const rows = (d) => {
    const m = new Map()
    const num = (x) => (x === '' || x === null || x === undefined ? null : Number(x))
    if (d?.variants?.length) d.variants.forEach((v) => m.set(v.id, num(v.stock)))
    else if (d) m.set('', num(d.stock))
    return m
  }
  const a = rows(before)
  const b = rows(after)
  const out = []
  for (const [id, value] of b) if ((a.get(id) ?? null) !== value) out.push({ variant_id: id, stock: value })
  for (const [id, value] of a) if (!b.has(id) && value !== null) out.push({ variant_id: id, stock: null })
  return out
}

// Tải toàn bộ nội dung đang có trên GitHub (bản mới nhất, kể cả khi web chưa build xong).
export async function loadData() {
  const [repo, me, rawList, site, rawCatalog, stockMap] = await Promise.all([
    gh.getRepo(),
    gh.getUser(),
    gh.loadProducts(),
    gh.loadSite(),
    gh.loadCatalog(),
    loadStockMap(),
  ])
  const list = rawList.map((p) => ({ ...p, data: withStock(p.slug, p.data, stockMap) }))
  if (!repo.permissions?.push) throw new Error(`Tài khoản này không có quyền ghi vào ${REPO}.`)
  return {
    me,
    products: sortProducts(list),
    site,
    catalog: normalizeCatalog(rawCatalog, list),
  }
}

// Commit các file JSON + ảnh mới chọn (nếu có) trong cùng một lần.
async function commit(message, files, imagePaths = []) {
  const uploads = takeUploads(imagePaths.filter(Boolean))
  await gh.commitFiles(message, [...uploads.map((u) => ({ path: `public${u.path}`, blob: u.blob })), ...files])
  markUploaded(uploads.map((u) => u.path))
}

// Các thao tác lưu của trang quản trị. Mỗi thao tác: commit lên GitHub → cập nhật dữ liệu
// trên màn hình → báo thành công. Chỉ cho chạy một thao tác lưu tại một thời điểm.
export function useAdminActions(data, setData, onSaved) {
  const [saving, setSaving] = useState(false)

  const write = (successMessage, action) => async (...args) => {
    if (saving) throw new Error('Đang lưu thay đổi khác. Vui lòng đợi một chút.')
    setSaving(true)
    try {
      await action(...args)
      onSaved(successMessage)
    } finally {
      setSaving(false)
    }
  }

  const saveProduct = write('Đã lưu sản phẩm.', async (slug, values) => {
    const existing = data.products.find((p) => p.slug === slug)
    const key = slug ?? uniqueId(values.title, data.products.map((p) => p.slug))
    const now = new Date().toISOString()
    const product = {
      ...existing?.data,
      ...values,
      createdAt: slug === null ? now : existing?.data.createdAt || '',
      updatedAt: now,
    }
    await commit(
      `${slug ? 'Cập nhật' : 'Thêm'} sản phẩm: ${product.title}`,
      [gh.jsonFile(productPath(key), withoutStock(product))],
      [product.cover, ...(product.gallery || [])],
    )
    // Tồn kho lưu riêng trên Supabase; chỉ gửi những dòng vừa đổi để không ghi đè số vừa bị trừ do khách đặt.
    const changes = stockChanges(existing?.data, product)
    let stockError = ''
    if (changes.length) {
      try {
        await adminRpc('admin_set_stock', { p_slug: key, p_rows: changes }, 'supabase/stock.sql')
      } catch (e) {
        stockError = e.message
      }
    }
    const saved = stockError ? withStock(key, product, null) : product
    setData((prev) => ({
      ...prev,
      products: sortProducts([...prev.products.filter((p) => p.slug !== key), { slug: key, data: saved }]),
    }))
    if (stockError) throw new Error(`Đã lưu sản phẩm, nhưng chưa lưu được tồn kho: ${stockError}`)
  })

  const deleteProduct = write('Đã xóa sản phẩm.', async (slug) => {
    const item = data.products.find((p) => p.slug === slug)
    await commit(`Xóa sản phẩm: ${item?.data.title ?? slug}`, [{ path: productPath(slug), remove: true }])
    // Xóa luôn tồn kho của sản phẩm (lỗi thì bỏ qua: dòng thừa không ảnh hưởng gì).
    const changes = stockChanges(item?.data, null)
    if (changes.length) await adminRpc('admin_set_stock', { p_slug: slug, p_rows: changes }).catch(() => {})
    setData((prev) => ({ ...prev, products: prev.products.filter((p) => p.slug !== slug) }))
  })

  const saveSite = write('Đã lưu cài đặt.', async (values) => {
    // Database tự tính lại phí ship của mỗi đơn. Nếu nó chưa biết đọc phí ship từ cài đặt thì đổi phí
    // sẽ làm mọi đơn bị từ chối, nên kiểm tra trước (thiếu hàm thì báo file SQL cần chạy và không lưu).
    if (JSON.stringify(normalizeShipping(values.shipping)) !== JSON.stringify(normalizeShipping(data.site.shipping)))
      await adminRpc('admin_get_notify_email', {}, 'supabase/shop-settings.sql')
    const site = { ...data.site, ...values, contact: { ...data.site.contact, ...values.contact } }
    await commit('Cập nhật cài đặt website', [gh.jsonFile('content/site.json', site)], [site.logo, site.heroImage])
    setData((prev) => ({ ...prev, site }))
  })

  // Đổi tên danh mục phải sửa cả các sản phẩm đang dùng nó.
  const saveCatalog = write('Đã lưu danh mục.', async (catalog) => {
    const { changedProducts } = planCatalogUpdate(data.catalog, catalog, data.products)
    await commit('Cập nhật danh mục', [
      gh.jsonFile('content/catalog.json', catalog),
      ...changedProducts.map((p) => gh.jsonFile(productPath(p.slug), withoutStock(p.data))),
    ])
    const updates = new Map(changedProducts.map((p) => [p.slug, p]))
    setData((prev) => ({
      ...prev,
      catalog,
      products: prev.products.map((p) => updates.get(p.slug) || p),
    }))
  })


  return { saving, saveProduct, deleteProduct, saveSite, saveCatalog }
}
