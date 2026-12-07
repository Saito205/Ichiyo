import { useRef, useState } from 'react'
import Icon from './Icon.jsx'

export const MAX_QTY = 999

// Bộ chọn số lượng [-] 3 [+], dùng ở thẻ sản phẩm (variant="card"), cửa sổ chi tiết và giỏ hàng.
// minus / plus: { label, title, disabled } cho từng nút.
// onSet (không bắt buộc): cho gõ thẳng số lượng vào ô giữa; lưu khi bấm Enter hoặc rời ô.
// Ô để trống / số 0 / không hợp lệ thì giữ số cũ (muốn bỏ món thì dùng nút Xóa).
export default function QtyStepper({ value, label, onMinus, onPlus, onSet, minus = {}, plus = {}, variant, min = 1 }) {
  const [draft, setDraft] = useState(null) // chuỗi đang gõ; null = không gõ
  const cancelled = useRef(false) // bấm Esc: bỏ số vừa gõ
  const cls =
    variant === 'card'
      ? { group: 'card-qty', btn: 'card-qty-btn', value: 'card-qty-value' }
      : { group: 'qty-stepper', btn: 'qty-btn', value: 'qty-value' }

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      setDraft(null)
      return
    }
    if (draft === null) return
    const n = Math.floor(Number(draft))
    setDraft(null)
    if (!Number.isFinite(n) || n < min) return
    // Hết hàng (nút + bị khóa): không cho tăng quá số đang có.
    const max = plus.disabled ? Math.max(value, min) : MAX_QTY
    const next = Math.min(n, max)
    if (next !== value) onSet(next)
  }

  return (
    <div className={cls.group} role="group" aria-label={label}>
      <button
        type="button"
        className={cls.btn}
        aria-label={minus.label}
        title={minus.title}
        disabled={minus.disabled}
        onClick={onMinus}
      >
        <Icon name="minus" size={16} />
      </button>
      {onSet ? (
        <input
          className={`${cls.value} qty-input`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={3}
          aria-label={`${label}: nhập số lượng`}
          value={draft ?? String(value)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            } else if (e.key === 'Escape') {
              cancelled.current = true
              e.currentTarget.blur()
            }
          }}
        />
      ) : (
        <span className={cls.value} aria-live="polite">
          {value}
        </span>
      )}
      <button
        type="button"
        className={cls.btn}
        aria-label={plus.label}
        title={plus.title}
        disabled={plus.disabled}
        onClick={onPlus}
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
  )
}
