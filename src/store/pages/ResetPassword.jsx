import { useState } from 'react'
import { accountsEnabled, passwordProblem, resetPassword, useAuth } from '../../shared/auth.js'
import PasswordInput from '../components/PasswordInput.jsx'
import { AuthShell } from './authShared.jsx'

// Đặt mật khẩu mới, chỉ vào được khi đã có phiên đặt lại mật khẩu (recovery):
// nhập đúng mã OTP ở trang Quên mật khẩu (hoặc mở link đặt lại trong email).
export default function ResetPassword() {
  const { status, recovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đặt lại mật khẩu">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'loading') return <AuthShell title="Đặt lại mật khẩu">Đang kiểm tra…</AuthShell>
  if (done) {
    return (
      <AuthShell done title="Đã đổi mật khẩu" intro="Từ giờ bạn đăng nhập bằng mật khẩu mới nhé.">
        <a href="#/" className="btn auth-submit">
          Tiếp tục mua sắm
        </a>
      </AuthShell>
    )
  }
  if (status !== 'user' || !recovery) {
    const expired = /[?&]expired=1/.test(window.location.hash)
    return (
      <AuthShell
        hi="Oops!"
        title="Chưa đặt lại được mật khẩu"
        intro={
          expired
            ? 'Link đặt lại mật khẩu đã hết hạn hoặc đã được dùng rồi.'
            : 'Hãy bắt đầu lại từ trang Quên mật khẩu để nhận mã xác nhận.'
        }
      >
        <a href="#/forgot-password" className="btn auth-submit">
          Tới trang Quên mật khẩu
        </a>
      </AuthShell>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    const problem = passwordProblem(password) || (password !== confirm ? 'Hai lần nhập mật khẩu chưa giống nhau.' : '')
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      await resetPassword(password)
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell hi="New!" title="Đặt mật khẩu mới" intro="Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.">
      <form className="auth-form" onSubmit={submit} noValidate>
        <PasswordInput label="Mật khẩu mới" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordInput label="Nhập lại mật khẩu mới" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn auth-submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
        </button>
      </form>
    </AuthShell>
  )
}
