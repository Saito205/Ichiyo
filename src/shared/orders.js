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

export const ORDER_STATUSES = [
  ['moi', 'Mới đặt'],
  ['da_xac_nhan', 'Đã xác nhận'],
  ['dang_giao', 'Đang giao'],
  ['hoan_thanh', 'Hoàn thành'],
  ['da_huy', 'Đã hủy'],
]
export const statusLabel = (status) => ORDER_STATUSES.find(([key]) => key === status)?.[1] || status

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

export async function placeOrder({ name, phone, address, note, items, total }) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('place_order', {
    p_name: name,
    p_phone: phone,
    p_address: address,
    p_note: note,
    p_items: items,
    p_total: total,
  })
  if (error) throw friendlyError(error)
  return data
}

export async function getOrder(code, phone) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_order', { p_code: code, p_phone: cleanPhone(phone) })
  if (error) throw friendlyError(error)
  return data
}

// Các đơn đã đặt trên máy này (chỉ lưu trên máy khách) để trang Tra cứu điền sẵn.
const RECENT_KEY = 'ichiyo-orders'
export function recentOrders() {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY))
    return Array.isArray(list) ? list.filter((o) => o?.code && o?.phone).slice(0, 5) : []
  } catch {
    return []
  }
}
export function rememberOrder(code, phone) {
  try {
    const list = [{ code, phone: cleanPhone(phone) }, ...recentOrders().filter((o) => o.code !== code)]
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)))
  } catch {
    // Trình duyệt chặn lưu trữ: bỏ qua.
  }
}
