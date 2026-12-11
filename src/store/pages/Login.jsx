import { useState } from 'react'
import {
  accountsEnabled,
  isValidEmail,
  resendSignupCode,
  signIn,
  useAuth,
  verifySignupCode,
} from '../../shared/auth.js'
import OtpVerify from '../components/OtpVerify.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { goAfterAuth } from '../routes.js'
import { AuthShell, SignedInNotice } from './authShared.jsx'

// Đăng nhập bằng email + mật khẩu. Tài khoản đăng ký dở (chưa nhập mã) thì gửi mã mới và cho nhập luôn.
export default function Login() {
  const { status } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đăng nhập">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'user' && !busy && !confirming) return <SignedInNotice />
  if (confirming) {
    return (
      <AuthShell hi="Check!" title="Xác nhận email" intro="Tài khoản này chưa xác nhận email. Nhập mã vừa gửi để hoàn tất.">
        <OtpVerify
          email={identifier.trim().toLowerCase()}
          verify={(code) => verifySignupCode(identifier, code)}
          resend={() => resendSignupCode(identifier)}
          onVerified={goAfterAuth}
          onBack={() => setConfirming(false)}
        />
      </AuthShell>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(identifier) || !password) return setError('Hãy nhập email và mật khẩu.')
    setBusy(true)
    setError('')
    try {
      await signIn(identifier, password)
      goAfterAuth()
    } catch (err) {
      if (err.unconfirmed) {
        // Gửi mã mới; bị giới hạn (vừa gửi chưa đủ 60s) thì vẫn cho nhập mã đã nhận trước đó.
        await resendSignupCode(identifier).catch(() => {})
        setConfirming(true)
      } else setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Đăng nhập"
      intro={
        /[?&]next=cart/.test(window.location.hash)
          ? 'Đăng nhập để điền sẵn địa chỉ và lưu đơn vào tài khoản. Giỏ hàng của bạn vẫn được giữ nguyên.'
          : 'Đăng nhập để lưu đơn hàng và địa chỉ nhận hàng của bạn.'
      }
      footer={
        <>
          Chưa có tài khoản? <a href={`#/register${window.location.hash.match(/\?.*/)?.[0] || ''}`}>Đăng ký ngay</a>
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
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </label>
        <PasswordInput label="Mật khẩu" value={password} onChange={setPassword} />
        <p className="auth-forgot">
          <a href="#/forgot-password">Quên mật khẩu?</a>
        </p>
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn auth-submit" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </AuthShell>
  )
}
