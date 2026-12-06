-- ============================================================================
-- SỔ THÔNG TIN GIAO HÀNG + ĐĂNG NHẬP CHỈ BẰNG EMAIL
-- Chạy SAU addresses.sql (và các file trước), MỘT LẦN, trong Supabase: SQL Editor → New query → Run.
-- (Chạy lại nhiều lần cũng không sao.)
--
--   * Mỗi mục trong sổ địa chỉ giờ có thêm tên người nhận + SĐT người nhận, để khách lưu nhiều
--     thông tin giao hàng khác nhau (giao cho mình, cho người nhà, tới công ty…).
--   * Mục cũ được điền sẵn tên + SĐT trong hồ sơ của khách.
--   * Bỏ hàm resolve_login (đăng nhập bằng SĐT): giờ chỉ đăng nhập bằng email.
-- ============================================================================

alter table public.addresses
  add column if not exists recipient_name  text,
  add column if not exists recipient_phone text;

update public.addresses a
set recipient_name = p.full_name, recipient_phone = p.phone
from public.profiles p
where p.id = a.user_id and (a.recipient_name is null or a.recipient_phone is null);

-- Kiểm tra mỗi khi thêm / sửa. Không gửi tên / SĐT thì lấy theo hồ sơ của khách.
create or replace function public.check_address()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  prof record;
begin
  if coalesce(btrim(new.recipient_name), '') = '' or coalesce(btrim(new.recipient_phone), '') = '' then
    select full_name, phone into prof from public.profiles where id = new.user_id;
    new.recipient_name := coalesce(nullif(btrim(new.recipient_name), ''), prof.full_name);
    new.recipient_phone := coalesce(nullif(btrim(new.recipient_phone), ''), prof.phone);
  end if;
  new.recipient_name := regexp_replace(btrim(coalesce(new.recipient_name, '')), '\s+', ' ', 'g');
  new.recipient_phone := regexp_replace(coalesce(new.recipient_phone, ''), '[^0-9]', '', 'g');
  if char_length(new.recipient_name) not between 4 and 50
     or new.recipient_name ~ '[!-@[-`{-~]' or new.recipient_name !~ ' ' then
    raise exception 'Tên người nhận chưa đúng (chỉ gồm chữ, có cả họ và tên).';
  end if;
  if new.recipient_phone !~ '^0[0-9]{9,10}$' then
    raise exception 'SĐT người nhận phải có 10 hoặc 11 số, bắt đầu bằng 0.';
  end if;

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
      raise exception 'Mỗi tài khoản lưu tối đa 10 thông tin giao hàng.';
    end if;
    new.is_default := not exists (select 1 from public.addresses where user_id = new.user_id);
  else
    new.user_id := old.user_id;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.check_address() from public, anon, authenticated;

grant insert (recipient_name, recipient_phone) on public.addresses to authenticated;
grant update (recipient_name, recipient_phone) on public.addresses to authenticated;

-- Đăng ký: hồ sơ + thông tin giao hàng đầu tiên (tên / SĐT người nhận = của chính khách).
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
    user_id, recipient_name, recipient_phone, address_type, province_code, province_name,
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

-- Chỉ đăng nhập bằng email: bỏ đường đăng nhập bằng SĐT.
drop function if exists public.resolve_login(text, text);
