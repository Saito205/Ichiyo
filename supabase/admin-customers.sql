-- ============================================================================
-- QUẢN LÝ TÀI KHOẢN KHÁCH (tab Khách hàng trong trang quản trị)
-- Chạy SAU shipping-info.sql, trong Supabase: SQL Editor → New query → dán toàn bộ → Run.
-- (Chạy lại nhiều lần cũng không sao.)
--
--   * Giống tab Đơn hàng: mọi hàm đều kiểm tra token GitHub của người quản trị (require_github_admin).
--   * Xem danh sách / chi tiết khách, khóa (ban) / mở khóa, xóa tài khoản, đổi email / mật khẩu,
--     sửa họ tên / SĐT, sửa / xóa thông tin giao hàng.
--   * Xóa tài khoản hay thông tin giao hàng KHÔNG xóa đơn hàng: đơn giữ nguyên tên, SĐT, địa chỉ đã ghi
--     lúc đặt (chỉ bỏ liên kết với tài khoản đã xóa).
-- ============================================================================

-- Danh sách tài khoản (mới nhất trước).
create or replace function public.admin_customers(p_token text)
returns table (
  id uuid, email text, full_name text, phone text, created_at timestamptz, last_sign_in_at timestamptz,
  banned boolean, is_admin boolean, address_count integer, order_count integer
)
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return query
  select u.id, u.email::text, p.full_name, p.phone, u.created_at, u.last_sign_in_at,
         coalesce(u.banned_until > now(), false),
         exists (select 1 from public.admins a where a.user_id = u.id),
         (select count(*)::integer from public.addresses ad where ad.user_id = u.id),
         (select count(*)::integer from public.orders o where o.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  order by u.created_at desc
  limit 2000;
end;
$$;

-- Chi tiết 1 tài khoản: hồ sơ, thông tin giao hàng, đơn hàng.
create or replace function public.admin_customer_detail(p_token text, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  perform public.require_github_admin(p_token);
  select jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'banned', coalesce(u.banned_until > now(), false),
    'full_name', p.full_name, 'phone', p.phone,
    'addresses', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.is_default desc, a.created_at)
      from public.addresses a where a.user_id = u.id), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status, 'total', o.total,
                                          'created_at', o.created_at, 'customer_name', o.customer_name,
                                          'phone', o.phone, 'address', o.address) order by o.created_at desc)
      from public.orders o where o.user_id = u.id), '[]'::jsonb)
  ) into v
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_id;
  if v is null then
    raise exception 'Không tìm thấy tài khoản.';
  end if;
  return v;
end;
$$;

