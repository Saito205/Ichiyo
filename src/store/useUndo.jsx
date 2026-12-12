import { useCallback, useEffect, useState } from 'react'
import { cartSnapshot, restoreCart } from './cart.js'
import Icon from './components/Icon.jsx'

// Xóa món khỏi giỏ nhưng giữ lại ảnh chụp giỏ trước đó để khách bấm Hoàn tác (thanh báo tự ẩn sau 6 giây).
// Trả về [withUndo, thanh báo].
export default function useUndo() {
  const [undo, setUndo] = useState(null) // { text, snapshot }
  const withUndo = useCallback((text, action) => {
    const snapshot = cartSnapshot()
    action()
    setUndo({ text, snapshot })
  }, [])
  useEffect(() => {
    if (!undo) return undefined
    const timer = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(timer)
  }, [undo])

  const toast = undo && (
    <div className="undo-toast" role="status">
      <Icon name="check" size={18} />
      <span>{undo.text}</span>
      <button
        type="button"
        onClick={() => {
          restoreCart(undo.snapshot)
          setUndo(null)
        }}
      >
        Hoàn tác
      </button>
    </div>
  )
  return [withUndo, toast]
}
