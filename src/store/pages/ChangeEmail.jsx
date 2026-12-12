import { useState } from 'react'
import {
  accountsEnabled,
  changeEmail,
  isValidEmail,
  resendEmailChange,
  useAuth,
  verifyEmailChange,
} from '../../shared/auth.js'
import OtpVerify from '../components/OtpVerify.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { AuthShell } from './authShared.jsx'

// Đổi email đăng nhập: 1) nhập email mới + mật khẩu hiện tại  2) nhập mã OTP gửi tới email mới.
export default function ChangeEmail() {
  const { status, user } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (!accountsEnabled) return <AuthShell back="#/security" title="Đổi email">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'loading') return <AuthShell back="#/security" title="Đổi email">Đang tải…</AuthShell>
  if (done) {
    return (
      <AuthShell done back="#/security" title="Đã đổi email" intro={`Từ giờ bạn đăng nhập bằng ${user?.email || email.trim().toLowerCase()}.`}>
        <a href="#/security" className="btn auth-submit">
          Về trang tài khoản
        </a>
      </AuthShell>
    )
  }
  if (status !== 'user') {
    return (
      <AuthShell back="#/security" title="Đổi email" intro="Bạn cần đăng nhập để đổi email.">
        <a href="#/login" className="btn auth-submit">
          Đăng nhập
        </a>
      </AuthShell>
    )
  }

  const next = email.trim().toLowerCase()

  if (step === 2) {
    return (
      <AuthShell hi="Check!" back="#/security" title="Xác nhận email mới" intro="Nhập mã xác nhận để hoàn tất đổi email.">
        <OtpVerify
          email={next}
          verify={(code) => verifyEmailChange(next, code)}
          resend={() => resendEmailChange(next)}
          onVerified={() => setDone(true)}
          onBack={() => setStep(1)}
        />
      </AuthShell>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(email)) return setError('Email chưa đúng định dạng (ví dụ: ten@gmail.com).')
    if (!password) return setError('Hãy nhập mật khẩu hiện tại.')
    setBusy(true)
    setError('')
    try {
      const pending = await changeEmail(email, password)
      if (pending) setStep(2)
      else setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell back="#/security"
      title="Đổi email"
      intro={`Email hiện tại: ${user.email}. Tiệm sẽ gửi mã xác nhận 6 số tới email mới.`}
      footer={<a href="#/security">Quay lại Đăng nhập & bảo mật</a>}
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="order-field">
          <span>Email mới</span>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={120}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <PasswordInput label="Mật khẩu hiện tại" value={password} onChange={setPassword} />
        <p className="auth-forgot">
          <a href="#/forgot-password">Quên mật khẩu?</a>
        </p>
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn auth-submit" disabled={busy}>
          {busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận'}
        </button>
      </form>
    </AuthShell>
  )
}
