import { useState } from 'react'
import {
  accountsEnabled,
  emailAvailable,
  isValidEmail,
  passwordProblem,
  resendSignupCode,
  signUp,
  useAuth,
  verifySignupCode,
} from '../../shared/auth.js'
import Icon from '../components/Icon.jsx'
import OtpVerify from '../components/OtpVerify.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { goHome } from '../routes.js'
import { AuthShell, SignedInNotice } from './authShared.jsx'

// Đăng ký 2 bước: 1) email + mật khẩu  2) nhập mã OTP 6 số gửi về email.
// Họ tên, SĐT, địa chỉ: khách tự thêm sau ở trang Tài khoản hoặc khi đặt hàng trong giỏ.

function accountProblem({ email, password, confirm }) {
  if (!isValidEmail(email)) return ['email', 'Email chưa đúng định dạng (ví dụ: ten@gmail.com).']
  const pw = passwordProblem(password)
  if (pw) return ['password', pw]
  if (confirm !== password) return ['confirm', 'Mật khẩu xác nhận chưa khớp.']
  return null
}

function Steps({ step }) {
  return (
    <ol className="auth-steps" aria-label="Các bước đăng ký">
      {['Tài khoản', 'Xác nhận email'].map((label, i) => (
        <li key={label} className={i + 1 <= step ? 'done' : ''} aria-current={i + 1 === step ? 'step' : undefined}>
          <span aria-hidden="true">{i + 1 < step ? <Icon name="check" size={14} /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}

export default function Register() {
  const { status } = useAuth()
  const [step, setStep] = useState(1)
  const [account, setAccount] = useState({ email: '', password: '', confirm: '' })
  const [problem, setProblem] = useState(null) // [ô bị lỗi, lời nhắn]
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đăng ký">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  // Đang ở bước OTP thì giữ nguyên màn hình (để hiện xanh xác nhận) dù phiên đăng nhập đã có.
  if (status === 'user' && !busy && step === 1) return <SignedInNotice />

  const invalid = (key) => problem?.[0] === key
  const setField = (key) => (value) => setAccount((prev) => ({ ...prev, [key]: value }))

  const submit = async (e) => {
    e.preventDefault()
    const found = accountProblem(account)
    setProblem(found)
    if (found) return
    setBusy(true)
    try {
      if (!(await emailAvailable(account.email))) {
        setProblem(['email', 'Email này đã có tài khoản. Bạn đăng nhập hoặc dùng email khác nhé.'])
        return
      }
      const needsCode = await signUp(account)
      if (needsCode) setStep(2)
      else goHome()
    } catch (err) {
      setProblem([/email/i.test(err.message) ? 'email' : '', err.message])
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={step === 1 ? 'Đăng ký tài khoản' : 'Xác nhận email'}
      intro={
        step === 1
          ? 'Lưu sẵn thông tin nhận hàng để đặt hàng nhanh hơn và xem lại các đơn đã đặt.'
          : 'Nhập mã xác nhận để hoàn tất đăng ký.'
      }
      footer={
        step === 1 && (
          <>
            Đã có tài khoản? <a href={`#/login${window.location.hash.match(/\?.*/)?.[0] || ''}`}>Đăng nhập</a>
          </>
        )
      }
    >
      <Steps step={step} />
      {step === 1 ? (
        <form className="auth-form" onSubmit={submit} noValidate>
          <label className="order-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              maxLength={120}
              value={account.email}
              aria-invalid={invalid('email') ? 'true' : undefined}
              onChange={(e) => setField('email')(e.target.value)}
            />
          </label>
          <PasswordInput
            label="Mật khẩu"
            autoComplete="new-password"
            value={account.password}
            invalid={invalid('password')}
            onChange={setField('password')}
          />
          <p className="auth-hint">Ít nhất 8 ký tự, có cả chữ và số.</p>
          <PasswordInput
            label="Xác nhận mật khẩu"
            autoComplete="new-password"
            value={account.confirm}
            invalid={invalid('confirm')}
            onChange={setField('confirm')}
          />
          {problem && (
            <p className="order-error" role="alert">
              {problem[1]}
            </p>
          )}
          <button type="submit" className="btn auth-submit" disabled={busy}>
            {busy ? 'Đang gửi mã…' : 'Tiếp tục'} {!busy && <Icon name="arrow" size={18} />}
          </button>
        </form>
      ) : (
        <OtpVerify
          email={account.email.trim().toLowerCase()}
          verify={(code) => verifySignupCode(account.email, code, account.password)}
          resend={() => resendSignupCode(account.email)}
          onVerified={goHome}
          onBack={() => {
            setProblem(null)
            setStep(1)
          }}
        />
      )}
    </AuthShell>
  )
}
