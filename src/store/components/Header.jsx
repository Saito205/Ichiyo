import { useEffect, useLayoutEffect, useRef } from 'react'
import { accountsEnabled, useAuth } from '../../shared/auth.js'
import { site } from '../../shared/content.js'
import { CART_ADDED, useCart } from '../cart.js'
import { routes } from '../routes.js'
import AccountMenu from './AccountMenu.jsx'
import Icon from './Icon.jsx'
import ProductImage from './ProductImage.jsx'

// Chưa bật loại tiền nào thì ẩn mục Đổi tiền khỏi menu (tránh khách vào trang trống).
// Giỏ hàng + tài khoản có nút riêng ở bên phải.
const navRoutes = routes.filter((r) => !['cart', 'my-orders', 'pay', 'login', 'register', 'account', 'forgot-password', 'reset-password', 'change-password', 'change-email'].includes(r.key))
const cartRoute = routes.find((r) => r.key === 'cart')

// "Bong bóng" chạy tới nút đang chọn: mép đầu chạy trước, mép sau đuổi theo nên bong bóng bị kéo giãn.
function useNavBubble(activeIndex) {
  const navRef = useRef(null)
  const bubbleRef = useRef(null)
  const placedIndex = useRef(-1)

  useLayoutEffect(() => {
    const nav = navRef.current
    const bubble = bubbleRef.current
    if (!nav || !bubble) return undefined

    if (activeIndex === -1) {
      bubble.dataset.hidden = 'true' // đang ở trang khác (vd. Giỏ hàng)
      return undefined
    }

    let frame = 0
    // Bong bóng nằm đúng sau vòng tròn icon (không che nhãn chữ bên dưới).
    const place = () => {
      const icon = nav.querySelectorAll('.nav-item')[activeIndex]?.querySelector('.nav-icon')
      if (!icon) return
      const box = nav.getBoundingClientRect()
      const r = icon.getBoundingClientRect()
      bubble.style.top = `${r.top - box.top}px`
      bubble.style.height = `${r.height}px`
      bubble.style.left = `${r.left - box.left}px`
      bubble.style.right = `${box.right - r.right}px`
    }
    const placeInstantly = () => {
      bubble.dataset.ready = 'false'
      place()
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        bubble.dataset.ready = 'true'
      })
    }

    bubble.dataset.hidden = 'false'
    if (bubble.dataset.ready !== 'true' || placedIndex.current === -1) {
      placeInstantly() // lần đầu: đặt đúng chỗ, không chạy hiệu ứng
    } else if (placedIndex.current !== activeIndex) {
      bubble.dataset.dir = activeIndex > placedIndex.current ? 'right' : 'left'
      place()
      bubble.classList.remove('go')
      void bubble.offsetWidth // khởi động lại animation
      bubble.classList.add('go')
    }
    placedIndex.current = activeIndex

    let firstCall = true // ResizeObserver luôn báo 1 lần ngay khi bắt đầu quan sát: bỏ qua để không cắt hiệu ứng
    const observer = new ResizeObserver(() => {
      if (firstCall) firstCall = false
      else placeInstantly()
    })
    observer.observe(nav)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [activeIndex])

  return { navRef, bubbleRef }
}

// Nút giỏ hàng rung nhẹ mỗi khi có sản phẩm được thêm vào giỏ.
function useCartShake(selector = '.nav-icon') {
  const ref = useRef(null)
  useEffect(() => {
    const shake = () => {
      const icon = ref.current?.querySelector(selector)
      if (!icon) return
      icon.classList.remove('shake')
      void icon.offsetWidth // khởi động lại hiệu ứng nếu bấm liên tục
      icon.classList.add('shake')
    }
    window.addEventListener(CART_ADDED, shake)
    return () => window.removeEventListener(CART_ADDED, shake)
  }, [selector])
  return ref
}

// ---------- Thanh điều hướng dưới cùng (điện thoại) ----------
// 5 mục cố định; vạch mỏng phía trên chạy tới mục đang mở. Màn hình lớn dùng thanh trên cùng.
const ORDER_PAGES = ['my-orders', 'order', 'pay']
const ACCOUNT_PAGES = ['account', 'login', 'register', 'forgot-password', 'reset-password', 'change-password', 'change-email']

