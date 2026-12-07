import { useState } from 'react'
import { accountsEnabled, customerEmailExists, isValidEmail, setResetEmail } from '../../shared/auth.js'
import { AuthShell } from './authShared.jsx'

// Quên mật khẩu (BẢN TẠM — chưa có email để gửi OTP):
//   Bước 1: nhập email → kiểm tra có tài khoản khách không.
//   Bước 2 (sau này, khi có email): gửi mã OTP về email và cho khách nhập để xác minh.
//   Bước 3: sang trang đặt mật khẩu mới cho email đó (#/reset-password).
// Hiện bỏ qua bước OTP: email đúng là sang thẳng bước đặt mật khẩu mới.
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Quên mật khẩu">Tiệm chưa mở chức năng tài khoản.</AuthShell>

  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(email)) return setError('Hãy nhập đúng email bạn dùng để đăng nhập.')
    setBusy(true)
    setError('')
    try {
      if (!(await customerEmailExists(email))) {
        setError('Không tìm thấy tài khoản khách với email này. Kiểm tra lại giúp bạn nhé.')
        return
      }
      // TODO: khi có email, chèn bước gửi + nhập OTP ở đây trước khi cho đặt mật khẩu mới.
      setResetEmail(email)
      window.location.hash = '#/reset-password'
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Quên mật khẩu"
      intro="Nhập email đăng nhập của bạn để đặt lại mật khẩu."
      footer={
        <>
          Nhớ ra rồi? <a href="#/login">Đăng nhập</a>
        </>
      }
    >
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
          {busy ? 'Đang kiểm tra…' : 'Tiếp tục'}
        </button>
      </form>
    </AuthShell>
  )
}
