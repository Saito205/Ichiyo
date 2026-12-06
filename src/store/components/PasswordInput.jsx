import { useState } from 'react'
import Icon from './Icon.jsx'

// Ô mật khẩu có nút hiện / ẩn.
export default function PasswordInput({ label, value, onChange, autoComplete = 'current-password', invalid }) {
  const [shown, setShown] = useState(false)
  return (
    <label className="order-field">
      <span>{label}</span>
      <span className="password-box">
        <input
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          maxLength={72}
          value={value}
          aria-invalid={invalid ? 'true' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
        >
          <Icon name={shown ? 'eyeOff' : 'eye'} size={20} />
        </button>
      </span>
    </label>
  )
}
