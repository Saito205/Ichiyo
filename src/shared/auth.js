// Tài khoản khách hàng: dùng Supabase Auth (mật khẩu được Supabase băm bằng bcrypt, web không lưu mật khẩu).
// Hồ sơ + địa chỉ nằm ở bảng profiles (xem supabase/accounts.sql).
import { useSyncExternalStore } from 'react'
import { cleanPhone, friendlyError, getSupabase, isValidPhone, ordersEnabled } from './orders.js'

export const accountsEnabled = ordersEnabled

// ---------- Kiểm tra định dạng (máy chủ kiểm tra lại lần nữa) ----------
export const collapseSpaces = (value) => String(value || '').trim().replace(/\s+/g, ' ')
export const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim())

export function passwordProblem(password) {
  if (password.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.'
  if (password.length > 72) return 'Mật khẩu tối đa 72 ký tự.'
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Mật khẩu cần có cả chữ và số.'
  return ''
}

export function nameProblem(name) {
  const value = collapseSpaces(name)
  if (value.length < 4 || value.length > 50) return 'Họ và tên cần từ 4 đến 50 ký tự.'
  if (!/^\p{L}+( \p{L}+)+$/u.test(value)) return 'Họ và tên chỉ gồm chữ cái và cần có cả họ lẫn tên (ví dụ: Nguyễn Văn An).'
  return ''
}

export const phoneProblem = (phone) =>
  isValidPhone(phone) ? '' : 'Số điện thoại cần 10 hoặc 11 số và bắt đầu bằng 0.'

// Chữ cái đầu của tên (từ cuối cùng trong họ tên tiếng Việt) để làm ảnh đại diện.
export function initialOf(fullName, email = '') {
  const words = collapseSpaces(fullName).split(' ').filter(Boolean)
  const source = words.length ? words[words.length - 1] : email
  return (source[0] || '?').toLocaleUpperCase('vi')
}

// Địa chỉ đầy đủ thành 1 dòng: "12 Lê Lợi, Phường Bến Thành, Quận 1, Thành phố Hồ Chí Minh".
export const fullAddress = (p) =>
  p ? [p.street, p.ward_name, p.district_name, p.province_name].filter(Boolean).join(', ') : ''

// ---------- Trạng thái đăng nhập dùng chung cho cả trang ----------
// status: 'loading' (đang kiểm tra phiên cũ) | 'guest' | 'user'. profile: undefined = đang tải, null = không có hồ sơ.
// isAdmin: tài khoản có trong bảng admins (dùng để hiện lối vào trang quản trị).
// addresses: sổ địa chỉ (địa chỉ mặc định đứng đầu); [] khi chưa có hoặc chưa chạy supabase/addresses.sql.
const STORAGE_KEY = (() => {
  try {
    return `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`
  } catch {
    return ''
  }
})()
const hasStoredSession = () => {
  try {
    return Boolean(STORAGE_KEY && window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return false
  }
}

// Khách bấm link "đặt lại mật khẩu" trong email: Supabase gửi về "<trang>#access_token=...&type=recovery"
// (hoặc "#error_description=..." khi link hết hạn / đã dùng).
const RESET_ROUTE = '#/reset-password'
const urlHash = window.location.hash
const fromEmailLink = accountsEnabled && /(^#|&)access_token=/.test(urlHash)
if (accountsEnabled && /(^#|&)error_description=/.test(urlHash)) {
  window.location.replace(`${window.location.pathname}${RESET_ROUTE}?expired=1`)
}

// recovery: đang trong phiên đặt lại mật khẩu (mở từ link trong email).
const signedOut = { user: null, profile: null, isAdmin: false, addresses: [], recovery: false }
let state = { status: accountsEnabled && (hasStoredSession() || fromEmailLink) ? 'loading' : 'guest', ...signedOut }
const listeners = new Set()
const setState = (next) => {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

async function loadProfile(supabase, user) {
  const [{ data }, { data: admin }, { data: addresses }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true }),
  ])
  if (state.user?.id === user.id) {
    setState({ profile: data || null, isAdmin: Boolean(admin), addresses: addresses || [] })
  }
}

// Tải lại hồ sơ + sổ địa chỉ sau khi khách sửa.
export async function refreshAccount() {
  const supabase = await start()
  if (state.user) await loadProfile(supabase, state.user)
}

function applySession(supabase, session) {
  const user = session?.user || null
  if (!user) return setState({ status: 'guest', ...signedOut })
  if (state.user?.id === user.id) return setState({ status: 'user', user })
  setState({ status: 'user', ...signedOut, user, profile: undefined })
  loadProfile(supabase, user)
}

// Chỉ tải thư viện Supabase khi trên máy có phiên đăng nhập cũ hoặc khách bấm đăng nhập / đăng ký.
let started = null
let otpRecovery = false
function start() {
  started ??= getSupabase().then((supabase) => {
    // Không gọi Supabase ngay trong callback (thư viện khuyên tránh vì có thể bị kẹt khóa phiên).
    supabase.auth.onAuthStateChange((event, session) =>
      setTimeout(() => {
        applySession(supabase, session)
        if (event === 'PASSWORD_RECOVERY') {
          setState({ recovery: true })
          // Xác minh bằng OTP: trang Quên mật khẩu tự chuyển sang sau khi hiện xanh xác nhận.
          if (!otpRecovery) window.location.replace(`${window.location.pathname}${RESET_ROUTE}`)
        }
      }, 0),
    )
    return supabase
  })
  return started
}
if (state.status === 'loading') start().catch(() => setState({ status: 'guest' }))

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useAuth = () => useSyncExternalStore(subscribe, () => state)
// Cho các phần không phải component (giỏ hàng) theo dõi ai đang đăng nhập.
export const getAuthState = () => state
export const subscribeAuth = subscribe

// ---------- Thao tác ----------
function authError(error) {
  const message = error?.message || ''
  if (/invalid login credentials/i.test(message)) return new Error('Sai email hoặc mật khẩu.')
  if (error?.code === 'otp_expired' || /token has expired|invalid.*(otp|token)|otp.*(expired|invalid)/i.test(message)) {
    return new Error('Mã chưa đúng hoặc đã hết hạn. Bạn nhập lại hoặc bấm gửi lại mã nhé.')
  }
  if (error?.code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return Object.assign(new Error('Email này chưa được xác nhận.'), { unconfirmed: true })
  }
  if (/already (registered|exists)/i.test(message)) return new Error('Email này đã có tài khoản. Bạn đăng nhập hoặc dùng email khác nhé.')
  if (/database error/i.test(message)) return new Error('Không tạo được tài khoản: số điện thoại có thể đã được dùng hoặc thông tin chưa đúng.')
  if (/should be different/i.test(message)) return new Error('Mật khẩu mới cần khác mật khẩu cũ.')
  if (/weak|pwned|leaked/i.test(message)) return new Error('Mật khẩu này quá dễ đoán, bạn chọn mật khẩu khác nhé.')
  if (/rate limit|too many|security purposes/i.test(message)) return new Error('Bạn thao tác quá nhanh, đợi một lát rồi thử lại nhé.')
  if (/signups? not allowed|disabled/i.test(message)) return new Error('Tiệm đang tạm khóa đăng ký tài khoản mới.')
  return friendlyError(error)
}

// Đăng nhập chỉ bằng email + mật khẩu.
export async function signIn(email, password) {
  const supabase = await start()
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  if (error) throw authError(error)
}

export async function emailAvailable(email) {
  const supabase = await start()
  const { data, error } = await supabase.rpc('email_available', { p_email: email.trim() })
  if (error) throw authError(error)
  return data !== false
}

export async function phoneAvailable(phone) {
  const supabase = await start()
  const { data, error } = await supabase.rpc('phone_available', { p_phone: cleanPhone(phone) })
  if (error) throw authError(error)
  return data !== false
}

// Tạo tài khoản bằng email + mật khẩu. Supabase gửi mã OTP 6 số tới email; nhập đúng mã mới vào được tài khoản.
// Trả về true nếu cần nhập OTP (bình thường), false nếu Supabase đang tắt xác nhận email (vào luôn).
export async function signUp({ email, password }) {
  const supabase = await start()
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password })
  if (error) throw authError(error)
  // Supabase trả về tài khoản "giả" (không có danh tính) khi email đã có tài khoản xác nhận rồi.
  if (data.user && !data.user.identities?.length) throw authError({ message: 'already registered' })
  return !data.session
}

