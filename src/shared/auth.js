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

let state = { status: accountsEnabled && hasStoredSession() ? 'loading' : 'guest', user: null, profile: null, isAdmin: false }
const listeners = new Set()
const setState = (next) => {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

async function loadProfile(supabase, user) {
  const [{ data }, { data: admin }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle(),
  ])
  if (state.user?.id === user.id) setState({ profile: data || null, isAdmin: Boolean(admin) })
}

function applySession(supabase, session) {
  const user = session?.user || null
  if (!user) return setState({ status: 'guest', user: null, profile: null, isAdmin: false })
  if (state.user?.id === user.id) return setState({ status: 'user', user })
  setState({ status: 'user', user, profile: undefined, isAdmin: false })
  loadProfile(supabase, user)
}

// Chỉ tải thư viện Supabase khi trên máy có phiên đăng nhập cũ hoặc khách bấm đăng nhập / đăng ký.
let started = null
function start() {
  started ??= getSupabase().then((supabase) => {
    // Không gọi Supabase ngay trong callback (thư viện khuyên tránh vì có thể bị kẹt khóa phiên).
    supabase.auth.onAuthStateChange((_event, session) => setTimeout(() => applySession(supabase, session), 0))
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
  if (/invalid login credentials/i.test(message)) return new Error('Sai email/số điện thoại hoặc mật khẩu.')
  if (/already (registered|exists)/i.test(message)) return new Error('Email này đã có tài khoản. Bạn đăng nhập hoặc dùng email khác nhé.')
  if (/database error/i.test(message)) return new Error('Không tạo được tài khoản: số điện thoại có thể đã được dùng hoặc thông tin chưa đúng.')
  if (/rate limit|too many/i.test(message)) return new Error('Bạn thao tác quá nhanh, đợi một lát rồi thử lại nhé.')
  if (/signups? not allowed|disabled/i.test(message)) return new Error('Tiệm đang tạm khóa đăng ký tài khoản mới.')
  return friendlyError(error)
}

// Đăng nhập bằng email hoặc số điện thoại.
export async function signIn(identifier, password) {
  const supabase = await start()
  let email = identifier.trim().toLowerCase()
  if (!email.includes('@')) {
    // SĐT: database kiểm tra mật khẩu trước rồi mới cho biết email của tài khoản.
    const { data, error } = await supabase.rpc('resolve_login', { p_identifier: cleanPhone(email), p_password: password })
    if (error) throw authError(error)
    if (!data) throw new Error('Sai email/số điện thoại hoặc mật khẩu.')
    email = data
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password })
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

// Tạo tài khoản; thông tin cá nhân gửi kèm để database tạo hồ sơ (trigger handle_new_user).
export async function signUp({ email, password }, info) {
  const supabase = await start()
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: collapseSpaces(info.fullName),
        phone: cleanPhone(info.phone),
        address_type: info.addressType,
        province_code: info.province.code,
        province_name: info.province.name,
        district_code: info.district?.code ?? '',
        district_name: info.district?.name ?? '',
        ward_code: info.ward.code,
        ward_name: info.ward.name,
        street: collapseSpaces(info.street),
      },
    },
  })
  if (error) throw authError(error)
  // Supabase trả về tài khoản "giả" (không có danh tính) khi email đã tồn tại và đang bật xác thực email.
  if (data.user && !data.user.identities?.length) throw authError({ message: 'already registered' })
  return data
}

export async function signOut() {
  const supabase = await start()
  await supabase.auth.signOut()
}
