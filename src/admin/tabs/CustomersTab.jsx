import { useCallback, useEffect, useState } from 'react'
import { addressProblem } from '../../shared/address.js'
import {
  addressValue,
  collapseSpaces,
  fullAddress,
  initialOf,
  isValidEmail,
  nameProblem,
  passwordProblem,
  phoneProblem,
} from '../../shared/auth.js'
import { cleanPhone, ordersEnabled, statusLabel } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { SOCIALS, shortLink } from '../../shared/social.js'
import { dateTime, searchText } from '../../shared/text.js'
import { safeUrl } from '../../shared/url.js'
import useModalDialog from '../../shared/useModalDialog.js'
import AddressPicker from '../../store/components/AddressPicker.jsx'
import { adminRpc } from '../api/supabase.js'
import AdminIcon from '../components/AdminIcon.jsx'

// Tab Khách hàng: xem / khóa / xóa tài khoản khách, đổi email / mật khẩu, sửa / xóa thông tin giao hàng.
// Mọi thao tác đi qua hàm trong supabase/admin-customers.sql (database kiểm tra token GitHub mỗi lần gọi).
// Xóa tài khoản hay thông tin giao hàng KHÔNG xóa đơn hàng.
const call = (fn, args) => adminRpc(fn, args, 'supabase/admin-customers.sql')
// Tài khoản quản lý (có trong bảng admins) không phải khách: ẩn khỏi danh sách.
const onlyCustomers = (list) => (list || []).filter((c) => !c.is_admin)

