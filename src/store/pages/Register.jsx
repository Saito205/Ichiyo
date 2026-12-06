import { useState } from 'react'
import {
  accountsEnabled,
  emailAvailable,
  isValidEmail,
  nameProblem,
  passwordProblem,
  phoneAvailable,
  phoneProblem,
  signUp,
  useAuth,
} from '../../shared/auth.js'
import { emptyAddress } from '../../shared/address.js'
import AddressPicker from '../components/AddressPicker.jsx'
import Icon from '../components/Icon.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { afterLoginHref } from '../routes.js'
import { AuthShell, SignedInNotice } from './authShared.jsx'

// Đăng ký 2 bước: 1) email + mật khẩu  2) họ tên, SĐT, địa chỉ. Tất cả đều bắt buộc.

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
  if (!info.province) return ['province', 'Hãy chọn tỉnh / thành phố.']
  if (info.addressType === 'old' && !info.district) return ['district', 'Hãy chọn quận / huyện.']
  if (!info.ward) return ['ward', 'Hãy chọn phường / xã.']
  if (info.street.trim().length < 3) return ['street', 'Hãy nhập địa chỉ cụ thể (số nhà, tên đường).']
  return null
}

function Steps({ step }) {
  return (
    <ol className="auth-steps" aria-label="Các bước đăng ký">
      {['Tài khoản', 'Thông tin cá nhân'].map((label, i) => (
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
  const [info, setInfo] = useState({ fullName: '', phone: '', ...emptyAddress })
  const [problem, setProblem] = useState(null) // [ô bị lỗi, lời nhắn]
  const [busy, setBusy] = useState(false)

  if (!accountsEnabled) return <AuthShell title="Đăng ký">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'user' && !busy) return <SignedInNotice />

  const invalid = (key) => problem?.[0] === key
  const run = async (task) => {
    setBusy(true)
    try {
      await task()
    } catch (err) {
      setProblem(['', err.message])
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
      setStep(2)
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
      try {
        await signUp(account, info)
      } catch (err) {
        // Email vừa bị người khác dùng: quay về bước 1 để sửa.
        if (/email/i.test(err.message)) {
          setStep(1)
          setProblem(['email', err.message])
          return
        }
        throw err
      }
      window.location.replace(afterLoginHref())
    })
  }

  const error = problem && (
    <p className="order-error" role="alert">
      {problem[1]}
    </p>
  )
  const setField = (setter, key) => (value) => setter((prev) => ({ ...prev, [key]: value }))

  return (
    <AuthShell
      title="Đăng ký tài khoản"
      intro="Lưu sẵn thông tin nhận hàng để đặt hàng nhanh hơn và xem lại các đơn đã đặt."
      footer={
        <>
          Đã có tài khoản? <a href={`#/login${window.location.hash.match(/\?.*/)?.[0] || ''}`}>Đăng nhập</a>
        </>
      }
    >
      <Steps step={step} />
      {step === 1 ? (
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
            {busy ? 'Đang kiểm tra…' : 'Tiếp tục'} {!busy && <Icon name="arrow" size={18} />}
          </button>
        </form>
      ) : (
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
              value={info.phone}
              aria-invalid={invalid('phone') ? 'true' : undefined}
              onChange={(e) => setField(setInfo, 'phone')(e.target.value)}
            />
          </label>
          <AddressPicker
            value={info}
            errors={{ [problem?.[0]]: true }}
            onChange={(address) => setInfo((prev) => ({ ...prev, ...address }))}
          />
          {error}
          <div className="auth-actions">
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                setProblem(null)
                setStep(1)
              }}
            >
              <Icon name="left" size={18} /> Quay lại
            </button>
            <button type="submit" className="btn auth-submit" disabled={busy}>
              {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      )}
    </AuthShell>
  )
}
