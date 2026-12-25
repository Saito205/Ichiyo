import { useCallback, useEffect, useState } from 'react'
import { ordersEnabled } from '../../shared/orders.js'
import { formatPrice, parsePrice } from '../../shared/price.js'
import { dateTime, searchText } from '../../shared/text.js'
import useModalDialog from '../../shared/useModalDialog.js'
import { expiryLabel, todayIso, voucherLabel } from '../../shared/vouchers.js'
import { adminRpc } from '../api/supabase.js'
import AdminIcon from '../components/AdminIcon.jsx'
import DateField from '../components/DateField.jsx'

// Tab Voucher: tạo / sửa / tạm dừng / xóa voucher. Quy tắc áp dụng nằm trong supabase/vouchers.sql.
const call = (fn, args) => adminRpc(fn, args, 'supabase/vouchers.sql')

const AUDIENCES = [
  ['all', 'Tất cả khách', 'Khách nào đăng nhập cũng thấy và dùng được.'],
  ['personal', 'Khách cụ thể', 'Chỉ những khách bạn chọn mới thấy và dùng được.'],
  ['none', 'Chưa phát', 'Cất sẵn, chưa ai dùng được. Sửa voucher để phát sau.'],
]
const STATUS = {
  running: ['Đang chạy', ''],
  draft: ['Chưa phát', 'soft'],
  paused: ['Tạm dừng', 'warn'],
  out: ['Hết số lượng', 'sold-out'],
  expired: ['Hết hạn', 'sold-out'],
}
function statusOf(v) {
  if (v.expires_on && v.expires_on < todayIso()) return 'expired'
  if (!v.active) return 'paused'
  if (v.audience === 'none') return 'draft'
  if (v.audience === 'all' && v.quantity && v.used >= v.quantity) return 'out'
  return 'running'
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const randomCode = () => 'IY' + Array.from({ length: 6 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('')

const toForm = (v) => ({
  code: v?.code ?? randomCode(),
  name: v?.name ?? '',
  audience: v?.audience ?? 'all',
  users: v?.users.map((u) => u.id) ?? [],
  kind: v?.kind ?? 'percent',
  value: v?.value ?? 0,
  maxDiscount: v?.max_discount ?? 0,
  minOrder: v?.min_order ?? 0,
  newOnly: Boolean(v?.new_days),
  newDays: v?.new_days ?? 7,
  perUserLimited: v ? v.per_user !== null : true,
  perUser: v?.per_user ?? 1,
  quantityLimited: Boolean(v?.quantity),
  quantity: v?.quantity ?? 100,
  expiresOn: v?.expires_on ?? '',
})

function problemOf(form, voucher) {
  if (!/^[A-Z0-9]{4,20}$/.test(form.code)) return 'Mã voucher gồm 4–20 chữ cái không dấu hoặc số.'
  if (form.audience === 'personal' && !form.users.length) return 'Hãy chọn ít nhất 1 khách.'
  if (!form.value) return 'Hãy nhập mức giảm.'
  if (form.kind === 'percent' && form.value > 100) return 'Giảm theo % tối đa là 100.'
  if (form.newOnly && !form.newDays) return 'Hãy nhập số ngày cho điều kiện tài khoản mới.'
  if (form.perUserLimited && !form.perUser) return 'Hãy nhập số lần mỗi tài khoản được dùng.'
  if (form.audience === 'all' && form.quantityLimited && !form.quantity) return 'Hãy nhập số lượng voucher.'
  if (form.expiresOn === null) return 'Ngày hết hạn chưa đúng (ngày/tháng/năm). Xóa trống nếu muốn voucher không hết hạn.'
  if (form.expiresOn && form.expiresOn !== voucher?.expires_on && form.expiresOn < todayIso()) return 'Ngày hết hạn đã qua, hãy chọn ngày khác.'
  return ''
}

// Ô nhập số nguyên, tự thêm dấu chấm hàng nghìn. 0 hiện thành ô trống.
function NumberField({ label, value, onChange, unit, placeholder, disabled }) {
  return (
    <label className="qt-field">
      <span className="qt-label">{label}</span>
      <span className="qt-unit">
        <input
          className="qt-input"
          inputMode="numeric"
          maxLength={11}
          disabled={disabled}
          placeholder={placeholder}
          value={value ? value.toLocaleString('vi-VN') : ''}
          onChange={(e) => onChange(parsePrice(e.target.value))}
        />
        {unit && <span>{unit}</span>}
      </span>
    </label>
  )
}

function CustomerPicker({ value, onChange }) {
  const [customers, setCustomers] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    let alive = true
    adminRpc('admin_customers', {}, 'supabase/admin-customers.sql').then(
      (data) => alive && setCustomers((data || []).filter((c) => !c.is_admin)),
      (e) => alive && setError(`Không tải được danh sách khách: ${e.message}`),
    )
    return () => {
      alive = false
    }
  }, [])
  if (error) return <p className="qt-error">{error}</p>
  if (!customers) return <p className="qt-hint">Đang tải danh sách khách…</p>
  const keyword = searchText(q)
  const shown = customers.filter((c) => searchText(`${c.email} ${c.full_name ?? ''} ${c.phone ?? ''}`).includes(keyword))
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="qt-voucher-people">
      <label className="qt-search">
        <AdminIcon name="search" />
        <input
          type="search"
          placeholder="Tìm email, tên, SĐT…"
          aria-label="Tìm khách để tặng voucher"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
      </label>
      <ul>
        {shown.map((c) => (
          <li key={c.id}>
            <label className="qt-check">
              <input type="checkbox" checked={value.includes(c.id)} onChange={() => toggle(c.id)} />
              <span>
                <strong>{c.full_name || '(chưa có hồ sơ)'}</strong>
                <small>{[c.email, c.phone].filter(Boolean).join(' · ')}</small>
              </span>
            </label>
          </li>
        ))}
        {!shown.length && <li className="qt-hint">Không có khách nào khớp.</li>}
      </ul>
      <p className="qt-hint">Đã chọn {value.length} khách</p>
    </div>
  )
}

