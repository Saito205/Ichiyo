-- ============================================================================
-- THANH TOÁN QR (VietQR, xác nhận tay) — chạy SAU order-emails.sql (và các file trước), trong Supabase:
-- SQL Editor → New query → dán toàn bộ → Run. (Chạy lại nhiều lần cũng không sao.)
--
--   * Trạng thái mới "cho_thanh_toan" (Chờ thanh toán): đơn chọn QR bắt đầu ở đây thay vì "Đã xác nhận".
--   * Khách mở trang thanh toán (#/pay/<mã đơn>): mã VietQR điền sẵn ngân hàng, số tài khoản, số tiền, mã đơn.
--     Quét xong bấm "Tôi đã chuyển khoản" → ghi paid_claimed_at + email báo tiệm.
--   * Tiệm xem app ngân hàng, bấm "Đã nhận tiền" trong trang quản trị → đơn sang "Đã xác nhận" + email báo khách.
--   * Số tài khoản / tên chủ tài khoản nhập trong trang quản trị (bảng payment_settings), không nằm trong code.
-- ============================================================================

-- ---------- Trạng thái "Chờ thanh toán" ----------
alter table public.orders add column if not exists paid_claimed_at timestamptz;  -- lúc khách bấm "Tôi đã chuyển khoản"

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('cho_thanh_toan', 'cho_xac_nhan', 'da_xac_nhan', 'da_gui', 'cho_duyet_huy', 'da_huy'));
alter table public.orders drop constraint if exists orders_cancel_from_check;
alter table public.orders add constraint orders_cancel_from_check
  check (cancel_from is null or cancel_from in ('cho_thanh_toan', 'cho_xac_nhan', 'da_xac_nhan'));

-- Đơn QR mới đặt: chờ thanh toán (place_order cũ đặt "da_xac_nhan", trigger này đổi lại).
create or replace function public.qr_order_pending()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.payment_method = 'qr' and new.status = 'da_xac_nhan' then
    new.status := 'cho_thanh_toan';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_qr_pending on public.orders;
create trigger orders_qr_pending before insert on public.orders
  for each row execute function public.qr_order_pending();
revoke all on function public.qr_order_pending() from public, anon, authenticated;

-- ---------- Khách xin hủy: thêm được khi đang chờ thanh toán ----------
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
  if v_order.status not in ('cho_thanh_toan', 'cho_xac_nhan', 'da_xac_nhan') then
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
revoke all on function public.request_cancel(text, text, text) from public;
grant execute on function public.request_cancel(text, text, text) to anon, authenticated;

-- ---------- Tài khoản nhận tiền (1 dòng, id = 1) ----------
create table if not exists public.payment_settings (
  id           int primary key default 1 check (id = 1),
  bank_bin     text not null default '970436',  -- mã ngân hàng NAPAS: 970436 = Vietcombank
  account_no   text not null default '',
  account_name text not null default ''
);
insert into public.payment_settings (id) values (1) on conflict (id) do nothing;
alter table public.payment_settings enable row level security;  -- không ai đọc / sửa trực tiếp, chỉ qua các hàm dưới
revoke all on public.payment_settings from public, anon, authenticated;

-- Khách (đã đăng nhập) lấy thông tin chuyển khoản để tạo mã QR.
create or replace function public.payment_account()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('bank_bin', bank_bin, 'account_no', account_no, 'account_name', account_name)
  from public.payment_settings where id = 1;
$$;
revoke all on function public.payment_account() from public;
grant execute on function public.payment_account() to authenticated;

-- Quản trị xem / lưu tài khoản nhận tiền.
create or replace function public.admin_payment_settings(p_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_github_admin(p_token);
  return (select jsonb_build_object('bank_bin', bank_bin, 'account_no', account_no, 'account_name', account_name)
          from public.payment_settings where id = 1);
end;
$$;
create or replace function public.admin_save_payment_settings(p_token text, p_account_no text, p_account_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_no   text := regexp_replace(coalesce(p_account_no, ''), '\s', '', 'g');
  v_name text := upper(regexp_replace(btrim(coalesce(p_account_name, '')), '\s+', ' ', 'g'));
begin
  perform public.require_github_admin(p_token);
  if v_no !~ '^[0-9]{6,19}$' then
    raise exception 'Số tài khoản chỉ gồm 6–19 chữ số.';
  end if;
  if v_name !~ '^[A-Z ]{2,50}$' then
    raise exception 'Tên chủ tài khoản viết HOA, không dấu (giống trên app ngân hàng), tối đa 50 ký tự.';
  end if;
  update public.payment_settings set account_no = v_no, account_name = v_name where id = 1;
end;
$$;
revoke all on function public.admin_payment_settings(text) from public;
revoke all on function public.admin_save_payment_settings(text, text, text) from public;
grant execute on function public.admin_payment_settings(text) to anon, authenticated;
grant execute on function public.admin_save_payment_settings(text, text, text) to anon, authenticated;

-- ---------- Khách bấm "Tôi đã chuyển khoản" ----------
create or replace function public.claim_qr_payment(p_code text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders
  where code = upper(btrim(coalesce(p_code, ''))) and user_id = auth.uid()
  for update;
  if not found then
    raise exception 'Không tìm thấy đơn.';
  end if;
  if v_order.status <> 'cho_thanh_toan' then
    raise exception 'Đơn này không còn chờ thanh toán.';
  end if;
  if v_order.paid_claimed_at is null then
    update public.orders set paid_claimed_at = now() where id = v_order.id
    returning paid_claimed_at into v_order.paid_claimed_at;
  end if;
  return v_order.paid_claimed_at;
end;
$$;
revoke all on function public.claim_qr_payment(text) from public;
grant execute on function public.claim_qr_payment(text) to authenticated;

-- ---------- Email: thêm 2 sự kiện ----------
--   payment_claimed -> tiệm: khách báo đã chuyển khoản, kiểm tra app ngân hàng
--   paid            -> khách: tiệm đã nhận tiền, đơn đã xác nhận
create or replace function public.notify_order_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_event text;
begin
  if tg_op = 'INSERT' then
    v_event := 'placed';
  elsif new.status = 'da_gui' and new.tracking_code is not null
        and (old.status is distinct from 'da_gui' or new.tracking_code is distinct from old.tracking_code) then
    v_event := 'shipped';
  elsif new.status = 'da_huy' and old.status is distinct from 'da_huy' then
    v_event := 'cancelled';
  elsif new.status = 'cho_duyet_huy' and old.status is distinct from 'cho_duyet_huy' then
    v_event := 'cancel_requested';
  elsif new.status = 'da_xac_nhan' and old.status = 'cho_thanh_toan' then
    v_event := 'paid';
  elsif new.status = 'cho_thanh_toan' and new.paid_claimed_at is not null and old.paid_claimed_at is null then
    v_event := 'payment_claimed';
  end if;
  if v_event is not null then
    begin
      perform net.http_post(
        url := 'https://bccpfzhrfrggydmqmmsc.supabase.co/functions/v1/order-email',
        body := jsonb_build_object('order_id', new.id, 'event', v_event),
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 10000
      );
    exception when others then
      null; -- không gửi được thông báo thì thôi, đơn vẫn lưu bình thường
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_order_email() from public, anon, authenticated;
