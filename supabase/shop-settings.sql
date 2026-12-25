-- CÀI ĐẶT TIỆM SỬA ĐƯỢC TRONG TRANG QUẢN TRỊ (Cài đặt → Phí ship / Email nhận đơn).
-- Chạy SAU order-emails.sql, admin-github.sql và price-check.sql: SQL Editor → New query → dán toàn bộ → Run.
-- Chạy lại nhiều lần không sao, không làm mất email đang cài (chạy lại thì chạy tiếp vouchers.sql).

-- ---------- 1. Email nhận thông báo đơn hàng ----------
-- Email chỉ nằm trong database (bảng notify_settings), không nằm trong code web; chỉ quản trị viên xem / sửa được.
create or replace function public.admin_get_notify_email(p_token text)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return (select shop_email from public.notify_settings where id = 1);
end;
$$;

create or replace function public.admin_set_notify_email(p_token text, p_email text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public.require_github_admin(p_token);
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:],;<>]+@[^@[:space:],;<>]+[.][^@[:space:],;<>]+$' then
    raise exception 'Email chưa đúng.';
  end if;
  insert into public.notify_settings (id, shop_email) values (1, v_email)
  on conflict (id) do update set shop_email = excluded.shop_email;
  return v_email;
end;
$$;

revoke all on function public.admin_get_notify_email(text) from public;
revoke all on function public.admin_set_notify_email(text, text) from public;
grant execute on function public.admin_get_notify_email(text) to anon, authenticated;
grant execute on function public.admin_set_notify_email(text, text) to anon, authenticated;

-- ---------- 2. Kiểm tra giá + phí ship khi có đơn mới ----------
-- Phí ship đọc từ mục "_shipping" trong generated/prices.json (tạo lúc build từ content/site.json),
-- tính giống shippingFee() trong src/shared/price.js. Món chưa nhập cân nặng tính 1 kg.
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
  v_base_fee  numeric;
  v_base_kg   numeric;
  v_extra_fee numeric;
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
    -- Lệch giá / thiếu món: có thể tiệm vừa đổi giá, tải lại bảng giá mới nhất rồi tính lại 1 lần.
    exit when v_try > 0 or (v_missing is null and v_total = new.total);
    v_try := v_try + 1;
  end loop;

  if v_missing is not null then
    raise exception 'Sản phẩm "%" không còn bán hoặc đã đổi phân loại. Bạn xóa khỏi giỏ rồi đặt lại nhé.', v_missing;
  end if;
  if v_total <> new.total then
    raise exception 'Giá sản phẩm hoặc phí ship vừa được cập nhật. Bạn tải lại trang để xem giá mới rồi đặt lại nhé.';
  end if;
  new.items := v_items;
  return new;
end;
$$;
revoke all on function public.orders_price_check() from public, anon, authenticated;

drop trigger if exists orders_price_check on public.orders;
create trigger orders_price_check before insert on public.orders
  for each row execute function public.orders_price_check();
