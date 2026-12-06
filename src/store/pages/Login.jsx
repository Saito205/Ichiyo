import { useState } from 'react'
import { accountsEnabled, isValidEmail, signIn, useAuth } from '../../shared/auth.js'
import PasswordInput from '../components/PasswordInput.jsx'
import { goHome } from '../routes.js'
import { AuthShell, SignedInNotice } from './authShared.jsx'

// Đăng nhập bằng email + mật khẩu.
export default function Login() {
  const { status } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đăng nhập">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'user' && !busy) return <SignedInNotice />

  const submit = async (e) => {
    e.preventDefault()
    if (!isValidEmail(identifier) || !password) return setError('Hãy nhập email và mật khẩu.')
    setBusy(true)
    setError('')
    try {
      await signIn(identifier, password)
      goHome()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Đăng nhập"
      intro={
        /[?&]reason=cart/.test(window.location.hash)
          ? 'Bạn cần đăng nhập để thêm sản phẩm vào giỏ hàng. Mỗi tài khoản có một giỏ hàng riêng.'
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
