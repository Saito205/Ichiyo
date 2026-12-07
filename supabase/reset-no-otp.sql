-- ============================================================================
-- ĐẶT LẠI MẬT KHẨU TẠM THỜI (CHƯA CÓ OTP) — chạy SAU admin-customers.sql, trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
-- ⚠️ CẢNH BÁO BẢO MẬT: đây là bản TẠM. Khách nhập email đúng là đổi được mật khẩu ngay,
--    KHÔNG qua bước xác minh (OTP). Nghĩa là ai biết email của một khách cũng chiếm được
--    tài khoản đó. Khi có email để gửi OTP, hãy thêm bước OTP và BỎ hàm reset_customer_password,
--    hoặc chặn gọi nó (revoke execute).
--
--  * Chỉ áp dụng cho tài khoản KHÁCH. Tài khoản quản lý (bảng admins) bị loại trừ: không ai
--    chiếm được tài khoản quản lý qua đường này (quản lý đổi mật khẩu sau khi đăng nhập).
-- ============================================================================

-- Email này có tài khoản khách (không phải quản lý) không?
create or replace function public.customer_email_exists(p_email text)
returns boolean
language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where lower(u.email) = lower(btrim(coalesce(p_email, '')))
      and not exists (select 1 from public.admins a where a.user_id = u.id)
  );
$$;

-- Đặt lại mật khẩu cho tài khoản khách theo email, KHÔNG xác minh (bản tạm, xem cảnh báo ở trên).
create or replace function public.reset_customer_password(p_email text, p_password text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  select u.id into v_id from auth.users u
  where lower(u.email) = lower(btrim(coalesce(p_email, '')))
    and not exists (select 1 from public.admins a where a.user_id = u.id);
  if v_id is null then
    raise exception 'Không tìm thấy tài khoản khách với email này.';
  end if;
  if char_length(p_password) not between 8 and 72 or p_password !~ '[0-9]' or p_password !~ '[[:alpha:]]' then
    raise exception 'Mật khẩu cần 8–72 ký tự, có cả chữ và số.';
  end if;
  update auth.users
  set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
  where id = v_id;
  -- Đổi mật khẩu thì đăng xuất khỏi mọi thiết bị cũ.
  delete from auth.sessions where user_id = v_id;
  delete from auth.refresh_tokens where user_id = v_id::text;
end;
$$;

revoke all on function public.customer_email_exists(text) from public;
revoke all on function public.reset_customer_password(text, text) from public;
grant execute on function public.customer_email_exists(text) to anon, authenticated;
grant execute on function public.reset_customer_password(text, text) to anon, authenticated;
