-- Safe order archiving and deletion migration.
-- Preserves invoices_order_id_fkey (ON DELETE RESTRICT) so tax invoices are never cascade-deleted.
-- Adds soft-archiving (archived_at, archived_by) + SECURITY DEFINER admin RPCs for controlled archive/delete.

alter table public.orders
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists orders_active_idx
  on public.orders(created_at desc)
  where archived_at is null;

-- Exclude archived orders from active admin lists while preserving financial records and invoices
create or replace function public.admin_list_orders(
  p_search text default null, p_status public.order_status default null, p_is_read boolean default null,
  p_from date default null, p_to date default null,
  p_sort text default 'newest', p_page int default 1, p_page_size int default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_total bigint; v_rows jsonb;
        v_size int := least(greatest(p_page_size, 1), 100);
        v_off int := greatest(p_page - 1, 0) * least(greatest(p_page_size, 1), 100);
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  select count(*) into v_total from public.orders o
   where o.archived_at is null
     and (p_status is null or o.status = p_status)
     and (p_is_read is null or o.is_read = p_is_read)
     and (p_from is null or o.created_at >= public.day_start(p_from))
     and (p_to   is null or o.created_at <  public.day_start(p_to + 1))
     and (coalesce(p_search, '') = '' or
          (o.order_number || ' ' || o.order_name || ' ' || o.customer_name || ' ' || o.customer_email || ' ' || coalesce(o.customer_phone, ''))
          ilike '%' || public.escape_like(p_search) || '%');
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_rows from (
    select o.id, o.order_number, o.order_name, o.customer_name, o.customer_email, o.customer_phone,
           o.total, o.status, o.payment_method, o.payment_status, o.is_read, o.confirmed_at, o.created_at
      from public.orders o
     where o.archived_at is null
       and (p_status is null or o.status = p_status)
       and (p_is_read is null or o.is_read = p_is_read)
       and (p_from is null or o.created_at >= public.day_start(p_from))
       and (p_to   is null or o.created_at <  public.day_start(p_to + 1))
       and (coalesce(p_search, '') = '' or
            (o.order_number || ' ' || o.order_name || ' ' || o.customer_name || ' ' || o.customer_email || ' ' || coalesce(o.customer_phone, ''))
            ilike '%' || public.escape_like(p_search) || '%')
     order by case when p_sort = 'oldest' then o.created_at end asc, o.created_at desc
     offset v_off limit v_size) t;
  return jsonb_build_object('total', v_total, 'page', p_page, 'page_size', v_size, 'offset', v_off, 'rows', v_rows);
end $$;

create or replace function public.admin_unread_orders(p_page int default 1, p_page_size int default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_size int := least(greatest(p_page_size, 1), 100);
        v_off int := greatest(p_page - 1, 0) * least(greatest(p_page_size, 1), 100);
        v_total bigint; v_rows jsonb;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  select count(*) into v_total from public.orders where is_read = false and archived_at is null;
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_rows from (
    select id, order_number, order_name, customer_name, customer_email, customer_phone, total, status,
           payment_method, payment_status, created_at
      from public.orders where is_read = false and archived_at is null order by created_at desc offset v_off limit v_size) t;
  return jsonb_build_object('total', v_total, 'page', p_page, 'page_size', v_size, 'offset', v_off, 'rows', v_rows);
end $$;

create or replace function public.admin_order_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  return jsonb_build_object(
    'total_orders',     (select count(*) from public.orders where archived_at is null),
    'new_orders',       (select count(*) from public.orders where is_read = false and archived_at is null),
    'delivered_orders', (select count(*) from public.orders where status = 'delivered' and archived_at is null),
    'in_progress',      (select count(*) from public.orders where is_read and status not in ('delivered', 'cancelled') and archived_at is null));
end $$;

-- Soft archive an order while preserving its row, invoice, payment ledger, and audit trail
create or replace function public.admin_archive_order(p_order_id uuid, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  update public.orders
     set archived_at = coalesce(archived_at, now()),
         archived_by = coalesce(archived_by, auth.uid()),
         is_read = true,
         read_at = coalesce(read_at, now()),
         read_by = coalesce(read_by, auth.uid())
   where id = o.id;

  select * into o from public.orders where id = o.id;

  insert into public.order_status_history(order_id, status, is_read, note, changed_by)
  values (o.id, o.status, true, coalesce(p_note, '[archived] Order archived by admin (financial records preserved)'), auth.uid());

  return o;
end $$;

-- Controlled hard delete: strictly blocked if any tax invoice or captured payment exists
create or replace function public.admin_delete_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.orders;
        v_invoice_num text;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  select invoice_number into v_invoice_num
    from public.invoices
   where order_id = o.id
   limit 1;

  if v_invoice_num is not null then
    raise exception 'Cannot permanently delete order % because tax invoice % references it (invoices_order_id_fkey). Archive the order instead to hide it from active listings while preserving financial records.', o.order_number, v_invoice_num;
  end if;

  if exists (
    select 1 from public.payments p
     where p.order_id = o.id and p.status = 'succeeded'
  ) then
    raise exception 'Cannot permanently delete order % because it has captured payment/refund ledger records. Archive the order instead to preserve financial history.', o.order_number;
  end if;

  if exists (select 1 from public.return_requests r where r.order_id = o.id) then
    raise exception 'Cannot permanently delete order % because return requests reference it. Archive the order instead.', o.order_number;
  end if;

  if o.status <> 'cancelled' then
    perform public._reverse_order_effects(o.id);
  end if;

  delete from public.notification_outbox where order_id = o.id;
  delete from public.coupon_redemptions where order_id = o.id;
  delete from public.order_status_history where order_id = o.id;
  delete from public.order_items where order_id = o.id;
  delete from public.payments where order_id = o.id;
  delete from public.orders where id = o.id;

  return jsonb_build_object('deleted', true, 'order_id', o.id, 'order_number', o.order_number);
end $$;

revoke execute on function public.admin_archive_order(uuid, text), public.admin_delete_order(uuid) from public, anon;
grant execute on function public.admin_archive_order(uuid, text), public.admin_delete_order(uuid) to authenticated;
