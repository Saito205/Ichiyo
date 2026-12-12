// Nhớ vị trí cuộn của từng trang đã xem: bấm Quay lại từ trang sản phẩm thì về đúng chỗ đang lướt.
// Mỗi lần chuyển trang được gắn 1 mã trong history.state; mã đã có sẵn nghĩa là khách bấm Quay lại / Tiến tới.
const scrolls = new Map()
let current = ''

export function mergeHistoryState(change) {
  try {
    window.history.replaceState({ ...window.history.state, ...change }, '')
  } catch {
    // Trình duyệt giới hạn số lần ghi: bỏ qua, chỉ mất phần nhớ vị trí.
  }
}

// Gọi khi vừa tới 1 trang. Trả về vị trí cần cuộn tới (0 nếu là trang mới mở).
export function arrive() {
  const known = window.history.state?.navId
  current = known || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  if (!known) mergeHistoryState({ navId: current })
  return scrolls.get(current) || 0
}

export function trackScroll() {
  const before = window.history.scrollRestoration
  window.history.scrollRestoration = 'manual'
  const save = () => scrolls.set(current, window.scrollY)
  window.addEventListener('scroll', save, { passive: true })
  return () => {
    window.history.scrollRestoration = before
    window.removeEventListener('scroll', save)
  }
}
