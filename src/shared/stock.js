// Tồn kho nằm trên Supabase (bảng product_stock, xem supabase/stock.sql): tự trừ khi khách đặt,
// tự cộng lại khi đơn bị hủy / xóa. Ở đây chỉ đọc về rồi gắn vào sản phẩm (content.js applyStock).
// Dùng fetch thẳng (không tải thư viện Supabase) để trang mở nhanh.
import { useSyncExternalStore } from 'react'
import { applyStock } from './content.js'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

let version = 0
const listeners = new Set()
let inFlight = null
let loadedAt = 0

// Tải lại tồn kho (khi chuyển trang thì tối đa 30 giây/lần; vào giỏ hàng / vừa đặt đơn thì luôn tải).
// Lỗi / chưa chạy stock.sql: bỏ qua, web vẫn bán bình thường như chưa theo dõi tồn kho.
export function loadStock({ force = false } = {}) {
  if (!URL || !KEY) return Promise.resolve()
  if (!force && !inFlight && Date.now() - loadedAt < 30000) return Promise.resolve()
  loadedAt = Date.now()
  inFlight ??= fetch(`${URL}/rest/v1/product_stock?select=slug,variant_id,stock`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
    .then((res) => (res.ok ? res.json() : []))
    .then((rows) => {
      applyStock(new Map(rows.map((r) => [`${r.slug}|${r.variant_id || ''}`, r.stock])))
      version += 1
      listeners.forEach((l) => l())
    })
    .catch(() => {})
    .finally(() => {
      inFlight = null
    })
  return inFlight
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
// Đổi mỗi lần tồn kho được cập nhật: component dùng hook này sẽ vẽ lại với số mới.
export const useStockVersion = () => useSyncExternalStore(subscribe, () => version)
