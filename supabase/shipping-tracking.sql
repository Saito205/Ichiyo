-- ============================================================================
-- MÃ VẬN ĐƠN — chạy SAU admin-customers.sql (và các file trước), trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
--   * Mỗi đơn có đơn vị vận chuyển (mặc định 'spx' = Shopee Express) + mã vận đơn.
--   * Chuyển đơn sang "Đã gửi đơn" BẮT BUỘC phải có mã vận đơn (database chặn, kể cả khi chọn ở ô trạng thái).
--     Không kiểm tra mã đúng / sai, chỉ cần không để trống.
--   * Khách thấy đơn vị vận chuyển + mã vận đơn khi tra cứu đơn / xem đơn của mình.
-- ============================================================================

alter table public.orders
  add column if not exists carrier       text not null default 'spx',
  add column if not exists tracking_code text;

-- Chặn chuyển sang "Đã gửi đơn" khi chưa có mã vận đơn (chỉ kiểm tra lúc đổi trạng thái sang da_gui,
-- nên các đơn cũ đã ở "Đã gửi đơn" từ trước không bị ảnh hưởng).
create or replace function public.check_order_tracking()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.tracking_code := nullif(btrim(coalesce(new.tracking_code, '')), '');
  if new.tracking_code is not null and char_length(new.tracking_code) > 60 then
    raise exception 'Mã vận đơn tối đa 60 ký tự.';
  end if;
  if new.status = 'da_gui' and new.status is distinct from old.status and new.tracking_code is null then
    raise exception 'Nhập mã vận đơn trước khi chuyển đơn sang "Đã gửi đơn".';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_check_tracking on public.orders;
create trigger orders_check_tracking before update on public.orders
  for each row execute function public.check_order_tracking();
revoke all on function public.check_order_tracking() from public, anon, authenticated;

-- Quản trị gửi đơn: lưu mã vận đơn và chuyển sang "Đã gửi đơn" trong 1 lần.
-- Gọi lại khi đơn đã gửi thì chỉ sửa mã vận đơn.
create or replace function public.admin_ship_order(p_token text, p_id bigint, p_tracking text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tracking text := btrim(coalesce(p_tracking, ''));
  v_status   text;
begin
  perform public.require_github_admin(p_token);
  if v_tracking = '' then
    raise exception 'Hãy nhập mã vận đơn.';
  end if;
  select status into v_status from public.orders where id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy đơn.';
  end if;
  if v_status not in ('da_xac_nhan', 'da_gui') then
    raise exception 'Chỉ gửi được đơn đã xác nhận.';
  end if;
  update public.orders
  set tracking_code = v_tracking, carrier = 'spx', status = 'da_gui'
  where id = p_id;
end;
$$;
revoke all on function public.admin_ship_order(text, bigint, text) from public;
grant execute on function public.admin_ship_order(text, bigint, text) to anon, authenticated;

-- Tra cứu đơn (mã đơn + SĐT): thêm đơn vị vận chuyển + mã vận đơn.
create or replace function public.get_order(p_code text, p_phone text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'items', o.items,
    'total', o.total, 'shop_note', o.shop_note, 'payment_method', o.payment_method,
    'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'carrier', o.carrier, 'tracking_code', o.tracking_code
  )
  from public.orders o
  where o.code = upper(btrim(coalesce(p_code, '')))
    and o.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
$$;
revoke all on function public.get_order(text, text) from public;
grant execute on function public.get_order(text, text) to anon, authenticated;
