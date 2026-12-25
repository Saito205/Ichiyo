// Đơn hàng lưu trên Supabase (bảng + quy tắc bảo mật: supabase/orders.sql).
// Thư viện Supabase chỉ được tải khi cần (đặt hàng, tra cứu, tab Đơn hàng) để trang web mở nhanh.

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const ordersEnabled = Boolean(URL && KEY)

let clientPromise = null
export function getSupabase() {
  if (!ordersEnabled) return Promise.reject(new Error('Chưa cấu hình Supabase (xem file .env).'))
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL, KEY))
  return clientPromise
}

// Tiệm đổi trạng thái bằng tay (supabase/order-flow.sql). Không nối với đơn vị giao hàng nên dừng ở "Đã gửi đơn".
export const ORDER_STATUSES = [
  ['cho_thanh_toan', 'Chờ thanh toán'],
  ['cho_xac_nhan', 'Chờ xác nhận'],
  ['da_xac_nhan', 'Đã xác nhận'],
  ['da_gui', 'Đã gửi đơn'],
  ['cho_duyet_huy', 'Chờ duyệt hủy'],
  ['da_huy', 'Đã hủy'],
]
// Đơn vị vận chuyển (hiện chỉ có SPX). Đơn chưa ghi đơn vị thì mặc định Shopee Express.
const CARRIERS = { spx: 'SPX (Shopee Express)' }
export const carrierLabel = (carrier) => CARRIERS[carrier] || CARRIERS.spx

// Các bước bình thường của 1 đơn (hiện thành thanh tiến trình). Đơn QR bắt đầu ở "Chờ thanh toán".
export const orderSteps = (order) => [order?.payment_method === 'qr' ? 'cho_thanh_toan' : 'cho_xac_nhan', 'da_xac_nhan', 'da_gui']
// Đơn còn xin hủy được (tiệm chưa gửi hàng).
export const canRequestCancel = (order) => ['cho_thanh_toan', 'cho_xac_nhan', 'da_xac_nhan'].includes(order?.status)
export const statusLabel = (status) => ORDER_STATUSES.find(([key]) => key === status)?.[1] || status

// cod: đơn chờ tiệm xác nhận. qr: khách quét mã VietQR chuyển khoản, tiệm xác nhận khi thấy tiền về
// (supabase/qr-payment.sql).
export const PAYMENT_METHODS = [
  ['cod', 'Thanh toán khi nhận hàng (COD)'],
  ['qr', 'Chuyển khoản qua mã QR'],
]
export const paymentLabel = (method) => PAYMENT_METHODS.find(([key]) => key === method)?.[1] || PAYMENT_METHODS[0][1]

export const cleanPhone = (value) => String(value || '').replace(/\D/g, '')
// 10 hoặc 11 số, bắt đầu bằng 0 (khớp với kiểm tra trong supabase/accounts.sql).
export const isValidPhone = (value) => /^0\d{9,10}$/.test(cleanPhone(value))

// Lỗi từ máy chủ: lỗi do hàm đặt hàng tự báo (tiếng Việt) thì hiện nguyên văn, lỗi khác thì báo chung.
export function friendlyError(error) {
  const message = error?.message || ''
  if (/[À-ỹ]/.test(message)) return new Error(message)
  if (/fetch|network/i.test(message)) return new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.')
  return new Error('Có lỗi xảy ra, bạn thử lại sau hoặc nhắn tin cho tiệm nhé.')
}

export async function placeOrder({ name, phone, address, note, items, total, payment = 'cod', voucher = '' }) {
  const supabase = await getSupabase()
  const args = { p_name: name, p_phone: phone, p_address: address, p_note: note, p_items: items, p_total: total }
  if (voucher) args.p_voucher = voucher // supabase/vouchers.sql
  let { data, error } = await supabase.rpc('place_order', { ...args, p_payment: payment })
  // Database chưa chạy supabase/payments.sql: đơn COD vẫn đặt được bằng hàm cũ.
  if (error?.code === 'PGRST202' && payment === 'cod' && !voucher) ({ data, error } = await supabase.rpc('place_order', args))
  // Hết / thiếu hàng (khách khác vừa mua): tải lại tồn kho để giỏ hiện đúng số còn.
  if (error && /Không đủ hàng/.test(error.message || '')) import('./stock.js').then((m) => m.loadStock({ force: true }))
  if (error) throw friendlyError(error)
  return data
}

// Các đơn của khách đang đăng nhập (mới nhất trước).
export async function myOrders(userId, limit = 50) {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw friendlyError(error)
  return data || []
}

export async function getOrder(code, phone) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_order', { p_code: code, p_phone: cleanPhone(phone) })
  if (error) throw friendlyError(error)
  return data
}

// Khách xin hủy đơn (cần đúng mã đơn + SĐT): đơn chuyển sang "Chờ duyệt hủy".
export async function requestCancel(code, phone, reason) {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc('request_cancel', { p_code: code, p_phone: cleanPhone(phone), p_reason: reason })
  if (error) throw friendlyError(error)
}

// Món hết hàng: ghi email khách, có hàng lại thì máy chủ tự gửi 1 thư báo (supabase/restock.sql).
export async function requestRestock(slug, variantId, email) {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc('request_restock', { p_slug: slug, p_variant_id: variantId || '', p_email: email })
  if (error) throw friendlyError(error)
}

// Bản cũ từng lưu mã đơn + SĐT của các đơn vừa đặt trên máy (dễ lộ khi nhiều người dùng chung máy): xóa đi.
try {
  window.localStorage.removeItem('ichiyo-orders')
} catch {
  // Trình duyệt chặn lưu trữ: bỏ qua.
}

// ---------- Thanh toán QR ----------
// Đơn của khách đang đăng nhập theo mã (database chỉ trả về đơn của chính khách).
export async function myOrder(code) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from('orders').select('*').eq('code', String(code || '').toUpperCase()).maybeSingle()
  if (error) throw friendlyError(error)
  return data
}

// Tài khoản nhận tiền của tiệm (tiệm nhập trong trang quản trị). Chưa nhập thì account_no rỗng.
export async function paymentAccount() {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('payment_account')
  if (error) throw friendlyError(error)
  return data || {}
}

// Khách bấm "Tôi đã chuyển khoản": ghi lại thời điểm + email báo tiệm kiểm tra.
export async function claimQrPayment(code) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('claim_qr_payment', { p_code: code })
  if (error) throw friendlyError(error)
  return data
}
