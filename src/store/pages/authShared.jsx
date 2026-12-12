import { site } from '../../shared/content.js'
import { AuthScene, Sparkle } from '../components/Garden.jsx'
import Icon from '../components/Icon.jsx'
import ProductImage from '../components/ProductImage.jsx'

// Khung chung cho Đăng nhập / Đăng ký / Quên mật khẩu / Đổi mật khẩu / Đổi email (theo bản Figma "Vườn nắng"):
// máy tính chia đôi (vườn hoa + logo bên trái, form bên phải), điện thoại vườn hoa phía trên, form bo vòm bên dưới.
// done: màn báo thành công (huy hiệu dấu tích xanh thay cho lời chào).
const BACK_LABELS = { '#/': 'Về trang chủ', '#/security': 'Về Đăng nhập & bảo mật', '#/login': 'Về đăng nhập' }

export function AuthShell({ title, intro, hi = 'Hi!', back = '#/', children, footer, done = false }) {
  const backLabel = BACK_LABELS[back] || 'Quay lại'
  return (
    <section className="auth-page">
      <div className="auth-card">
        <div className="auth-hero">
          <AuthScene />
          <a href={back} className="auth-back" aria-label={backLabel}>
            <Icon name="arrow" size={18} />
            <span>{backLabel}</span>
          </a>
          <span className="auth-logo" aria-hidden="true">
            {site.logo ? <ProductImage src={site.logo} sizes="(min-width: 900px) 320px, 180px" /> : <span className="auth-logo-mark">一</span>}
          </span>
          {site.tagline && <p className="auth-tagline">{site.tagline} ✿</p>}
        </div>
        <div className="auth-body">
          {done && (
            <span className="auth-done" aria-hidden="true">
              <Icon name="check" size={44} />
            </span>
          )}
          <div className="auth-head">
            {!done && (
              <span className="auth-hi" aria-hidden="true">
                {hi}
                <Sparkle size={24} />
              </span>
            )}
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
