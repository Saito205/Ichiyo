-- Kiểm tra giá ở máy chủ: database tự tính lại tiền hàng + phí ship mỗi khi có đơn mới,
-- không tin con số trình duyệt gửi lên (khách sửa giá bằng DevTools cũng không đặt được đơn rẻ hơn).
-- Bảng giá lấy từ file công khai generated/prices.json (tạo lúc build từ content/products, xem
-- scripts/content-assets.js) nên luôn khớp với giá đang hiện trên web.
-- Phí ship nằm trong mục "_shipping" của file đó (trang quản trị → Cài đặt → Phí ship).
-- Chạy SAU khi web đã build xong có file prices.json. Chạy lại nhiều lần không sao.

-- Bản sao bảng giá (tải lại tối đa 2 phút / lần). Không ai đọc trực tiếp được.
create table if not exists public.catalog_cache (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.catalog_cache enable row level security;
revoke all on public.catalog_cache from public, anon, authenticated;

create or replace function public.catalog_prices(p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_cache public.catalog_cache;
  v_res   record;
  v_data  jsonb;
begin
  select * into v_cache from public.catalog_cache where id = 1;
  if v_cache.id is not null and (
       v_cache.fetched_at > now() - interval '2 minutes'
       or (p_force and v_cache.fetched_at > now() - interval '15 seconds')) then
    return v_cache.data;
  end if;
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '5000');
    select status, content into v_res
    from extensions.http_get('https://saito205.github.io/Ichiyo/generated/prices.json?t='
                             || floor(extract(epoch from clock_timestamp()))::bigint);
    if v_res.status = 200 then
      v_data := v_res.content::jsonb;
      if jsonb_typeof(v_data) = 'object' then
        insert into public.catalog_cache (id, data, fetched_at) values (1, v_data, now())
        on conflict (id) do update set data = excluded.data, fetched_at = excluded.fetched_at;
        return v_data;
      end if;
    end if;
  exception when others then
    null; -- mạng lỗi: dùng bản sao cũ bên dưới
  end;
  return v_cache.data;
end;
$$;
revoke all on function public.catalog_prices(boolean) from public, anon, authenticated;

-- Hàm + trigger kiểm tra giá (orders_price_check) nằm trong supabase/shop-settings.sql, chạy ngay sau file này.
