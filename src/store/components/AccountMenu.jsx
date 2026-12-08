import { useEffect, useRef, useState } from 'react'
import { accountsEnabled, initialOf, signOut, useAuth } from '../../shared/auth.js'
import { goHome } from '../routes.js'
import CuteIcon from './CuteIcon.jsx'

const ACCOUNT_PAGES = ['account', 'change-password', 'change-email']

// Nút bên phải giỏ hàng: chưa đăng nhập → "Đăng nhập"; đã đăng nhập → vòng tròn chữ cái đầu của tên + menu.
// variant="bottom": nút trên thanh điều hướng dưới (điện thoại), menu bật lên phía trên thanh.
export default function AccountMenu({ page, variant = 'top' }) {
  const { status, user, profile, isAdmin } = useAuth()
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  // Đóng menu khi bấm ra ngoài, nhấn Esc hoặc chuyển trang.
  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => !boxRef.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', close)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', close)
    }
  }, [open])

  if (!accountsEnabled) return null

  if (status !== 'user') {
    const active = page === 'login' || page === 'register'
    return (
      <a
        href="#/login"
        className={`nav-item account-link ${active ? 'active' : ''}`}
        aria-label="Đăng nhập / Đăng ký"
        title="Đăng nhập / Đăng ký"
        aria-busy={status === 'loading' || undefined}
      >
        <span className="nav-icon">
          <CuteIcon name="user" size={28} />
        </span>
      </a>
    )
  }

  const name = profile?.full_name || user.user_metadata?.full_name || ''
  const bottom = variant === 'bottom'
  return (
    <div className={`account-menu ${bottom ? 'account-menu-bottom' : ''}`} ref={boxRef}>
      <button
        type="button"
        className={bottom ? `bnav-item ${page && ACCOUNT_PAGES.includes(page) ? 'active' : ''}` : 'account-avatar'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tài khoản${name ? ` của ${name}` : ''}`}
        title={name || user.email}
        onClick={() => setOpen((o) => !o)}
      >
        {bottom ? (
          <span className="bnav-icon">
            <CuteIcon name="user" size={28} />
          </span>
        ) : (
          initialOf(name, user.email)
        )}
      </button>
      {open && (
        <div className="account-dropdown" role="menu">
          <div className="account-who">
            <strong>{name || 'Tài khoản'}</strong>
            <span>{user.email}</span>
          </div>
          {isAdmin && (
            <a href="#/admin" role="menuitem" className="account-admin">
              <CuteIcon name="settings" size={22} /> Trang quản trị
            </a>
          )}
          <a href="#/account" role="menuitem">
            <CuteIcon name="user" size={22} /> Tài khoản
          </a>
          <a href="#/my-orders" role="menuitem">
            <CuteIcon name="orders" size={22} /> Đơn hàng của tôi
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              signOut().finally(goHome)
            }}
          >
            <CuteIcon name="logout" size={22} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}
