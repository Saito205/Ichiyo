import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { accountsEnabled, initialOf, signOut, useAuth } from '../../shared/auth.js'
import { goHome } from '../routes.js'
import CuteIcon from './CuteIcon.jsx'
import Icon from './Icon.jsx'

// Điện thoại: nút tròn ở góc trên bên trái.
// - Chưa đăng nhập: icon mặt cười; ngăn kéo có Đăng nhập, Tạo tài khoản, Tra cứu đơn.
// - Đã đăng nhập: chữ cái đầu của tên; ngăn kéo có thông tin + các mục tài khoản.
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

  const signedIn = status === 'user'
  const name = signedIn ? profile?.full_name || user.user_metadata?.full_name || '' : ''
  const initial = signedIn ? initialOf(name, user.email) : null
  const close = () => setOpen(false)
  const items = signedIn
    ? [
        { href: '#/account', icon: 'user', label: 'Tài khoản của tôi', on: page === 'account' },
        { href: '#/my-orders', icon: 'orders', label: 'Đơn hàng của tôi', on: page === 'my-orders' },
        { href: '#/security', icon: 'lock', label: 'Đăng nhập & bảo mật', on: page === 'security' },
        ...(isAdmin ? [{ href: '#/admin', icon: 'settings', label: 'Trang quản trị' }] : []),
      ]
    : [
        { href: '#/login', icon: 'user', label: 'Đăng nhập', on: page === 'login' },
        { href: '#/register', icon: 'plus', label: 'Tạo tài khoản', on: page === 'register' },
        { href: '#/order', icon: 'order', label: 'Tra cứu đơn hàng', on: page === 'order' },
      ]

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`drawer-trigger ${signedIn ? '' : 'guest'}`}
        aria-busy={status === 'loading' || undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={signedIn ? `Mở menu tài khoản${name ? ` của ${name}` : ''}` : 'Mở menu đăng nhập'}
        onClick={() => setOpen(true)}
      >
        {signedIn ? initial : <CuteIcon name="user" size={30} />}
      </button>
      {/* Chữ nhỏ dưới nút (chỉ hiện trên điện thoại) để khách biết nút này là gì */}
      <span className="corner-label" aria-hidden="true" onClick={() => setOpen(true)}>
        {signedIn ? 'Tài khoản' : 'Đăng nhập'}
      </span>
      {open &&
        createPortal(
          <div className="drawer-layer">
            <button type="button" className="drawer-scrim" aria-label="Đóng menu" tabIndex={-1} onClick={close} />
            <aside className="account-drawer" role="dialog" aria-modal="true" aria-label="Menu tài khoản" ref={panelRef}>
              <div className="drawer-who">
                <span className="drawer-avatar" aria-hidden="true">
                  {signedIn ? initial : <CuteIcon name="user" size={44} />}
                </span>
                <strong>{signedIn ? name || 'Bạn ơi' : 'Chào bạn!'}</strong>
                <span>{signedIn ? user.email : 'Đăng nhập để lưu đơn hàng và địa chỉ'}</span>
              </div>
              <nav className="drawer-list" aria-label="Tài khoản">
                {items.map((it) => (
                  <a key={it.href} href={it.href} className={it.on ? 'on' : undefined} aria-current={it.on ? 'page' : undefined}>
                    <span className="drawer-ico">
                      <Icon name={it.icon} size={20} />
                    </span>
                    {it.label}
                  </a>
                ))}
                {signedIn && (
                <button
                  type="button"
                  className="drawer-logout"
                  onClick={() => {
                    close()
                    signOut().finally(goHome)
                  }}
                >
                  <span className="drawer-ico">
                    <Icon name="logout" size={20} />
                  </span>
                  Đăng xuất
                </button>
                )}
              </nav>
            </aside>
          </div>,
          // Đặt trong .storefront để dùng chung biến màu của giao diện.
          document.querySelector('.storefront') || document.body,
        )}
    </>
  )
}
