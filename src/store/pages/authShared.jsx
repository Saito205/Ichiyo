import { afterLoginHref } from '../routes.js'

export function AuthShell({ title, intro, children, footer }) {
  return (
    <section className="wrap auth-page">
      <div className="auth-card">
        <div className="auth-head">
          <span className="eyebrow">Tài khoản</span>
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
        </div>
        {children}
        {footer && <p className="auth-switch">{footer}</p>}
      </div>
    </section>
  )
}

export function SignedInNotice() {
  return (
    <AuthShell title="Bạn đã đăng nhập" intro="Bạn đang đăng nhập rồi, có thể tiếp tục mua sắm.">
      <a href={afterLoginHref()} className="btn auth-submit">
        Tiếp tục
      </a>
    </AuthShell>
  )
}
