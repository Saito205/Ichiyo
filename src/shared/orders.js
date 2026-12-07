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
  ['cho_xac_nhan', 'Chờ xác nhận'],
  ['da_xac_nhan', 'Đã xác nhận'],
  ['da_gui', 'Đã gửi đơn'],
  ['cho_duyet_huy', 'Chờ duyệt hủy'],
  ['da_huy', 'Đã hủy'],
]
// Đơn vị vận chuyển (hiện chỉ có SPX). Đơn chưa ghi đơn vị thì mặc định Shopee Express.
const CARRIERS = { spx: 'SPX (Shopee Express)' }
export const carrierLabel = (carrier) => CARRIERS[carrier] || CARRIERS.spx

// Các bước bình thường của 1 đơn (hiện thành thanh tiến trình).
export const ORDER_STEPS = ['cho_xac_nhan', 'da_xac_nhan', 'da_gui']
// Đơn còn xin hủy được (tiệm chưa gửi hàng).
export const canRequestCancel = (order) => ['cho_xac_nhan', 'da_xac_nhan'].includes(order?.status)
export const statusLabel = (status) => ORDER_STATUSES.find(([key]) => key === status)?.[1] || status

// cod: đơn chờ tiệm xác nhận. qr: đơn được xác nhận ngay (chưa có bước quét mã thật).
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

export async function placeOrder({ name, phone, address, note, items, total, payment = 'cod' }) {
  const supabase = await getSupabase()
  const args = { p_name: name, p_phone: phone, p_address: address, p_note: note, p_items: items, p_total: total }
  let { data, error } = await supabase.rpc('place_order', { ...args, p_payment: payment })
  // Database chưa chạy supabase/payments.sql: đơn COD vẫn đặt được bằng hàm cũ.
  if (error?.code === 'PGRST202' && payment === 'cod') ({ data, error } = await supabase.rpc('place_order', args))
  if (error) throw friendlyError(error)
  return data
}

// Các đơn của khách đang đăng nhập (mới nhất trước).
export async function myOrders(userId) {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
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

// Bản cũ từng lưu mã đơn + SĐT của các đơn vừa đặt trên máy (dễ lộ khi nhiều người dùng chung máy): xóa đi.
try {
  window.localStorage.removeItem('ichiyo-orders')
} catch {
  // Trình duyệt chặn lưu trữ: bỏ qua.
}
