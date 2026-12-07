import { getSupabase } from '../../shared/orders.js'
import { getToken } from './auth.js'

// Gọi hàm quản trị trên Supabase, gửi kèm token GitHub; database tự kiểm tra token có quyền ghi vào repo
// (supabase/admin-github.sql). sqlFile: file SQL cần chạy nếu database chưa có hàm này.
export async function adminRpc(fn, args = {}, sqlFile = 'supabase/admin-github.sql') {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc(fn, { p_token: getToken() || '', ...args })
  if (error) {
    if (error.code === 'PGRST202') throw new Error(`Database chưa cập nhật: chạy file ${sqlFile} trong Supabase.`)
    throw new Error(error.message)
  }
  return data
}
