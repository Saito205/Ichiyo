-- ============================================================================
-- QUẢN LÝ ĐƠN BẰNG PHIÊN ĐĂNG NHẬP GITHUB — chạy SAU order-flow.sql, trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
-- Tab Đơn hàng trong trang quản trị không cần đăng nhập Supabase nữa: trang gửi kèm token GitHub,
-- database tự hỏi GitHub xem token đó có quyền GHI vào repo của web không. Có quyền → được xem / sửa đơn.
-- (Không thể mở bảng đơn cho mọi người: khóa Supabase của web là công khai, ai cũng gọi thẳng được.)
-- Token không được lưu lại; chỉ lưu mã băm (sha256) trong 10 phút để không phải hỏi GitHub mỗi lần bấm.
-- Đổi tên repo thì sửa dòng 'Saito205/Ichiyo' bên dưới.
-- ============================================================================

create extension if not exists http with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admin_token_cache (
  token_hash     text primary key,
  verified_until timestamptz not null
);
alter table public.admin_token_cache enable row level security;
revoke all on public.admin_token_cache from anon, authenticated;

-- Kiểm tra token GitHub có quyền ghi vào repo; không có thì báo lỗi.
create or replace function public.require_github_admin(p_token text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text;
  v_res  record;
begin
  if coalesce(p_token, '') = '' then
    raise exception 'Bạn cần đăng nhập GitHub ở trang quản trị.';
  end if;
  v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');
  if exists (select 1 from public.admin_token_cache where token_hash = v_hash and verified_until > now()) then
    return;
  end if;

  select status, content into v_res
  from extensions.http((
    'GET',
    'https://api.github.com/repos/Saito205/Ichiyo',
    array[
      extensions.http_header('Authorization', 'Bearer ' || p_token),
      extensions.http_header('Accept', 'application/vnd.github+json'),
      extensions.http_header('User-Agent', 'ichiyo-admin')
    ],
    null, null
  )::extensions.http_request);

  if v_res.status <> 200 then
    raise exception 'Phiên GitHub đã hết hạn, bạn đăng xuất rồi đăng nhập lại nhé.';
  end if;
  if coalesce((v_res.content::jsonb -> 'permissions' ->> 'push')::boolean, false) is not true then
    raise exception 'Tài khoản GitHub này không có quyền quản trị web.';
  end if;

  delete from public.admin_token_cache where verified_until < now();
  insert into public.admin_token_cache (token_hash, verified_until)
  values (v_hash, now() + interval '10 minutes')
  on conflict (token_hash) do update set verified_until = excluded.verified_until;
end;
$$;

-- Danh sách đơn (mới nhất trước).
create or replace function public.admin_orders(p_token text)
returns setof public.orders
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return query select * from public.orders order by created_at desc limit 500;
end;
$$;

-- Đổi trạng thái và / hoặc lời nhắn cho khách (null = giữ nguyên).
create or replace function public.admin_update_order(p_token text, p_id bigint, p_status text, p_shop_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  if p_shop_note is not null and char_length(p_shop_note) > 500 then
    raise exception 'Lời nhắn tối đa 500 ký tự.';
  end if;
  update public.orders
  set status = coalesce(p_status, status), shop_note = coalesce(p_shop_note, shop_note)
  where id = p_id;
  if not found then
    raise exception 'Không tìm thấy đơn.';
  end if;
end;
$$;

create or replace function public.admin_delete_order(p_token text, p_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  delete from public.orders where id = p_id;
end;
$$;

revoke all on function public.require_github_admin(text) from public, anon, authenticated;
revoke all on function public.admin_orders(text) from public;
revoke all on function public.admin_update_order(text, bigint, text, text) from public;
revoke all on function public.admin_delete_order(text, bigint) from public;
grant execute on function public.admin_orders(text) to anon, authenticated;
grant execute on function public.admin_update_order(text, bigint, text, text) to anon, authenticated;
grant execute on function public.admin_delete_order(text, bigint) to anon, authenticated;