// Chạy 1 thao tác: báo đang chạy / lỗi.
function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (task) => {
    setBusy(true)
    setError('')
    try {
      await task()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

const ErrorLine = ({ text }) =>
  text ? (
    <p className="qt-error" role="alert">
      {text}
    </p>
  ) : null

// ---------- Họ tên + SĐT ----------
function ProfileForm({ customer, onSaved }) {
  const [form, setForm] = useState({ fullName: customer.full_name || '', phone: customer.phone || '' })
  const { busy, error, setError, run } = useTask()
  const dirty = form.fullName !== (customer.full_name || '') || form.phone !== (customer.phone || '')
  const submit = async (e) => {
    e.preventDefault()
    const problem = nameProblem(form.fullName) || phoneProblem(form.phone)
    if (problem) return setError(problem)
    const ok = await run(() =>
      call('admin_update_customer_profile', {
        p_id: customer.id,
        p_full_name: collapseSpaces(form.fullName),
        p_phone: cleanPhone(form.phone),
      }),
    )
    if (ok) onSaved('Đã lưu họ tên và SĐT.')
  }
  if (customer.full_name == null) {
    return <p className="qt-hint">Tài khoản này chưa có hồ sơ khách hàng (ví dụ tài khoản tạo tay trong Supabase).</p>
  }
  return (
    <form className="qt-cust-form" onSubmit={submit} noValidate>
      <div className="qt-row">
        <label className="qt-field">
          <span className="qt-label">Họ và tên</span>
          <input
            className="qt-input"
            maxLength={50}
            value={form.fullName}
            onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
          />
        </label>
        <label className="qt-field">
          <span className="qt-label">Số điện thoại</span>
          <input
            className="qt-input"
            type="tel"
            maxLength={15}
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
          />
        </label>
      </div>
      <ErrorLine text={error} />
      <div className="qt-cust-actions">
        <button type="submit" className="qt-btn" disabled={busy || !dirty}>
          {busy ? 'Đang lưu…' : 'Lưu họ tên, SĐT'}
        </button>
      </div>
    </form>
  )
}

// ---------- Email + mật khẩu đăng nhập ----------
function LoginForm({ customer, onSaved }) {
  const [email, setEmail] = useState(customer.email || '')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const { busy, error, setError, run } = useTask()
  const emailChanged = email.trim().toLowerCase() !== (customer.email || '')
  const submit = async (e) => {
    e.preventDefault()
    if (emailChanged && !isValidEmail(email)) return setError('Email chưa đúng định dạng (ví dụ: ten@gmail.com).')
    if (password && passwordProblem(password)) return setError(passwordProblem(password))
    if (!emailChanged && !password) return setError('Chưa có gì thay đổi.')
    const ok = await run(() =>
      call('admin_update_customer_login', {
        p_id: customer.id,
        p_email: emailChanged ? email.trim().toLowerCase() : null,
        p_password: password || null,
      }),
    )
    if (ok) {
      setPassword('')
      onSaved(
        [emailChanged && 'Đã đổi email đăng nhập.', password && 'Đã đặt mật khẩu mới (khách bị đăng xuất khỏi mọi máy).']
          .filter(Boolean)
          .join(' '),
      )
    }
  }
  return (
    <form className="qt-cust-form" onSubmit={submit} noValidate>
      <div className="qt-row">
        <label className="qt-field">
          <span className="qt-label">Email đăng nhập</span>
          <input
            className="qt-input"
            type="email"
            maxLength={120}
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="qt-field">
          <span className="qt-label">Mật khẩu mới (để trống = giữ nguyên)</span>
          <span className="qt-cust-password">
            <input
              className="qt-input"
              type={shown ? 'text' : 'password'}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              placeholder="Ít nhất 8 ký tự, có chữ và số"
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="qt-btn ghost" onClick={() => setShown((s) => !s)}>
              {shown ? 'Ẩn' : 'Hiện'}
            </button>
          </span>
        </label>
      </div>
      <p className="qt-hint">Mật khẩu được mã hóa, quản trị cũng không xem được mật khẩu cũ — chỉ đặt mật khẩu mới.</p>
      <ErrorLine text={error} />
      <div className="qt-cust-actions">
        <button type="submit" className="qt-btn" disabled={busy || (!emailChanged && !password)}>
          {busy ? 'Đang lưu…' : 'Lưu email / mật khẩu'}
        </button>
      </div>
    </form>
  )
}

// ---------- 1 thông tin giao hàng: xem / sửa / xóa ----------
function AddressEditor({ address, onDone }) {
  const [value, setValue] = useState(() => addressValue(address))
  const [problem, setProblem] = useState(null)
  const { busy, error, run } = useTask()
  const recipient = (key) => ({
    value: value[key] || '',
    'aria-invalid': problem?.[0] === key ? 'true' : undefined,
    onChange: (e) => setValue((v) => ({ ...v, [key]: e.target.value })),
  })
  const submit = async (e) => {
    e.preventDefault()
    const nameError = nameProblem(value.recipientName)
    const phoneError = phoneProblem(value.recipientPhone)
    const found = nameError
      ? ['recipientName', nameError.replace('Họ và tên', 'Tên người nhận')]
      : phoneError
        ? ['recipientPhone', phoneError]
        : addressProblem(value)
    setProblem(found)
    if (found) return
    const old = value.addressType === 'old'
    const ok = await run(() =>
      call('admin_update_address', {
        p_id: address.id,
        p: {
          recipient_name: collapseSpaces(value.recipientName),
          recipient_phone: cleanPhone(value.recipientPhone),
          address_type: value.addressType,
          province_code: value.province.code,
          province_name: value.province.name,
          district_code: old ? (value.district?.code ?? '') : '',
          district_name: old ? (value.district?.name ?? '') : '',
          ward_code: value.ward.code,
          ward_name: value.ward.name,
          street: collapseSpaces(value.street),
        },
      }),
    )
    if (ok) onDone('Đã cập nhật thông tin giao hàng.')
  }
  return (
    <form className="qt-cust-address-form" onSubmit={submit} noValidate>
      <div className="qt-row">
        <label className="qt-field">
          <span className="qt-label">Tên người nhận</span>
          <input className="qt-input" maxLength={50} {...recipient('recipientName')} />
        </label>
        <label className="qt-field">
          <span className="qt-label">SĐT người nhận</span>
          <input className="qt-input" type="tel" maxLength={15} {...recipient('recipientPhone')} />
        </label>
      </div>
      <AddressPicker legend="Địa chỉ" value={value} errors={{ [problem?.[0]]: true }} onChange={setValue} />
      <ErrorLine text={problem?.[1] || error} />
      <div className="qt-cust-actions">
        <button type="button" className="qt-btn ghost" disabled={busy} onClick={() => onDone('')}>
          Hủy
        </button>
        <button type="submit" className="qt-btn" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu thông tin giao hàng'}
        </button>
      </div>
    </form>
  )
}

function AddressList({ customer, onSaved }) {
  const [editing, setEditing] = useState(null)
  const { busy, error, run } = useTask()
  const remove = async (a) => {
    if (!window.confirm(`Xóa thông tin giao hàng "${a.recipient_name} · ${fullAddress(a)}"? Đơn đã đặt không bị ảnh hưởng.`))
      return
    if (await run(() => call('admin_delete_address', { p_id: a.id }))) onSaved('Đã xóa thông tin giao hàng.')
  }
  if (!customer.addresses.length) return <p className="qt-hint">Khách chưa lưu thông tin giao hàng nào.</p>
  return (
    <>
      <ul className="qt-cust-addresses">
        {customer.addresses.map((a) =>
          editing === a.id ? (
            <li key={a.id}>
              <AddressEditor
                address={a}
                onDone={(message) => {
                  setEditing(null)
                  if (message) onSaved(message)
                }}
              />
            </li>
          ) : (
            <li key={a.id} className="qt-cust-address">
              <div>
                <strong>
                  {a.recipient_name || customer.full_name} · {a.recipient_phone || customer.phone}
                </strong>
                {a.is_default && <span className="qt-tag">Mặc định</span>}
                <p>{fullAddress(a)}</p>
              </div>
              <div className="qt-cust-address-actions">
                <button
                  type="button"
                  className="qt-icon-btn"
                  aria-label="Sửa thông tin giao hàng"
                  title="Sửa"
                  disabled={busy || editing !== null}
                  onClick={() => setEditing(a.id)}
                >
                  <AdminIcon name="edit" />
                </button>
                <button
                  type="button"
                  className="qt-icon-btn danger"
                  aria-label="Xóa thông tin giao hàng"
                  title="Xóa"
                  disabled={busy || editing !== null}
                  onClick={() => remove(a)}
                >
                  <AdminIcon name="trash" />
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      <ErrorLine text={error} />
    </>
  )
}

// ---------- Hộp thoại chi tiết 1 khách ----------
function CustomerDialog({ id, onClose, onChanged, onNotify }) {
  const ref = useModalDialog()
  const [detail, setDetail] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [version, setVersion] = useState(0) // tăng sau mỗi lần lưu để tải lại + tạo lại form
  const { busy, error, run } = useTask()

  useEffect(() => {
    let alive = true
    call('admin_customer_detail', { p_id: id }).then(
      (data) => alive && setDetail(data),
      (e) => alive && setLoadError(e.message),
    )
    return () => {
      alive = false
    }
  }, [id, version])

  const saved = (text) => {
    setMessage(text)
    setVersion((v) => v + 1)
    onChanged()
  }
  const toggleBan = async () => {
    const ban = !detail.banned
    if (
      ban &&
      !window.confirm(`Khóa tài khoản ${detail.email}? Khách sẽ bị đăng xuất và không đăng nhập được cho tới khi mở khóa.`)
    )
      return
    if (await run(() => call('admin_set_customer_ban', { p_id: id, p_banned: ban }))) {
      saved(ban ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.')
    }
  }
  const remove = async () => {
    const answer = window.prompt(
      `Xóa hẳn tài khoản ${detail.email}? Hồ sơ và thông tin giao hàng sẽ bị xóa, ` +
        `${detail.orders.length} đơn hàng của khách vẫn được giữ lại. Không khôi phục được.\n\nGõ XOA để xác nhận:`,
    )
    if (answer?.trim().toUpperCase() !== 'XOA') return
    if (await run(() => call('admin_delete_customer', { p_id: id }))) {
      onChanged()
      onNotify(`Đã xóa tài khoản ${detail.email}. Đơn hàng cũ vẫn còn trong tab Đơn hàng.`)
      ref.current.close()
    }
  }

  return (
    <dialog
      ref={ref}
      className="qt-dialog qt-cust-dialog"
      aria-label="Chi tiết khách hàng"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) ref.current.close()
      }}
    >
      <div className="qt-dialog-head">
        <h2>{detail ? detail.full_name || detail.email : 'Khách hàng'}</h2>
        <button type="button" className="qt-icon-btn" aria-label="Đóng" onClick={() => ref.current.close()}>
          <AdminIcon name="close" />
        </button>
      </div>
      <div className="qt-dialog-body">
        {!detail ? (
          loadError ? <ErrorLine text={loadError} /> : <p className="qt-hint">Đang tải…</p>
        ) : (
          <>
            <div className="qt-cust-summary">
              {detail.banned ? <span className="qt-tag qt-tag-banned">Đã khóa</span> : <span className="qt-tag">Đang hoạt động</span>}
              <span className="qt-hint">Tạo lúc {dateTime(detail.created_at)}</span>
              <span className="qt-hint">
                Đăng nhập gần nhất: {detail.last_sign_in_at ? dateTime(detail.last_sign_in_at) : 'chưa đăng nhập'}
              </span>
            </div>
            {message && (
              <p className="qt-cust-saved" role="status">
                <AdminIcon name="check" /> {message}
              </p>
            )}

            <section className="qt-cust-section">
              <h3>Thông tin cá nhân</h3>
              <ProfileForm key={`p${version}`} customer={detail} onSaved={saved} />
              {/* Link khách tự thêm ở trang Tài khoản (supabase/social-links.sql) */}
              {Object.keys(SOCIALS).map((kind) =>
                safeUrl(detail[kind]) ? (
                  <p key={kind}>
                    {SOCIALS[kind].label}:{' '}
                    <a href={safeUrl(detail[kind])} target="_blank" rel="noreferrer">
                      {shortLink(detail[kind])}
                    </a>
                  </p>
                ) : null,
              )}
            </section>
            <section className="qt-cust-section">
              <h3>Đăng nhập</h3>
              <LoginForm key={`l${version}`} customer={detail} onSaved={saved} />
            </section>
            <section className="qt-cust-section">
              <h3>Thông tin giao hàng ({detail.addresses.length})</h3>
              <AddressList key={`a${version}`} customer={detail} onSaved={saved} />
            </section>
            <section className="qt-cust-section">
              <h3>Đơn hàng ({detail.orders.length})</h3>
              {detail.orders.length ? (
                <ul className="qt-cust-orders">
                  {detail.orders.map((o) => (
                    <li key={o.id}>
                      <strong>{o.code}</strong>
                      <span className="qt-hint">{dateTime(o.created_at)}</span>
                      <span className={`qt-tag status-${o.status}`}>{statusLabel(o.status)}</span>
                      <span className="qt-cust-order-total">{formatPrice(o.total)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="qt-hint">Khách chưa có đơn nào.</p>
              )}
              <p className="qt-hint">Xóa tài khoản hoặc thông tin giao hàng không xóa các đơn này.</p>
            </section>
          </>
        )}
      </div>
      {detail && (
        <div className="qt-dialog-foot">
          <ErrorLine text={error} />
          <button type="button" className="qt-btn danger" disabled={busy} onClick={remove}>
            <AdminIcon name="trash" /> Xóa tài khoản
          </button>
          <span className="qt-spacer" />
          <button type="button" className={`qt-btn ${detail.banned ? '' : 'danger'}`} disabled={busy} onClick={toggleBan}>
            <AdminIcon name={detail.banned ? 'unlock' : 'lock'} /> {detail.banned ? 'Mở khóa' : 'Khóa tài khoản'}
          </button>
        </div>
      )}
    </dialog>
  )
}

// ---------- Danh sách khách ----------
export default function CustomersTab({ onNotify }) {
  const [customers, setCustomers] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(null) // id khách đang xem

  const load = useCallback(
    () =>
      call('admin_customers').then(
        (data) => {
          setError('')
          setCustomers(onlyCustomers(data))
        },
        (e) => setError(`Không tải được danh sách khách: ${e.message}`),
      ),
    [],
  )

  useEffect(() => {
    if (!ordersEnabled) return undefined
    let alive = true
    call('admin_customers').then(
      (data) => alive && setCustomers(onlyCustomers(data)),
      (e) => alive && setError(`Không tải được danh sách khách: ${e.message}`),
    )
    return () => {
      alive = false
    }
  }, [])

  if (!ordersEnabled) return <div className="qt-empty">Chưa cấu hình Supabase (file .env).</div>
  if (error && !customers) {
    return (
      <div className="qt-empty qt-error-box" role="alert">
        <p>{error}</p>
        <button type="button" className="qt-btn" onClick={load}>
          Thử lại
        </button>
      </div>
    )
  }
  if (!customers) return <div className="qt-empty">Đang tải danh sách khách…</div>

  const banned = customers.filter((c) => c.banned)
  const filters = [
    ['all', 'Tất cả', customers.length],
    ['active', 'Đang hoạt động', customers.length - banned.length],
    ['banned', 'Đã khóa', banned.length],
  ]
  const keyword = searchText(q)
  const shown = customers
    .filter((c) => filter === 'all' || (filter === 'banned') === c.banned)
    .filter((c) => searchText(`${c.email} ${c.full_name ?? ''} ${c.phone ?? ''}`).includes(keyword))

  return (
    <div className="qt-customers">
      <div className="qt-orders-bar">
        <div className="qt-orders-filters" role="group" aria-label="Lọc khách hàng">
          {filters.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              className={`${key === 'banned' ? 'is-warn' : ''} ${filter === key ? 'on' : ''}`}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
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
              placeholder="Tìm email, tên, SĐT…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Tìm khách hàng"
            />
          </label>
          <button type="button" className="qt-btn ghost" onClick={load}>
            <AdminIcon name="refresh" /> Tải lại
          </button>
        </div>
      </div>
      {error && <p className="qt-error">{error}</p>}

      {shown.length ? (
        <ul className="qt-cust-list">
          {shown.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={`qt-cust-row ${c.banned ? 'is-banned' : ''}`}
                onClick={() => setOpen(c.id)}
              >
                <span className="qt-cust-avatar" aria-hidden="true">
                  {initialOf(c.full_name, c.email)}
                </span>
                <span className="qt-cust-main">
                  <strong>{c.full_name || '(chưa có hồ sơ)'}</strong>
                  <small>
                    {c.email}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </small>
                </span>
                <span className="qt-cust-meta">
                  {c.banned && <span className="qt-tag qt-tag-banned">Đã khóa</span>}
                  <span className="qt-hint">
                    {c.address_count} địa chỉ · {c.order_count} đơn
                  </span>
                </span>
                <AdminIcon name="right" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="qt-empty">{keyword ? `Không tìm thấy khách nào khớp "${q.trim()}".` : 'Chưa có khách nào.'}</div>
      )}

      {open && (
        <CustomerDialog
          key={open}
          id={open}
          onClose={() => setOpen(null)}
          onChanged={load}
          onNotify={onNotify}
        />
      )}
    </div>
  )
}
