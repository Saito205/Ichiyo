-- ============================================================================
-- TÀI KHOẢN KHÁCH HÀNG ICHIYO — chạy SAU orders.sql, MỘT LẦN, trong Supabase: SQL Editor → New query → Run.
--
--   * Đăng ký / đăng nhập dùng Supabase Auth: mật khẩu được băm bằng bcrypt (an toàn hơn MD5), web không lưu mật khẩu.
--   * Thông tin cá nhân + địa chỉ nằm ở bảng profiles. Mỗi khách chỉ xem / sửa được hồ sơ của chính mình.
--   * Đăng nhập bằng SĐT: hàm resolve_login kiểm tra mật khẩu ngay trong database rồi mới trả email,
--     nên không ai dò được email của khách từ số điện thoại. Sai 10 lần / 15 phút thì tạm khóa.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Hồ sơ khách ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null,
  phone         text not null unique,
  address_type  text not null check (address_type in ('new', 'old')),  -- new: 2 cấp (từ 7/2025), old: 3 cấp
  province_code integer not null,
  province_name text not null,
  district_code integer,                                               -- chỉ có ở địa chỉ cũ
  district_name text,
  ward_code     integer not null,
  ward_name     text not null,
  street        text not null,                                         -- số nhà, tên đường…
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Kiểm tra định dạng mỗi khi thêm / sửa hồ sơ (web đã kiểm tra trước, đây là lớp chặn cuối).
create or replace function public.check_profile()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.full_name := regexp_replace(btrim(new.full_name), '\s+', ' ', 'g');
  new.phone := regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g');
  new.street := btrim(coalesce(new.street, ''));
  if char_length(new.full_name) not between 4 and 50
     or new.full_name ~ '[!-@[-`{-~]' or new.full_name !~ ' ' then
    raise exception 'Họ và tên chưa đúng (chỉ gồm chữ, có cả họ và tên).';
  end if;
  if new.phone !~ '^0[0-9]{9,10}$' then
    raise exception 'Số điện thoại phải có 10 hoặc 11 số, bắt đầu bằng 0.';
  end if;
  if char_length(new.street) not between 3 and 200 then
    raise exception 'Hãy nhập địa chỉ cụ thể (số nhà, tên đường).';
  end if;
  if (new.address_type = 'old') <> (new.district_code is not null and coalesce(new.district_name, '') <> '') then
    raise exception 'Địa chỉ cũ cần đủ tỉnh/thành, quận/huyện, phường/xã.';
  end if;
  if new.address_type = 'new' then
    new.district_code := null;
    new.district_name := null;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_check on public.profiles;
create trigger profiles_check before insert or update on public.profiles
  for each row execute function public.check_profile();

-- Khi khách đăng ký: tạo hồ sơ từ thông tin gửi kèm. Thiếu / sai thông tin thì hủy luôn việc đăng ký.
-- Tài khoản tạo tay trong Supabase (không có full_name, ví dụ tài khoản quản trị) thì bỏ qua.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if coalesce(m ->> 'full_name', '') = '' then
    return new;
  end if;
  insert into public.profiles (
    id, full_name, phone, address_type, province_code, province_name,
    district_code, district_name, ward_code, ward_name, street
  ) values (
    new.id, m ->> 'full_name', m ->> 'phone', m ->> 'address_type',
    (m ->> 'province_code')::integer, m ->> 'province_name',
    nullif(m ->> 'district_code', '')::integer, nullif(m ->> 'district_name', ''),
    (m ->> 'ward_code')::integer, m ->> 'ward_name', m ->> 'street'
  );
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Quyền: khách đọc / sửa hồ sơ của mình (không tự đổi id); tiệm đọc được mọi hồ sơ.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, address_type, province_code, province_name, district_code,
              district_name, ward_code, ward_name, street) on public.profiles to authenticated;
drop policy if exists "khach xem ho so" on public.profiles;
drop policy if exists "khach sua ho so" on public.profiles;
create policy "khach xem ho so" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "khach sua ho so" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- Kiểm tra SĐT đã có tài khoản chưa (bước 2 của đăng ký) ----------
create or replace function public.phone_available(p_phone text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles where phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
  );
$$;

-- ---------- Kiểm tra email đã có tài khoản chưa (bước 1 của đăng ký) ----------
create or replace function public.email_available(p_email text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from auth.users where lower(email) = lower(btrim(coalesce(p_email, ''))));
$$;

-- ---------- Đăng nhập bằng email hoặc SĐT ----------
create table if not exists public.login_attempts (
  key text not null,
  at  timestamptz not null default now()
);
create index if not exists login_attempts_key_idx on public.login_attempts (key, at);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

-- Email: trả lại nguyên email (Supabase Auth tự kiểm tra mật khẩu).
-- SĐT: chỉ trả email khi mật khẩu đúng; sai thì trả null và ghi nhận một lần thử.
create or replace function public.resolve_login(p_identifier text, p_password text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_id    text := lower(btrim(coalesce(p_identifier, '')));
  v_phone text;
  v_email text;
  v_hash  text;
begin
  if position('@' in v_id) > 0 then
    return v_id;
  end if;
  v_phone := regexp_replace(v_id, '[^0-9]', '', 'g');
  if v_phone !~ '^0[0-9]{9,10}$' then
    return null;
  end if;
  delete from public.login_attempts where at < now() - interval '1 day';
  if (select count(*) from public.login_attempts where key = v_phone and at > now() - interval '15 minutes') >= 10 then
    raise exception 'Bạn nhập sai quá nhiều lần. Thử lại sau 15 phút nhé.';
  end if;
  select u.email, u.encrypted_password into v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where p.phone = v_phone;
  if v_hash is not null and extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then
    return v_email;
  end if;
  insert into public.login_attempts (key) values (v_phone);
  return null;
end;
$$;

-- ---------- Gắn đơn hàng với tài khoản ----------
alter table public.orders add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
drop policy if exists "khach xem don cua minh" on public.orders;
create policy "khach xem don cua minh" on public.orders for select to authenticated using (user_id = auth.uid());

-- place_order: giống bản trong orders.sql, thêm ghi user_id khi khách đã đăng nhập.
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
  if v_phone !~ '^0[0-9]{9,10}$' then
    raise exception 'Số điện thoại phải có 10 hoặc 11 số, bắt đầu bằng 0.';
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

  insert into public.orders (code, customer_name, phone, address, note, items, total, user_id)
  values (v_code, v_name, v_phone, v_address, v_note, p_items, coalesce(p_total, 0), auth.uid());
  return v_code;
end;
$$;

-- ---------- Quyền gọi hàm ----------
revoke all on function public.phone_available(text) from public;
revoke all on function public.email_available(text) from public;
revoke all on function public.resolve_login(text, text) from public;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.check_profile() from public, anon, authenticated;
grant execute on function public.phone_available(text) to anon, authenticated;
grant execute on function public.email_available(text) to anon, authenticated;
grant execute on function public.resolve_login(text, text) to anon, authenticated;
grant execute on function public.place_order(text, text, text, text, jsonb, integer) to anon, authenticated;
