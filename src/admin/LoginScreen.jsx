import AdminBrand from './components/AdminBrand.jsx'
import AdminIcon from './components/AdminIcon.jsx'

export default function LoginScreen({ onLogin, error, style }) {
  return (
    <div className="qt-login" style={style}>
      <div className="qt-card qt-login-card">
        <AdminBrand />
        <h1>Quản trị nội dung</h1>
        <p>Đăng nhập bằng tài khoản GitHub có quyền ghi vào kho mã của website.</p>
        <button type="button" className="qt-btn" onClick={onLogin}>
          Đăng nhập bằng GitHub
        </button>
        {error && (
          <p className="qt-error" role="alert">
            {error}
          </p>
        )}
        <a href="#/" className="qt-back">
          <AdminIcon name="left" size={16} /> Quay lại cửa hàng
        </a>
      </div>
    </div>
  )
}
