import { useCallback, useEffect, useState } from 'react'
import { ordersEnabled } from '../../shared/orders.js'
import { formatPrice } from '../../shared/price.js'
import { adminRpc } from '../api/supabase.js'
import { RANGES, niceMax, salesStats, shortMoney, stockAlerts } from '../salesStats.js'
import AdminIcon from './AdminIcon.jsx'

const ORDER_LIMIT = 500 // admin_orders trả về tối đa 500 đơn mới nhất
const ALERT_COUNT = 6
const money = (n) => (n > 0 ? formatPrice(n) : '0 ₫')

// Biểu đồ cột doanh thu. Rê chuột / chạm vào cột để xem số của ngày (tháng) đó; "Xem bảng số" có đủ mọi cột.
function RevenueChart({ buckets }) {
  const [hover, setHover] = useState(null)
  const top = niceMax(Math.max(...buckets.map((b) => b.revenue)))
  const every = buckets.length > 12 ? 5 : 1 // 30 ngày: chỉ ghi nhãn mỗi 5 ngày cho thoáng
  const shown = hover === null ? null : buckets[hover]
  if (!top) return <p className="ov-empty">Chưa có đơn nào được xác nhận trong thời gian này.</p>
  return (
    <>
      <p className="sale-readout" aria-hidden="true">
        {shown ? (
          <>
            <span>{shown.name}</span> <strong>{money(shown.revenue)}</strong> <span>{shown.orders} đơn</span>
          </>
        ) : (
          <span>Rê chuột hoặc chạm vào cột để xem chi tiết.</span>
        )}
      </p>
      <div className="sale-chart" aria-hidden="true" onPointerLeave={() => setHover(null)}>
        <div className="sale-grid">
          {[top, top / 2, 0].map((n) => (
            <span key={n}>{shortMoney(n)}</span>
          ))}
        </div>
        <div className="sale-bars">
          {buckets.map((b, i) => (
            <div
              key={b.label}
              className={`sale-col ${hover === i ? 'on' : ''}`}
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
            >
              <span className="sale-track">
                {b.revenue > 0 && <span className="sale-bar" style={{ height: `${(b.revenue / top) * 100}%` }} />}
              </span>
              <span className="sale-label">{(buckets.length - 1 - i) % every === 0 ? b.label : ''}</span>
            </div>
          ))}
        </div>
      </div>
      <details className="sale-table">
        <summary>Xem bảng số</summary>
        <table>
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Số đơn</th>
              <th>Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {[...buckets].reverse().map((b) => (
              <tr key={b.label}>
                <td>{b.name}</td>
                <td>{b.orders}</td>
                <td>{money(b.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

function Stat({ icon, label, value, sub }) {
  return (
    <div className="qt-card ov-stat sale-stat">
      <span className="ov-stat-icon">
        <AdminIcon name={icon} size={18} />
      </span>
      <div className="ov-stat-value">{value}</div>
      <div className="ov-stat-label">{label}</div>
      <div className="ov-stat-sub">{sub}</div>
    </div>
  )
}

function StockAlerts({ rows, onGo }) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, ALERT_COUNT)
  return (
    <section className="qt-card ov-panel sale-stock">
      <header className="ov-panel-head">
        <div>
          <h2>Sắp hết và hết hàng</h2>
          <p>Món còn từ 5 trở xuống, đã hết, hoặc có khách đang chờ.</p>
        </div>
        <button type="button" className="qt-link sale-link" onClick={() => onGo('products')}>
          Mở Sản phẩm <AdminIcon name="arrow" size={16} />
        </button>
      </header>
      {rows.length === 0 ? (
        <p className="ov-empty">Chưa có món nào sắp hết. Món để trống tồn kho thì không được theo dõi ở đây.</p>
      ) : (
        <ul className="sale-list">
          {shown.map((r) => (
            <li key={r.key}>
              <span className="sale-name">
                <strong>{r.title}</strong>
                {r.variant && <small>{r.variant}</small>}
              </span>
              {r.waiting > 0 && <span className="qt-tag">{r.waiting} khách chờ</span>}
              {r.soldOut ? (
                <span className="qt-tag sold-out">Hết hàng</span>
              ) : (
                r.stock !== null && <span className="qt-tag low-stock">Còn {r.stock}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {rows.length > ALERT_COUNT && (
        <button type="button" className="qt-link sale-link sale-more" onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${rows.length} món`}
        </button>
      )}
    </section>
  )
}

// Phần "Bán hàng" ở đầu tab Tổng quan: doanh thu, số đơn, món bán chạy, món sắp hết.
export default function SalesPanel({ products, onGo }) {
  const [range, setRange] = useState('30d')
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(() => new Map())

  const load = useCallback(
    () =>
      adminRpc('admin_orders').then(
        (data) => {
          setError('')
          setOrders(data)
        },
        (e) => setError(e.message),
      ),
    [],
  )
  useEffect(() => {
    if (!ordersEnabled) return
    load()
    // Chưa chạy supabase/restock.sql thì chỉ không hiện số khách chờ.
    adminRpc('admin_restock_counts', {}, 'supabase/restock.sql').then(
      (rows) => setWaiting(new Map((rows || []).map((r) => [`${r.slug}|${r.variant_id || ''}`, Number(r.waiting)]))),
      () => {},
    )
  }, [load])

  if (!ordersEnabled) return null
  const stats = orders && salesStats(orders, range)
  const alerts = <StockAlerts rows={stockAlerts(products, waiting)} onGo={onGo} />

  return (
    <section className="sale" aria-labelledby="sale-title">
      <header className="sale-head">
        <h2 id="sale-title">Bán hàng</h2>
        <div className="qt-orders-filters" role="group" aria-label="Khoảng thời gian">
          {RANGES.map(([key, label]) => (
            <button key={key} type="button" className={range === key ? 'on' : ''} aria-pressed={range === key} onClick={() => setRange(key)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {!stats ? (
        <>
          <div className="qt-card ov-panel sale-state" role={error ? 'alert' : 'status'}>
            {error ? (
              <>
                <p>Không tải được đơn hàng: {error}</p>
                <button type="button" className="qt-btn" onClick={load}>
                  Thử lại
                </button>
              </>
            ) : (
              <p>Đang tính số liệu…</p>
            )}
          </div>
          {alerts}
        </>
      ) : (
        <>
          <div className="ov-stats">
            <Stat
              icon="receipt"
              label="Doanh thu"
              value={money(stats.revenue)}
              sub={
                stats.change === null
                  ? 'Tiền hàng, chưa gồm ship'
                  : `${stats.change >= 0 ? 'Tăng' : 'Giảm'} ${Math.abs(stats.change)}% so với kỳ trước`
              }
            />
            <Stat icon="box" label="Đơn đã xác nhận" value={stats.count} sub={`${stats.waiting} đơn đang chờ xác nhận`} />
            <Stat icon="layers" label="Món đã bán" value={stats.pieces} sub="Tổng số lượng trong các đơn" />
            <Stat icon="star" label="Trung bình mỗi đơn" value={money(stats.average)} sub="Tiền hàng, chưa gồm ship" />
          </div>
          <div className="ov-grid">
            <section className="qt-card ov-panel">
              <header className="ov-panel-head">
                <div>
                  <h2>Doanh thu theo {range === '12m' ? 'tháng' : 'ngày'}</h2>
                  <p>Chỉ tính đơn đã xác nhận và đã gửi, không gồm phí ship.</p>
                </div>
              </header>
              <RevenueChart key={range} buckets={stats.buckets} />
              {orders.length >= ORDER_LIMIT && (
                <p className="sale-limit">Số liệu tính trên {ORDER_LIMIT} đơn mới nhất, các đơn cũ hơn không nằm trong đây.</p>
              )}
            </section>
            <section className="qt-card ov-panel">
              <header className="ov-panel-head">
                <div>
                  <h2>Bán chạy nhất</h2>
                  <p>Xếp theo số lượng đã bán.</p>
                </div>
              </header>
              {stats.best.length === 0 ? (
                <p className="ov-empty">Chưa có món nào.</p>
              ) : (
                <ol className="sale-list sale-best">
                  {stats.best.map((b, i) => (
                    <li key={b.key}>
                      <span className="sale-rank">{i + 1}</span>
                      <span className="sale-name">
                        <strong>{b.title}</strong>
                        <small>
                          {b.variant && `${b.variant} · `}
                          {money(b.revenue)}
                        </small>
                      </span>
                      <span className="sale-qty">{b.quantity} món</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          {alerts}
        </>
      )}
      <h2 className="sale-next">Cửa hàng</h2>
    </section>
  )
}
