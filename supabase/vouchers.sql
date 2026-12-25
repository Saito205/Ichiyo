-- ============================================================================
-- VOUCHER GIẢM GIÁ + BẮT BUỘC ĐĂNG NHẬP KHI ĐẶT HÀNG
-- Chạy SAU CÙNG (sau shop-settings.sql, shop-cancel.sql, admin-customers.sql), trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao, không mất voucher.)
-- Nếu sau này chạy lại order-flow.sql, shop-settings.sql hoặc shop-cancel.sql thì chạy lại file này.
--
--   * Voucher dành cho: khách cụ thể (personal), tất cả khách (all), hoặc chưa phát (none: chưa ai dùng được).
--   * Giảm theo % (có thể đặt mức tối đa) hoặc số tiền; chỉ giảm tiền hàng, không giảm phí ship.
--   * Điều kiện: tiền hàng tối thiểu, tài khoản mới tạo trong N ngày.
--   * Số lần mỗi tài khoản dùng được + tổng số lượng (voucher cho tất cả khách). null = không giới hạn.
--   * Số lượt đã dùng đếm từ các đơn chưa hủy: hủy / xóa đơn là voucher được trả lại.
--   * Khách không đọc được bảng voucher, chỉ thấy voucher của mình + voucher chung qua my_vouchers().
-- ============================================================================

