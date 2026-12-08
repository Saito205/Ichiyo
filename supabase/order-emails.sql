-- EMAIL THÔNG BÁO ĐƠN HÀNG — chạy SAU otp-auth.sql, và SAU KHI đã deploy Edge Function "order-email"
-- (supabase/functions/order-email/index.ts, tắt "Verify JWT"). Gửi thư qua Gmail SMTP của tiệm:
--   * Có đơn mới / khách xin hủy đơn  -> email cho tiệm (địa chỉ trong bảng notify_settings bên dưới).
--   * Đơn đã gửi (kèm đơn vị vận chuyển + mã vận đơn) / đơn bị hủy -> email cho khách (email tài khoản đặt đơn).
-- Trigger chỉ báo "đơn số X vừa có sự kiện Y"; function tự đọc đơn, kiểm tra và gửi (mỗi thông báo 1 lần).
-- Lỗi gửi thư không bao giờ làm hỏng việc đặt / sửa đơn.

create extension if not exists pg_net with schema extensions;

-- Email nhận thông báo của tiệm (chỉ máy chủ đọc được, không nằm trong code web).
create table if not exists public.notify_settings (
  id         integer primary key default 1 check (id = 1),
  shop_email text not null
);
alter table public.notify_settings enable row level security;
revoke all on public.notify_settings from anon, authenticated;
-- Đổi EMAIL_CUA_TIEM thành email nhận thông báo rồi chạy (chạy lại để đổi email):
insert into public.notify_settings (id, shop_email) values (1, 'EMAIL_CUA_TIEM')
on conflict (id) do update set shop_email = excluded.shop_email;

-- Nhật ký thư đã gửi: mỗi (đơn, sự kiện, mã vận đơn) chỉ gửi 1 lần.
create table if not exists public.order_email_log (
  order_id bigint not null references public.orders (id) on delete cascade,
  event    text not null,
  ref      text not null default '',
  sent_at  timestamptz not null default now(),
  primary key (order_id, event, ref)
);
alter table public.order_email_log enable row level security;
revoke all on public.order_email_log from anon, authenticated;

-- Edge Function dùng vai trò service_role: chỉ cần đọc đơn + cài đặt và ghi nhật ký thư.
grant select on public.orders to service_role;
grant select on public.notify_settings to service_role;
grant select, insert, delete on public.order_email_log to service_role;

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

drop trigger if exists orders_notify_email on public.orders;
create trigger orders_notify_email after insert or update on public.orders
  for each row execute function public.notify_order_email();
