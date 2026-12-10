import { useState } from 'react'
import { accountsEnabled, changePassword, passwordProblem, useAuth } from '../../shared/auth.js'
import PasswordInput from '../components/PasswordInput.jsx'
import { AuthShell } from './authShared.jsx'

// Đổi mật khẩu khi đang đăng nhập: cần mật khẩu hiện tại (quên thì dùng trang Quên mật khẩu).
export default function ChangePassword() {
  const { status } = useAuth()
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  if (!accountsEnabled) return <AuthShell back="#/account" title="Đổi mật khẩu">Tiệm chưa mở chức năng tài khoản.</AuthShell>
  if (status === 'loading') return <AuthShell back="#/account" title="Đổi mật khẩu">Đang tải…</AuthShell>
  if (done) {
    return (
      <AuthShell done back="#/account" title="Đã đổi mật khẩu" intro="Lần đăng nhập sau bạn dùng mật khẩu mới nhé.">
        <a href="#/account" className="btn auth-submit">
          Về trang tài khoản
        </a>
      </AuthShell>
    )
  }
  if (status !== 'user') {
    return (
      <AuthShell back="#/account" title="Đổi mật khẩu" intro="Bạn cần đăng nhập để đổi mật khẩu. Quên mật khẩu thì đặt lại qua email.">
        <a href="#/login" className="btn auth-submit">
          Đăng nhập
        </a>
        <a href="#/forgot-password" className="btn btn-outline auth-submit">
          Quên mật khẩu
        </a>
      </AuthShell>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    const problem =
      (form.current ? '' : 'Hãy nhập mật khẩu hiện tại.') ||
      passwordProblem(form.next) ||
      (form.next !== form.confirm ? 'Hai lần nhập mật khẩu mới chưa giống nhau.' : '')
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      await changePassword(form.current, form.next)
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell back="#/account"
      title="Đổi mật khẩu"
      intro="Mật khẩu mới cần ít nhất 8 ký tự, có cả chữ và số."
      footer={
        <>
          Quên mật khẩu hiện tại? <a href="#/forgot-password">Đặt lại qua email</a>
        </>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <PasswordInput label="Mật khẩu hiện tại" value={form.current} onChange={set('current')} />
        <PasswordInput label="Mật khẩu mới" value={form.next} onChange={set('next')} autoComplete="new-password" />
        <PasswordInput
          label="Nhập lại mật khẩu mới"
          value={form.confirm}
          onChange={set('confirm')}
          autoComplete="new-password"
        />
        {error && (
          <p className="order-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn auth-submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
        <a href="#/account" className="btn btn-outline auth-submit">
          Quay lại tài khoản
        </a>
      </form>
    </AuthShell>
  )
}
