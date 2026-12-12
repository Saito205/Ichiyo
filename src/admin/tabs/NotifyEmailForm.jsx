import { useEffect, useState } from 'react'
import { isValidEmail } from '../../shared/auth.js'
import { adminRpc } from '../api/supabase.js'
import useDraft from '../hooks/useDraft.js'

const SQL_FILE = 'supabase/shop-settings.sql'

// Email nhận thông báo đơn hàng. Lưu trong database (bảng notify_settings) chứ không lưu vào site.json,
// vì site.json nằm công khai trên GitHub.
export default function NotifyEmailForm({ onNotify, onDirtyChange }) {
  const [current, setCurrent] = useState(null) // null = đang tải
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    adminRpc('admin_get_notify_email', {}, SQL_FILE)
      .then((email) => !cancelled && setCurrent(email || ''))
      .catch((e) => !cancelled && setLoadError(e.message))
    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) return <p className="qt-set-error" role="alert">{loadError}</p>
  if (current === null) return <p className="qt-hint">Đang tải email…</p>
  return <EmailForm current={current} onNotify={onNotify} onDirtyChange={onDirtyChange} />
}

function EmailForm({ current, onNotify, onDirtyChange }) {
  const { draft, busy, save, field } = useDraft(() => ({ email: current }), {
    onDirtyChange,
    onError: (message) => onNotify(message, 'error'),
  })
  const submit = (e) => {
    e.preventDefault()
    save(async () => {
      if (!isValidEmail(draft.email)) throw new Error('Email chưa đúng.')
      const email = await adminRpc('admin_set_notify_email', { p_email: draft.email.trim() }, SQL_FILE)
      onNotify('Đã đổi email nhận đơn. Áp dụng ngay từ đơn tiếp theo.')
      return { email }
    })
  }
  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={busy} className="admin-fieldset">
        <label className="qt-field">
          <span className="qt-label">Gửi thông báo đơn hàng tới</span>
          <input className="qt-input" type="email" autoComplete="off" {...field('email')} />
          <span className="qt-hint">
            Nhận thư khi có đơn mới, khách xin hủy đơn hoặc khách báo đã chuyển khoản. Khách không thấy email này.
          </span>
        </label>
        <div className="qt-actions">
          <button type="submit" className="qt-btn">{busy ? 'Đang lưu…' : 'Lưu email'}</button>
        </div>
      </fieldset>
    </form>
  )
}
