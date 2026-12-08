// Web dùng đường dẫn "#/..." nên tab đã mở từ trước không bao giờ tự tải lại, kể cả khi tiệm đã cập nhật code.
// Kiểm tra index.html trên máy chủ (khi quay lại tab, mỗi 5 phút): nếu file JS chính đã đổi tên (= có bản mới)
// thì tải lại trang ở lần chuyển trang tiếp theo, hoặc ngay nếu tab đang ẩn. Giỏ hàng lưu trên máy nên không mất.

const scriptName = (html) => html.match(/assets\/index-[\w-]+\.js/)?.[0] || ''

export function watchForNewBuild() {
  if (import.meta.env.DEV) return
  const current = scriptName(document.documentElement.innerHTML)
  if (!current) return
  let outdated = false
  let checking = false

  const check = async () => {
    if (outdated || checking) return
    checking = true
    try {
      const res = await fetch(`./index.html?v=${Date.now()}`, { cache: 'no-store' })
      const latest = res.ok ? scriptName(await res.text()) : ''
      if (latest && latest !== current) {
        outdated = true
        if (document.visibilityState === 'hidden') window.location.reload()
      }
    } catch {
      // Mất mạng: thử lại lần sau.
    }
    checking = false
  }

  window.addEventListener('hashchange', () => outdated && window.location.reload())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
    else if (outdated) window.location.reload()
  })
  setInterval(check, 5 * 60 * 1000)
}
