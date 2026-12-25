import { useState } from 'react'
import { formatPrice } from '../../shared/price.js'
import useModalDialog from '../../shared/useModalDialog.js'
import { dayLabel, findVoucher, myVouchers, voucherDiscount, voucherLabel } from '../../shared/vouchers.js'
import Icon from './Icon.jsx'

function VoucherOption({ voucher, goods, checked, onPick }) {
  const missing = Math.max(0, voucher.min_order - goods)
  return (
    <label className={`voucher-option ${checked ? 'on' : ''} ${missing ? 'off' : ''}`}>
      <input type="radio" name="voucher" checked={checked} disabled={missing > 0} onChange={() => onPick(voucher)} />
      <span>
        <strong>{voucherLabel(voucher)}</strong>
        {voucher.name && <span>{voucher.name}</span>}
        <small>
          {voucher.code} · {voucher.min_order > 0 ? `Đơn từ ${formatPrice(voucher.min_order)}` : 'Mọi đơn hàng'} · Hết hạn{' '}
          {dayLabel(voucher.expires_on)}
        </small>
        {missing > 0 && <small className="voucher-missing">Mua thêm {formatPrice(missing)} để dùng</small>}
      </span>
      {voucher.audience === 'personal' && <span className="address-badge">Dành riêng cho bạn</span>}
    </label>
  )
}

function VoucherDialog({ goods, value, list, loadError, onApply, onClose }) {
  const dialogRef = useModalDialog()
  const close = () => dialogRef.current?.close()
  const [picked, setPicked] = useState(value)
  const [found, setFound] = useState(null) // voucher vừa nhập mã
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const all = found && !list?.some((v) => v.code === found.code) ? [found, ...(list || [])] : list || []

  const search = async (e) => {
    e.preventDefault()
    if (busy || !code.trim()) return
    setBusy(true)
    setError('')
    try {
      const voucher = await findVoucher(code.trim())
      setFound(voucher)
      if (goods >= voucher.min_order) setPicked(voucher)
      else setError(`Voucher này dùng cho đơn từ ${formatPrice(voucher.min_order)} tiền hàng.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal pay-modal"
      aria-labelledby="voucher-title"
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && close()}
    >
      <div className="pay-body">
        <h2 id="voucher-title">Chọn voucher</h2>
        <form className="voucher-code" onSubmit={search}>
          <label className="order-field">
            <span>Mã voucher</span>
            <input
              value={code}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </label>
          <button type="submit" className="btn btn-outline" disabled={busy || !code.trim()}>
            {busy ? 'Đang tìm…' : 'Áp dụng'}
          </button>
        </form>
        {(error || loadError) && (
          <p className="order-error" role="alert">
            {error || loadError}
          </p>
        )}
        {all.length > 0 ? (
          <div className="voucher-list" role="radiogroup" aria-labelledby="voucher-title">
            {all.map((v) => (
              <VoucherOption key={v.code} voucher={v} goods={goods} checked={picked?.code === v.code} onPick={setPicked} />
            ))}
          </div>
        ) : (
          !loadError && <p className="pay-total">{list ? 'Bạn chưa có voucher nào dùng được.' : 'Đang tải voucher…'}</p>
        )}
        <div className="account-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              if (picked) onApply(null)
              close()
            }}
          >
            {picked ? 'Không dùng voucher' : 'Đóng'}
          </button>
          {picked && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onApply(picked)
                close()
              }}
            >
              Dùng voucher này
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

// Dòng Voucher trong giỏ hàng: bấm để mở bảng chọn. goods: tiền hàng (chưa gồm phí ship).
export default function VoucherPicker({ goods, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(null) // null = đang tải
  const [loadError, setLoadError] = useState('')
  const discount = voucherDiscount(value, goods)

  const show = () => {
    setOpen(true)
    setLoadError('')
    myVouchers().then(setList, (e) => setLoadError(e.message))
  }
  return (
    <div className="voucher-row">
      <Icon name="ticket" size={22} />
      <div>
        <strong>Voucher</strong>
        {value && (
          <span className={discount ? '' : 'voucher-missing'} role="status">
            {discount
              ? `${value.code} · ${voucherLabel(value)}`
              : `${value.code} chưa được áp dụng: đơn cần từ ${formatPrice(value.min_order)} tiền hàng`}
          </span>
        )}
      </div>
      <button type="button" className="btn btn-outline btn-small" onClick={show}>
        {value ? 'Đổi voucher' : 'Chọn voucher'}
      </button>
      {open && (
        <VoucherDialog
          goods={goods}
          value={value}
          list={list}
          loadError={loadError}
          onApply={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
