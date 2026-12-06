-- ============================================================================
-- ĐƠN HÀNG ICHIYO — chạy MỘT LẦN trong Supabase: SQL Editor → New query → dán toàn bộ → Run.
--
-- Cách bảo mật:
--   * Khách (chưa đăng nhập) KHÔNG đọc / sửa được bảng đơn hàng. Khách chỉ gọi được 2 hàm:
--       place_order(...)  tạo đơn mới, trả về mã đơn
--       get_order(mã, SĐT) xem đúng 1 đơn khi nhập khớp cả mã đơn lẫn số điện thoại
--   * Chỉ tài khoản có trong bảng admins mới xem / đổi trạng thái / xóa đơn (tab Đơn hàng trong Quản trị).
-- ============================================================================

-- ---------- Bảng đơn hàng ----------
create table if not exists public.orders (
  id            bigint generated always as identity primary key,
  code          text not null unique,                        -- mã đơn khách thấy, ví dụ IY7K2QXM
  status        text not null default 'moi'
                check (status in ('moi', 'da_xac_nhan', 'dang_giao', 'hoan_thanh', 'da_huy')),
  customer_name text not null,
  phone         text not null,                               -- chỉ gồm chữ số
  address       text not null,
  note          text not null default '',                    -- ghi chú của khách
  items         jsonb not null,                              -- [{slug, variantId, title, variant, quantity, price}]
  total         integer not null default 0,                  -- tạm tính lúc đặt (giá 0 = Liên hệ)
  shop_note     text not null default '',                    -- lời nhắn của tiệm, khách thấy khi tra cứu
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_phone_idx on public.orders (phone, created_at desc);
alter table public.orders enable row level security;

-- ---------- Tài khoản quản trị đơn hàng ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Tự cập nhật updated_at mỗi khi sửa đơn.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- Quyền truy cập ----------
revoke all on public.orders from anon, authenticated;
revoke all on public.admins from anon, authenticated;
grant select, delete on public.orders to authenticated;
grant update (status, shop_note) on public.orders to authenticated;   -- tiệm chỉ sửa trạng thái + lời nhắn
grant select on public.admins to authenticated;

drop policy if exists "admin xem don" on public.orders;
drop policy if exists "admin sua don" on public.orders;
drop policy if exists "admin xoa don" on public.orders;
drop policy if exists "admin xem minh" on public.admins;
create policy "admin xem don" on public.orders for select to authenticated using (public.is_admin());
create policy "admin sua don" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin xoa don" on public.orders for delete to authenticated using (public.is_admin());
create policy "admin xem minh" on public.admins for select to authenticated using (user_id = auth.uid());

-- ---------- Khách đặt hàng ----------
create or replace function public.place_order(
  p_name text, p_phone text, p_address text, p_note text, p_items jsonb, p_total integer
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_phone   text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_address text := btrim(coalesce(p_address, ''));
  v_note    text := btrim(coalesce(p_note, ''));
  v_item    jsonb;
  v_qty     numeric;
  v_code    text;
begin
  if char_length(v_name) not between 2 and 80 then
    raise exception 'Hãy nhập họ tên (2–80 ký tự).';
  end if;
  if v_phone !~ '^0[0-9]{9}$' then
    raise exception 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).';
  end if;
  if char_length(v_address) not between 10 and 300 then
    raise exception 'Hãy nhập địa chỉ nhận hàng đầy đủ.';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'Ghi chú tối đa 500 ký tự.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 50 or char_length(p_items::text) > 20000 then
    raise exception 'Giỏ hàng không hợp lệ.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(jsonb_typeof(v_item -> 'quantity'), '') <> 'number'
       or coalesce(v_item ->> 'slug', '') = '' then
      raise exception 'Giỏ hàng không hợp lệ.';
    end if;
    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty < 1 or v_qty > 999 or v_qty <> trunc(v_qty) then
      raise exception 'Số lượng không hợp lệ.';
    end if;
  end loop;
  if coalesce(p_total, 0) < 0 or coalesce(p_total, 0) > 1000000000 then
    raise exception 'Tổng tiền không hợp lệ.';
  end if;
  -- Chống gửi đơn liên tục từ cùng một số điện thoại.
  if (select count(*) from public.orders where phone = v_phone and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Số điện thoại này đã đặt nhiều đơn trong 1 giờ. Bạn liên hệ tiệm giúp mình nhé.';
  end if;

  loop
    v_code := 'IY' || (
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      from generate_series(1, 6)
    );
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;

  insert into public.orders (code, customer_name, phone, address, note, items, total)
  values (v_code, v_name, v_phone, v_address, v_note, p_items, coalesce(p_total, 0));
  return v_code;
end;
$$;

-- ---------- Khách tra cứu đơn (cần đúng cả mã đơn và số điện thoại) ----------
create or replace function public.get_order(p_code text, p_phone text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'items', o.items,
    'total', o.total, 'shop_note', o.shop_note, 'created_at', o.created_at, 'updated_at', o.updated_at
  )
  from public.orders o
  where o.code = upper(btrim(coalesce(p_code, '')))
    and o.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
$$;

revoke all on function public.place_order(text, text, text, text, jsonb, integer) from public;
revoke all on function public.get_order(text, text) from public;
revoke all on function public.is_admin() from public;
grant execute on function public.place_order(text, text, text, text, jsonb, integer) to anon, authenticated;
grant execute on function public.get_order(text, text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
