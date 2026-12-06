-- ============================================================================
-- THANH TOÁN + TRẠNG THÁI ĐƠN — chạy SAU accounts.sql (và addresses.sql), trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
-- Trạng thái đơn (tiệm đổi bằng tay, không nối với đơn vị giao hàng nên dừng ở "Đã gửi đơn"):
--   cho_xac_nhan   Chờ xác nhận   đơn COD mới đặt, chờ tiệm xác nhận
--   da_xac_nhan    Đã xác nhận    tiệm đã xác nhận (đơn QR được xác nhận ngay khi đặt)
--   da_gui         Đã gửi đơn     tiệm đã gửi hàng cho đơn vị vận chuyển
--   cho_duyet_huy  Chờ duyệt hủy  khách xin hủy đơn, chờ tiệm đồng ý / từ chối
--   da_huy         Đã hủy
-- Đơn cũ: moi → cho_xac_nhan; dang_giao, hoan_thanh → da_gui.
-- ============================================================================

-- ---------- Cột mới ----------
alter table public.orders add column if not exists payment_method text not null default 'cod';
alter table public.orders add column if not exists cancel_reason text not null default '';  -- lý do khách xin hủy
alter table public.orders add column if not exists cancel_from text;                         -- trạng thái trước khi xin hủy

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('cod', 'qr'));

-- ---------- Đổi bộ trạng thái ----------
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.orders'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%status%' and conname <> 'orders_payment_method_check' loop
    execute format('alter table public.orders drop constraint %I', c.conname);
  end loop;
end;
$$;
update public.orders set status = 'cho_xac_nhan' where status = 'moi';
update public.orders set status = 'da_gui' where status in ('dang_giao', 'hoan_thanh');
alter table public.orders alter column status set default 'cho_xac_nhan';
alter table public.orders add constraint orders_status_check
  check (status in ('cho_xac_nhan', 'da_xac_nhan', 'da_gui', 'cho_duyet_huy', 'da_huy'));
alter table public.orders drop constraint if exists orders_cancel_from_check;
alter table public.orders add constraint orders_cancel_from_check
  check (cancel_from is null or cancel_from in ('cho_xac_nhan', 'da_xac_nhan'));
-- Tiệm (admin) đổi được trạng thái, lời nhắn; đồng ý / từ chối hủy cũng chỉ là đổi trạng thái.
grant update (status, shop_note) on public.orders to authenticated;

-- ---------- Đặt hàng ----------
drop function if exists public.place_order(text, text, text, text, jsonb, integer);
create or replace function public.place_order(
  p_name text, p_phone text, p_address text, p_note text, p_items jsonb, p_total integer,
  p_payment text default 'cod'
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
  insert into public.orders (code, customer_name, phone, address, note, items, total, user_id, payment_method, status)
  values (v_code, v_name, v_phone, v_address, v_note, p_items, coalesce(p_total, 0), auth.uid(), v_payment,
          case when v_payment = 'qr' then 'da_xac_nhan' else 'cho_xac_nhan' end);
  return v_code;
end;
$$;

-- ---------- Tra cứu đơn: phải đúng cả mã đơn và SĐT ----------
create or replace function public.get_order(p_code text, p_phone text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'items', o.items,
    'total', o.total, 'shop_note', o.shop_note, 'payment_method', o.payment_method,
    'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at
  )
  from public.orders o
  where o.code = upper(btrim(coalesce(p_code, '')))
    and o.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
$$;

-- ---------- Khách xin hủy đơn (cần đúng mã đơn + SĐT; chỉ khi tiệm chưa gửi hàng) ----------
create or replace function public.request_cancel(p_code text, p_phone text, p_reason text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_order  public.orders;
begin
  select * into v_order from public.orders
  where code = upper(btrim(coalesce(p_code, '')))
    and phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
  for update;
  if not found then
    raise exception 'Không tìm thấy đơn. Kiểm tra lại mã đơn và số điện thoại nhé.';
  end if;
  if v_order.status not in ('cho_xac_nhan', 'da_xac_nhan') then
    raise exception 'Đơn này không thể xin hủy nữa (đã gửi hàng, đang chờ duyệt hủy hoặc đã hủy).';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'Lý do tối đa 300 ký tự.';
  end if;
  update public.orders
  set cancel_from = status, status = 'cho_duyet_huy', cancel_reason = v_reason
  where id = v_order.id;
  return 'cho_duyet_huy';
end;
$$;

revoke all on function public.place_order(text, text, text, text, jsonb, integer, text) from public;
grant execute on function public.place_order(text, text, text, text, jsonb, integer, text) to anon, authenticated;
revoke all on function public.get_order(text, text) from public;
grant execute on function public.get_order(text, text) to anon, authenticated;
revoke all on function public.request_cancel(text, text, text) from public;
grant execute on function public.request_cancel(text, text, text) to anon, authenticated;
