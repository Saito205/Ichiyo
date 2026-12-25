// Edge Function "order-email": gửi email thông báo đơn hàng qua Gmail SMTP.
// Được gọi từ trigger trong database (supabase/order-emails.sql) với { order_id, event }:
//   placed            -> tiệm: có đơn mới (toàn bộ thông tin đơn)
//   cancel_requested  -> tiệm: khách xin hủy đơn
//   shipped           -> khách: đơn đã gửi, đơn vị vận chuyển + mã vận đơn (gửi lại khi đổi mã)
//   cancelled         -> khách: đơn đã bị hủy
//   payment_claimed   -> tiệm: khách báo đã chuyển khoản (đơn QR), kiểm tra app ngân hàng
//   paid              -> khách: tiệm đã nhận tiền, đơn đã xác nhận
// An toàn: function không tin dữ liệu gửi vào — tự đọc đơn trong database, kiểm tra trạng thái đúng với sự kiện,
// và mỗi thông báo chỉ gửi 1 lần (bảng order_email_log). Gọi bừa cũng không gửi được thư lạ hay gửi lặp.
// Cần đặt secrets (Edge Functions -> Secrets): SMTP_USER (địa chỉ Gmail), SMTP_PASS (mật khẩu ứng dụng 16 ký tự).
// Email nhận thông báo của tiệm nằm trong bảng notify_settings (không để trong code).
import nodemailer from 'npm:nodemailer@6.9.16'
import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE_URL = Deno.env.get('SITE_URL') || 'https://ichiyo.pages.dev'
const SHOP_NAME = 'Tiệm Tạp Hóa Ichiyo'

// Khóa máy chủ do Supabase tự cấp cho function (khóa cũ service_role, hoặc khóa mới sb_secret_…).
function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')
    return keys.default || Object.values(keys)[0]
  } catch {
    return ''
  }
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const STATUS: Record<string, string> = {
  cho_thanh_toan: 'Chờ thanh toán',
  cho_xac_nhan: 'Chờ xác nhận',
  da_xac_nhan: 'Đã xác nhận',
  da_gui: 'Đã gửi đơn',
  cho_duyet_huy: 'Chờ duyệt hủy',
  da_huy: 'Đã hủy',
}
const PAYMENT: Record<string, string> = { cod: 'Thanh toán khi nhận hàng (COD)', qr: 'Chuyển khoản qua mã QR' }
const CARRIER: Record<string, string> = { spx: 'SPX (Shopee Express)' }

type Item = { title?: string; variant?: string; quantity?: number; price?: number }
type Order = {
  id: number
  code: string
  status: string
  customer_name: string
  phone: string
  address: string
  note: string
  items: Item[]
  total: number
  discount?: number // supabase/vouchers.sql
  voucher_code?: string | null
  shop_note: string
  payment_method: string
  cancel_reason: string
  cancel_from: string | null
  carrier: string | null
  tracking_code: string | null
  user_id: string | null
  paid_claimed_at: string | null
  shop_cancel_reason: string | null
  created_at: string
}

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const money = (n: number) => (n > 0 ? `${new Intl.NumberFormat('vi-VN').format(n)}đ` : 'Liên hệ')
const time = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(iso),
  )

