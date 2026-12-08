import { useCallback, useEffect, useMemo, useState } from 'react'
import { ORDER_STATUSES, carrierLabel, ordersEnabled, statusLabel } from '../../shared/orders.js'
import { formatPrice, normalizeVariants, shippingOf, unitPriceOf } from '../../shared/price.js'
import { searchText } from '../../shared/text.js'
import { adminRpc } from '../api/supabase.js'
import AdminIcon from '../components/AdminIcon.jsx'

// Tab Đơn hàng: ai đã vào được trang quản trị (đăng nhập GitHub có quyền ghi repo) là xem / sửa được đơn.
// Database kiểm tra lại token GitHub ở mỗi lần gọi, nên không ai đọc được đơn chỉ bằng khóa Supabase công khai.

const dateTime = (value) =>
  new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

// Nút đi tiếp 1 bước (không cần mở ô chọn): Chờ xác nhận → Đã xác nhận.
// Đã xác nhận → Đã gửi đơn: phải nhập mã vận đơn SPX trước (khung "Gửi đơn" bên dưới).
// Đơn QR "Chờ thanh toán" → "Đã nhận tiền" (xem app ngân hàng thấy tiền về rồi mới bấm).
const NEXT_STEP = {
  cho_thanh_toan: { status: 'da_xac_nhan', label: 'Đã nhận tiền', icon: 'check' },
  cho_xac_nhan: { status: 'da_xac_nhan', label: 'Xác nhận đơn', icon: 'check' },
}

