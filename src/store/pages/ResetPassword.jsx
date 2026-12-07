import { useState } from 'react'
import {
  accountsEnabled,
  clearResetEmail,
  getResetEmail,
  passwordProblem,
  resetPassword,
  resetPasswordForEmail,
  useAuth,
} from '../../shared/auth.js'
import PasswordInput from '../components/PasswordInput.jsx'
import { AuthShell } from './authShared.jsx'

// Đặt mật khẩu mới. Hai đường vào:
//   1) Từ trang Quên mật khẩu (đã nhập + kiểm tra email): đặt lại mật khẩu cho email đó (bản tạm, chưa OTP).
//   2) Từ link trong email (nếu cài SMTP): dùng phiên recovery của Supabase.
export default function ResetPassword() {
  const { status, recovery } = useAuth()
  const [resetEmail] = useState(getResetEmail) // email từ bước Quên mật khẩu (nếu có)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const direct = Boolean(resetEmail) && !recovery // đặt lại theo email đã nhập, không qua link

  if (!accountsEnabled) return <AuthShell title="Đặt lại mật khẩu">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'loading' && !direct) return <AuthShell title="Đặt lại mật khẩu">Đang kiểm tra link…</AuthShell>
  if (done) {
    return (
      <AuthShell title="Đã đổi mật khẩu" intro="Từ giờ bạn đăng nhập bằng mật khẩu mới nhé.">
        <a href="#/login" className="btn auth-submit">
          Đăng nhập
        </a>
      </AuthShell>
    )
  }
  // Không có email đã nhập và cũng không có phiên recovery → vào thẳng trang này không hợp lệ.
  if (!direct && (status !== 'user' || !recovery)) {
    const expired = /[?&]expired=1/.test(window.location.hash)
    return (
      <AuthShell
        title="Chưa đặt lại được mật khẩu"
        intro={
          expired
            ? 'Link đặt lại mật khẩu đã hết hạn hoặc đã được dùng rồi.'
            : 'Hãy bắt đầu lại từ trang Quên mật khẩu để đặt mật khẩu mới.'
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
      if (direct) await resetPasswordForEmail(resetEmail, password)
      else await resetPassword(password)
      clearResetEmail()
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Đặt mật khẩu mới"
      intro={
        direct
          ? `Đặt mật khẩu mới cho ${resetEmail}. Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.`
          : 'Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.'
      }
    >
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