// Gửi lại mã xác nhận đăng ký.
export async function resendSignupCode(email) {
  const supabase = await start()
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() })
  if (error) throw authError(error)
}

// Nhập mã xác nhận đăng ký. password: mật khẩu khách vừa đặt (khi đăng ký lại một tài khoản bỏ dở,
// Supabase giữ mật khẩu cũ nên đặt lại cho khớp; trùng mật khẩu cũ thì bỏ qua).
// info: { fullName, phone } nhập lúc đăng ký -> tạo hồ sơ ngay sau khi xác nhận (lỗi thì khách tự thêm sau ở trang Tài khoản).
export async function verifySignupCode(email, code, password, info) {
  const supabase = await start()
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'email' })
  if (error) throw authError(error)
  if (password) {
    const { error: pwError } = await supabase.auth.updateUser({ password })
    if (pwError && !/should be different/i.test(pwError.message || '')) throw authError(pwError)
  }
  const user = data?.user
  if (user && info?.fullName) {
    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: user.id, full_name: collapseSpaces(info.fullName), phone: cleanPhone(info.phone) })
    if (!profileError) {
      await new Promise((resolve) => setTimeout(resolve, 0)) // đợi phiên mới được ghi vào state
      if (state.user?.id === user.id) await loadProfile(supabase, user)
    }
  }
}

