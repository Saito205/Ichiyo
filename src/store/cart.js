import { useMemo, useSyncExternalStore } from 'react'
import { accountsEnabled, getAuthState, subscribeAuth } from '../shared/auth.js'
import { currentSlug, findProduct } from '../shared/content.js'
import { hasVariants, stockOf } from '../shared/price.js'
import { goLogin } from './routes.js'

// Giỏ hàng lưu danh sách { slug, variantId, quantity } trong localStorage, MỖI TÀI KHOẢN MỘT GIỎ RIÊNG
// (khóa "ichiyo-cart:<id tài khoản>"). Phải đăng nhập mới thêm được hàng vào giỏ: khách chưa đăng nhập
// luôn thấy giỏ trống, bấm mua thì món đó được giữ tạm ở "ichiyo-cart:guest" rồi chuyển sang trang đăng nhập;
// đăng nhập xong thì gộp vào giỏ tài khoản và xóa phần giữ tạm (đăng xuất không lộ giỏ của tài khoản).
// Cùng một sản phẩm nhưng khác phân loại sẽ là các dòng riêng.
// Tự động tương thích ngược với dữ liệu cũ (mảng slug, hoặc { slug, quantity }).
const LEGACY_KEY = 'ichiyo-cart'
const GUEST_KEY = `${LEGACY_KEY}:guest`
const keyFor = (auth) => {
  if (!accountsEnabled) return LEGACY_KEY // web chưa nối Supabase: giữ giỏ chung như trước
  return auth.status === 'user' ? `${LEGACY_KEY}:${auth.user.id}` : GUEST_KEY
}
let KEY = keyFor(getAuthState())
export const needsLogin = () => accountsEnabled && getAuthState().status === 'guest'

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

function readKey(key) {
  try {
    return normalize(JSON.parse(window.localStorage.getItem(key)))
  } catch {
    return []
  }
}
const read = () => (needsLogin() ? [] : readKey(KEY))

// Cộng giỏ khách vào giỏ tài khoản (cùng món cùng phân loại thì cộng số lượng, không vượt quá tồn kho).
function mergeInto(base, extra) {
  const out = base.map((i) => ({ ...i }))
  for (const e of extra) {
    const hit = out.find((i) => same(i, e.slug, e.variantId))
    const want = (hit?.quantity || 0) + e.quantity
    const stock = stockOf(findProduct(e.slug), e.variantId)
    const qty = stock === null ? want : Math.min(want, Math.max(stock, hit?.quantity || 0))
    if (hit) hit.quantity = qty
    else if (qty > 0) out.push({ ...e, quantity: qty })
  }
  return out
}

let items = read()
const notify = () => listeners.forEach((listener) => listener())

function write(next) {
  items = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Trình duyệt chặn lưu trữ: giỏ vẫn hoạt động trong phiên hiện tại.
  }
  notify()
}

// Đăng nhập / đăng xuất / đổi tài khoản: nạp giỏ của người đang đăng nhập.
let asGuest = needsLogin()
subscribeAuth(() => {
  const next = keyFor(getAuthState())
  const guestNow = needsLogin()
  if (next === KEY) {
    // Phiên cũ hết hạn (đang kiểm tra -> chưa đăng nhập): giỏ về trống.
    if (guestNow !== asGuest) {
      asGuest = guestNow
      items = read()
      notify()
    }
    return
  }
  asGuest = guestNow
  const fromGuest = KEY === GUEST_KEY
  KEY = next
  items = read()
  if (fromGuest && KEY !== GUEST_KEY) {
    const guestItems = readKey(GUEST_KEY)
    try {
      window.localStorage.removeItem(GUEST_KEY)
    } catch {
      // bỏ qua
    }
    if (guestItems.length) return write(mergeInto(items, guestItems))
  }
  notify()
})

// Đồng bộ khi mở nhiều tab cùng lúc.
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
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

// Chưa đăng nhập: giữ tạm món vừa bấm (không cộng dồn nếu bấm lại) để có sẵn trong giỏ sau khi đăng nhập.
function holdForLogin(slug, quantity, variantId) {
  try {
    const held = readKey(GUEST_KEY).filter((i) => !same(i, slug, variantId))
    window.localStorage.setItem(GUEST_KEY, JSON.stringify([...held, { slug, variantId, quantity }]))
  } catch {
    // Trình duyệt chặn lưu trữ: đăng nhập xong khách tự thêm lại.
  }
}

// Mọi thay đổi giỏ đều đi qua hàm này: số lượng <= 0 nghĩa là xóa dòng.
// Trả về false khi khách chưa đăng nhập (đã chuyển sang trang đăng nhập, xong thì quay lại trang next).
export function setCartQuantity(slug, qty, variantId = '', next = '') {
  let amount = Math.floor(Number(qty) || 0)
  // Không cho bỏ vào giỏ nhiều hơn số tiệm còn.
  const stock = stockOf(findProduct(slug), variantId)
  if (stock !== null && amount > stock) amount = stock
  if (needsLogin()) {
    if (amount > 0) holdForLogin(slug, amount, variantId)
    goLogin(next)
    return false
  }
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
  return true
}
export const CART_ADDED = 'ichiyo:cart-added'

export const incrementCart = (slug, delta = 1, variantId = '', next = '') =>
  setCartQuantity(slug, quantityOf(slug, variantId) + delta, variantId, next)

export const addToCart = (slug, qty = 1, variantId = '', next = '') =>
  incrementCart(slug, Math.max(1, Math.floor(Number(qty) || 1)), variantId, next)

export const removeFromCart = (slug, variantId = '') => setCartQuantity(slug, 0, variantId)

export const clearCart = () => {
  if (items.length) write([])
}

// Ảnh chụp giỏ hiện tại (để "Hoàn tác" sau khi xóa) và hàm đưa giỏ về đúng ảnh chụp đó, giữ nguyên thứ tự.
export const cartSnapshot = () => items
export const restoreCart = (snapshot) => {
  if (Array.isArray(snapshot)) write(snapshot)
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
