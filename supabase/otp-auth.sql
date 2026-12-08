-- Đăng ký + quên mật khẩu bằng mã OTP gửi qua email (chạy sau shipping-tracking.sql).
--   * Bỏ hàm reset_customer_password (bản tạm đổi mật khẩu KHÔNG cần xác minh) -> giờ phải nhập đúng OTP.
--   * customer_email_exists: trang Quên mật khẩu kiểm tra email có tài khoản khách không (trừ tài khoản quản lý).
--   * email_available: tài khoản đăng ký dở (chưa nhập OTP) không chặn việc đăng ký lại bằng email đó.
--   * Khách tự tạo hồ sơ (họ tên + SĐT) ở trang Tài khoản vì đăng ký không còn bước nhập thông tin cá nhân.
-- Cài đặt cần có trong Supabase:
--   Authentication -> Sign In / Providers -> Email: bật "Confirm email", "Email OTP Length" = 6.
--   Authentication -> Emails -> Templates: "Confirm signup" và "Reset Password" có {{ .Token }} (mã 6 số).

drop function if exists public.reset_customer_password(text, text);

create or replace function public.customer_email_exists(p_email text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where lower(u.email) = lower(btrim(coalesce(p_email, '')))
      and not exists (select 1 from public.admins a where a.user_id = u.id)
  );
$$;

create or replace function public.email_available(p_email text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from auth.users
    where lower(email) = lower(btrim(coalesce(p_email, ''))) and email_confirmed_at is not null
  );
$$;

drop policy if exists "khach tao ho so" on public.profiles;
create policy "khach tao ho so" on public.profiles for insert to authenticated
  with check (id = auth.uid());
grant insert (id, full_name, phone) on public.profiles to authenticated;

revoke all on function public.customer_email_exists(text) from public;
revoke all on function public.email_available(text) from public;
grant execute on function public.customer_email_exists(text) to anon, authenticated;
grant execute on function public.email_available(text) to anon, authenticated;
