-- Enforce server & DB-level restriction:
-- Online paid orders (Razorpay/online with captured/paid payment) cannot be cancelled by customers.
-- Direct UPDATE on public.orders remains revoked for authenticated users; admin order status updates
-- run exclusively through public.admin_update_order(...) which enforces public.is_admin().

create or replace function public.cancel_my_order(p_order_id uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_active_user() then
    raise exception 'Account inactive';
  end if;

  select * into o
    from public.orders
   where id = p_order_id
     and user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if o.payment_method = 'online' and (
    o.payment_status in ('paid', 'partially_refunded', 'refunded')
    or exists (
      select 1
        from public.payments p
       where p.order_id = o.id
         and p.kind = 'charge'
         and p.status = 'succeeded'
    )
  ) then
    raise exception 'Online paid orders cannot be cancelled once payment is captured';
  end if;

  if o.status <> 'pending' then
    raise exception 'Only pending orders can be cancelled';
  end if;

  perform public._reverse_order_effects(o.id);

  update public.orders
     set status = 'cancelled',
         cancelled_at = now(),
         is_read = false,
         read_at = null,
         read_by = null
   where id = o.id;

  select * into o from public.orders where id = o.id;

  insert into public.order_status_history(order_id, status, is_read, note, changed_by)
  values (o.id, 'cancelled', false, coalesce(p_reason, 'Cancelled by customer'), auth.uid());

  return o;
end $$;