function BottomNav({ page, count }) {
  const { status } = useAuth()
  const signedIn = status === 'user'
  const cartRef = useCartShake('.bnav-icon')
  const items = [
    { key: 'home', href: '#/', label: 'Trang chủ', icon: 'home', on: page === 'home' },
    { key: 'products', href: '#/products', label: 'Sản phẩm', icon: 'products', on: page === 'products' },
    { key: 'cart', href: '#/cart', label: 'Giỏ hàng', icon: 'cart', on: page === 'cart', count },
    {
      key: 'orders',
      href: signedIn ? '#/my-orders' : '#/order',
      label: 'Đơn hàng',
      icon: 'orders',
      on: ORDER_PAGES.includes(page),
    },
    ...(accountsEnabled
      ? [{ key: 'account', href: signedIn ? '#/account' : '#/login', label: signedIn ? 'Tài khoản' : 'Đăng nhập', icon: 'user', on: ACCOUNT_PAGES.includes(page) }]
      : [{ key: 'guide', href: '#/guide', label: 'Hướng dẫn', icon: 'guide', on: page === 'guide' }]),
  ]
  const active = items.findIndex((i) => i.on)
  return (
    <nav className="bottom-nav" aria-label="Điều hướng" style={{ '--count': items.length, '--i': Math.max(active, 0) }}>
      <span className="bnav-bar" data-hidden={active === -1} aria-hidden="true" />
      {items.map((item) => (
        <a
          key={item.key}
          href={item.href}
          className={`bnav-item ${item.on ? 'active' : ''}`}
          aria-current={item.on ? 'page' : undefined}
          aria-label={item.count > 0 ? `${item.label}, ${item.count} sản phẩm` : undefined}
          ref={item.key === 'cart' ? cartRef : undefined}
        >
          <span className="bnav-icon">
            <Icon name={item.icon} size={24} />
            {item.count > 0 && (
              <span className="nav-badge" aria-hidden="true">
                {item.count > 99 ? '99+' : item.count}
              </span>
            )}
          </span>
          <span className="bnav-label" aria-hidden={item.count > 0 || undefined}>
            {item.label}
          </span>
        </a>
      ))}
    </nav>
  )
}

function NavLink({ route, page, count = 0, showLabel = true }) {
  const active = page === route.key
  return (
    <a
      href={route.href}
      className={`nav-item ${active ? 'active' : ''}`}
      aria-current={active ? 'page' : undefined}
      aria-label={count > 0 ? `${route.label}, ${count} sản phẩm` : route.label}
      title={route.label}
    >
      <span className="nav-icon">
        <Icon name={route.key} size={24} />
        {count > 0 && (
          <span className="nav-badge" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </span>
      {showLabel && (
        <span className="nav-label" aria-hidden="true">
          {route.label}
        </span>
      )}
    </a>
  )
}

export default function Header({ page = 'home' }) {
  const name = site.name || 'Ichiyo'
  const { count } = useCart()
  const cartRef = useCartShake()
  const { navRef, bubbleRef } = useNavBubble(navRoutes.findIndex((r) => r.key === page))

  return (
    <>
    <header className="site-header">
      <div className="wrap header-inner">
        <a href="#/" className="logo" aria-label={`Trang chủ ${name}`}>
          {site.logo ? (
            <ProductImage className="logo-image" src={site.logo} alt={name} thumb />
          ) : (
            <>
              <span className="logo-mark" aria-hidden="true">
                一
              </span>
              <span className="logo-name">{name}</span>
            </>
          )}
        </a>
        <nav className="site-nav" aria-label="Điều hướng chính" ref={navRef}>
          <span className="nav-bubble" ref={bubbleRef} data-hidden="true" aria-hidden="true" />
          {navRoutes.map((r) => (
            <NavLink key={r.key} route={r} page={page} />
          ))}
        </nav>
        <div className="header-cart" ref={cartRef}>
          <NavLink route={cartRoute} page={page} count={count} showLabel={false} />
          <AccountMenu page={page} />
        </div>
      </div>
    </header>
    {/* Để ngoài <header>: header có backdrop-filter nên phần tử fixed bên trong sẽ bị giữ trong header. */}
    <BottomNav page={page} count={count} />
    </>
  )
}
