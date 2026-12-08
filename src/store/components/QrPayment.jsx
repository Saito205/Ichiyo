import { useEffect, useRef, useState } from 'react'
import { copyText } from '../../shared/clipboard.js'
import { claimQrPayment, myOrder, paymentAccount, statusLabel } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { dateTime } from '../../shared/text.js'
import { bankName, cleanTransferNote, vietQrPayload } from '../../shared/vietqr.js'
import Icon from './Icon.jsx'
import { ShopChannelLinks } from './PaymentModal.jsx'

// Ảnh mã QR (PNG) tạo ngay trên máy. Thư viện qrcode chỉ được tải khi cần.
function useQrImage(payload) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!payload) return undefined
    let alive = true
    import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(payload, { width: 600, margin: 2, errorCorrectionLevel: 'M' }).then((url) => alive && setSrc(url)),
    )
    return () => {
      alive = false
    }
  }, [payload])
  return src
}

// Một dòng thông tin chuyển khoản + nút sao chép (cho ai không quét được mã).
function CopyRow({ label, value, display }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div className="qrpay-row">
      <dt>{label}</dt>
      <dd>
        <strong>{display ?? value}</strong>
        <button
          type="button"
          className="tracking-copy"
          onClick={() =>
            copyText(String(value)).then((ok) => {
              if (!ok) return
              setCopied(true)
              clearTimeout(timer.current)
              timer.current = setTimeout(() => setCopied(false), 2000)
            })
          }
        >
          {copied ? 'Đã sao chép' : 'Sao chép'}
        </button>
      </dd>
    </div>
  )
}

// Thanh toán chuyển khoản cho 1 đơn: mã VietQR điền sẵn số tài khoản, số tiền, nội dung = mã đơn.
// Khách chuyển xong bấm "Tôi đã chuyển khoản"; tiệm kiểm tra app ngân hàng rồi xác nhận đơn.
export default function QrPayment({ code }) {
  const [state, setState] = useState({ loading: true, order: null, account: null, error: '' })
  const [busy, setBusy] = useState(false)
  const [claimError, setClaimError] = useState('')

  useEffect(() => {
    let alive = true
    let timer = 0
    const load = (first) =>
      Promise.all([myOrder(code), first ? paymentAccount() : null]).then(
        ([order, account]) => {
          if (!alive) return
          setState((s) => ({ loading: false, order, account: account ?? s.account, error: '' }))
          // Đang chờ tiệm xác nhận: tự xem lại mỗi 20 giây để báo khi tiệm đã nhận tiền.
          if (order?.status === 'cho_thanh_toan') timer = setTimeout(() => load(false), 20000)
        },
        (e) => alive && setState((s) => ({ ...s, loading: false, error: s.order ? '' : e.message })),
      )
    load(true)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [code])

  const { order, account } = state
  const ready = order?.status === 'cho_thanh_toan' && account?.account_no
  const note = cleanTransferNote(order?.code)
  const payload = ready
    ? vietQrPayload({ bankBin: account.bank_bin, accountNo: account.account_no, amount: order.total, note })
    : ''
  const qr = useQrImage(payload)

  if (state.loading) return <div className="empty">Đang tải thông tin thanh toán…</div>
  if (state.error) {
    return (
      <p className="order-error" role="alert">
        {state.error}
      </p>
    )
  }
  if (!order) {
    return (
      <div className="empty">
        <h2>Không tìm thấy đơn {code}</h2>
        <p>Đơn này không có trong tài khoản đang đăng nhập.</p>
        <div className="empty-actions">
          <a href="#/my-orders" className="btn">
            Đơn hàng của tôi
          </a>
        </div>
      </div>
    )
  }
  if (order.status !== 'cho_thanh_toan') {
    const paid = order.payment_method === 'qr' && ['da_xac_nhan', 'da_gui'].includes(order.status)
    return (
      <div className="qrpay-done" role="status">
        {paid && (
          <span className="order-placed-icon" aria-hidden="true">
            <Icon name="check" size={28} />
          </span>
        )}
        <h2>{paid ? `Tiệm đã nhận tiền cho đơn ${order.code}` : `Đơn ${order.code}: ${statusLabel(order.status)}`}</h2>
        <p>{paid ? 'Đơn đã được xác nhận, tiệm sẽ gửi hàng sớm nhé.' : 'Đơn này không cần thanh toán qua mã QR nữa.'}</p>
        <a href="#/my-orders" className="btn">
          Xem đơn hàng
        </a>
      </div>
    )
  }
  if (!account?.account_no) {
    return (
      <div className="pay-notice" role="note">
        <p>
          <Icon name="info" size={18} />
          <span>
            Tiệm chưa cài tài khoản nhận tiền. Bạn nhắn tiệm kèm mã đơn <strong>{order.code}</strong> để được hướng dẫn
            chuyển khoản nhé.
          </span>
        </p>
        <ShopChannelLinks />
      </div>
    )
  }

  const claim = async () => {
    setBusy(true)
    setClaimError('')
    try {
      const at = await claimQrPayment(order.code)
      setState((s) => ({ ...s, order: { ...s.order, paid_claimed_at: at } }))
    } catch (e) {
      setClaimError(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="qrpay">
      <div className="qrpay-code">
        {qr ? (
          <img src={qr} alt={`Mã VietQR chuyển ${formatPrice(order.total)} cho đơn ${order.code}`} width="280" height="280" />
        ) : (
          <div className="qrpay-placeholder" aria-hidden="true" />
        )}
        <p className="qrpay-scan">Mở app ngân hàng bất kỳ → Quét mã QR</p>
        {qr && (
          <a href={qr} download={`QR-${order.code}.png`} className="btn btn-outline btn-small">
            Lưu ảnh mã QR
          </a>
        )}
        <small className="qrpay-tip">Đang dùng điện thoại? Lưu ảnh rồi chọn ảnh này trong mục quét QR của app ngân hàng.</small>
      </div>

      <div className="qrpay-info">
        <dl>
          <div className="qrpay-row">
            <dt>Ngân hàng</dt>
            <dd>
              <strong>{bankName(account.bank_bin)}</strong>
            </dd>
          </div>
          <CopyRow label="Số tài khoản" value={account.account_no} />
          <div className="qrpay-row">
            <dt>Chủ tài khoản</dt>
            <dd>
              <strong>{account.account_name}</strong>
            </dd>
          </div>
          <CopyRow label="Số tiền" value={order.total} display={formatPrice(order.total)} />
          <CopyRow label="Nội dung" value={note} />
        </dl>
        <p className="pay-cod-warn">Giữ nguyên số tiền và nội dung chuyển khoản để tiệm nhận ra đơn của bạn.</p>

        {order.paid_claimed_at ? (
          <div className="qrpay-claimed" role="status">
            <Icon name="check" size={18} />
            <span>
              Bạn đã báo chuyển khoản lúc {dateTime(order.paid_claimed_at)}. Tiệm sẽ xác nhận đơn khi thấy tiền về
              (trang này tự cập nhật).
            </span>
          </div>
        ) : (
          <button type="button" className="btn qrpay-claim" disabled={busy} onClick={claim}>
            {busy ? 'Đang gửi…' : 'Tôi đã chuyển khoản'}
          </button>
        )}
        {claimError && (
          <p className="order-error" role="alert">
            {claimError}
          </p>
        )}
      </div>
    </div>
  )
}
