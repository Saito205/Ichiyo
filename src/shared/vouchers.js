// Voucher giảm giá (bảng + quy tắc: supabase/vouchers.sql). Database tự kiểm tra và tính lại tiền giảm khi đặt hàng,
// các hàm ở đây chỉ để hiện cho khách / tiệm xem.
import { friendlyError, getSupabase } from './orders.js'
import { formatPrice } from './price.js'

// Số tiền giảm, chỉ tính trên tiền hàng (giống voucher_amount trong supabase/vouchers.sql).
export function voucherDiscount(voucher, goods) {
  if (!voucher || goods < (voucher.min_order || 0)) return 0
  if (voucher.kind !== 'percent') return Math.min(voucher.value, goods)
  return Math.min(Math.floor((goods * voucher.value) / 100), voucher.max_discount || goods)
}

// "Giảm 10%, tối đa 50.000 ₫" / "Giảm 20.000 ₫".
export function voucherLabel(voucher) {
  if (voucher.kind !== 'percent') return `Giảm ${formatPrice(voucher.value)}`
  return `Giảm ${voucher.value}%${voucher.max_discount ? `, tối đa ${formatPrice(voucher.max_discount)}` : ''}`
}

// "2026-12-31" -> "31/12/2026".
export const dayLabel = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

// Voucher không có ngày hết hạn thì dùng được mãi (tới khi tiệm tạm dừng / xóa).
export const expiryLabel = (voucher) => (voucher.expires_on ? `Hết hạn ${dayLabel(voucher.expires_on)}` : 'Không hết hạn')

// Hôm nay theo giờ Việt Nam: "2026-12-31" (database cũng tính ngày theo giờ Việt Nam).
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

// Các voucher khách đang đăng nhập dùng được (của riêng khách + voucher chung).
export async function myVouchers() {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('my_vouchers')
  if (error) throw friendlyError(error)
  return data || []
}

export async function findVoucher(code) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('find_voucher', { p_code: code })
  if (error) throw friendlyError(error)
  return data
}
