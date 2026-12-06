import AdminBrand from './components/AdminBrand.jsx'
import AdminIcon from './components/AdminIcon.jsx'

// Thanh điều hướng quản trị:
// - Máy tính: cột bên trái (logo → các mục → tài khoản, quay lại cửa hàng, đăng xuất).
// - Điện thoại: thanh gọn trên cùng + hàng mục vuốt ngang.
export default function AdminTopBar({ tabs, tab, onTab, user, saving, canLeave, onLogout, logo }) {
  const leave = (e) => {
    if (!canLeave()) e.preventDefault()
  }
  return (
    <aside className="qt-side">
      <div className="qt-side-head">
        <a href="#/" className="qt-brand" onClick={leave} title="Về cửa hàng">
          <AdminBrand logo={logo} />
        </a>
        <span className="qt-side-title">Quản trị</span>
        {/* Điện thoại: 2 nút nhỏ ngay trên thanh */}
        <div className="qt-side-mobile">
          <a href="#/" className="qt-icon-btn" onClick={leave} aria-label="Quay lại cửa hàng" title="Quay lại cửa hàng">
            <AdminIcon name="left" />
          </a>
          <button type="button" className="qt-icon-btn" disabled={saving} aria-label="Đăng xuất" title="Đăng xuất" onClick={onLogout}>
            <AdminIcon name="logout" />
          </button>
        </div>
      </div>

      <nav className="qt-tabs" aria-label="Mục quản trị">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={saving}
            className={tab === t.id ? 'on' : ''}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => onTab(t.id)}
          >
            <AdminIcon name={t.icon} size={18} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <div className="qt-side-foot">
        {user && (
          <div className="qt-side-user">
            {user.avatar_url && <img src={user.avatar_url} alt="" />}
            <span>
              <small>Đăng nhập GitHub</small>
              <strong>{user.login}</strong>
            </span>
          </div>
        )}
        <a href="#/" className="qt-side-link" onClick={leave}>
          <AdminIcon name="left" size={18} /> Quay lại cửa hàng
        </a>
        <button type="button" className="qt-side-link" disabled={saving} onClick={onLogout}>
          <AdminIcon name="logout" size={18} /> Đăng xuất
        </button>
      </div>
    </aside>
  )
}
