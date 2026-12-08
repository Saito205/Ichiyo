import { Fragment, useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

const LENGTH = 6
const RESEND_SECONDS = 60
const blank = () => Array(LENGTH).fill('')

// Nhập mã OTP 6 số gửi qua email, có nút gửi lại mã (mỗi 60 giây).
//   verify(code): ném lỗi khi mã sai / hết hạn.  resend(): gửi lại mã.
//   onVerified(): gọi sau khi các ô đã hiện xanh xác nhận.  onBack(): quay lại sửa email (không bắt buộc).
export default function OtpVerify({ email, verify, resend, onVerified, onBack }) {
  const [digits, setDigits] = useState(blank)
  const [status, setStatus] = useState('idle') // idle | checking | wrong | ok
  const [message, setMessage] = useState('')
  const [note, setNote] = useState('')
  const [wait, setWait] = useState(RESEND_SECONDS)
  const [sending, setSending] = useState(false)
  const boxes = useRef([])
  const done = useRef(onVerified)
  useEffect(() => {
    done.current = onVerified
  })

  useEffect(() => {
    if (wait <= 0) return undefined
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])
  useEffect(() => boxes.current[0]?.focus(), [])

  const locked = status === 'checking' || status === 'ok'
  const focusBox = (i) => boxes.current[Math.max(0, Math.min(i, LENGTH - 1))]?.focus()

  const check = async (code) => {
    setStatus('checking')
    setMessage('')
    setNote('')
    try {
      await verify(code)
      setStatus('ok')
      setTimeout(() => done.current(), 900)
    } catch (err) {
      setStatus('wrong')
      setMessage(err.message)
      setDigits(blank())
      setTimeout(() => focusBox(0), 0)
    }
  }

  // Điền các chữ số bắt đầu từ ô "start" (gõ từng số hoặc dán cả mã).
  const fill = (start, text) => {
    const chars = String(text).replace(/\D/g, '').split('')
    if (!chars.length) return
    const from = chars.length >= LENGTH ? 0 : start
    const next = [...digits]
    let i = from
    for (const c of chars) {
      if (i >= LENGTH) break
      next[i++] = c
    }
    setDigits(next)
    if (status === 'wrong') {
      setStatus('idle')
      setMessage('')
    }
    if (next.every(Boolean)) {
      boxes.current.forEach((box) => box?.blur())
      check(next.join(''))
    } else focusBox(i)
  }

  const onKeyDown = (i) => (e) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      const next = [...digits]
      const at = digits[i] ? i : i - 1
      if (at < 0) return
      next[at] = ''
      setDigits(next)
      focusBox(at)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      focusBox(i - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      focusBox(i + 1)
    }
  }

  const again = async () => {
    setSending(true)
    setMessage('')
    setNote('')
    try {
      await resend()
      setWait(RESEND_SECONDS)
      setDigits(blank())
      setStatus('idle')
      setNote('Đã gửi mã mới, bạn kiểm tra email nhé.')
      focusBox(0)
    } catch (err) {
      setMessage(err.message)
    } finally {
      setSending(false)
    }
  }

  const statusText =
    status === 'ok'
      ? 'Đã xác nhận mã'
      : status === 'checking'
        ? 'Đang kiểm tra mã…'
        : message || note || `Nhập mã ${LENGTH} số`

  return (
    <div className={`otp otp-${status}`}>
      <p className="otp-sent">
        Mã gồm {LENGTH} số đã được gửi tới <strong>{email}</strong>. Không thấy thư thì xem thêm mục Spam nhé.
      </p>
      <div className="otp-boxes" role="group" aria-label={`Mã xác nhận ${LENGTH} số`}>
        {digits.map((digit, i) => (
          <Fragment key={i}>
            {i === LENGTH / 2 && (
              <span className="otp-dash" aria-hidden="true">
                –
              </span>
            )}
            <span className={`otp-box${digit ? ' filled' : ''}`}>
              <input
                ref={(el) => (boxes.current[i] = el)}
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                aria-label={`Số thứ ${i + 1}`}
                value={digit}
                disabled={locked}
                onFocus={(e) => e.target.select()}
                onChange={(e) => fill(i, e.target.value)}
                onKeyDown={onKeyDown(i)}
                onPaste={(e) => {
                  e.preventDefault()
                  fill(0, e.clipboardData.getData('text'))
                }}
              />
              {status === 'ok' && <Icon name="check" size={22} />}
            </span>
          </Fragment>
        ))}
      </div>
      <p className={`otp-status${message ? ' error' : ''}`} role={message ? 'alert' : 'status'}>
        <span className="otp-dot" aria-hidden="true" /> {statusText}
      </p>
      <div className="otp-actions">
        <button type="button" className="otp-link" disabled={wait > 0 || sending || locked} onClick={again}>
          {sending ? 'Đang gửi lại…' : wait > 0 ? `Gửi lại mã sau ${wait}s` : 'Gửi lại mã'}
        </button>
        {onBack && (
          <button type="button" className="otp-link muted" disabled={locked} onClick={onBack}>
            Đổi email
          </button>
        )}
      </div>
      <p className="otp-tip">Mẹo: dán mã vào ô bất kỳ để điền tất cả cùng lúc.</p>
    </div>
  )
}
