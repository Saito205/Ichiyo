// Edge Function "restock-email": báo khách món họ chờ đã có hàng lại, gửi qua Gmail SMTP của tiệm.
// Database gọi mỗi 10 phút khi có món sẵn sàng (supabase/restock.sql). Không nhận dữ liệu gì từ người gọi:
// chỉ đọc các dòng database đã đánh dấu "có hàng" (ready_at), nên gọi bừa cũng không gửi được thư lạ.
// Mỗi yêu cầu gửi đúng 1 thư rồi xóa email khỏi bảng. Gửi lỗi thì 15 phút sau thử lại, tối đa 5 lần.
// Dùng chung secrets với order-email: SMTP_USER, SMTP_PASS. Nhớ tắt "Verify JWT".
import nodemailer from 'npm:nodemailer@6.9.16'
import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE_URL = Deno.env.get('SITE_URL') || 'https://ichiyo.pages.dev'
const SHOP_NAME = 'Tiệm Tạp Hóa Ichiyo'
const BATCH = 30 // số thư tối đa mỗi lần chạy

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

type Row = { id: number; slug: string; variant_id: string; title: string; variant: string; email: string; attempts: number }

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function mailFor(row: Row) {
  const name = row.variant ? `${row.title} (${row.variant})` : row.title
  const link = `${SITE_URL}/#/products/${encodeURIComponent(row.slug)}${row.variant_id ? `?v=${encodeURIComponent(row.variant_id)}` : ''}`
  return {
    subject: `Có hàng lại: ${name}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#3d2a2e;max-width:600px;margin:auto">
  <h2 style="color:#c73a5d;margin:0 0 12px">Món bạn chờ đã có hàng lại</h2>
  <p><b>${esc(name)}</b> vừa có hàng lại ở ${SHOP_NAME}. Số lượng có hạn nên bạn đặt sớm nhé.</p>
  <p><a href="${esc(link)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#e5517f;color:#fff;text-decoration:none;font-weight:bold">Xem sản phẩm</a></p>
  <p style="margin-top:24px;color:#999;font-size:12px">Bạn nhận thư này vì đã để lại email ở món trên. Đây là thư duy nhất, tiệm đã xóa email của bạn khỏi danh sách chờ.</p>
  <p style="color:#999;font-size:12px">${SHOP_NAME} · <a href="${SITE_URL}" style="color:#c73a5d">${SITE_URL.replace(/^https?:\/\//, '')}</a></p>
</div>`,
  }
}

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)
  const user = Deno.env.get('SMTP_USER')
  const pass = Deno.env.get('SMTP_PASS')
  if (!user || !pass) return reply({ error: 'missing SMTP_USER / SMTP_PASS secrets' }, 500)

  const stale = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const free = `claimed_at.is.null,claimed_at.lt.${stale}`
  const { data, error } = await db
    .from('restock_requests')
    .select('id,slug,variant_id,title,variant,email,attempts')
    .not('ready_at', 'is', null)
    .lt('attempts', 5)
    .or(free)
    .order('id')
    .limit(BATCH)
  if (error) return reply({ error: error.message }, 500)
  const rows = (data || []) as Row[]
  if (!rows.length) return reply({ sent: 0 })

  const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })
  let sent = 0
  let failed = 0
  for (const row of rows) {
    // Nhận dòng này trước khi gửi: 2 lần gọi cùng lúc cũng không gửi trùng.
    const { data: mine } = await db
      .from('restock_requests')
      .update({ claimed_at: new Date().toISOString(), attempts: row.attempts + 1 })
      .eq('id', row.id)
      .eq('attempts', row.attempts)
      .or(free)
      .select('id')
    if (!mine?.length) continue
    try {
      await transport.sendMail({ from: `"${SHOP_NAME}" <${user}>`, to: row.email, ...mailFor(row) })
      await db.from('restock_requests').delete().eq('id', row.id)
      sent += 1
    } catch (err) {
      console.error('restock-email', row.id, String(err))
      failed += 1
    }
  }
  return reply({ sent, failed })
})