export async function signOut() {
  const supabase = await start()
  await supabase.auth.signOut()
}

// ---------- Hồ sơ & sổ địa chỉ (trang Tài khoản) ----------
async function signedInClient() {
  const supabase = await start()
  if (!state.user) throw new Error('Phiên đăng nhập đã hết, bạn đăng nhập lại nhé.')
  return supabase
}
function dataError(error) {
  const message = error?.message || ''
  if (/profiles_phone_key|duplicate key/i.test(message)) return new Error('Số điện thoại này đã được tài khoản khác dùng.')
  return authError(error)
}

// Lưu họ tên + SĐT. Tài khoản mới đăng ký chưa có hồ sơ thì tạo mới (xem supabase/otp-auth.sql).
export async function updateProfile({ fullName, phone }) {
  const supabase = await signedInClient()
  const row = { full_name: collapseSpaces(fullName), phone: cleanPhone(phone) }
  const { error } = state.profile
    ? await supabase.from('profiles').update(row).eq('id', state.user.id)
    : await supabase.from('profiles').insert({ id: state.user.id, ...row })
  if (error) throw dataError(error)
  await refreshAccount()
}

// Kiểm tra lại mật khẩu hiện tại trước khi đổi email / mật khẩu (người khác cầm máy đang đăng nhập cũng không đổi được).
async function verifyPassword(supabase, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: state.user.email, password })
  if (error) {
    if (/invalid login credentials/i.test(error.message || '')) throw new Error('Mật khẩu hiện tại chưa đúng.')
    throw authError(error)
  }
}

// Đổi email đăng nhập. Trả về true nếu Supabase còn chờ khách nhập mã OTP gửi tới email mới.
export async function changeEmail(email, password) {
  const supabase = await signedInClient()
  const next = email.trim().toLowerCase()
  if (next === state.user.email) throw new Error('Đây đang là email của bạn.')
  await verifyPassword(supabase, password)
  if (!(await emailAvailable(next))) throw new Error('Email này đã có tài khoản khác dùng.')
  const { data, error } = await supabase.auth.updateUser({ email: next })
  if (error) throw authError(error)
  if (data?.user) setState({ user: data.user })
  return data?.user?.email !== next
}

