-- ============================================================================
-- LINK ZALO / FACEBOOK CỦA KHÁCH (trang Tài khoản)
-- Chạy SAU admin-customers.sql, trong Supabase: SQL Editor → New query → dán toàn bộ → Run.
-- (Chạy lại nhiều lần cũng không sao. Chỉ thêm 2 cột trống, không đụng dữ liệu đang có.)
--
--   * Khách tự thêm / sửa / bỏ link ở trang Tài khoản (chỉ sửa được hồ sơ của chính mình, như họ tên + SĐT).
--   * Database chỉ nhận link zalo.me và facebook.com, để trang quản trị bấm vào an toàn.
--   * Tab Khách hàng trong trang quản trị xem được 2 link này.
-- ============================================================================

alter table public.profiles
  add column if not exists zalo text,
  add column if not exists facebook text;

alter table public.profiles drop constraint if exists profiles_zalo_link;
alter table public.profiles add constraint profiles_zalo_link
  check (zalo ~ '^https://zalo\.me/[A-Za-z0-9_./-]{3,80}$');
alter table public.profiles drop constraint if exists profiles_facebook_link;
alter table public.profiles add constraint profiles_facebook_link
  check (facebook ~ '^https://www\.facebook\.com/[A-Za-z0-9_.%/-]{2,150}(\?id=[0-9]{1,30})?$');

grant update (zalo, facebook) on public.profiles to authenticated;

-- Chi tiết 1 tài khoản: như trong admin-customers.sql, thêm zalo + facebook.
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
    'full_name', p.full_name, 'phone', p.phone, 'zalo', p.zalo, 'facebook', p.facebook,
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

notify pgrst, 'reload schema';
