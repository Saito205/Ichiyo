import { useState } from 'react'
import { updateSocialLink } from '../../shared/auth.js'
import { SOCIALS, shortLink } from '../../shared/social.js'

function SocialRow({ kind, value, editing, onEdit, onClose }) {
  const s = SOCIALS[kind]
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      // Để trống rồi lưu = bỏ link.
      await updateSocialLink(kind, draft.trim() ? s.clean(draft.trim()) : null)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const badge = (
    <span className={`social-badge ${kind}`} aria-hidden="true">
      {s.letter}
    </span>
  )
  if (!editing) {
    return (
      <div className="social-row">
        {badge}
        <div className="social-text">
          <small>{s.label}</small>
          {value ? (
            <a href={value} target="_blank" rel="noreferrer">
              {shortLink(value)}
            </a>
          ) : (
            <span>Chưa thêm</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-outline btn-small"
          aria-label={`${value ? 'Đổi' : 'Thêm'} link ${s.label}`}
          onClick={() => {
            setDraft(shortLink(value))
            setError('')
            onEdit()
          }}
        >
          {value ? 'Đổi' : '+ Thêm'}
        </button>
      </div>
    )
  }
  return (
    <form className="social-row editing" onSubmit={save} noValidate>
      <label className="social-label" htmlFor={`social-${kind}`}>
        {badge} {s.field}
      </label>
      <input
        id={`social-${kind}`}
        autoFocus
        maxLength={250}
        autoComplete="off"
        autoCapitalize="none"
        placeholder={s.placeholder}
        value={draft}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={`social-${kind}-help`}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="social-actions">
        <button type="button" className="btn btn-outline btn-small" disabled={busy} onClick={onClose}>
          Hủy
        </button>
        <button type="submit" className="btn btn-small" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu'}
        </button>
      </div>
      <p className={error ? 'social-help error' : 'social-help'} id={`social-${kind}-help`} role={error ? 'alert' : undefined}>
        {error || `${s.help}${value ? ' Xóa trống rồi bấm Lưu để bỏ link.' : ''}`}
      </p>
    </form>
  )
}

// Link Zalo / Facebook của khách. Chỉ hiện khi database đã có 2 cột này (supabase/social-links.sql).
export default function SocialLinks({ profile }) {
  const [editing, setEditing] = useState('')
  if (!profile || !('zalo' in profile)) return null
  return (
    <div className="social-list">
      {Object.keys(SOCIALS).map((kind) => (
        <SocialRow
          key={kind}
          kind={kind}
          value={profile[kind]}
          editing={editing === kind}
          onEdit={() => setEditing(kind)}
          onClose={() => setEditing('')}
        />
      ))}
    </div>
  )
}
