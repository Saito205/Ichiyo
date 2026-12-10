import { useState } from 'react'
import {
  accountsEnabled,
  customerEmailExists,
  isValidEmail,
  sendResetCode,
  verifyResetCode,
} from '../../shared/auth.js'
import OtpVerify from '../components/OtpVerify.jsx'
import { AuthShell } from './authShared.jsx'

// Quên mật khẩu:
//   Bước 1: nhập email → kiểm tra có tài khoản khách không → gửi mã OTP 6 số về email.
//   Bước 2: nhập đúng mã → sang trang đặt mật khẩu mới (#/reset-password).
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [step, setStep] = useState(1)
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
        setError('Không có tài khoản nào dùng email này.')
        return
      }
      await sendResetCode(email)
      setStep(2)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (step === 2) {
    return (
      <AuthShell hi="Check!" back="#/login" title="Nhập mã xác nhận" intro="Nhập đúng mã để đặt mật khẩu mới cho tài khoản của bạn.">
        <OtpVerify
          email={email.trim().toLowerCase()}
          verify={(code) => verifyResetCode(email, code)}
          resend={() => sendResetCode(email)}
          onVerified={() => (window.location.hash = '#/reset-password')}
          onBack={() => setStep(1)}
        />
      </AuthShell>
    )
  }

  return (
    <AuthShell hi="Oops!" back="#/login"
      title="Quên mật khẩu"
      intro="Nhập email đăng nhập để nhận mã 6 số đặt lại mật khẩu."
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
          {busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận'}
        </button>
      </form>
    </AuthShell>
  )
}
