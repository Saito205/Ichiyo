import { site } from '../../shared/content.js'
import { AuthScene } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import ProductImage from '../components/ProductImage.jsx'

// Khung chung cho Đăng nhập / Đăng ký / Quên mật khẩu / Đổi mật khẩu / Đổi email:
// minh họa vườn hoa phía trên, logo tiệm nổi giữa, lời chào to kiểu "Hi!", form bo tròn mềm.
export function AuthShell({ title, intro, hi = 'Hi!', back = '#/', children, footer }) {
  return (
    <section className="wrap auth-page">
      <div className="auth-card">
        <div className="auth-hero">
          <AuthScene />
          <a href={back} className="auth-back" aria-label="Quay lại">
            <Icon name="arrow" size={20} />
          </a>
          <span className="auth-logo" aria-hidden="true">
            {site.logo ? <ProductImage src={site.logo} sizes="96px" /> : <span className="auth-logo-mark">一</span>}
          </span>
        </div>
        <div className="auth-body">
          <div className="auth-head">
            <span className="auth-hi" aria-hidden="true">{hi}</span>
            <h1>{title}</h1>
            {intro && <p>{intro}</p>}
          </div>
          {children}
          {footer && <p className="auth-switch">{footer}</p>}
        </div>
      </div>
    </section>
  )
}

export function SignedInNotice() {
  return (
    <AuthShell title="Bạn đã đăng nhập" hi="Yay!" intro="Bạn đang đăng nhập rồi, có thể tiếp tục mua sắm.">
      <a href="#/" className="btn auth-submit">
        Tiếp tục
      </a>
    </AuthShell>
  )
}
