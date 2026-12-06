-- ============================================================================
-- SỔ ĐỊA CHỈ CỦA KHÁCH — chạy SAU accounts.sql, MỘT LẦN, trong Supabase: SQL Editor → New query → Run.
-- (Chạy lại nhiều lần cũng không sao.)
--
--   * Mỗi khách có tối đa 10 địa chỉ, đúng 1 địa chỉ mặc định (form đặt hàng tự điền địa chỉ này).
--   * Địa chỉ đang lưu trong bảng profiles được chuyển sang bảng addresses (làm địa chỉ mặc định),
--     sau đó các cột địa chỉ trong profiles được bỏ đi. profiles chỉ còn họ tên + SĐT.
-- ============================================================================

create table if not exists public.addresses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  address_type  text not null check (address_type in ('new', 'old')),  -- new: 2 cấp (từ 7/2025), old: 3 cấp
  province_code integer not null,
  province_name text not null,
  district_code integer,                                               -- chỉ có ở địa chỉ cũ
  district_name text,
  ward_code     integer not null,
  ward_name     text not null,
  street        text not null,
  is_default    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists addresses_one_default on public.addresses (user_id) where is_default;
create index if not exists addresses_user_idx on public.addresses (user_id, created_at);
alter table public.addresses enable row level security;

-- Kiểm tra mỗi khi thêm / sửa địa chỉ. Địa chỉ đầu tiên tự thành mặc định.
create or replace function public.check_address()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.street := btrim(coalesce(new.street, ''));
  if char_length(new.street) not between 3 and 200 then
    raise exception 'Hãy nhập địa chỉ cụ thể (số nhà, tên đường).';
  end if;
  if coalesce(new.province_name, '') = '' or coalesce(new.ward_name, '') = '' then
    raise exception 'Hãy chọn đủ tỉnh/thành và phường/xã.';
  end if;
  if (new.address_type = 'old') <> (new.district_code is not null and coalesce(new.district_name, '') <> '') then
    raise exception 'Địa chỉ cũ cần đủ tỉnh/thành, quận/huyện, phường/xã.';
  end if;
  if new.address_type = 'new' then
    new.district_code := null;
    new.district_name := null;
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.addresses where user_id = new.user_id) >= 10 then
      raise exception 'Mỗi tài khoản lưu tối đa 10 địa chỉ.';
    end if;
    new.is_default := not exists (select 1 from public.addresses where user_id = new.user_id);
  else
    new.user_id := old.user_id;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists addresses_check on public.addresses;
create trigger addresses_check before insert or update on public.addresses
  for each row execute function public.check_address();

-- Xóa địa chỉ mặc định: địa chỉ mới nhất còn lại thành mặc định.
create or replace function public.after_address_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.is_default then
    update public.addresses set is_default = true
    where id = (select id from public.addresses where user_id = old.user_id order by created_at desc limit 1);
  end if;
  return old;
end;
$$;
drop trigger if exists addresses_after_delete on public.addresses;
create trigger addresses_after_delete after delete on public.addresses
  for each row execute function public.after_address_delete();

-- Đổi địa chỉ mặc định (bỏ mặc định cũ rồi đặt mặc định mới trong cùng 1 lần).
create or replace function public.set_default_address(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.addresses where id = p_id and user_id = auth.uid()) then
    raise exception 'Không tìm thấy địa chỉ.';
  end if;
  update public.addresses set is_default = false where user_id = auth.uid() and is_default and id <> p_id;
  update public.addresses set is_default = true where id = p_id;
end;
$$;

-- Quyền: khách chỉ thấy / thêm / sửa / xóa địa chỉ của chính mình; tiệm xem được tất cả.
revoke all on public.addresses from anon, authenticated;
grant select, delete on public.addresses to authenticated;
grant insert (address_type, province_code, province_name, district_code, district_name, ward_code, ward_name, street)
  on public.addresses to authenticated;
grant update (address_type, province_code, province_name, district_code, district_name, ward_code, ward_name, street)
  on public.addresses to authenticated;
drop policy if exists "khach xem dia chi" on public.addresses;
drop policy if exists "khach them dia chi" on public.addresses;
drop policy if exists "khach sua dia chi" on public.addresses;
drop policy if exists "khach xoa dia chi" on public.addresses;
create policy "khach xem dia chi" on public.addresses for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "khach them dia chi" on public.addresses for insert to authenticated
  with check (user_id = auth.uid());
create policy "khach sua dia chi" on public.addresses for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "khach xoa dia chi" on public.addresses for delete to authenticated
  using (user_id = auth.uid());

-- ---------- Chuyển địa chỉ đang có trong profiles sang addresses ----------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles' and column_name = 'street') then
    insert into public.addresses (user_id, address_type, province_code, province_name, district_code,
                                  district_name, ward_code, ward_name, street)
    select p.id, p.address_type, p.province_code, p.province_name, p.district_code,
           p.district_name, p.ward_code, p.ward_name, p.street
    from public.profiles p
    where not exists (select 1 from public.addresses a where a.user_id = p.id);
  end if;
end;
$$;

-- profiles giờ chỉ còn họ tên + SĐT.
create or replace function public.check_profile()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.full_name := regexp_replace(btrim(new.full_name), '\s+', ' ', 'g');
  new.phone := regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g');
  if char_length(new.full_name) not between 4 and 50
     or new.full_name ~ '[!-@[-`{-~]' or new.full_name !~ ' ' then
    raise exception 'Họ và tên chưa đúng (chỉ gồm chữ, có cả họ và tên).';
  end if;
  if new.phone !~ '^0[0-9]{9,10}$' then
    raise exception 'Số điện thoại phải có 10 hoặc 11 số, bắt đầu bằng 0.';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

alter table public.profiles
  drop column if exists address_type,
  drop column if exists province_code,
  drop column if exists province_name,
  drop column if exists district_code,
  drop column if exists district_name,
  drop column if exists ward_code,
  drop column if exists ward_name,
  drop column if exists street;
grant update (full_name, phone) on public.profiles to authenticated;

-- Đăng ký: tạo hồ sơ (họ tên, SĐT) + địa chỉ mặc định từ thông tin gửi kèm.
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
  insert into public.profiles (id, full_name, phone) values (new.id, m ->> 'full_name', m ->> 'phone');
  insert into public.addresses (
    user_id, address_type, province_code, province_name, district_code, district_name, ward_code, ward_name, street
  ) values (
    new.id, m ->> 'address_type',
    (m ->> 'province_code')::integer, m ->> 'province_name',
    nullif(m ->> 'district_code', '')::integer, nullif(m ->> 'district_name', ''),
    (m ->> 'ward_code')::integer, m ->> 'ward_name', m ->> 'street'
  );
  return new;
end;
$$;

revoke all on function public.check_address() from public, anon, authenticated;
revoke all on function public.after_address_delete() from public, anon, authenticated;
revoke all on function public.set_default_address(uuid) from public, anon;
grant execute on function public.set_default_address(uuid) to authenticated;
