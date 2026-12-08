-- ============================================================================
-- TIỆM HỦY ĐƠN (bắt buộc ghi lý do) — chạy SAU qr-payment.sql, trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
--   * Trang quản trị: nút "Hủy đơn" → nhập lý do → đơn sang "Đã hủy", lý do lưu ở shop_cancel_reason.
--   * Khách thấy lý do trong đơn của mình / khi tra cứu, và trong email "Đơn đã được hủy".
-- ============================================================================

alter table public.orders add column if not exists shop_cancel_reason text not null default '';

create or replace function public.admin_cancel_order(p_token text, p_id bigint, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_status text;
begin
  perform public.require_github_admin(p_token);
  if char_length(v_reason) < 3 then
    raise exception 'Hãy ghi lý do hủy đơn.';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'Lý do tối đa 300 ký tự.';
  end if;
  select status into v_status from public.orders where id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy đơn.';
  end if;
  if v_status = 'da_huy' then
    raise exception 'Đơn này đã hủy rồi.';
  end if;
  update public.orders set status = 'da_huy', shop_cancel_reason = v_reason where id = p_id;
end;
$$;
revoke all on function public.admin_cancel_order(text, bigint, text) from public;
grant execute on function public.admin_cancel_order(text, bigint, text) to anon, authenticated;

-- Tra cứu đơn (mã đơn + SĐT): thêm lý do tiệm hủy.
create or replace function public.get_order(p_code text, p_phone text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'items', o.items,
    'total', o.total, 'shop_note', o.shop_note, 'payment_method', o.payment_method,
    'cancel_reason', o.cancel_reason, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'carrier', o.carrier, 'tracking_code', o.tracking_code, 'shop_cancel_reason', o.shop_cancel_reason
  )
  from public.orders o
  where o.code = upper(btrim(coalesce(p_code, '')))
    and o.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
$$;
revoke all on function public.get_order(text, text) from public;
grant execute on function public.get_order(text, text) to anon, authenticated;
