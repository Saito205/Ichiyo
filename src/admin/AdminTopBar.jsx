import AdminBrand from './components/AdminBrand.jsx'
import AdminIcon from './components/AdminIcon.jsx'

// Thanh trên cùng: nút quay lại cửa hàng + logo, các tab, ảnh đại diện và nút đăng xuất.
export default function AdminTopBar({ tabs, tab, onTab, user, saving, canLeave, onLogout, logo }) {
  const leave = (e) => {
    if (!canLeave()) e.preventDefault()
  }
  return (
    <header className="qt-top">
      <div className="qt-top-inner">
        <div className="qt-brand">
          <a href="#/" className="qt-back" onClick={leave} title="Quay lại cửa hàng">
            <AdminIcon name="left" size={16} /> <span className="qt-link-text">Quay lại</span>
          </a>
          <AdminBrand logo={logo} />
          <span className="qt-brand-name">Quản trị</span>
        </div>
        <nav className="qt-tabs" aria-label="Mục quản trị">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={saving}
              className={tab === t.id ? 'on' : ''}
              aria-current={tab === t.id ? 'page' : undefined}
              aria-label={t.label}
              title={t.label}
              onClick={() => onTab(t.id)}
            >
              <AdminIcon name={t.icon} size={16} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="qt-user">
          {user && <img src={user.avatar_url} alt={user.login} title={user.login} />}
          <button
            type="button"
            className="qt-icon-btn"
            disabled={saving}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={onLogout}
          >
            <AdminIcon name="logout" />
          </button>
        </div>
      </div>
    </header>
  )
}
