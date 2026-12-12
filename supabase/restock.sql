-- BÁO EMAIL KHI CÓ HÀNG LẠI — chạy SAU stock.sql + price-check.sql + order-emails.sql, và SAU KHI đã deploy
-- Edge Function "restock-email" (supabase/functions/restock-email/index.ts, tắt "Verify JWT").
-- SQL Editor → New query → dán toàn bộ → Run. Chạy lại nhiều lần không sao.
--
-- Cách hoạt động: khách để lại email ở món hết hàng (request_restock). Cứ 10 phút database tự xem món nào đã bán
-- lại được (tồn kho > 0 và tiệm không tick "Hết hàng") rồi gọi function gửi thư. Gửi xong thì xóa email khỏi bảng.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.restock_requests (
  id         bigint generated always as identity primary key,
  slug       text not null,
  variant_id text not null default '',
  title      text not null default '',   -- lấy từ bảng giá của web, không lấy chữ trình duyệt gửi lên
  variant    text not null default '',
  email      text not null,
  created_at timestamptz not null default now(),
  ready_at   timestamptz,                -- đã có hàng, chờ gửi thư
  claimed_at timestamptz,                -- function đang gửi (lỗi thì 15 phút sau thử lại)
  attempts   integer not null default 0,
  unique (slug, variant_id, email)
);
alter table public.restock_requests enable row level security;
revoke all on public.restock_requests from public, anon, authenticated;
grant select, update, delete on public.restock_requests to service_role;

-- Món này mua được chưa? null = không có trong bảng giá (đã gỡ / đổi phân loại).
create or replace function public.restock_available(p_cat jsonb, p_slug text, p_variant_id text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_prod jsonb := p_cat -> p_slug;
  v_var  jsonb;
begin
  if v_prod is null or left(p_slug, 1) = '_' then return null; end if;
  if coalesce(v_prod -> 'v', '{}'::jsonb) <> '{}'::jsonb then
    v_var := v_prod -> 'v' -> p_variant_id;
    if v_var is null then return null; end if;
  elsif p_variant_id <> '' then
    return null;
  end if;
  if v_prod ->> 's' = '1' or v_var ->> 's' = '1' then return false; end if;
  return not exists (
    select 1 from public.product_stock
    where slug = p_slug and variant_id = p_variant_id and stock <= 0);
end;
$$;

-- Khách để lại email ở món hết hàng.
create or replace function public.request_restock(p_slug text, p_variant_id text, p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug    text := coalesce(p_slug, '');
  v_variant text := coalesce(p_variant_id, '');
  v_email   text := lower(trim(coalesce(p_email, '')));
  v_cat     jsonb;
  v_ok      boolean;
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:],;<>]+@[^@[:space:],;<>]+[.][^@[:space:],;<>]+$' then
    raise exception 'Email chưa đúng.';
  end if;
  v_cat := public.catalog_prices(false);
  v_ok := public.restock_available(v_cat, v_slug, v_variant);
  if v_ok is distinct from false then -- bảng giá có thể là bản cũ: tải lại rồi xem lần nữa
    v_cat := public.catalog_prices(true);
    v_ok := public.restock_available(v_cat, v_slug, v_variant);
  end if;
  if v_ok is null then
    raise exception 'Món này không còn trên web. Bạn tải lại trang nhé.';
  elsif v_ok then
    raise exception 'Món này vừa có hàng lại. Bạn tải lại trang để mua nhé.';
  end if;
  -- Chặn gửi bừa: mỗi email chờ tối đa 20 món, cả web nhận tối đa 200 lượt mỗi giờ.
  if (select count(*) from public.restock_requests where email = v_email) >= 20 then
    raise exception 'Email này đang chờ quá nhiều món. Bạn nhắn tin cho tiệm nhé.';
  end if;
  if (select count(*) from public.restock_requests where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'Đang có quá nhiều lượt đăng ký. Bạn thử lại sau nhé.';
  end if;
  insert into public.restock_requests (slug, variant_id, title, variant, email)
  values (v_slug, v_variant, coalesce(nullif(v_cat -> v_slug ->> 't', ''), v_slug),
          coalesce(v_cat -> v_slug -> 'v' -> v_variant ->> 't', ''), v_email)
  on conflict (slug, variant_id, email) do nothing;
end;
$$;

-- Chạy 10 phút / lần: đánh dấu món đã có hàng rồi gọi function gửi thư.
create or replace function public.restock_check()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_cat jsonb;
begin
  delete from public.restock_requests where created_at < now() - interval '180 days';
  if not exists (select 1 from public.restock_requests) then return; end if;
  v_cat := public.catalog_prices(false);
  if v_cat is null then return; end if;
  update public.restock_requests r
  set ready_at = case when public.restock_available(v_cat, r.slug, r.variant_id) then now() end
  where (r.ready_at is not null) is distinct from coalesce(public.restock_available(v_cat, r.slug, r.variant_id), false);
  if exists (
    select 1 from public.restock_requests
    where ready_at is not null and attempts < 5
      and (claimed_at is null or claimed_at < now() - interval '15 minutes')) then
    perform net.http_post(
      url := 'https://bccpfzhrfrggydmqmmsc.supabase.co/functions/v1/restock-email',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );
  end if;
end;
$$;

-- Trang quản trị: mỗi món có bao nhiêu khách đang chờ (không trả về email).
create or replace function public.admin_restock_counts(p_token text)
returns table (slug text, variant_id text, waiting bigint)
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return query
    select r.slug, r.variant_id, count(*) from public.restock_requests r
    where r.ready_at is null group by r.slug, r.variant_id;
end;
$$;

revoke all on function public.restock_available(jsonb, text, text) from public, anon, authenticated;
revoke all on function public.restock_check() from public, anon, authenticated;
revoke all on function public.request_restock(text, text, text) from public;
revoke all on function public.admin_restock_counts(text) from public;
grant execute on function public.request_restock(text, text, text) to anon, authenticated;
grant execute on function public.admin_restock_counts(text) to anon, authenticated;

select cron.schedule('restock-check', '*/10 * * * *', 'select public.restock_check()');