// Nhập mã OTP gửi tới email mới để hoàn tất đổi email.
export async function verifyEmailChange(email, code) {
  const supabase = await signedInClient()
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code,
    type: 'email_change',
  })
  if (error) throw authError(error)
  if (data?.user) setState({ user: data.user })
}

export async function resendEmailChange(email) {
  const supabase = await signedInClient()
  const { error } = await supabase.auth.resend({ type: 'email_change', email: email.trim().toLowerCase() })
  if (error) throw authError(error)
}

// Đổi mật khẩu khi đang đăng nhập (cần mật khẩu hiện tại).
export async function changePassword(current, next) {
  const supabase = await signedInClient()
  await verifyPassword(supabase, current)
  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) throw authError(error)
}

// Quên mật khẩu: Supabase gửi mã OTP 6 số tới email (dùng cả cho nút gửi lại mã).
export async function sendResetCode(email) {
  const supabase = await start()
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}${window.location.pathname}`,
  })
  if (error) throw authError(error)
}

// Nhập đúng mã -> có phiên đặt lại mật khẩu (recovery), sau đó sang trang đặt mật khẩu mới.
export async function verifyResetCode(email, code) {
  const supabase = await start()
  otpRecovery = true
  try {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'recovery' })
    if (error) throw authError(error)
    setState({ recovery: true })
  } finally {
    setTimeout(() => (otpRecovery = false), 1000)
  }
}

// Kiểm tra email có tài khoản khách không (tài khoản quản lý không đặt lại mật khẩu ở đây).
export async function customerEmailExists(email) {
  const supabase = await start()
  const { data, error } = await supabase.rpc('customer_email_exists', { p_email: email.trim().toLowerCase() })
  if (error) throw authError(error)
  return data === true
}

// Đặt mật khẩu mới sau khi mở link trong email.
export async function resetPassword(next) {
  const supabase = await signedInClient()
  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) throw authError(error)
  setState({ recovery: false })
}

// Sổ thông tin giao hàng: mỗi mục gồm tên + SĐT người nhận và địa chỉ.
// { recipientName, recipientPhone, addressType, province, district, ward, street } -> các cột của bảng addresses.
const addressRow = (a) => ({
  recipient_name: collapseSpaces(a.recipientName),
  recipient_phone: cleanPhone(a.recipientPhone),
  address_type: a.addressType,
  province_code: a.province.code,
  province_name: a.province.name,
  district_code: a.addressType === 'old' ? a.district?.code ?? null : null,
  district_name: a.addressType === 'old' ? a.district?.name ?? null : null,
  ward_code: a.ward.code,
  ward_name: a.ward.name,
  street: collapseSpaces(a.street),
})
// Ngược lại: dòng trong bảng -> giá trị cho ô chọn địa chỉ.
export const addressValue = (row) => ({
  recipientName: row.recipient_name || '',
  recipientPhone: row.recipient_phone || '',
  addressType: row.address_type,
  province: { code: row.province_code, name: row.province_name },
  district: row.district_code ? { code: row.district_code, name: row.district_name } : null,
  ward: { code: row.ward_code, name: row.ward_name },
  street: row.street,
})

export async function saveAddress(address, id) {
  const supabase = await signedInClient()
  const query = id
    ? supabase.from('addresses').update(addressRow(address)).eq('id', id)
    : supabase.from('addresses').insert(addressRow(address))
  const { error } = await query
  if (error) throw dataError(error)
  await refreshAccount()
}

export async function deleteAddress(id) {
  const supabase = await signedInClient()
  const { error } = await supabase.from('addresses').delete().eq('id', id)
  if (error) throw dataError(error)
  await refreshAccount()
}

export async function setDefaultAddress(id) {
  const supabase = await signedInClient()
  const { error } = await supabase.rpc('set_default_address', { p_id: id })
  if (error) throw dataError(error)
  await refreshAccount()
}