-- Đăng xuất tài khoản khỏi mọi thiết bị (xóa phiên + refresh token).
create or replace function public.admin_revoke_sessions(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from auth.sessions where user_id = p_id;
  delete from auth.refresh_tokens where user_id = p_id::text;
end;
$$;

-- Khóa / mở khóa. Bị khóa thì không đăng nhập được và bị đăng xuất khỏi mọi thiết bị.
create or replace function public.admin_set_customer_ban(p_token text, p_id uuid, p_banned boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  update auth.users
  set banned_until = case when p_banned then now() + interval '100 years' else null end, updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'Không tìm thấy tài khoản.';
  end if;
  if p_banned then
    perform public.admin_revoke_sessions(p_id);
  end if;
end;
$$;

-- Xóa hẳn tài khoản: hồ sơ + thông tin giao hàng bị xóa theo; đơn hàng được giữ lại (bỏ liên kết tài khoản).
create or replace function public.admin_delete_customer(p_token text, p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  if exists (select 1 from public.admins where user_id = p_id) then
    raise exception 'Đây là tài khoản quản lý, không xóa ở đây.';
  end if;
  update public.orders set user_id = null where user_id = p_id;
  delete from auth.users where id = p_id;
  if not found then
    raise exception 'Không tìm thấy tài khoản.';
  end if;
end;
$$;

-- Đổi email và / hoặc mật khẩu (null = giữ nguyên). Đổi mật khẩu thì đăng xuất khỏi mọi thiết bị.
create or replace function public.admin_update_customer_login(p_token text, p_id uuid, p_email text, p_password text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform public.require_github_admin(p_token);
  if not exists (select 1 from auth.users where id = p_id) then
    raise exception 'Không tìm thấy tài khoản.';
  end if;

  if v_email <> '' then
    if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or char_length(v_email) > 120 then
      raise exception 'Email chưa đúng định dạng.';
    end if;
    if exists (select 1 from auth.users where lower(email) = v_email and id <> p_id) then
      raise exception 'Email này đã có tài khoản khác dùng.';
    end if;
    update auth.users
    set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
    where id = p_id;
    update auth.identities
    set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
    where user_id = p_id and provider = 'email';
  end if;

  if p_password is not null and p_password <> '' then
    if char_length(p_password) not between 8 and 72 or p_password !~ '[0-9]' or p_password !~ '[[:alpha:]]' then
      raise exception 'Mật khẩu cần 8–72 ký tự, có cả chữ và số.';
    end if;
    update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = p_id;
    perform public.admin_revoke_sessions(p_id);
  end if;
end;
$$;

-- Sửa họ tên / SĐT của hồ sơ (trigger check_profile kiểm tra định dạng).
create or replace function public.admin_update_customer_profile(p_token text, p_id uuid, p_full_name text, p_phone text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  update public.profiles set full_name = p_full_name, phone = p_phone where id = p_id;
  if not found then
    raise exception 'Tài khoản này chưa có hồ sơ khách hàng.';
  end if;
exception when unique_violation then
  raise exception 'Số điện thoại này đã được tài khoản khác dùng.';
end;
$$;

-- Sửa 1 thông tin giao hàng (trigger check_address kiểm tra như khi khách tự sửa).
create or replace function public.admin_update_address(p_token text, p_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  update public.addresses set
    recipient_name  = p ->> 'recipient_name',
    recipient_phone = p ->> 'recipient_phone',
    address_type    = p ->> 'address_type',
    province_code   = (p ->> 'province_code')::integer,
    province_name   = p ->> 'province_name',
    district_code   = nullif(p ->> 'district_code', '')::integer,
    district_name   = nullif(p ->> 'district_name', ''),
    ward_code       = (p ->> 'ward_code')::integer,
    ward_name       = p ->> 'ward_name',
    street          = p ->> 'street'
  where id = p_id;
  if not found then
    raise exception 'Không tìm thấy thông tin giao hàng.';
  end if;
end;
$$;

-- Xóa 1 thông tin giao hàng (đơn đã đặt không bị ảnh hưởng). Xóa mục mặc định thì mục khác tự thành mặc định.
create or replace function public.admin_delete_address(p_token text, p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  delete from public.addresses where id = p_id;
end;
$$;

revoke all on function public.admin_revoke_sessions(uuid) from public, anon, authenticated;
revoke all on function public.admin_customers(text) from public;
revoke all on function public.admin_customer_detail(text, uuid) from public;
revoke all on function public.admin_set_customer_ban(text, uuid, boolean) from public;
revoke all on function public.admin_delete_customer(text, uuid) from public;
revoke all on function public.admin_update_customer_login(text, uuid, text, text) from public;
revoke all on function public.admin_update_customer_profile(text, uuid, text, text) from public;
revoke all on function public.admin_update_address(text, uuid, jsonb) from public;
revoke all on function public.admin_delete_address(text, uuid) from public;
grant execute on function public.admin_customers(text) to anon, authenticated;
grant execute on function public.admin_customer_detail(text, uuid) to anon, authenticated;
grant execute on function public.admin_set_customer_ban(text, uuid, boolean) to anon, authenticated;
grant execute on function public.admin_delete_customer(text, uuid) to anon, authenticated;
grant execute on function public.admin_update_customer_login(text, uuid, text, text) to anon, authenticated;
grant execute on function public.admin_update_customer_profile(text, uuid, text, text) to anon, authenticated;
grant execute on function public.admin_update_address(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.admin_delete_address(text, uuid) to anon, authenticated;
