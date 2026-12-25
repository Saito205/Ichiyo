import { slugify } from './text.js'

// Giá có thể là số (45000) hoặc chuỗi ("45.000", "Liên hệ"). Trả về số > 0, hoặc 0 nếu không có giá.
export function parsePrice(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0
  if (typeof value === 'string') {
    const digits = value.trim().replace(/[^\d]/g, '')
    return digits ? Number(digits) : 0
  }
  return 0
}

// "45000" -> "45.000 ₫". Chuỗi chữ (ví dụ "Liên hệ") được giữ nguyên.
// ---------- Phí ship theo cân nặng (khách chỉ thấy số tiền, không thấy cân nặng) ----------
// Quy tắc nằm trong content/site.json ("shipping"), sửa ở trang quản trị → Cài đặt → Phí ship:
// tổng hàng tới baseKg kg: baseFee đồng; mỗi kg vượt quá (phần lẻ tính tròn lên 1 kg): cộng extraFee đồng.
// Số mặc định dưới đây phải giống supabase/shop-settings.sql (dùng khi chưa cài phí ship).
export const DEFAULT_SHIPPING = { baseFee: 14000, baseKg: 3, extraFee: 5000 }
export function normalizeShipping(raw) {
  const pick = (key, min) => {
    const value = raw?.[key]
    const n = Number(value)
    return value === '' || value === null || value === undefined || !Number.isFinite(n) || n < min ? DEFAULT_SHIPPING[key] : n
  }
  return { baseFee: pick('baseFee', 0), baseKg: pick('baseKg', 0.1), extraFee: pick('extraFee', 0) }
}
// Sản phẩm / phân loại chưa nhập cân nặng thì tính 1 kg.
export const DEFAULT_WEIGHT_KG = 1

// "1,5" / "1.5" / 1.5 -> 1.5; trống hoặc không hợp lệ -> 0.
export function parseWeight(value) {
  const n = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}
// Cân nặng 1 món: của phân loại (nếu có nhập), không thì của sản phẩm, không thì 1 kg.
export const weightOf = (product, variantId = '') =>
  parseWeight(findVariant(product, variantId)?.weight) || parseWeight(product?.weight) || DEFAULT_WEIGHT_KG

export function shippingFee(totalKg, rules) {
  const { baseFee, baseKg, extraFee } = normalizeShipping(rules)
  const over = Math.round(((Number(totalKg) || 0) - baseKg) * 1000) / 1000 // bỏ sai số khi cộng số lẻ
  return over <= 0 ? baseFee : baseFee + Math.ceil(over) * extraFee
}
// Phí ship của giỏ: items là các dòng { ...sản phẩm, variantId, quantity }; rules là site.shipping.
export const cartShipping = (items, rules) =>
  shippingFee(items.reduce((sum, item) => sum + weightOf(item, item.variantId) * (item.quantity || 0), 0), rules)

// Đơn đã lưu: phí ship = tổng đơn + tiền voucher đã giảm - tiền hàng (đơn cũ trước khi có phí ship sẽ ra 0).
export const shippingOf = (order) =>
  Math.max(0, (order?.total || 0) + (order?.discount || 0) - (order?.items || []).reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 0), 0))

export function formatPrice(value) {
  const num = parsePrice(value)
  if (num > 0) return `${num.toLocaleString('vi-VN')} ₫`
  if (typeof value === 'string' && value.trim()) return value.trim()
  return ''
}

// Tồn kho: trống = tiệm không theo dõi số lượng (bán thoải mái); số nguyên >= 0 = còn bấy nhiêu món.
export function parseStock(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const n = Number(String(value).trim())
  return Number.isInteger(n) && n >= 0 ? n : null
}

// Phân loại của sản phẩm: [{ id, label, price, soldOut, stock }]. Tồn kho = 0 tự tính là hết hàng. Không có thì sản phẩm chỉ có 1 loại, 1 giá.
export function normalizeVariants(raw) {
  const taken = new Set()
  return (Array.isArray(raw) ? raw : [])
    .map((v) => ({
      id: String(v?.id || '').trim(),
      label: String(v?.label || '').trim(),
      price: v?.price,
      soldOut: !!v?.soldOut,
      weight: parseWeight(v?.weight),
      stock: parseStock(v?.stock),
    }))
    .filter((v) => v.label)
    .map((v) => {
      const base = v.id || slugify(v.label)
      let id = base
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
      taken.add(id)
      return {
        id,
        label: v.label,
        price: parsePrice(v.price),
        soldOut: v.soldOut || v.stock === 0,
        manualSoldOut: v.soldOut, // tiệm tự tick "Hết hàng" (khác với hết do tồn kho = 0)
        weight: v.weight,
        stock: v.stock,
      }
    })
}

export const hasVariants = (product) => (product?.variants?.length || 0) > 0

export const findVariant = (product, variantId) =>
  (product?.variants || []).find((v) => v.id === variantId) || null

// Giá (số) theo phân loại đã chọn; không có phân loại thì lấy giá chung.
export function unitPriceOf(product, variantId = '') {
  if (!hasVariants(product)) return parsePrice(product?.price)
  return findVariant(product, variantId)?.price || 0
}

// Giá hiển thị trên thẻ: "25.000 ₫ – 50.000 ₫" khi các loại có giá khác nhau.
export function priceRangeLabel(product) {
  if (!hasVariants(product)) return formatPrice(product?.price)
  const prices = product.variants.map((v) => v.price).filter((n) => n > 0)
  if (!prices.length) return ''
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? formatPrice(min) : `${formatPrice(min)} – ${formatPrice(max)}`
}

// Hết hàng: cả sản phẩm được đánh dấu, hoặc phân loại đang chọn hết hàng.
export function isSoldOut(product, variantId = '') {
  if (product?.soldOut) return true
  return hasVariants(product) ? !!findVariant(product, variantId)?.soldOut : false
}
// Không còn mua được loại nào (dùng cho nhãn "Hết hàng" trên thẻ sản phẩm).
export const isFullySoldOut = (product) =>
  !!product?.soldOut || (hasVariants(product) && product.variants.every((v) => v.soldOut))

// Số món còn lại của sản phẩm / phân loại đang chọn; null = không theo dõi tồn kho.
export function stockOf(product, variantId = '') {
  if (!hasVariants(product)) return parseStock(product?.stock)
  return findVariant(product, variantId)?.stock ?? null
}
// Tổng tồn kho của cả sản phẩm (cộng các phân loại); null nếu có loại không theo dõi.
export function totalStock(product) {
  if (!hasVariants(product)) return parseStock(product?.stock)
  const list = product.variants.map((v) => v.stock)
  return list.every((n) => n !== null && n !== undefined) ? list.reduce((a, b) => a + b, 0) : null
}

// Giá thấp nhất để sắp xếp; sản phẩm không có giá trả về null.
export function lowestPrice(product) {
  const prices = hasVariants(product) ? product.variants.map((v) => v.price) : [parsePrice(product?.price)]
  const valid = prices.filter((n) => n > 0)
  return valid.length ? Math.min(...valid) : null
}
