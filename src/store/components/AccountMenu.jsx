import { useEffect, useRef, useState } from 'react'
import { accountsEnabled, initialOf, signOut, useAuth } from '../../shared/auth.js'
import { goHome } from '../routes.js'
import Icon from './Icon.jsx'

// Nút bên phải giỏ hàng: chưa đăng nhập → "Đăng nhập"; đã đăng nhập → vòng tròn chữ cái đầu của tên + menu.
export default function AccountMenu({ page }) {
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
          <Icon name="user" size={24} />
        </span>
      </a>
    )
  }

  const name = profile?.full_name || user.user_metadata?.full_name || ''
  return (
    <div className="account-menu" ref={boxRef}>
      <button
        type="button"
        className="account-avatar"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tài khoản${name ? ` của ${name}` : ''}`}
        title={name || user.email}
        onClick={() => setOpen((o) => !o)}
      >
        {initialOf(name, user.email)}
      </button>
      {open && (
        <div className="account-dropdown" role="menu">
          <div className="account-who">
            <strong>{name || 'Tài khoản'}</strong>
            <span>{user.email}</span>
          </div>
          {isAdmin && (
            <a href="#/admin" role="menuitem" className="account-admin">
              <Icon name="settings" size={18} /> Trang quản trị
            </a>
          )}
          <a href="#/account" role="menuitem">
            <Icon name="user" size={18} /> Tài khoản
          </a>
          <a href="#/my-orders" role="menuitem">
            <Icon name="orders" size={18} /> Đơn hàng của tôi
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              signOut().finally(goHome)
            }}
          >
            <Icon name="logout" size={18} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}
