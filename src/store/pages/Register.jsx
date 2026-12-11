import { useState } from 'react'
import {
  accountsEnabled,
  emailAvailable,
  isValidEmail,
  nameProblem,
  passwordProblem,
  phoneAvailable,
  phoneProblem,
  resendSignupCode,
  signUp,
  updateProfile,
  useAuth,
  verifySignupCode,
} from '../../shared/auth.js'
import Icon from '../components/Icon.jsx'
import OtpVerify from '../components/OtpVerify.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { goAfterAuth } from '../routes.js'
import { AuthShell, SignedInNotice } from './authShared.jsx'

// Đăng ký 3 bước: 1) email + mật khẩu  2) nhập mã OTP 6 số gửi về email  3) họ tên + SĐT (tạo hồ sơ).
// Địa chỉ nhận hàng: khách tự thêm ở trang Tài khoản hoặc điền khi đặt hàng trong giỏ.

function accountProblem({ email, password, confirm }) {
  if (!isValidEmail(email)) return ['email', 'Email chưa đúng định dạng (ví dụ: ten@gmail.com).']
  const pw = passwordProblem(password)
  if (pw) return ['password', pw]
  if (confirm !== password) return ['confirm', 'Mật khẩu xác nhận chưa khớp.']
  return null
}

function infoProblem(info) {
  const name = nameProblem(info.fullName)
  if (name) return ['fullName', name]
  const phone = phoneProblem(info.phone)
  if (phone) return ['phone', phone]
  return null
}

const STEPS = ['Tài khoản', 'Xác nhận email', 'Thông tin']

function Steps({ step }) {
  return (
    <ol className="auth-steps three" aria-label="Các bước đăng ký">
      {STEPS.map((label, i) => (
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
  const [info, setInfo] = useState({ fullName: '', phone: '' })
  const [problem, setProblem] = useState(null) // [ô bị lỗi, lời nhắn]
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đăng ký">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  // Từ bước OTP trở đi giữ nguyên màn hình (hiện xanh xác nhận, rồi điền thông tin) dù đã có phiên đăng nhập.
  if (status === 'user' && !busy && step === 1) return <SignedInNotice />

  const invalid = (key) => problem?.[0] === key
  const setField = (setter, key) => (value) => setter((prev) => ({ ...prev, [key]: value }))
  const run = async (task) => {
    setBusy(true)
    try {
      await task()
    } catch (err) {
      setProblem([step === 1 && /email/i.test(err.message) ? 'email' : '', err.message])
    } finally {
      setBusy(false)
    }
  }

  const nextStep = (e) => {
    e.preventDefault()
    const found = accountProblem(account)
    setProblem(found)
    if (found) return
    run(async () => {
      if (!(await emailAvailable(account.email))) {
        setProblem(['email', 'Email này đã có tài khoản. Bạn đăng nhập hoặc dùng email khác nhé.'])
        return
      }
      const needsCode = await signUp(account)
      setStep(needsCode ? 2 : 3)
    })
  }

  const submit = (e) => {
    e.preventDefault()
    const found = infoProblem(info)
    setProblem(found)
    if (found) return
    run(async () => {
      if (!(await phoneAvailable(info.phone))) {
        setProblem(['phone', 'Số điện thoại này đã có tài khoản.'])
        return
      }
      await updateProfile(info)
      goAfterAuth()
    })
  }

  const error = problem?.[1] && (
    <p className="order-error" role="alert">
      {problem[1]}
    </p>
  )
  const back = (to) => () => {
    setProblem(null)
    setStep(to)
  }

  return (
    <AuthShell
      hi={['Hi!', 'Check!', 'Yay!'][step - 1]}
      title={['Đăng ký tài khoản', 'Xác nhận email', 'Thông tin của bạn'][step - 1]}
      intro={
        [
          'Lưu sẵn thông tin nhận hàng để đặt hàng nhanh hơn và xem lại các đơn đã đặt.',
          'Nhập mã xác nhận để tiếp tục đăng ký.',
          'Email đã được xác nhận. Điền họ tên và số điện thoại để tiệm liên hệ khi giao hàng.',
        ][step - 1]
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
      {step === 1 && (
        <form key="account" className="auth-form" onSubmit={nextStep} noValidate>
          <label className="order-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              maxLength={120}
              value={account.email}
              aria-invalid={invalid('email') ? 'true' : undefined}
              onChange={(e) => setField(setAccount, 'email')(e.target.value)}
            />
          </label>
          <PasswordInput
            label="Mật khẩu"
            autoComplete="new-password"
            value={account.password}
            invalid={invalid('password')}
            onChange={setField(setAccount, 'password')}
          />
          <p className="auth-hint">Ít nhất 8 ký tự, có cả chữ và số.</p>
          <PasswordInput
            label="Xác nhận mật khẩu"
            autoComplete="new-password"
            value={account.confirm}
            invalid={invalid('confirm')}
            onChange={setField(setAccount, 'confirm')}
          />
          {error}
          <button type="submit" className="btn auth-submit" disabled={busy}>
            {busy ? 'Đang gửi mã…' : 'Tiếp tục'} {!busy && <Icon name="arrow" size={18} />}
          </button>
        </form>
      )}
      {step === 2 && (
        <OtpVerify
          email={account.email.trim().toLowerCase()}
          verify={(code) => verifySignupCode(account.email, code, account.password)}
          resend={() => resendSignupCode(account.email)}
          onVerified={() => setStep(3)}
          onBack={back(1)}
        />
      )}
      {step === 3 && (
        <form key="info" className="auth-form" onSubmit={submit} noValidate>
          <label className="order-field">
            <span>Họ và tên</span>
            <input
              autoComplete="name"
              maxLength={50}
              placeholder="Ví dụ: Nguyễn Văn An"
              value={info.fullName}
              aria-invalid={invalid('fullName') ? 'true' : undefined}
              onChange={(e) => setField(setInfo, 'fullName')(e.target.value)}
            />
          </label>
          <label className="order-field">
            <span>Số điện thoại</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={15}
              placeholder="Ví dụ: 0912 345 678"
              value={info.phone}
              aria-invalid={invalid('phone') ? 'true' : undefined}
              onChange={(e) => setField(setInfo, 'phone')(e.target.value)}
            />
          </label>
          <p className="auth-hint">Địa chỉ nhận hàng bạn thêm sau ở trang Tài khoản hoặc khi đặt hàng.</p>
          {error}
          <button type="submit" className="btn auth-submit" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Hoàn tất'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
