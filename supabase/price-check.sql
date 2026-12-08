-- Kiểm tra giá ở máy chủ: database tự tính lại tiền hàng + phí ship mỗi khi có đơn mới,
-- không tin con số trình duyệt gửi lên (khách sửa giá bằng DevTools cũng không đặt được đơn rẻ hơn).
-- Bảng giá lấy từ file công khai generated/prices.json (tạo lúc build từ content/products, xem
-- scripts/content-assets.js) nên luôn khớp với giá đang hiện trên web.
-- Phí ship giống src/shared/price.js: tới 3 kg 14.000 ₫, mỗi kg vượt (làm tròn lên) +5.000 ₫,
-- món chưa nhập cân nặng tính 1 kg.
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

-- Trước khi lưu đơn: tính lại từng món theo bảng giá, ghi đè giá trong đơn, so tổng tiền.
-- Tên trigger bắt đầu bằng "orders_price" nên chạy trước orders_qr_pending / orders_stock_insert.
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
  v_try     int := 0;
begin
  loop
    v_cat := public.catalog_prices(v_try > 0);
    if v_cat is null then
      raise exception 'Chưa kiểm tra được giá sản phẩm. Bạn thử lại sau ít phút nhé.';
    end if;
    v_items := '[]'::jsonb; v_sub := 0; v_kg := 0; v_missing := null;
    for v_item in select value from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
      v_qty := coalesce((v_item ->> 'quantity')::numeric, 0);
      v_prod := v_cat -> (v_item ->> 'slug');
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
    v_total := v_sub + 14000 + case when v_kg <= 3 then 0 else ceil(v_kg - 3) * 5000 end;
    -- Lệch giá / thiếu món: có thể tiệm vừa đổi giá, tải lại bảng giá mới nhất rồi tính lại 1 lần.
    exit when v_try > 0 or (v_missing is null and v_total = new.total);
    v_try := v_try + 1;
  end loop;

  if v_missing is not null then
    raise exception 'Sản phẩm "%" không còn bán hoặc đã đổi phân loại. Bạn xóa khỏi giỏ rồi đặt lại nhé.', v_missing;
  end if;
  if v_total <> new.total then
    raise exception 'Giá sản phẩm vừa được cập nhật. Bạn tải lại trang để xem giá mới rồi đặt lại nhé.';
  end if;
  new.items := v_items;
  return new;
end;
$$;
revoke all on function public.orders_price_check() from public, anon, authenticated;

drop trigger if exists orders_price_check on public.orders;
create trigger orders_price_check before insert on public.orders
  for each row execute function public.orders_price_check();
