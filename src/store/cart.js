import { useMemo, useSyncExternalStore } from 'react'
import { accountsEnabled, getAuthState, subscribeAuth } from '../shared/auth.js'
import { currentSlug, findProduct } from '../shared/content.js'
import { hasVariants, stockOf } from '../shared/price.js'

// Giỏ hàng lưu danh sách { slug, variantId, quantity } trong localStorage, MỖI TÀI KHOẢN MỘT GIỎ RIÊNG
// (khóa "ichiyo-cart:<id tài khoản>"). Chưa đăng nhập thì giỏ trống và không thêm được.
// Cùng một sản phẩm nhưng khác phân loại sẽ là các dòng riêng.
// Tự động tương thích ngược với dữ liệu cũ (mảng slug, hoặc { slug, quantity }).
const LEGACY_KEY = 'ichiyo-cart'
const keyFor = (auth) => {
  if (!accountsEnabled) return LEGACY_KEY // web chưa nối Supabase: giữ giỏ chung như trước
  return auth.status === 'user' ? `${LEGACY_KEY}:${auth.user.id}` : ''
}
let KEY = keyFor(getAuthState())

// Giỏ cũ không gắn với ai (trước khi có tài khoản): bỏ đi để không lộ sang người dùng khác trên cùng máy.
if (accountsEnabled) {
  try {
    window.localStorage.removeItem(LEGACY_KEY)
  } catch {
    // bỏ qua
  }
}
const listeners = new Set()
const same = (item, slug, variantId) => item.slug === slug && item.variantId === variantId

function normalize(raw) {
  if (!Array.isArray(raw)) return []
  const map = new Map()
  const put = (oldSlug, variantId, quantity) => {
    const slug = currentSlug(oldSlug)
    const key = `${slug}::${variantId}`
    map.set(key, { slug, variantId, quantity: (map.get(key)?.quantity || 0) + quantity })
  }
  for (const entry of raw) {
    if (typeof entry === 'string') put(entry, '', 1)
    else if (entry && typeof entry.slug === 'string')
      put(entry.slug, String(entry.variantId || ''), Math.max(1, Math.floor(Number(entry.quantity) || 1)))
  }
  return Array.from(map.values())
}

function read() {
  if (!KEY) return []
  try {
    return normalize(JSON.parse(window.localStorage.getItem(KEY)))
  } catch {
    return []
  }
}

let items = read()
const notify = () => listeners.forEach((listener) => listener())

function write(next) {
  if (!KEY) return
  items = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Trình duyệt chặn lưu trữ: giỏ vẫn hoạt động trong phiên hiện tại.
  }
  notify()
}

// Đăng nhập / đăng xuất / đổi tài khoản: nạp giỏ của người đang đăng nhập.
subscribeAuth(() => {
  const next = keyFor(getAuthState())
  if (next === KEY) return
  KEY = next
  items = read()
  notify()
})

// Đồng bộ khi mở nhiều tab cùng lúc.
window.addEventListener('storage', (e) => {
  if (KEY && e.key === KEY) {
    items = read()
    notify()
  }
})

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const getSnapshot = () => items
const quantityOf = (slug, variantId) => items.find((i) => same(i, slug, variantId))?.quantity || 0

// Chưa đăng nhập: chuyển sang trang đăng nhập (đăng nhập xong về trang chủ).
export function requireLogin() {
  if (KEY) return true
  window.location.hash = '#/login?reason=cart'
  return false
}

// Mọi thay đổi giỏ đều đi qua hàm này: số lượng <= 0 nghĩa là xóa dòng.
export function setCartQuantity(slug, qty, variantId = '') {
  if (!requireLogin()) return
  let amount = Math.floor(Number(qty) || 0)
  // Không cho bỏ vào giỏ nhiều hơn số tiệm còn.
  const stock = stockOf(findProduct(slug), variantId)
  if (stock !== null && amount > stock) amount = stock
  const existing = items.find((i) => same(i, slug, variantId))
  if (amount <= 0) {
    if (existing) write(items.filter((i) => i !== existing))
  } else if (!existing) {
    write([...items, { slug, variantId, quantity: amount }])
  } else if (existing.quantity !== amount) {
    write(items.map((i) => (i === existing ? { ...i, quantity: amount } : i)))
  }
  // Báo cho nút giỏ hàng trên đầu trang rung nhẹ khi có thêm sản phẩm.
  if (amount > (existing?.quantity || 0)) window.dispatchEvent(new Event(CART_ADDED))
}
export const CART_ADDED = 'ichiyo:cart-added'

export const incrementCart = (slug, delta = 1, variantId = '') =>
  setCartQuantity(slug, quantityOf(slug, variantId) + delta, variantId)

export const addToCart = (slug, qty = 1, variantId = '') =>
  incrementCart(slug, Math.max(1, Math.floor(Number(qty) || 1)), variantId)

export const removeFromCart = (slug, variantId = '') => setCartQuantity(slug, 0, variantId)

export const clearCart = () => {
  if (items.length) write([])
}

// Ảnh chụp giỏ hiện tại (để "Hoàn tác" sau khi xóa) và hàm đưa giỏ về đúng ảnh chụp đó, giữ nguyên thứ tự.
export const cartSnapshot = () => items
export const restoreCart = (snapshot) => {
  if (KEY && Array.isArray(snapshot)) write(snapshot)
}

// Dòng giỏ hợp lệ khi sản phẩm còn tồn tại và phân loại khớp với dữ liệu hiện tại.
function isValid(item) {
  const product = findProduct(item.slug)
  if (!product) return false
  if (!hasVariants(product)) return !item.variantId
  return product.variants.some((v) => v.id === item.variantId)
}

export function useCart() {
  const raw = useSyncExternalStore(subscribe, getSnapshot)
  // Bỏ những sản phẩm / phân loại đã bị xóa khỏi cửa hàng.
  const validItems = useMemo(() => raw.filter(isValid), [raw])
  const count = useMemo(() => validItems.reduce((sum, i) => sum + i.quantity, 0), [validItems])

  return {
    items: validItems,
    count,
    getQuantity: (slug, variantId = '') =>
      validItems.find((i) => same(i, slug, variantId))?.quantity || 0,
    // Tổng số lượng của một sản phẩm, cộng tất cả các phân loại.
    getProductQuantity: (slug) =>
      validItems.filter((i) => i.slug === slug).reduce((sum, i) => sum + i.quantity, 0),
    add: addToCart,
    increment: (slug, variantId = '') => incrementCart(slug, 1, variantId),
    decrement: (slug, variantId = '') => incrementCart(slug, -1, variantId),
    remove: removeFromCart,
    // Gõ thẳng số lượng (ô giữa bộ chọn số lượng).
    setQuantity: (slug, qty, variantId = '') => setCartQuantity(slug, qty, variantId),
    clear: clearCart,
  }
}
