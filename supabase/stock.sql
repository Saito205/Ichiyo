-- Tồn kho: tự trừ khi khách đặt hàng, tự cộng lại khi đơn bị hủy hoặc bị xóa.
-- Chạy SAU shop-cancel.sql, trong Supabase: SQL Editor → New query → dán toàn bộ → Run.
--
-- Mỗi dòng = 1 sản phẩm (variant_id = '') hoặc 1 phân loại. Không có dòng = tiệm không theo dõi
-- số lượng món đó (bán thoải mái, không trừ). Tiệm nhập số ở trang quản trị (hàm admin_set_stock).

create table if not exists public.product_stock (
  slug       text not null,
  variant_id text not null default '',
  stock      integer not null check (stock >= 0),
  updated_at timestamptz not null default now(),
  primary key (slug, variant_id)
);
alter table public.product_stock enable row level security;
revoke all on public.product_stock from anon, authenticated;
grant select on public.product_stock to anon, authenticated;
drop policy if exists "Ai cũng xem được tồn kho" on public.product_stock;
create policy "Ai cũng xem được tồn kho" on public.product_stock for select using (true);

-- Những gì đã trừ kho cho đơn này: [{slug, variant_id, qty}]. Dùng để cộng lại đúng số khi hủy / xóa.
alter table public.orders add column if not exists stock_items jsonb;

-- Trừ kho theo danh sách món của đơn ([{slug, variantId, title, variant, quantity}]).
-- Thiếu hàng thì báo lỗi -> cả đơn không được tạo. Trả về các dòng đã trừ.
create or replace function public.stock_take(p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_line  record;
  v_left  integer;
  v_taken jsonb := '[]'::jsonb;
begin
  for v_line in
    select i ->> 'slug' as slug,
           coalesce(i ->> 'variantId', '') as variant_id,
           sum(greatest(coalesce((i ->> 'quantity')::integer, 0), 0)) as qty,
           max(concat_ws(' – ', nullif(i ->> 'title', ''), nullif(i ->> 'variant', ''))) as name
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i
    group by 1, 2
  loop
    select stock into v_left
    from public.product_stock
    where slug = v_line.slug and variant_id = v_line.variant_id
    for update;
    continue when not found or v_line.qty = 0;

    if v_left < v_line.qty then
      raise exception 'Không đủ hàng: % (còn %). Giảm số lượng rồi đặt lại.',
        coalesce(v_line.name, v_line.slug), v_left;
    end if;
    update public.product_stock
    set stock = stock - v_line.qty, updated_at = now()
    where slug = v_line.slug and variant_id = v_line.variant_id;
    v_taken := v_taken || jsonb_build_object('slug', v_line.slug, 'variant_id', v_line.variant_id, 'qty', v_line.qty);
  end loop;
  return v_taken;
end;
$$;

-- Cộng lại những gì đã trừ (món tiệm đã thôi theo dõi thì bỏ qua).
create or replace function public.stock_return(p_taken jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.product_stock s
  set stock = s.stock + (t ->> 'qty')::integer, updated_at = now()
  from jsonb_array_elements(coalesce(p_taken, '[]'::jsonb)) t
  where s.slug = t ->> 'slug' and s.variant_id = coalesce(t ->> 'variant_id', '');
end;
$$;

-- Đơn mới: trừ kho.
create or replace function public.orders_stock_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'da_huy' then
    new.stock_items := public.stock_take(new.items);
  end if;
  return new;
end;
$$;

-- Đổi trạng thái: sang "Đã hủy" thì cộng lại; mở lại đơn đã hủy thì trừ lại.
create or replace function public.orders_stock_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'da_huy' and old.status <> 'da_huy' then
    perform public.stock_return(old.stock_items);
    new.stock_items := null;
  elsif old.status = 'da_huy' and new.status <> 'da_huy' then
    new.stock_items := public.stock_take(new.items);
  end if;
  return new;
end;
$$;

-- Xóa đơn chưa hủy: cộng lại.
create or replace function public.orders_stock_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status <> 'da_huy' then
    perform public.stock_return(old.stock_items);
  end if;
  return old;
end;
$$;

drop trigger if exists orders_stock_insert on public.orders;
create trigger orders_stock_insert before insert on public.orders
  for each row execute function public.orders_stock_insert();
drop trigger if exists orders_stock_update on public.orders;
create trigger orders_stock_update before update of status on public.orders
  for each row execute function public.orders_stock_update();
drop trigger if exists orders_stock_delete on public.orders;
create trigger orders_stock_delete before delete on public.orders
  for each row execute function public.orders_stock_delete();

-- Trang quản trị lưu tồn kho của 1 sản phẩm. p_rows: [{variant_id, stock}] — chỉ gửi những dòng vừa đổi;
-- stock = null nghĩa là thôi theo dõi (xóa dòng).
create or replace function public.admin_set_stock(p_token text, p_slug text, p_rows jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row jsonb;
  v_stock integer;
begin
  perform public.require_github_admin(p_token);
  if coalesce(p_slug, '') = '' then
    raise exception 'Thiếu mã sản phẩm.';
  end if;
  for v_row in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    if v_row -> 'stock' is null or jsonb_typeof(v_row -> 'stock') = 'null' then
      delete from public.product_stock
      where slug = p_slug and variant_id = coalesce(v_row ->> 'variant_id', '');
    else
      v_stock := (v_row ->> 'stock')::integer;
      if v_stock < 0 or v_stock > 1000000 then
        raise exception 'Tồn kho phải là số từ 0 trở lên.';
      end if;
      insert into public.product_stock (slug, variant_id, stock)
      values (p_slug, coalesce(v_row ->> 'variant_id', ''), v_stock)
      on conflict (slug, variant_id) do update set stock = excluded.stock, updated_at = now();
    end if;
  end loop;
end;
$$;

revoke all on function public.stock_take(jsonb) from public, anon, authenticated;
revoke all on function public.stock_return(jsonb) from public, anon, authenticated;
revoke all on function public.orders_stock_insert() from public, anon, authenticated;
revoke all on function public.orders_stock_update() from public, anon, authenticated;
revoke all on function public.orders_stock_delete() from public, anon, authenticated;
revoke all on function public.admin_set_stock(text, text, jsonb) from public;
grant execute on function public.admin_set_stock(text, text, jsonb) to anon, authenticated;
