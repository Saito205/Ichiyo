// Danh sách các trang của cửa hàng: đường dẫn, tên hiển thị (tiêu đề tab + menu)
// và các đường dẫn cũ vẫn được chấp nhận. Muốn thêm trang: thêm 1 dòng ở đây
// và khai báo component tương ứng trong StoreApp.jsx.
export const routes = [
  { key: 'home', href: '#/', label: 'Trang chủ', paths: [] },
  { key: 'products', href: '#/products', label: 'Sản phẩm', paths: ['products', 'san-pham'] },
  { key: 'cart', href: '#/cart', label: 'Giỏ hàng', paths: ['cart', 'gio-hang'] },
  { key: 'order', href: '#/order', label: 'Tra cứu đơn', paths: ['order', 'tra-cuu-don'] },
  { key: 'pay', href: '#/pay', label: 'Thanh toán', paths: ['pay', 'thanh-toan'] },
  { key: 'my-orders', href: '#/my-orders', label: 'Đơn hàng của tôi', paths: ['my-orders', 'orders', 'don-hang'] },
  { key: 'login', href: '#/login', label: 'Đăng nhập', paths: ['login', 'dang-nhap'] },
  { key: 'register', href: '#/register', label: 'Đăng ký', paths: ['register', 'dang-ky'] },
  { key: 'account', href: '#/account', label: 'Tài khoản', paths: ['account', 'tai-khoan'] },
  { key: 'forgot-password', href: '#/forgot-password', label: 'Quên mật khẩu', paths: ['forgot-password', 'quen-mat-khau'] },
  { key: 'security', href: '#/security', label: 'Đăng nhập & bảo mật', paths: ['security', 'bao-mat'] },
  { key: 'change-email', href: '#/change-email', label: 'Đổi email', paths: ['change-email', 'doi-email'] },
  { key: 'change-password', href: '#/change-password', label: 'Đổi mật khẩu', paths: ['change-password', 'doi-mat-khau'] },
  { key: 'reset-password', href: '#/reset-password', label: 'Đặt lại mật khẩu', paths: ['reset-password'] },
]

// Trang "Không tìm thấy": không nằm trong routes để không hiện trên menu.
export const notFoundRoute = { key: 'not-found', href: '#/', label: 'Không tìm thấy trang', paths: [] }

// "#/san-pham?x=1" -> trang "products". "#/abc" lạ -> trang Không tìm thấy.
// Phần # không bắt đầu bằng "#/" (link email của Supabase "#access_token=…", neo "#main-content") vẫn là trang chủ.
export function routeFromHash(hash) {
  const path = hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  const found = routes.find((r) => r.paths.includes(path))
  if (found) return found
  return hash.startsWith('#/') && path ? notFoundRoute : routes[0]
}

// Trang chi tiết sản phẩm: "#/products/<mã sản phẩm>"; thêm "?v=<mã phân loại>" để chọn sẵn phân loại.
export const productHref = (slug, variantId = '') =>
  `#/products/${encodeURIComponent(slug)}${variantId ? `?v=${encodeURIComponent(variantId)}` : ''}`
export const productVariantFromHash = (hash) => new URLSearchParams(hash.split('?')[1] || '').get('v') || ''
export function productSlugFromHash(hash) {
  const [path, slug] = hash.replace(/^#\/?/, '').split('?')[0].split('/')
  return (path === 'products' || path === 'san-pham') && slug ? decodeURIComponent(slug) : ''
}

// Trang thanh toán QR của 1 đơn: "#/pay/<mã đơn>".
export const payHref = (code) => `#/pay/${encodeURIComponent(code)}`
export function payCodeFromHash(hash) {
  const [path, code] = hash.replace(/^#\/?/, '').split('?')[0].split('/')
  return (path === 'pay' || path === 'thanh-toan') && code ? decodeURIComponent(code).toUpperCase() : ''
}

// Sau khi đăng ký / đăng nhập / đăng xuất: về trang chủ, bỏ hết phần thừa trên đường dẫn (?..., trang cũ).
export function goHome() {
  window.location.replace(`${window.location.pathname}#/`)
}

// Trang quay lại sau khi đăng nhập / đăng ký: "?next=cart" (từ giỏ hàng) hoặc "?next=#/products/..." (vừa bấm thêm vào giỏ).
export function nextFromHash(hash = window.location.hash) {
  const next = new URLSearchParams(hash.split('?').slice(1).join('?')).get('next') || ''
  if (next === 'cart') return '#/cart'
  return next.startsWith('#/') ? next : ''
}
export function goAfterAuth() {
  window.location.replace(`${window.location.pathname}${nextFromHash() || '#/'}`)
}
// Khách chưa đăng nhập bấm mua hàng: sang trang đăng nhập, xong thì quay lại next (mặc định là trang đang xem).
export function goLogin(next = '') {
  if (/^#\/(login|register)\b/.test(window.location.hash)) return
  window.location.hash = `#/login?next=${encodeURIComponent(next || window.location.hash || '#/')}`
}