create table if not exists public.vouchers (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[A-Z0-9]{4,20}$'),
  name         text not null default '' check (char_length(name) <= 80),
  audience     text not null default 'none' check (audience in ('personal', 'all', 'none')),
  kind         text not null check (kind in ('percent', 'amount')),
  value        integer not null check (value > 0 and (kind <> 'percent' or value <= 100)),
  max_discount integer check (max_discount > 0),          -- giảm tối đa (chỉ kiểu %), null = không giới hạn
  min_order    integer not null default 0 check (min_order >= 0),
  new_days     integer check (new_days > 0),              -- chỉ tài khoản tạo trong N ngày, null = mọi tài khoản
  per_user     integer default 1 check (per_user > 0),    -- mỗi tài khoản dùng mấy lần, null = không giới hạn
  quantity     integer check (quantity > 0),              -- tổng số lượng, null = không giới hạn
  active       boolean not null default true,
  expires_on   date,                                      -- dùng được tới hết ngày này (giờ Việt Nam), null = không hết hạn
  created_at   timestamptz not null default now()
);
alter table public.vouchers alter column expires_on drop not null; -- bản đầu tiên bắt buộc có ngày hết hạn
create table if not exists public.voucher_users (
  voucher_id uuid not null references public.vouchers (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  primary key (voucher_id, user_id)
);
create index if not exists voucher_users_user_idx on public.voucher_users (user_id);
alter table public.vouchers enable row level security;       -- không ai đọc / sửa trực tiếp, chỉ qua các hàm dưới
alter table public.voucher_users enable row level security;
revoke all on public.vouchers from public, anon, authenticated;
revoke all on public.voucher_users from public, anon, authenticated;

-- Đơn giữ lại mã + số tiền đã giảm kể cả khi voucher bị xóa.
alter table public.orders add column if not exists voucher_id uuid references public.vouchers (id) on delete set null;
alter table public.orders add column if not exists voucher_code text;
alter table public.orders add column if not exists discount integer not null default 0;
create index if not exists orders_voucher_idx on public.orders (voucher_id, user_id) where voucher_id is not null;

-- ---------- Quy tắc ----------
-- Lý do khách không dùng được voucher; null = dùng được (chưa xét tiền hàng tối thiểu).
create or replace function public.voucher_problem(v public.vouchers, p_user uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_user is null then
    return 'Bạn cần đăng nhập để dùng voucher.';
  end if;
  -- Voucher của người khác / chưa phát: báo giống như không có, để không lộ mã.
  if v.id is null or v.audience = 'none'
     or (v.audience = 'personal' and not exists (
           select 1 from public.voucher_users u where u.voucher_id = v.id and u.user_id = p_user)) then
    return 'Mã voucher không đúng hoặc không dành cho tài khoản này.';
  end if;
  if not v.active then
    return 'Voucher này đang tạm dừng.';
  end if;
  if v.expires_on < (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    return 'Voucher này đã hết hạn.';
  end if;
  if v.new_days is not null and not exists (
       select 1 from auth.users u where u.id = p_user and u.created_at > now() - make_interval(days => v.new_days)) then
    return 'Voucher này chỉ dành cho tài khoản mới tạo trong ' || v.new_days || ' ngày.';
  end if;
  if v.per_user is not null and (
       select count(*) from public.orders o
       where o.voucher_id = v.id and o.user_id = p_user and o.status <> 'da_huy') >= v.per_user then
    return 'Bạn đã dùng hết lượt của voucher này.';
  end if;
  if v.audience = 'all' and v.quantity is not null and (
       select count(*) from public.orders o where o.voucher_id = v.id and o.status <> 'da_huy') >= v.quantity then
    return 'Voucher này đã hết số lượng.';
  end if;
  return null;
end;
$$;

-- Số tiền giảm (tính giống voucherDiscount() trong src/shared/vouchers.js).
create or replace function public.voucher_amount(v public.vouchers, p_sub numeric)
returns integer
language sql immutable set search_path = ''
as $$
  select case
    when p_sub < v.min_order then 0
    when v.kind = 'percent' then least(floor(p_sub * v.value / 100), coalesce(v.max_discount, p_sub))
    else least(v.value, p_sub)
  end::integer;
$$;

-- ---------- Khách ----------
create or replace function public.voucher_public(v public.vouchers)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('code', v.code, 'name', v.name, 'audience', v.audience, 'kind', v.kind, 'value', v.value,
                            'max_discount', v.max_discount, 'min_order', v.min_order, 'expires_on', v.expires_on);
$$;

-- Các voucher khách đang đăng nhập dùng được (của riêng khách đứng trước, sắp hết hạn đứng trước).
create or replace function public.my_vouchers()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(public.voucher_public(v) order by v.audience desc, v.expires_on, v.created_at), '[]'::jsonb)
  from public.vouchers v
  where v.audience <> 'none' and public.voucher_problem(v, auth.uid()) is null;
$$;

-- Khách nhập mã: trả về voucher, hoặc báo lý do không dùng được.
create or replace function public.find_voucher(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.vouchers;
  v_problem text;
begin
  select * into v from public.vouchers where code = upper(btrim(coalesce(p_code, '')));
  v_problem := public.voucher_problem(v, auth.uid());
  if v_problem is not null then
    raise exception '%', v_problem;
  end if;
  return public.voucher_public(v);
end;
$$;

-- ---------- Đặt hàng: bắt buộc đăng nhập, thêm mã voucher ----------
drop function if exists public.place_order(text, text, text, text, jsonb, integer);
drop function if exists public.place_order(text, text, text, text, jsonb, integer, text);
create or replace function public.place_order(
  p_name text, p_phone text, p_address text, p_note text, p_items jsonb, p_total integer,
  p_payment text default 'cod', p_voucher text default ''
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_phone   text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_address text := btrim(coalesce(p_address, ''));
  v_note    text := btrim(coalesce(p_note, ''));
  v_payment text := lower(btrim(coalesce(p_payment, 'cod')));
  v_voucher text := upper(btrim(coalesce(p_voucher, '')));
  v_item    jsonb;
  v_qty     numeric;
  v_code    text;
begin
  if auth.uid() is null then
    raise exception 'Bạn cần đăng nhập để đặt hàng.';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'Hãy nhập họ tên (2–80 ký tự).';
  end if;
  if v_phone !~ '^0[0-9]{9,10}$' then
    raise exception 'Số điện thoại phải có 10 hoặc 11 số, bắt đầu bằng 0.';
  end if;
  if char_length(v_address) not between 10 and 300 then
    raise exception 'Hãy nhập địa chỉ nhận hàng đầy đủ.';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'Ghi chú tối đa 500 ký tự.';
  end if;
  if v_payment not in ('cod', 'qr') then
    raise exception 'Hãy chọn phương thức thanh toán.';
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

  -- COD: chờ tiệm xác nhận. QR: xác nhận ngay (chưa có bước kiểm tra tiền về).
  insert into public.orders (code, customer_name, phone, address, note, items, total, user_id, payment_method, status,
                             voucher_code)
  values (v_code, v_name, v_phone, v_address, v_note, p_items, coalesce(p_total, 0), auth.uid(), v_payment,
          case when v_payment = 'qr' then 'da_xac_nhan' else 'cho_xac_nhan' end, nullif(v_voucher, ''));
  return v_code;
end;
$$;

-- Kiểm tra giá (bản trong shop-settings.sql) + trừ tiền voucher.
create or replace function public.orders_price_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_cat     jsonb;
  v_item    jsonb;
  v_prod    jsonb;
  v_var     jsonb;
  v_items   jsonb;
  v_price   numeric;
  v_weight  numeric;
  v_qty     numeric;
  v_sub     numeric;
  v_kg      numeric;
  v_total   numeric;
  v_missing text;
  v_base_fee  numeric;
  v_base_kg   numeric;
  v_extra_fee numeric;
  v_try     int := 0;
  v_voucher public.vouchers;
  v_problem text;
  v_discount integer := 0;
begin
  -- Tiền giảm luôn do database tự tính, không nhận từ trình duyệt.
  new.discount := 0;
  new.voucher_id := null;
  if new.voucher_code is not null then
    -- Khóa dòng voucher: hai khách đặt cùng lúc không thể cùng lấy lượt cuối.
    select * into v_voucher from public.vouchers where code = new.voucher_code for update;
    v_problem := public.voucher_problem(v_voucher, new.user_id);
    if v_problem is not null then
      raise exception '%', v_problem;
    end if;
  end if;

  loop
    v_cat := public.catalog_prices(v_try > 0);
    if v_cat is null then
      raise exception 'Chưa kiểm tra được giá sản phẩm. Bạn thử lại sau ít phút nhé.';
    end if;
    v_items := '[]'::jsonb; v_sub := 0; v_kg := 0; v_missing := null;
    for v_item in select value from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
      v_qty := coalesce((v_item ->> 'quantity')::numeric, 0);
      v_prod := v_cat -> (v_item ->> 'slug');
      if left(v_item ->> 'slug', 1) = '_' then v_prod := null; end if; -- mục cấu hình, không phải sản phẩm
      v_var := null;
      if v_prod is not null and (v_prod -> 'v') <> '{}'::jsonb then
        v_var := v_prod -> 'v' -> coalesce(v_item ->> 'variantId', '');
        if v_var is null then v_prod := null; end if; -- phân loại không còn
      end if;
      if v_prod is null then
        v_missing := coalesce(nullif(v_item ->> 'title', ''), v_item ->> 'slug');
        exit;
      end if;
      v_price := coalesce((coalesce(v_var, v_prod) ->> 'p')::numeric, 0);
      v_weight := coalesce(nullif((v_var ->> 'w')::numeric, 0), nullif((v_prod ->> 'w')::numeric, 0), 1);
      v_sub := v_sub + v_price * v_qty;
      v_kg := v_kg + v_weight * v_qty;
      v_items := v_items || jsonb_build_array(v_item || jsonb_build_object('price', v_price));
    end loop;
    v_kg := round(v_kg, 3);
    -- Chưa có quy tắc trong bảng giá (web chưa build bản mới) thì dùng mức cũ, giống DEFAULT_SHIPPING trong price.js.
    v_base_fee  := coalesce((v_cat -> '_shipping' ->> 'baseFee')::numeric, 14000);
    v_base_kg   := coalesce((v_cat -> '_shipping' ->> 'baseKg')::numeric, 3);
    v_extra_fee := coalesce((v_cat -> '_shipping' ->> 'extraFee')::numeric, 5000);
    v_total := v_sub + v_base_fee + case when v_kg <= v_base_kg then 0 else ceil(v_kg - v_base_kg) * v_extra_fee end;
    v_discount := case when v_voucher.id is null then 0 else public.voucher_amount(v_voucher, v_sub) end;
    v_total := v_total - v_discount;
    -- Lệch giá / thiếu món: có thể tiệm vừa đổi giá, tải lại bảng giá mới nhất rồi tính lại 1 lần.
    exit when v_try > 0 or (v_missing is null and v_total = new.total);
    v_try := v_try + 1;
  end loop;

  if v_missing is not null then
    raise exception 'Sản phẩm "%" không còn bán hoặc đã đổi phân loại. Bạn xóa khỏi giỏ rồi đặt lại nhé.', v_missing;
  end if;
  if v_voucher.id is not null and v_sub < v_voucher.min_order then
    raise exception 'Voucher % chỉ dùng cho đơn từ %đ tiền hàng.', v_voucher.code, replace(to_char(v_voucher.min_order, 'FM999,999,999,999'), ',', '.');
  end if;
  if v_total <> new.total then
    raise exception 'Giá sản phẩm, phí ship hoặc voucher vừa được cập nhật. Bạn tải lại trang để xem giá mới rồi đặt lại nhé.';
  end if;
  new.items := v_items;
  if v_voucher.id is not null then
    new.voucher_id := v_voucher.id;
    new.discount := v_discount;
  end if;
  return new;
end;
$$;

-- Tra cứu đơn: thêm mã voucher + tiền giảm.
create or replace function public.get_order(p_code text, p_phone text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'items', o.items,
    'total', o.total, 'shop_note', o.shop_note, 'payment_method', o.payment_method,
    'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'carrier', o.carrier, 'tracking_code', o.tracking_code, 'shop_cancel_reason', o.shop_cancel_reason,
    'voucher_code', o.voucher_code, 'discount', o.discount
  )
  from public.orders o
  where o.code = upper(btrim(coalesce(p_code, '')))
    and o.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
$$;

-- ---------- Quản trị ----------
create or replace function public.admin_vouchers(p_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return coalesce((
    select jsonb_agg(to_jsonb(v) || jsonb_build_object(
      'used', (select count(*) from public.orders o where o.voucher_id = v.id and o.status <> 'da_huy'),
      'users', coalesce((
        select jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'full_name', p.full_name) order by u.email)
        from public.voucher_users vu
        join auth.users u on u.id = vu.user_id
        left join public.profiles p on p.id = u.id
        where vu.voucher_id = v.id), '[]'::jsonb)
    ) order by v.created_at desc)
    from public.vouchers v), '[]'::jsonb);
end;
$$;

-- Tạo (p_id = null) hoặc sửa voucher. p: các cột của bảng + "users": [id khách].
create or replace function public.admin_save_voucher(p_token text, p_id uuid, p jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id       uuid := p_id;
  v_code     text := upper(btrim(coalesce(p ->> 'code', '')));
  v_name     text := btrim(coalesce(p ->> 'name', ''));
  v_audience text := p ->> 'audience';
  v_kind     text := p ->> 'kind';
  v_value    integer := (p ->> 'value')::integer;
  v_max      integer := (p ->> 'max_discount')::integer;
  v_min      integer := coalesce((p ->> 'min_order')::integer, 0);
  v_days     integer := (p ->> 'new_days')::integer;
  v_per      integer := (p ->> 'per_user')::integer;
  v_qty      integer := (p ->> 'quantity')::integer;
  v_expires  date := (p ->> 'expires_on')::date;
  v_old      date;
  v_users    uuid[];
begin
  perform public.require_github_admin(p_token);
  if v_code !~ '^[A-Z0-9]{4,20}$' then
    raise exception 'Mã voucher gồm 4–20 chữ cái không dấu hoặc số.';
  end if;
  if char_length(v_name) > 80 then
    raise exception 'Tên voucher tối đa 80 ký tự.';
  end if;
  if coalesce(v_audience, '') not in ('personal', 'all', 'none') then
    raise exception 'Hãy chọn voucher dành cho ai.';
  end if;
  if coalesce(v_kind, '') not in ('percent', 'amount') or coalesce(v_value, 0) <= 0
     or (v_kind = 'percent' and v_value > 100) then
    raise exception 'Mức giảm chưa đúng (phần trăm từ 1 đến 100, hoặc số tiền lớn hơn 0).';
  end if;
  if v_max <= 0 or v_min < 0 or v_days <= 0 or v_per <= 0 or v_qty <= 0 then
    raise exception 'Các con số phải lớn hơn 0.';
  end if;
  if p_id is not null then
    select expires_on into v_old from public.vouchers where id = p_id for update;
    if not found then
      raise exception 'Không tìm thấy voucher.';
    end if;
  end if;
  if v_expires is distinct from v_old and v_expires < (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'Ngày hết hạn đã qua, hãy chọn ngày khác.';
  end if;
  if v_audience = 'personal' then
    select array_agg(distinct u.id) into v_users
    from jsonb_array_elements_text(coalesce(p -> 'users', '[]'::jsonb)) x join auth.users u on u.id = x::uuid;
    if v_users is null then
      raise exception 'Hãy chọn ít nhất 1 khách.';
    end if;
  end if;
  if v_kind <> 'percent' then v_max := null; end if;
  if v_audience <> 'all' then v_qty := null; end if;

  if p_id is null then
    insert into public.vouchers (code, name, audience, kind, value, max_discount, min_order, new_days, per_user, quantity, expires_on)
    values (v_code, v_name, v_audience, v_kind, v_value, v_max, v_min, v_days, v_per, v_qty, v_expires)
    returning id into v_id;
  else
    update public.vouchers set
      code = v_code, name = v_name, audience = v_audience, kind = v_kind, value = v_value, max_discount = v_max,
      min_order = v_min, new_days = v_days, per_user = v_per, quantity = v_qty, expires_on = v_expires
    where id = p_id;
  end if;
  delete from public.voucher_users where voucher_id = v_id;
  if v_users is not null then
    insert into public.voucher_users (voucher_id, user_id) select v_id, unnest(v_users);
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'Mã này đã có voucher khác dùng.';
end;
$$;

create or replace function public.admin_set_voucher_active(p_token text, p_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  update public.vouchers set active = p_active where id = p_id;
  if not found then
    raise exception 'Không tìm thấy voucher.';
  end if;
end;
$$;

-- Xóa voucher: đơn đã dùng vẫn giữ mã + tiền giảm.
create or replace function public.admin_delete_voucher(p_token text, p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  delete from public.vouchers where id = p_id;
end;
$$;

-- ---------- Quyền gọi hàm ----------
revoke all on function public.voucher_problem(public.vouchers, uuid) from public, anon, authenticated;
revoke all on function public.voucher_amount(public.vouchers, numeric) from public, anon, authenticated;
revoke all on function public.voucher_public(public.vouchers) from public, anon, authenticated;
revoke all on function public.orders_price_check() from public, anon, authenticated;
revoke all on function public.my_vouchers() from public, anon;
revoke all on function public.find_voucher(text) from public, anon;
revoke all on function public.place_order(text, text, text, text, jsonb, integer, text, text) from public;
revoke all on function public.get_order(text, text) from public;
revoke all on function public.admin_vouchers(text) from public;
revoke all on function public.admin_save_voucher(text, uuid, jsonb) from public;
revoke all on function public.admin_set_voucher_active(text, uuid, boolean) from public;
revoke all on function public.admin_delete_voucher(text, uuid) from public;
grant execute on function public.my_vouchers() to authenticated;
grant execute on function public.find_voucher(text) to authenticated;
-- anon vẫn gọi được place_order để nhận lời nhắn "Bạn cần đăng nhập" thay vì lỗi khó hiểu.
grant execute on function public.place_order(text, text, text, text, jsonb, integer, text, text) to anon, authenticated;
grant execute on function public.get_order(text, text) to anon, authenticated;
grant execute on function public.admin_vouchers(text) to anon, authenticated;
grant execute on function public.admin_save_voucher(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.admin_set_voucher_active(text, uuid, boolean) to anon, authenticated;
grant execute on function public.admin_delete_voucher(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