function itemsTable(order: Order) {
  const rows = (order.items || [])
    .map((it) => {
      const qty = Number(it.quantity) || 0
      const price = Number(it.price) || 0
      return `<tr>
        <td style="padding:8px;border-bottom:1px solid #eee">${esc(it.title)}${it.variant ? `<br><small style="color:#777">${esc(it.variant)}</small>` : ''}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${qty}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(price * qty)}</td>
      </tr>`
    })
    .join('')
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">
    <thead><tr style="background:#fdf2f4">
      <th style="padding:8px;text-align:left">Sản phẩm</th><th style="padding:8px">SL</th><th style="padding:8px;text-align:right">Thành tiền</th>
    </tr></thead>
    <tbody>${rows}</tbody>
    <tfoot>${
      order.discount
        ? `<tr><td colspan="2" style="padding:8px;text-align:right">Voucher ${esc(order.voucher_code)}</td>
      <td style="padding:8px;text-align:right">-${money(order.discount)}</td></tr>`
        : ''
    }<tr><td colspan="2" style="padding:8px;text-align:right"><b>Tổng cộng (gồm ship)</b></td>
      <td style="padding:8px;text-align:right"><b>${money(order.total)}</b></td></tr></tfoot>
  </table>`
}

function infoList(rows: [string, string][]) {
  return `<table style="font-size:14px;margin:12px 0">${rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#777;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0">${v}</td></tr>`,
    )
    .join('')}</table>`
}

const layout = (title: string, body: string) => `<div style="font-family:Arial,Helvetica,sans-serif;color:#3d2a2e;max-width:600px;margin:auto">
  <h2 style="color:#c73a5d;margin:0 0 12px">${esc(title)}</h2>
  ${body}
  <p style="margin-top:24px;color:#999;font-size:12px">${SHOP_NAME} · <a href="${SITE_URL}" style="color:#c73a5d">${SITE_URL.replace(/^https?:\/\//, '')}</a></p>
</div>`

function orderDetails(order: Order, accountEmail: string) {
  return (
    infoList([
      ['Mã đơn', `<b>${esc(order.code)}</b>`],
      ['Thời gian', esc(time(order.created_at))],
      ['Trạng thái', esc(STATUS[order.status] || order.status)],
      ['Người nhận', esc(order.customer_name)],
      ['Số điện thoại', esc(order.phone)],
      ['Địa chỉ', esc(order.address)],
      ['Thanh toán', esc(PAYMENT[order.payment_method] || order.payment_method)],
      ['Email tài khoản', esc(accountEmail)],
      ['Ghi chú của khách', esc(order.note)],
    ]) + itemsTable(order)
  )
}

type Mail = { to: string; subject: string; html: string }

function buildMail(event: string, order: Order, shopEmail: string, customerEmail: string): Mail | null {
  if (event === 'placed') {
    return {
      to: shopEmail,
      subject: `Đơn mới ${order.code} – ${money(order.total)}`,
      html: layout(
        'Có đơn hàng mới',
        orderDetails(order, customerEmail) +
          `<p><a href="${SITE_URL}/#/admin" style="color:#c73a5d">Mở trang quản trị để xử lý đơn</a></p>`,
      ),
    }
  }
  if (event === 'cancel_requested') {
    return {
      to: shopEmail,
      subject: `Khách xin hủy đơn ${order.code}`,
      html: layout(
        'Khách xin hủy đơn',
        infoList([
          ['Lý do', esc(order.cancel_reason) || '(không ghi)'],
          ['Trạng thái trước đó', esc(STATUS[order.cancel_from || ''] || order.cancel_from || '')],
        ]) +
          orderDetails(order, customerEmail) +
          `<p><a href="${SITE_URL}/#/admin" style="color:#c73a5d">Mở trang quản trị để duyệt yêu cầu</a></p>`,
      ),
    }
  }
  if (event === 'payment_claimed') {
    return {
      to: shopEmail,
      subject: `Khách báo đã chuyển khoản đơn ${order.code} – ${money(order.total)}`,
      html: layout(
        'Khách báo đã chuyển khoản',
        `<p>Kiểm tra app ngân hàng: khoản <b>${money(order.total)}</b> với nội dung <b>${esc(order.code)}</b>. ` +
          `Nếu tiền đã về, bấm <b>Đã nhận tiền</b> ở đơn này trong trang quản trị.</p>` +
          orderDetails(order, customerEmail) +
          `<p><a href="${SITE_URL}/#/admin" style="color:#c73a5d">Mở trang quản trị</a></p>`,
      ),
    }
  }
  if (!customerEmail) return null
  if (event === 'paid') {
    return {
      to: customerEmail,
      subject: `Đơn ${order.code}: tiệm đã nhận tiền`,
      html: layout(
        'Đã nhận thanh toán',
        `<p>Chào ${esc(order.customer_name)}, ${SHOP_NAME} đã nhận <b>${money(order.total)}</b> cho đơn <b>${esc(order.code)}</b>. ` +
          `Đơn đã được xác nhận, tiệm sẽ gửi hàng sớm nhé.</p>` +
          orderDetails(order, '') +
          `<p><a href="${SITE_URL}/#/my-orders" style="color:#c73a5d">Xem đơn hàng của tôi</a></p>`,
      ),
    }
  }
  if (event === 'shipped') {
    return {
      to: customerEmail,
      subject: `Đơn ${order.code} đã được gửi đi`,
      html: layout(
        'Đơn hàng của bạn đã được gửi đi',
        `<p>Chào ${esc(order.customer_name)}, ${SHOP_NAME} đã gửi đơn <b>${esc(order.code)}</b> cho đơn vị vận chuyển.</p>` +
          infoList([
            ['Đơn vị vận chuyển', esc(CARRIER[order.carrier || 'spx'] || order.carrier)],
            ['Mã vận đơn', `<b style="font-size:18px;letter-spacing:1px">${esc(order.tracking_code)}</b>`],
            ['Lời nhắn của tiệm', esc(order.shop_note)],
          ]) +
          `<p style="font-size:14px">Bạn dùng mã vận đơn để theo dõi đơn trên ứng dụng / trang của đơn vị vận chuyển.</p>` +
          orderDetails(order, '') +
          `<p><a href="${SITE_URL}/#/my-orders" style="color:#c73a5d">Xem đơn hàng của tôi</a></p>`,
      ),
    }
  }
  if (event === 'cancelled') {
    return {
      to: customerEmail,
      subject: `Đơn ${order.code} đã được hủy`,
      html: layout(
        'Đơn hàng đã được hủy',
        `<p>Chào ${esc(order.customer_name)}, đơn <b>${esc(order.code)}</b> của bạn đã được ${SHOP_NAME} hủy.</p>` +
          infoList([
            ['Lý do tiệm hủy', esc(order.shop_cancel_reason)],
            ['Lý do bạn xin hủy', esc(order.shop_cancel_reason ? '' : order.cancel_reason)],
            ['Lời nhắn của tiệm', esc(order.shop_note)],
          ]) +
          orderDetails(order, '') +
          `<p style="font-size:14px">Nếu có thắc mắc, bạn nhắn tin cho tiệm nhé.</p>`,
      ),
    }
  }
  return null
}

// Sự kiện có khớp với trạng thái thật của đơn không (chặn gọi bừa).
function eventMatches(event: string, order: Order) {
  if (event === 'placed') return Date.now() - new Date(order.created_at).getTime() < 60 * 60 * 1000
  if (event === 'cancel_requested') return order.status === 'cho_duyet_huy'
  if (event === 'shipped') return order.status === 'da_gui' && Boolean(order.tracking_code)
  if (event === 'cancelled') return order.status === 'da_huy'
  if (event === 'payment_claimed') return order.status === 'cho_thanh_toan' && Boolean(order.paid_claimed_at)
  if (event === 'paid') return order.status === 'da_xac_nhan' && order.payment_method === 'qr'
  return false
}

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)
  let payload: { order_id?: number; event?: string }
  try {
    payload = await req.json()
  } catch {
    return reply({ error: 'json' }, 400)
  }
  const event = String(payload.event || '')
  const orderId = Number(payload.order_id)
  if (!Number.isInteger(orderId) || orderId <= 0) return reply({ error: 'order_id' }, 400)

  const { data: order, error } = await db.from('orders').select('*').eq('id', orderId).maybeSingle<Order>()
  if (error) return reply({ error: error.message }, 500)
  if (!order || !eventMatches(event, order)) return reply({ skipped: 'not-applicable' })

  const { data: settings } = await db.from('notify_settings').select('shop_email').eq('id', 1).maybeSingle()
  const shopEmail = settings?.shop_email || ''
  let customerEmail = ''
  if (order.user_id) {
    const { data } = await db.auth.admin.getUserById(order.user_id)
    customerEmail = data?.user?.email || ''
  }
  const mail = buildMail(event, order, shopEmail, customerEmail)
  if (!mail || !mail.to) return reply({ skipped: 'no-recipient' })

  // Ghi nhận trước để không gửi lặp; mã vận đơn mới thì được gửi lại.
  const ref = event === 'shipped' ? order.tracking_code || '' : ''
  const { data: logged } = await db
    .from('order_email_log')
    .upsert({ order_id: order.id, event, ref }, { onConflict: 'order_id,event,ref', ignoreDuplicates: true })
    .select('order_id')
  if (!logged?.length) return reply({ skipped: 'already-sent' })

  const user = Deno.env.get('SMTP_USER')
  const pass = Deno.env.get('SMTP_PASS')
  if (!user || !pass) {
    await db.from('order_email_log').delete().match({ order_id: order.id, event, ref })
    return reply({ error: 'missing SMTP_USER / SMTP_PASS secrets' }, 500)
  }
  try {
    const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })
    await transport.sendMail({ from: `"${SHOP_NAME}" <${user}>`, to: mail.to, subject: mail.subject, html: mail.html })
  } catch (err) {
    await db.from('order_email_log').delete().match({ order_id: order.id, event, ref })
    return reply({ error: String(err) }, 502)
  }
  return reply({ sent: event, order: order.code })
})
