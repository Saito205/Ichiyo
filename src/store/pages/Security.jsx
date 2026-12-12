import { accountsEnabled, useAuth } from '../../shared/auth.js'
import { CardTitle } from './accountShared.jsx'

// Đăng nhập & bảo mật: mở từ menu avatar. Đổi email / mật khẩu ở trang riêng (#/change-email, #/change-password).
export default function Security() {
  const { status, user } = useAuth()

  let body
  if (!accountsEnabled) body = <div className="empty">Tiệm chưa mở chức năng tài khoản.</div>
  else if (status === 'loading') body = <div className="empty">Đang tải…</div>
  else if (status !== 'user') {
    body = (
      <div className="empty">
        <h2>Bạn chưa đăng nhập</h2>
        <p>Đăng nhập để đổi email hoặc mật khẩu.</p>
        <div className="empty-actions">
          <a href="#/login" className="btn">
            Đăng nhập
          </a>
        </div>
      </div>
    )
  } else {
    body = (
      <div className="account-card">
        <div className="account-card-head">
          <CardTitle as="h1" icon="lock" tint="lilac">
            Đăng nhập & bảo mật
          </CardTitle>
        </div>
        <dl className="security-list">
          <div className="security-row">
            <div>
              <dt>Email đăng nhập</dt>
              <dd>{user.email}</dd>
            </div>
            <a href="#/change-email" className="btn btn-outline btn-small" aria-label="Đổi email">
              Đổi
            </a>
          </div>
          <div className="security-row">
            <div>
              <dt>Mật khẩu</dt>
              <dd>••••••••</dd>
            </div>
            <a href="#/change-password" className="btn btn-outline btn-small" aria-label="Đổi mật khẩu">
              Đổi
            </a>
          </div>
        </dl>
      </div>
    )
  }
  return <section className="wrap account-page security-page">{body}</section>
}
