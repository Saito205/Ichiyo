import { useState } from 'react'
import { accountsEnabled, isValidEmail, requestPasswordReset } from '../../shared/auth.js'
import { AuthShell } from './authShared.jsx'

// Quên mật khẩu: gửi link đặt lại mật khẩu về email.
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Quên mật khẩu">Tiệm chưa mở chức năng tài khoản.</AuthShell>

  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(email)) return setError('Hãy nhập đúng email bạn dùng để đăng nhập.')
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Quên mật khẩu"
      intro={sent ? '' : 'Nhập email đăng nhập, tiệm sẽ gửi cho bạn link để đặt mật khẩu mới.'}
      footer={
        <>
          Nhớ ra rồi? <a href="#/login">Đăng nhập</a>
        </>
      }
    >
      {sent ? (
        <div className="auth-sent" role="status">
          <p>
            Nếu <strong>{email.trim()}</strong> có tài khoản ở tiệm, bạn sẽ nhận được email kèm link đặt lại mật khẩu
            trong vài phút.
          </p>
          <p className="account-muted">Không thấy thư? Kiểm tra mục Thư rác / Quảng cáo, hoặc gửi lại sau ít phút.</p>
          <button type="button" className="btn btn-outline auth-submit" onClick={() => setSent(false)}>
            Gửi lại
          </button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <label className="order-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {error && (
            <p className="order-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn auth-submit" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi link đặt lại mật khẩu'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