function VoucherDialog({ voucher, onClose, onSaved }) {
  const ref = useModalDialog()
  const [form, setForm] = useState(() => toForm(voucher))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const percent = form.kind === 'percent'

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const problem = problemOf(form, voucher)
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      await call('admin_save_voucher', {
        p_id: voucher?.id ?? null,
        p: {
          code: form.code,
          name: form.name,
          audience: form.audience,
          users: form.audience === 'personal' ? form.users : [],
          kind: form.kind,
          value: form.value,
          max_discount: percent && form.maxDiscount ? form.maxDiscount : null,
          min_order: form.minOrder,
          new_days: form.newOnly ? form.newDays : null,
          per_user: form.perUserLimited ? form.perUser : null,
          quantity: form.audience === 'all' && form.quantityLimited ? form.quantity : null,
          expires_on: form.expiresOn || null,
        },
      })
      onSaved(voucher ? `Đã lưu voucher ${form.code}.` : `Đã tạo voucher ${form.code}.`)
      ref.current?.close()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="qt-dialog"
      aria-labelledby="qt-voucher-title"
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
    >
      <form onSubmit={submit} noValidate>
        <div className="qt-dialog-head">
          <h2 id="qt-voucher-title">{voucher ? `Sửa voucher ${voucher.code}` : 'Tạo voucher'}</h2>
          <button type="button" className="qt-icon-btn" aria-label="Đóng" disabled={busy} onClick={() => ref.current.close()}>
            <AdminIcon name="close" />
          </button>
        </div>
        <div className="qt-dialog-body">
          <div className="qt-row">
            <label className="qt-field">
              <span className="qt-label">Mã voucher</span>
              <input
                className="qt-input"
                maxLength={20}
                autoComplete="off"
                value={form.code}
                onChange={(e) => set('code')(e.target.value.toUpperCase().replace(/\s/g, ''))}
              />
            </label>
            <label className="qt-field">
              <span className="qt-label">Tên hiện cho khách (không bắt buộc)</span>
              <input
                className="qt-input"
                maxLength={80}
                placeholder="Ví dụ: Chào bạn mới"
                value={form.name}
                onChange={(e) => set('name')(e.target.value)}
              />
            </label>
          </div>

          <fieldset className="qt-voucher-choice">
            <legend className="qt-label">Dành cho</legend>
            {AUDIENCES.map(([key, label, hint]) => (
              <label key={key} className="qt-check">
                <input type="radio" name="audience" checked={form.audience === key} onChange={() => set('audience')(key)} />
                <span>
                  {label}
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {form.audience === 'personal' && <CustomerPicker value={form.users} onChange={set('users')} />}

          <div className="qt-row">
            <label className="qt-field">
              <span className="qt-label">Kiểu giảm</span>
              <select
                className="qt-input"
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value, value: 0 }))}
              >
                <option value="percent">Theo phần trăm (%)</option>
                <option value="amount">Số tiền cụ thể</option>
              </select>
            </label>
            <NumberField label="Mức giảm" value={form.value} onChange={set('value')} unit={percent ? '%' : '₫'} />
            {percent && (
              <NumberField
                label="Giảm tối đa"
                value={form.maxDiscount}
                onChange={set('maxDiscount')}
                unit="₫"
                placeholder="Không giới hạn"
              />
            )}
            <NumberField
              label="Tiền hàng tối thiểu"
              value={form.minOrder}
              onChange={set('minOrder')}
              unit="₫"
              placeholder="Không yêu cầu"
            />
          </div>

          <div className="qt-voucher-limits">
            <div>
              <label className="qt-check">
                <input type="checkbox" checked={form.newOnly} onChange={(e) => set('newOnly')(e.target.checked)} />
                Chỉ cho tài khoản mới tạo
              </label>
              {form.newOnly && (
                <NumberField label="Tạo trong vòng" value={form.newDays} onChange={set('newDays')} unit="ngày" />
              )}
            </div>
            <div>
              <label className="qt-check">
                <input type="checkbox" checked={form.perUserLimited} onChange={(e) => set('perUserLimited')(e.target.checked)} />
                Giới hạn số lần mỗi tài khoản
              </label>
              {form.perUserLimited && (
                <NumberField label="Mỗi tài khoản dùng" value={form.perUser} onChange={set('perUser')} unit="lần" />
              )}
            </div>
            {form.audience === 'all' && (
              <div>
                <label className="qt-check">
                  <input
                    type="checkbox"
                    checked={form.quantityLimited}
                    onChange={(e) => set('quantityLimited')(e.target.checked)}
                  />
                  Giới hạn tổng số lượng
                </label>
                {form.quantityLimited && (
                  <NumberField label="Số lượng voucher" value={form.quantity} onChange={set('quantity')} unit="lượt" />
                )}
              </div>
            )}
          </div>

          <DateField
            label="Dùng được tới hết ngày"
            hint="Để trống: voucher không hết hạn."
            value={form.expiresOn}
            min={todayIso()}
            onChange={set('expiresOn')}
          />
          {voucher && <p className="qt-hint">Tạo lúc {dateTime(voucher.created_at)}</p>}
        </div>
        <div className="qt-dialog-foot">
          {error && (
            <p className="qt-error" role="alert">
              {error}
            </p>
          )}
          <span className="qt-spacer" />
          <button type="button" className="qt-btn ghost" disabled={busy} onClick={() => ref.current.close()}>
            Hủy
          </button>
          <button type="submit" className="qt-btn" disabled={busy}>
            {busy ? 'Đang lưu…' : voucher ? 'Lưu voucher' : 'Tạo voucher'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function peopleLabel(v) {
  if (v.audience === 'all') return 'Tất cả khách'
  if (v.audience === 'none') return 'Chưa phát cho ai'
  const names = v.users.map((u) => u.full_name || u.email)
  if (!names.length) return 'Không còn khách nào'
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} và ${names.length - 2} khách khác` : names.join(', ')
}

function VoucherRow({ voucher: v, busy, onEdit, onToggle, onDelete }) {
  const [label, tone] = STATUS[statusOf(v)]
  const rules = [
    v.min_order > 0 && `Đơn từ ${formatPrice(v.min_order)}`,
    v.new_days && `Tài khoản mới trong ${v.new_days} ngày`,
    v.per_user ? `${v.per_user} lần / tài khoản` : 'Không giới hạn số lần / tài khoản',
  ].filter(Boolean)
  return (
    <li className="qt-voucher">
      <div className="qt-voucher-main">
        <p>
          <strong>{v.code}</strong> <span className={`qt-tag ${tone}`}>{label}</span>
        </p>
        <p className="qt-voucher-value">
          {voucherLabel(v)}
          {v.name && ` · ${v.name}`}
        </p>
        <p className="qt-hint">
          {peopleLabel(v)} · {rules.join(' · ')}
        </p>
        <p className="qt-hint">
          Tạo {dateTime(v.created_at)} · {expiryLabel(v)}
        </p>
      </div>
      <p className="qt-voucher-used">
        Đã dùng <strong>{v.used}</strong>
        {v.audience === 'all' && v.quantity ? ` / ${v.quantity}` : ''} lượt
      </p>
      <div className="qt-voucher-actions">
        <button type="button" className="qt-btn ghost" disabled={busy} onClick={onToggle}>
          {v.active ? 'Tạm dừng' : 'Chạy lại'}
        </button>
        <button type="button" className="qt-icon-btn" aria-label={`Sửa voucher ${v.code}`} title="Sửa" disabled={busy} onClick={onEdit}>
          <AdminIcon name="edit" />
        </button>
        <button type="button" className="qt-icon-btn danger" aria-label={`Xóa voucher ${v.code}`} title="Xóa" disabled={busy} onClick={onDelete}>
          <AdminIcon name="trash" />
        </button>
      </div>
    </li>
  )
}

export default function VouchersTab({ onNotify }) {
  const [vouchers, setVouchers] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null) // { voucher } — voucher null = tạo mới

  const load = useCallback(
    () =>
      call('admin_vouchers').then(
        (data) => {
          setError('')
          setVouchers(data || [])
        },
        (e) => setError(`Không tải được voucher: ${e.message}`),
      ),
    [],
  )
  useEffect(() => {
    if (ordersEnabled) load()
  }, [load])

  const run = async (task, message) => {
    setBusy(true)
    try {
      await task()
      await load()
      onNotify(message)
    } catch (e) {
      onNotify(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const remove = (v) => {
    if (!window.confirm(`Xóa voucher ${v.code}? Không khôi phục được. Đơn đã dùng voucher này vẫn giữ nguyên giá đã giảm.`)) return
    run(() => call('admin_delete_voucher', { p_id: v.id }), `Đã xóa voucher ${v.code}.`)
  }

  if (!ordersEnabled) return <div className="qt-empty">Chưa cấu hình Supabase (file .env).</div>
  if (error && !vouchers) {
    return (
      <div className="qt-empty qt-error-box" role="alert">
        <p>{error}</p>
        <button type="button" className="qt-btn" onClick={load}>
          Thử lại
        </button>
      </div>
    )
  }
  if (!vouchers) return <div className="qt-empty">Đang tải voucher…</div>

  const count = (key) => vouchers.filter((v) => statusOf(v) === key).length
  const filters = [['all', 'Tất cả', vouchers.length], ...Object.entries(STATUS).map(([key, [label]]) => [key, label, count(key)])]
  const shown = vouchers.filter((v) => filter === 'all' || statusOf(v) === filter)

  return (
    <div className="qt-vouchers">
      <div className="qt-orders-bar">
        <div className="qt-orders-filters" role="group" aria-label="Lọc voucher">
          {filters.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'on' : ''}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label} <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="qt-orders-tools">
          <button type="button" className="qt-btn ghost" onClick={load}>
            <AdminIcon name="refresh" /> Tải lại
          </button>
          <button type="button" className="qt-btn" onClick={() => setEditing({ voucher: null })}>
            <AdminIcon name="plus" /> Tạo voucher
          </button>
        </div>
      </div>
      {error && <p className="qt-error">{error}</p>}
      {shown.length ? (
        <ul className="qt-voucher-list">
          {shown.map((v) => (
            <VoucherRow
              key={v.id}
              voucher={v}
              busy={busy}
              onEdit={() => setEditing({ voucher: v })}
              onToggle={() =>
                run(
                  () => call('admin_set_voucher_active', { p_id: v.id, p_active: !v.active }),
                  v.active ? `Đã tạm dừng voucher ${v.code}.` : `Voucher ${v.code} đã chạy lại.`,
                )
              }
              onDelete={() => remove(v)}
            />
          ))}
        </ul>
      ) : (
        <div className="qt-empty">{vouchers.length ? 'Không có voucher nào ở mục này.' : 'Chưa có voucher nào.'}</div>
      )}
      {editing && (
        <VoucherDialog
          key={editing.voucher?.id ?? 'new'}
          voucher={editing.voucher}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            onNotify(message)
            load()
          }}
        />
      )}
    </div>
  )
}
