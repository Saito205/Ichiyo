import { useState } from 'react'
import { useAuth } from '../../shared/auth.js'
import { ordersEnabled, requestRestock } from '../../shared/orders.js'
import Icon from './Icon.jsx'

const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/

// Món hết hàng: khách để lại email, tiệm có hàng lại thì web tự gửi 1 thư báo (supabase/restock.sql).
export default function RestockForm({ slug, variantId, children }) {
  const { user } = useAuth()
  const [typed, setTyped] = useState(null) // null = chưa gõ: điền sẵn email tài khoản
  const [state, setState] = useState({ busy: false, error: '', sentTo: '' })
  const email = typed ?? user?.email ?? ''

  const submit = async (e) => {
    e.preventDefault()
    const value = email.trim()
    if (!EMAIL.test(value)) return setState({ busy: false, error: 'Email chưa đúng.', sentTo: '' })
    setState({ busy: true, error: '', sentTo: '' })
    try {
      await requestRestock(slug, variantId, value)
      setState({ busy: false, error: '', sentTo: value })
    } catch (err) {
      setState({ busy: false, error: err.message, sentTo: '' })
    }
  }

  return (
    <div className="restock">
      <p className="restock-title">{children}</p>
      {state.sentTo ? (
        <p className="restock-done" role="status">
          <Icon name="check" size={18} /> Có hàng lại, tiệm sẽ báo tới {state.sentTo}.
        </p>
      ) : (
        ordersEnabled && (
          <form onSubmit={submit} noValidate>
            <label className="order-field">
              <span>Email nhận tin khi có hàng lại</span>
              <input
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="ban@example.com"
                value={email}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <button type="submit" className="btn" disabled={state.busy}>
              <Icon name="mail" size={18} /> {state.busy ? 'Đang lưu…' : 'Báo cho mình'}
            </button>
          </form>
        )
      )}
      {state.error && (
        <p className="order-error" role="alert">
          {state.error}
        </p>
      )}
    </div>
  )
}
