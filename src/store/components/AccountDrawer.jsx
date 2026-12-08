import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { accountsEnabled, initialOf, signOut, useAuth } from '../../shared/auth.js'
import { goHome } from '../routes.js'
import CuteIcon from './CuteIcon.jsx'

// Điện thoại: nút tròn ở góc trên bên trái.
// - Chưa đăng nhập: icon mặt cười, bấm sang trang Đăng nhập.
// - Đã đăng nhập: chữ cái đầu của tên; bấm mở ngăn kéo trượt từ trái (thông tin + các mục tài khoản).
// Ngăn kéo được đưa ra ngoài header (portal) vì header có backdrop-filter sẽ giam phần tử fixed bên trong.
export default function AccountDrawer({ page }) {
  const { status, user, profile, isAdmin } = useAuth()
  const [open, setOpen] = useState(false)
  const panelRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const close = () => setOpen(false)
    document.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', close)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector('a, button')?.focus()
    const opener = buttonRef.current
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', close)
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [open])

  if (!accountsEnabled) return null

  if (status !== 'user') {
    const active = page === 'login' || page === 'register'
    return (
      <a
        href="#/login"
        className={`drawer-trigger guest ${active ? 'active' : ''}`}
        aria-label="Đăng nhập / Đăng ký"
        aria-busy={status === 'loading' || undefined}
      >
        <CuteIcon name="user" size={30} />
      </a>
    )
  }

  const name = profile?.full_name || user.user_metadata?.full_name || ''
  const initial = initialOf(name, user.email)
  const close = () => setOpen(false)
  const items = [
    { href: '#/account', icon: 'user', label: 'Tài khoản của tôi', on: ['account', 'change-password', 'change-email'].includes(page) },
    { href: '#/my-orders', icon: 'orders', label: 'Đơn hàng của tôi', on: page === 'my-orders' },
    { href: '#/order', icon: 'order', label: 'Tra cứu đơn hàng', on: page === 'order' },
    { href: '#/guide', icon: 'guide', label: 'Hướng dẫn mua hàng', on: page === 'guide' },
    ...(isAdmin ? [{ href: '#/admin', icon: 'settings', label: 'Trang quản trị' }] : []),
  ]

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="drawer-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Mở menu tài khoản${name ? ` của ${name}` : ''}`}
        onClick={() => setOpen(true)}
      >
        {initial}
      </button>
      {open &&
        createPortal(
          <div className="drawer-layer">
            <button type="button" className="drawer-scrim" aria-label="Đóng menu" tabIndex={-1} onClick={close} />
            <aside className="account-drawer" role="dialog" aria-modal="true" aria-label="Menu tài khoản" ref={panelRef}>
              <div className="drawer-who">
                <span className="drawer-avatar" aria-hidden="true">
                  {initial}
                </span>
                <strong>{name || 'Bạn ơi'}</strong>
                <span>{user.email}</span>
              </div>
              <nav className="drawer-list" aria-label="Tài khoản">
                {items.map((it) => (
                  <a key={it.href} href={it.href} className={it.on ? 'on' : undefined} aria-current={it.on ? 'page' : undefined}>
                    <CuteIcon name={it.icon} size={24} />
                    {it.label}
                  </a>
                ))}
                <button
                  type="button"
                  className="drawer-logout"
                  onClick={() => {
                    close()
                    signOut().finally(goHome)
                  }}
                >
                  <CuteIcon name="logout" size={24} />
                  Đăng xuất
                </button>
              </nav>
            </aside>
          </div>,
          // Đặt trong .storefront để dùng chung biến màu của giao diện.
          document.querySelector('.storefront') || document.body,
        )}
    </>
  )
}
