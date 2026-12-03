import { asset } from '../../shared/content.js'

// Ảnh trong public/uploads có sẵn hai bản nhỏ tạo lúc build (xem scripts/content-assets.js):
// "/uploads/a.webp" -> "generated/thumbs/a.webp" (rộng 640px) và "generated/large/a.webp" (tối đa 1000×1000px).
const resized = (path, dir) =>
  /^\/?uploads\/[^/]+\.(webp|jpe?g|png)$/i.test(path || '')
    ? asset(`generated/${dir}/${path.split('/').pop().replace(/\.[^.]+$/, '')}.webp`)
    : ''

// Ảnh sản phẩm / logo / ảnh trang chủ; chưa có ảnh thì hiện chữ "一" làm ảnh tạm.
// thumb: dùng bản 640px. sizes: để trình duyệt tự chọn bản 640px hoặc 1000px theo khổ màn hình.
// Nếu bản nhỏ chưa có (ví dụ ảnh vừa tải lên, web chưa build lại) thì tự quay về ảnh gốc.
export default function ProductImage({ src, alt = '', placeholderClass = 'card-empty', thumb = false, sizes, ...imgProps }) {
  if (!src) {
    return (
      <span className={placeholderClass || undefined} aria-hidden="true">
        一
      </span>
    )
  }
  const full = asset(src)
  const small = resized(src, 'thumbs')
  const large = resized(src, 'large')
  const pick = !small ? { src: full } : thumb ? { src: small } : sizes ? { src: large, srcSet: `${small} 640w, ${large} 1000w`, sizes } : { src: large }
  return (
    <img
      {...pick}
      alt={alt}
      onError={(e) => {
        const img = e.currentTarget
        if (pick.src !== full && !img.dataset.fallback) {
          img.dataset.fallback = '1'
          img.removeAttribute('srcset')
          img.src = full
        }
      }}
      {...imgProps}
    />
  )
}

export function FeaturedBadge() {
  return (
    <span className="badge">
      <span className="dot" />
      Nổi bật
    </span>
  )
}

export function SoldOutBadge() {
  return <span className="badge badge-sold-out">Hết hàng</span>
}
