import { useLayoutEffect } from 'react'

// Các khối trên trang "nảy" lên lần lượt khi chuyển trang (thẻ sản phẩm, tiêu đề, bộ lọc, trang chi tiết…).
// Chỉ chạy lúc vào trang; sản phẩm hiện thêm sau đó (đổi bộ lọc, sang trang 2) không nảy lại.
const TARGETS = [
  '.page-heading', '.hero-copy > *', '.hero-art', '.shelf-card', '.home-grid > .card', '.spotlight',
  '.pd-gallery', '.pd-info > *', '.pd-desc', '.account-hero',
  '.catalog-filters', '.results-heading', '.product-grid > .card', '.pagination',
  '.cart-item', '.cart-total', '.order-form', '.lookup-form', '.lookup-result', '.my-order',
  '.account-card', '.empty', '.auth-hero', '.auth-body > *',
].join(', ')
const STEP_MS = 45 // khoảng cách giữa 2 khối
const MAX_STEPS = 14 // khối thứ 15 trở đi nảy cùng lúc để trang không phải chờ lâu

export default function usePagePop(ref, key) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const els = [...root.querySelectorAll(TARGETS)]
    els.forEach((el, i) => {
      el.style.setProperty('--pop-delay', `${Math.min(i, MAX_STEPS) * STEP_MS}ms`)
      el.classList.add('pop-in')
      // Bỏ lớp khi xong để không đè lên hiệu ứng rê chuột (transform) của thẻ.
      el.addEventListener('animationend', () => el.classList.remove('pop-in'), { once: true })
    })
    return () => els.forEach((el) => el.classList.remove('pop-in'))
  }, [ref, key])
}