// Nhập mã vận đơn: đơn đã xác nhận → bấm "Gửi đơn"; đơn đã gửi → sửa mã.
function ShipBox({ order, busy, onShip }) {
  const [code, setCode] = useState(order.tracking_code || '')
  const shipped = order.status === 'da_gui'
  const value = code.trim()
  return (
    <form
      className={`qt-ship ${shipped ? 'is-shipped' : ''}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (value) onShip(order, value)
      }}
    >
      <label className="qt-field">
        <span className="qt-label">Mã vận đơn {carrierLabel('spx')}</span>
        <input
          className="qt-input"
          maxLength={60}
          value={code}
          placeholder="Nhập mã vận đơn để gửi đơn"
          autoComplete="off"
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <button
        type="submit"
        className={`qt-btn ${shipped ? 'ghost' : 'qt-next status-da_gui'}`}
        disabled={busy || !value || (shipped && value === order.tracking_code)}
      >
        <AdminIcon name={shipped ? 'check' : 'send'} /> {shipped ? 'Lưu mã' : 'Gửi đơn'}
      </button>
    </form>
  )
}

// Tài khoản nhận tiền cho mã QR (lưu trong database, không nằm trong code / repo).
function PaymentSettings({ call, onNotify }) {
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    call('admin_payment_settings').then(
      (data) => {
        if (!alive) return
        const value = { account_no: data?.account_no || '', account_name: data?.account_name || '' }
        setForm(value)
        setSaved(value)
      },
      (e) =>
        alive &&
        setError(/admin_payment_settings|Database chưa cập nhật/.test(e.message) ? 'Database chưa cập nhật: chạy file supabase/qr-payment.sql trong Supabase.' : e.message),
    )
    return () => {
      alive = false
    }
  }, [call])

  const missing = saved && !saved.account_no
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await call('admin_save_payment_settings', { p_account_no: form.account_no, p_account_name: form.account_name })
      const value = {
        account_no: form.account_no.replace(/\s/g, ''),
        account_name: form.account_name.trim().replace(/\s+/g, ' ').toUpperCase(),
      }
      setForm(value)
      setSaved(value)
      onNotify('Đã lưu tài khoản nhận tiền.')
    } catch (err) {
      onNotify(`Không lưu được: ${err.message}`, 'error')
    }
    setBusy(false)
  }

  return (
    <details className="qt-card qt-pay-settings" open={missing || undefined}>
      <summary>
        <AdminIcon name="receipt" /> Tài khoản nhận tiền (mã QR)
        {saved && <span className={`qt-tag ${missing ? 'warn' : ''}`}>{missing ? 'Chưa cài' : `Vietcombank · ${saved.account_no}`}</span>}
      </summary>
      {error && <p className="qt-error">{error}</p>}
      {form && (
        <form onSubmit={save}>
          <p className="qt-hint">Khách chọn "Chuyển khoản qua mã QR" sẽ thấy mã VietQR với tài khoản này, số tiền và nội dung là mã đơn.</p>
          <div className="qt-pay-fields">
            <label className="qt-field">
              <span className="qt-label">Ngân hàng</span>
              <input className="qt-input" value="Vietcombank" disabled />
            </label>
            <label className="qt-field">
              <span className="qt-label">Số tài khoản</span>
              <input
                className="qt-input"
                inputMode="numeric"
                maxLength={25}
                value={form.account_no}
                autoComplete="off"
                onChange={(e) => setForm({ ...form, account_no: e.target.value })}
              />
            </label>
            <label className="qt-field">
              <span className="qt-label">Tên chủ tài khoản (viết HOA, không dấu)</span>
              <input
                className="qt-input"
                maxLength={50}
                value={form.account_name}
                placeholder="NGUYEN VAN A"
                autoComplete="off"
                onChange={(e) => setForm({ ...form, account_name: e.target.value.toUpperCase() })}
              />
            </label>
          </div>
          <button
            type="submit"
            className="qt-btn"
            disabled={busy || (form.account_no === saved.account_no && form.account_name === saved.account_name)}
          >
            {busy ? 'Đang lưu…' : 'Lưu tài khoản'}
          </button>
        </form>
      )}
    </details>
  )
}

function OrderCard({ order, priceOf, onStatus, onNote, onShip, onDelete }) {
  const [note, setNote] = useState(order.shop_note)
  const [busy, setBusy] = useState(false)
  const run = async (task) => {
    setBusy(true)
    try {
      await task()
    } finally {
      setBusy(false)
    }
  }
  // So giá lúc khách đặt với giá hiện tại trên web (phát hiện giá cũ hoặc bị sửa).
  const checked = order.items.map((item) => ({ ...item, current: priceOf(item.slug, item.variantId) }))
  const mismatch = checked.some((item) => item.current !== null && item.current !== item.price)
  const missing = checked.some((item) => item.current === null)

  return (
    <article className={`qt-card qt-order status-${order.status}`}>
      <header className="qt-order-head">
        <div>
          <strong className="qt-order-code">{order.code}</strong>
          <span className="qt-hint"> · {dateTime(order.created_at)}</span>
          <span className={`qt-tag pay-${order.payment_method || 'cod'}`}>{order.payment_method === 'qr' ? 'QR' : 'COD'}</span>
        </div>
        <select
          className={`qt-input qt-order-status status-${order.status}`}
          value={order.status}
          disabled={busy}
          aria-label={`Trạng thái đơn ${order.code}`}
          onChange={(e) => run(() => onStatus(order, e.target.value))}
        >
          {ORDER_STATUSES.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </header>

      <div className="qt-order-body">
        <dl className="qt-order-customer">
          <div>
            <dt>Người nhận</dt>
            <dd>{order.customer_name}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd>
              <a href={`tel:${order.phone}`}>{order.phone}</a>
            </dd>
          </div>
          <div className="wide">
            <dt>Địa chỉ</dt>
            <dd>{order.address}</dd>
          </div>
          {order.note && (
            <div className="wide">
              <dt>Ghi chú của khách</dt>
              <dd>{order.note}</dd>
            </div>
          )}
        </dl>

        {order.status === 'cho_thanh_toan' && (
          <p className={`qt-order-paywait ${order.paid_claimed_at ? 'claimed' : ''}`}>
            {order.paid_claimed_at
              ? `Khách báo đã chuyển khoản lúc ${dateTime(order.paid_claimed_at)}. Kiểm tra app ngân hàng: ${formatPrice(order.total)}, nội dung ${order.code}. Tiền về rồi thì bấm "Đã nhận tiền".`
              : `Chờ khách chuyển khoản ${formatPrice(order.total)} (nội dung ${order.code}).`}
          </p>
        )}

        {order.status === 'cho_duyet_huy' && (
          <div className="qt-order-cancel">
            <strong>Khách xin hủy đơn</strong>
            <p>{order.cancel_reason ? `Lý do: ${order.cancel_reason}` : 'Khách không ghi lý do.'}</p>
            <div className="qt-order-cancel-actions">
              <button type="button" className="qt-btn danger" disabled={busy} onClick={() => run(() => onStatus(order, 'da_huy'))}>
                Đồng ý hủy
              </button>
              <button
                type="button"
                className="qt-btn ghost"
                disabled={busy}
                onClick={() => run(() => onStatus(order, order.cancel_from || 'da_xac_nhan'))}
              >
                Không hủy, giữ đơn
              </button>
            </div>
          </div>
        )}

        <ul className="qt-order-items">
          {checked.map((item, i) => (
            <li key={i}>
              <span>
                {item.title}
                {item.variant && <em> ({item.variant})</em>} × {item.quantity}
                {item.current === null && <span className="qt-tag sold-out">Không còn trên web</span>}
                {item.current !== null && item.current !== item.price && (
                  <span className="qt-tag warn">Giá hiện tại {formatPrice(item.current) || 'Liên hệ'}</span>
                )}
              </span>
              <strong>{item.price > 0 ? formatPrice(item.price * item.quantity) : 'Liên hệ'}</strong>
            </li>
          ))}
        </ul>
        <p className="qt-order-total">
          {shippingOf(order) > 0 && <>Phí ship: {formatPrice(shippingOf(order))} · </>}
          Tổng cộng: <strong>{formatPrice(order.total) || '0 ₫'}</strong>
        </p>
        {(mismatch || missing) && (
          <p className="qt-order-warn">Giá trong đơn khác giá hiện tại trên web. Kiểm tra lại trước khi báo giá cho khách.</p>
        )}

        {(order.status === 'da_xac_nhan' || order.status === 'da_gui') && (
          <ShipBox key={order.tracking_code || ''} order={order} busy={busy} onShip={(o, code) => run(() => onShip(o, code))} />
        )}

        <label className="qt-field qt-order-note">
          <span className="qt-label">Lời nhắn cho khách (khách thấy khi tra cứu đơn)</span>
          <textarea className="qt-input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="qt-order-actions">
          <button type="button" className="qt-btn danger" disabled={busy} onClick={() => run(() => onDelete(order))}>
            <AdminIcon name="trash" /> Xóa đơn
          </button>
          <div className="qt-order-actions-right">
            <button
              type="button"
              className="qt-btn ghost"
              disabled={busy || note === order.shop_note}
              onClick={() => run(() => onNote(order, note))}
            >
              Lưu lời nhắn
            </button>
            {NEXT_STEP[order.status] && (
              <button
                type="button"
                className={`qt-btn qt-next status-${NEXT_STEP[order.status].status}`}
                disabled={busy}
                onClick={() => run(() => onStatus(order, NEXT_STEP[order.status].status))}
              >
                <AdminIcon name={NEXT_STEP[order.status].icon} /> {NEXT_STEP[order.status].label}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

export default function OrdersTab({ products, onNotify }) {
  const [orders, setOrders] = useState(null)
  const [filter, setFilter] = useState('active')
  const [q, setQ] = useState('')
  const [error, setError] = useState('')

  // Giá hiện tại của một dòng hàng (null nếu sản phẩm / phân loại không còn).
  const priceOf = useMemo(() => {
    const map = new Map(products.map((p) => [p.slug, { ...p.data, variants: normalizeVariants(p.data.variants) }]))
    return (slug, variantId) => {
      const product = map.get(slug)
      if (!product) return null
      if (product.variants.length && !product.variants.some((v) => v.id === variantId)) return null
      return unitPriceOf(product, variantId)
    }
  }, [products])

  // Mọi thao tác gửi kèm token GitHub; database tự kiểm tra token có quyền ghi vào repo (supabase/admin-github.sql).
  const call = useCallback((fn, args) => adminRpc(fn, args), [])

  const load = useCallback(async () => {
    try {
      const data = await call('admin_orders')
      setError('')
      setOrders(data)
    } catch (e) {
      setError(`Không tải được đơn hàng: ${e.message}`)
    }
  }, [call])

  // Mở tab: tải đơn 1 lần.
  useEffect(() => {
    if (!ordersEnabled) return undefined
    let alive = true
    call('admin_orders').then(
      (data) => alive && setOrders(data),
      (e) => alive && setError(`Không tải được đơn hàng: ${e.message}`),
    )
    return () => {
      alive = false
    }
  }, [call])

  if (!ordersEnabled) return <div className="qt-empty">Chưa cấu hình Supabase (file .env).</div>
  if (error && !orders) {
    return (
      <div className="qt-empty qt-error-box" role="alert">
        <p>{error}</p>
        <button type="button" className="qt-btn" onClick={load}>
          Thử lại
        </button>
      </div>
    )
  }
  if (!orders) return <div className="qt-empty">Đang tải đơn hàng…</div>

  const update = async (order, change, message) => {
    try {
      await call('admin_update_order', {
        p_id: order.id,
        p_status: change.status ?? null,
        p_shop_note: change.shop_note ?? null,
      })
    } catch (e) {
      return onNotify(`Không lưu được: ${e.message}`, 'error')
    }
    setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, ...change } : o)))
    onNotify(message)
  }
  const ship = async (order, tracking) => {
    try {
      await call('admin_ship_order', { p_id: order.id, p_tracking: tracking })
    } catch (e) {
      const msg = /admin_ship_order|Database chưa cập nhật/.test(e.message)
        ? 'Database chưa cập nhật: chạy file supabase/shipping-tracking.sql trong Supabase.'
        : e.message
      return onNotify(`Không gửi được đơn: ${msg}`, 'error')
    }
    const shipped = order.status === 'da_gui'
    setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, status: 'da_gui', carrier: 'spx', tracking_code: tracking } : o)))
    onNotify(shipped ? `Đã lưu mã vận đơn cho đơn ${order.code}.` : `Đơn ${order.code}: Đã gửi đơn (mã ${tracking}).`)
  }
  const remove = async (order) => {
    if (!window.confirm(`Xóa hẳn đơn ${order.code}? Không khôi phục được. (Muốn giữ lại thì chọn trạng thái "Đã hủy".)`)) return
    try {
      await call('admin_delete_order', { p_id: order.id })
    } catch (e) {
      return onNotify(`Không xóa được: ${e.message}`, 'error')
    }
    setOrders((list) => list.filter((o) => o.id !== order.id))
    onNotify(`Đã xóa đơn ${order.code}.`)
  }

  const counts = Object.fromEntries(ORDER_STATUSES.map(([key]) => [key, orders.filter((o) => o.status === key).length]))
  // Cần xử lý: đơn chưa gửi hàng và đơn khách xin hủy.
  const active = orders.filter((o) => ['cho_thanh_toan', 'cho_xac_nhan', 'da_xac_nhan', 'cho_duyet_huy'].includes(o.status))
  const byStatus = filter === 'all' ? orders : filter === 'active' ? active : orders.filter((o) => o.status === filter)
  // Tìm theo mã đơn, tên, SĐT, địa chỉ (không dấu). Có chữ tìm thì tìm trong tất cả đơn.
  const keyword = searchText(q)
  const shown = keyword
    ? orders.filter((o) => searchText(`${o.code} ${o.customer_name} ${o.phone} ${o.address} ${o.tracking_code ?? ''}`).includes(keyword))
    : byStatus
  const filters = [
    ['active', 'Cần xử lý', active.length],
    ...ORDER_STATUSES.map(([key, label]) => [key, label, counts[key]]),
    ['all', 'Tất cả', orders.length],
  ]

  return (
    <div className="qt-orders">
      <PaymentSettings call={call} onNotify={onNotify} />
      <div className="qt-orders-bar">
        <div className="qt-orders-filters" role="group" aria-label="Lọc đơn theo trạng thái">
          {filters.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              className={`${key in counts ? `status-${key}` : ''} ${filter === key && !keyword ? 'on' : ''}`}
              aria-pressed={filter === key && !keyword}
              onClick={() => {
                setFilter(key)
                setQ('')
              }}
            >
              {label} <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="qt-orders-tools">
          <label className="qt-search">
            <AdminIcon name="search" />
            <input
              type="search"
              placeholder="Mã đơn, tên, SĐT, mã vận đơn…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Tìm đơn hàng"
            />
          </label>
          <button type="button" className="qt-btn ghost" onClick={load}>
            <AdminIcon name="refresh" /> Tải lại
          </button>
        </div>
      </div>
      {error && <p className="qt-error">{error}</p>}
      {shown.length ? (
        <div className="qt-order-list">
          {shown.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              priceOf={priceOf}
              onStatus={(order, status) =>
                status === 'da_gui' && !order.tracking_code
                  ? onNotify(`Đơn ${order.code}: nhập mã vận đơn ở khung "Mã vận đơn" rồi bấm Gửi đơn.`, 'error')
                  : update(order, { status }, `Đơn ${order.code}: ${statusLabel(status)}.`)
              }
              onShip={ship}
              onNote={(order, shop_note) => update(order, { shop_note }, `Đã lưu lời nhắn cho đơn ${order.code}.`)}
              onDelete={remove}
            />
          ))}
        </div>
      ) : (
        <div className="qt-empty">{keyword ? `Không tìm thấy đơn nào khớp "${q.trim()}".` : 'Không có đơn nào ở mục này.'}</div>
      )}
    </div>
  )
}
