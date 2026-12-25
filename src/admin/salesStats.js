import { normalizeVariants, parseStock } from '../shared/price.js'

// Tính số liệu bán hàng từ danh sách đơn (hàm admin_orders). Chỉ tính đơn tiệm đã xác nhận hoặc đã gửi;
// doanh thu = tiền hàng theo giá lúc đặt trừ tiền voucher, không gồm phí ship.
const SOLD = new Set(['da_xac_nhan', 'da_gui'])
const WAITING = new Set(['cho_thanh_toan', 'cho_xac_nhan'])
export const LOW_STOCK = 5

export const RANGES = [
  ['7d', '7 ngày'],
  ['30d', '30 ngày'],
  ['12m', '12 tháng'],
]

const day = (d, shift = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift)
const month = (d, shift = 0) => new Date(d.getFullYear(), d.getMonth() + shift, 1)

// Các cột của biểu đồ: 7 / 30 ngày gần nhất (tính cả hôm nay) hoặc 12 tháng gần nhất.
function makeBuckets(range, now) {
  const byMonth = range === '12m'
  const count = byMonth ? 12 : range === '7d' ? 7 : 30
  const at = (i) => (byMonth ? month(now, i) : day(now, i))
  return Array.from({ length: count }, (_, i) => {
    const start = at(i - count + 1)
    return {
      start,
      end: at(i - count + 2),
      label: byMonth ? `T${start.getMonth() + 1}` : `${start.getDate()}/${start.getMonth() + 1}`,
      name: byMonth
        ? `Tháng ${start.getMonth() + 1}/${start.getFullYear()}`
        : start.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' }),
      revenue: 0,
      orders: 0,
    }
  })
}

const goods = (order) =>
  (order.items || []).reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0) - (order.discount || 0)

export function salesStats(orders, range, now = new Date()) {
  const buckets = makeBuckets(range, now)
  const from = buckets[0].start
  const to = buckets.at(-1).end
  // Kỳ liền trước, cùng độ dài, để so tăng / giảm.
  const prevFrom = range === '12m' ? month(from, -12) : day(from, -buckets.length)
  const best = new Map()
  let previous = 0
  let pieces = 0
  for (const order of orders) {
    if (!SOLD.has(order.status)) continue
    const at = new Date(order.created_at)
    const money = goods(order)
    if (at >= prevFrom && at < from) previous += money
    if (at < from || at >= to) continue
    const bucket = buckets.find((b) => at >= b.start && at < b.end)
    bucket.revenue += money
    bucket.orders += 1
    for (const i of order.items || []) {
      const qty = Number(i.quantity) || 0
      const key = `${i.slug}|${i.variantId || ''}`
      const row = best.get(key) || { key, title: i.title, variant: i.variant || '', quantity: 0, revenue: 0 }
      row.quantity += qty
      row.revenue += (Number(i.price) || 0) * qty
      pieces += qty
      best.set(key, row)
    }
  }
  const revenue = buckets.reduce((sum, b) => sum + b.revenue, 0)
  const count = buckets.reduce((sum, b) => sum + b.orders, 0)
  return {
    buckets,
    revenue,
    count,
    pieces,
    average: count ? Math.round(revenue / count) : 0,
    change: previous > 0 ? Math.round(((revenue - previous) / previous) * 100) : null,
    waiting: orders.filter((o) => WAITING.has(o.status)).length,
    best: [...best.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 5),
  }
}

// Món / phân loại sắp hết (còn từ 5 trở xuống), đã hết, hoặc có khách đang chờ. waiting: Map "slug|phân loại" -> số khách.
export function stockAlerts(products, waiting = new Map()) {
  const rows = []
  for (const { slug, data } of products) {
    const variants = normalizeVariants(data.variants)
    const list = variants.length ? variants : [{ id: '', label: '', stock: parseStock(data.stock), soldOut: false }]
    for (const v of list) {
      const soldOut = Boolean(data.soldOut || v.soldOut || v.stock === 0)
      const wait = waiting.get(`${slug}|${v.id}`) || 0
      if (!soldOut && !wait && (v.stock === null || v.stock > LOW_STOCK)) continue
      rows.push({ key: `${slug}|${v.id}`, title: data.title, variant: v.label, stock: v.stock, soldOut, waiting: wait })
    }
  }
  return rows.sort((a, b) => b.waiting - a.waiting || Number(b.soldOut) - Number(a.soldOut) || (a.stock ?? 0) - (b.stock ?? 0))
}

// Mốc trên cùng của trục: số tròn gần nhất (1, 2, 5 × 10ⁿ) để chia đôi vẫn đẹp.
export function niceMax(value) {
  if (value <= 0) return 0
  const unit = 10 ** Math.floor(Math.log10(value))
  return [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= value)
}

// 1250000 -> "1,25tr", 350000 -> "350k" (nhãn ngắn trên trục).
export function shortMoney(value) {
  if (value >= 1e6) return `${(value / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr`
  if (value >= 1e3) return `${(value / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k`
  return String(value)
}
