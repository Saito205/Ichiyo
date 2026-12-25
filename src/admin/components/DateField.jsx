import { useState } from 'react'
import { dayLabel, todayIso } from '../../shared/vouchers.js'
import AdminIcon from './AdminIcon.jsx'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`

// "31/12/2026", "31-12-2026", "31122026" -> "2026-12-31"; ngày không có thật -> ''.
function parseDay(text) {
  const match = text.trim().match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/) || text.trim().match(/^(\d{2})(\d{2})(\d{4})$/)
  if (!match) return ''
  const [d, m, y] = match.slice(1).map(Number)
  const date = new Date(y, m - 1, d)
  return y >= 2000 && date.getMonth() === m - 1 && date.getDate() === d ? iso(y, m - 1, d) : ''
}

// Ô chọn ngày: gõ tay ngày/tháng/năm hoặc bấm vào ngày trên lịch.
// value: "2026-12-31", '' = để trống, null = gõ chưa đúng ngày; min: ngày sớm nhất chọn được.
export default function DateField({ label, hint, value, min = '', onChange }) {
  const [text, setText] = useState(dayLabel(value))
  const [open, setOpen] = useState(false)
  const [view, setView] = useState((value || min || todayIso()).slice(0, 7)) // tháng đang xem "2026-12"
  const [year, month] = [Number(view.slice(0, 4)), Number(view.slice(5, 7)) - 1]
  const show = (y, m) => {
    const date = new Date(y, m, 1)
    setView(iso(date.getFullYear(), date.getMonth(), 1).slice(0, 7))
  }
  const today = todayIso()
  const firstYear = Math.min(year, Number((min || today).slice(0, 4)))
  const years = Array.from({ length: Math.max(11, year - firstYear + 1) }, (_, i) => firstYear + i)
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7 // tuần bắt đầu từ thứ 2
  const days = new Date(year, month + 1, 0).getDate()

  const type = (next) => {
    setText(next)
    setOpen(true)
    const day = parseDay(next)
    if (day) setView(day.slice(0, 7))
    onChange(day || (next.trim() ? null : ''))
  }
  const pick = (day) => {
    setText(dayLabel(day))
    onChange(day)
    setOpen(false)
  }

  return (
    <div className="qt-field qt-date">
      <label className="qt-label" htmlFor="qt-date-input">
        {label}
      </label>
      <div className="qt-date-input">
        <input
          id="qt-date-input"
          className="qt-input"
          inputMode="numeric"
          autoComplete="off"
          placeholder="ngày/tháng/năm"
          maxLength={10}
          value={text}
          aria-invalid={text && !value ? 'true' : undefined}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => type(e.target.value)}
        />
        <button
          type="button"
          className="qt-icon-btn"
          aria-label={open ? 'Đóng lịch' : 'Mở lịch'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <AdminIcon name="calendar" />
        </button>
      </div>
      {hint && <span className="qt-hint">{hint}</span>}
      {open && (
        <div className="qt-calendar" role="group" aria-label="Lịch chọn ngày">
          <div className="qt-calendar-head">
            <button type="button" className="qt-icon-btn" aria-label="Tháng trước" onClick={() => show(year, month - 1)}>
              <AdminIcon name="left" />
            </button>
            <select className="qt-input" aria-label="Tháng" value={month} onChange={(e) => show(year, Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  Tháng {i + 1}
                </option>
              ))}
            </select>
            <select className="qt-input" aria-label="Năm" value={year} onChange={(e) => show(Number(e.target.value), month)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <button type="button" className="qt-icon-btn" aria-label="Tháng sau" onClick={() => show(year, month + 1)}>
              <AdminIcon name="right" />
            </button>
          </div>
          <div className="qt-calendar-grid">
            {WEEKDAYS.map((name) => (
              <span key={name} aria-hidden="true">
                {name}
              </span>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = iso(year, month, i + 1)
              return (
                <button
                  key={day}
                  type="button"
                  style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                  className={`${day === value ? 'on' : ''} ${day === today ? 'today' : ''}`}
                  aria-label={dayLabel(day)}
                  aria-pressed={day === value}
                  disabled={Boolean(min) && day < min}
                  onClick={() => pick(day)}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
