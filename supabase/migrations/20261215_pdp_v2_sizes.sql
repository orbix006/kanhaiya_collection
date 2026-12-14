-- STEP 0 DRAFT MIGRATION FOR REVIEW (DO NOT AUTO-EXECUTE)
-- Additive-only schema extensions for PDP V2 sizing, trust/specification attributes,
-- and carrying selected size cleanly through cart_items -> order_items -> invoice_items
-- without altering existing tables, dropping columns, or modifying Razorpay payment logic.

-- 1. Product Variants (per-size options, pricing, compare-at price, stock, SKU)
create table if not exists public.product_variants (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.products(id) on delete cascade,
  size_label       text not null,
  price            numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) null check (compare_at_price is null or compare_at_price >= 0),
  stock            integer not null default 0 check (stock >= 0),
  sku              text null,
  sort_order       integer not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (product_id, size_label)
);

create index if not exists idx_product_variants_product_sort
  on public.product_variants(product_id, is_active, sort_order asc);

alter table public.product_variants enable row level security;

drop policy if exists "product_variants_public_read" on public.product_variants;
create policy "product_variants_public_read"
  on public.product_variants
  for select
  using (is_active = true or public.is_admin());

drop policy if exists "product_variants_admin_write" on public.product_variants;
create policy "product_variants_admin_write"
  on public.product_variants
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Optional additive size / specification / content columns on public.products
alter table public.products
  add column if not exists size_label text null,
  add column if not exists deity text null,
  add column if not exists material text null,
  add column if not exists colour text null,
  add column if not exists order_benefits text null;

-- 3. Optional additive policy/trust configuration columns on public.store_settings
alter table public.store_settings
  add column if not exists pdp_trust_strip jsonb null,
  add column if not exists pdp_returns_summary text null;

-- 4. Additive nullable size & variant columns on cart_items, order_items, and invoice_items
-- Note: cart_items retains its existing (user_id, product_id) primary key so no existing constraint is altered.
alter table public.cart_items
  add column if not exists variant_id uuid null references public.product_variants(id) on delete set null,
  add column if not exists size_label text null;

alter table public.order_items
  add column if not exists variant_id uuid null references public.product_variants(id) on delete set null,
  add column if not exists size_label text null;

alter table public.invoice_items
  add column if not exists size_label text null;

-- 5. Update place_order() and issue_invoice() safely to carry optional size_label / variant_id
-- while keeping all Razorpay, discount, shipping, and tax formulas identical.
create or replace function public.place_order(
  p_items jsonb, p_shipping jsonb, p_payment_method text default 'cod',
  p_coupon_code text default null, p_notes text default null, p_idempotency_key text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_profile public.profiles; v_settings public.store_settings; v_order public.orders;
  r record; v_prod public.products; v_var public.product_variants;
  v_item_price numeric; v_item_sku text; v_item_stock int; v_size_label text; v_variant_id uuid;
  v_pct numeric; v_unit numeric;
  v_subtotal numeric := 0; v_discount numeric := 0; v_cdisc numeric := 0; v_ship numeric := 0; v_tax numeric := 0;
  v_net numeric; v_base numeric; v_total numeric; v_open int;
  v_coupon public.coupons; v_first text; v_count int := 0; v_name text; v_lines jsonb := '[]'::jsonb;
  k text; v_ship_addr jsonb; v_pids uuid[] := '{}';
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  if p_idempotency_key is not null then
    if length(p_idempotency_key) > 100 then raise exception 'Idempotency key too long'; end if;
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_idempotency_key, 0));
    select * into v_order from public.orders where user_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_order; end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty'; end if;
  if p_shipping is null or jsonb_typeof(p_shipping) <> 'object' then raise exception 'Shipping address required'; end if;
  foreach k in array array['full_name', 'phone', 'line1', 'city', 'state', 'postal_code'] loop
    if coalesce(trim(p_shipping->>k), '') = '' then raise exception 'Shipping address field missing: %', k; end if;
  end loop;
  if p_payment_method not in ('cod', 'online') then raise exception 'Unsupported payment method'; end if;

  select * into v_profile from public.profiles where id = v_uid and is_active;
  if not found then raise exception 'Account inactive'; end if;
  select * into v_settings from public.store_settings limit 1;

  if not public.rate_limit_hit('order:' || v_uid::text, 10, 3600) then
    raise exception 'Too many orders, please try again later';
  end if;
  select count(*) into v_open from public.orders where user_id = v_uid and status = 'pending';
  if v_open >= v_settings.max_open_orders then
    raise exception 'You have too many open orders. Complete or cancel one first.';
  end if;

  v_ship_addr := jsonb_build_object(
    'full_name', trim(p_shipping->>'full_name'), 'phone', trim(p_shipping->>'phone'),
    'line1', trim(p_shipping->>'line1'), 'line2', nullif(trim(p_shipping->>'line2'), ''),
    'city', trim(p_shipping->>'city'), 'state', trim(p_shipping->>'state'),
    'postal_code', trim(p_shipping->>'postal_code'), 'country', coalesce(nullif(trim(p_shipping->>'country'), ''), 'IN'));

  for r in
    select
      (value->>'product_id')::uuid as pid,
      nullif(trim(value->>'variant_id'), '')::uuid as vid,
      nullif(trim(value->>'size_label'), '') as slabel,
      sum((value->>'quantity')::int)::int as qty
    from jsonb_array_elements(p_items)
    group by 1, 2, 3
    order by 1, 2 nulls first
  loop
    if r.qty is null or r.qty <= 0 or r.qty > 100 then raise exception 'Invalid quantity'; end if;
    select * into v_prod from public.products where id = r.pid and is_active for update;
    if not found or not public.category_visible(v_prod.category_id)
       or (v_prod.subcategory_id is not null and not public.category_visible(v_prod.subcategory_id)) then
      raise exception 'A product in your cart is no longer available';
    end if;

    v_variant_id := null;
    v_size_label := coalesce(r.slabel, v_prod.size_label);
    v_item_price := v_prod.price;
    v_item_sku := v_prod.sku;
    v_item_stock := v_prod.stock;

    if r.vid is not null then
      select * into v_var
        from public.product_variants
       where id = r.vid and product_id = v_prod.id and is_active
       for update;
      if not found then raise exception 'Selected size variant is no longer available for %', v_prod.name; end if;
      v_variant_id := v_var.id;
      v_size_label := v_var.size_label;
      v_item_price := v_var.price;
      v_item_sku := coalesce(nullif(trim(v_var.sku), ''), v_prod.sku);
      v_item_stock := v_var.stock;
    end if;

    if v_item_stock < r.qty then raise exception 'Insufficient stock for %', v_prod.name; end if;

    v_pct  := public.active_discount_percent(v_prod.id);
    v_unit := round(v_item_price * (1 - v_pct / 100), 2);
    v_subtotal := v_subtotal + v_item_price * r.qty;
    v_discount := v_discount + (v_item_price - v_unit) * r.qty;
    v_count := v_count + 1;
    v_pids := v_pids || v_prod.id;
    if v_first is null then v_first := v_prod.name; end if;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id,
      'variant_id', v_variant_id,
      'size_label', v_size_label,
      'name', v_prod.name,
      'sku', v_item_sku,
      'hsn', v_prod.hsn_code,
      'qty', r.qty,
      'unit', v_unit,
      'list', v_item_price,
      'image', (select url from public.product_images where product_id = v_prod.id
                 order by is_primary desc, sort_order limit 1)
    );
  end loop;

  if coalesce(trim(p_coupon_code), '') <> '' then
    if not v_settings.coupons_stack_with_campaigns and v_discount > 0 then
      raise exception 'Coupons cannot be combined with sale prices';
    end if;
    select * into v_coupon from public.coupons where upper(code) = upper(trim(p_coupon_code)) for update;
    if not found then raise exception 'Invalid or expired coupon'; end if;
    begin
      v_cdisc := public._coupon_discount(v_coupon, v_uid, v_subtotal - v_discount);
    exception when others then
      raise exception 'Invalid or expired coupon';
    end;
  end if;

  v_net  := v_subtotal - v_discount - v_cdisc;
  v_ship := case when v_settings.free_shipping_threshold is not null and v_net >= v_settings.free_shipping_threshold
                 then 0 else v_settings.shipping_flat_fee end;
  v_base := v_net + v_ship;
  if v_settings.prices_include_tax then
    v_tax := round(v_base * v_settings.tax_rate_percent / (100 + v_settings.tax_rate_percent), 2);
    v_total := v_base;
  else
    v_tax := round(v_base * v_settings.tax_rate_percent / 100, 2);
    v_total := v_base + v_tax;
  end if;
  if v_total <= 0 then raise exception 'Order total must be greater than zero'; end if;
  v_name := v_first || case when v_count > 1 then ' +' || (v_count - 1) || ' more' else '' end;

  insert into public.orders(order_name, user_id, idempotency_key, customer_name, customer_email, customer_phone,
      shipping_address, subtotal, discount_total, coupon_discount, shipping_fee, tax_total, tax_rate_percent,
      prices_include_tax, total, coupon_id, coupon_code, payment_method, notes)
  values (v_name, v_uid, p_idempotency_key, v_ship_addr->>'full_name', v_profile.email, v_ship_addr->>'phone',
      v_ship_addr, v_subtotal, v_discount + v_cdisc, v_cdisc, v_ship, v_tax, v_settings.tax_rate_percent,
      v_settings.prices_include_tax, v_total, v_coupon.id, v_coupon.code, p_payment_method, left(p_notes, 1000))
  returning * into v_order;

  perform set_config('app.stock_reason', 'order_placed', true);
  for r in select value as x from jsonb_array_elements(v_lines) loop
    insert into public.order_items(order_id, product_id, variant_id, size_label, product_name, sku, hsn_code, image_url,
        unit_price, list_price, quantity, line_total)
    values (v_order.id, (r.x->>'product_id')::uuid, nullif(r.x->>'variant_id', '')::uuid, nullif(r.x->>'size_label', ''),
        r.x->>'name', r.x->>'sku', r.x->>'hsn', r.x->>'image',
        (r.x->>'unit')::numeric, (r.x->>'list')::numeric, (r.x->>'qty')::int,
        (r.x->>'unit')::numeric * (r.x->>'qty')::int);

    if nullif(r.x->>'variant_id', '') is not null then
      update public.product_variants
         set stock = stock - (r.x->>'qty')::int,
             updated_at = now()
       where id = (r.x->>'variant_id')::uuid;
    else
      update public.products set stock = stock - (r.x->>'qty')::int where id = (r.x->>'product_id')::uuid;
    end if;
  end loop;
  perform set_config('app.stock_reason', '', true);

  if v_coupon.id is not null then
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
    insert into public.coupon_redemptions(coupon_id, user_id, order_id, amount)
    values (v_coupon.id, v_uid, v_order.id, v_cdisc);
  end if;

  insert into public.payments(order_id, provider, kind, amount, currency, status)
  values (v_order.id, case when p_payment_method = 'cod' then 'cod' else 'razorpay' end, 'charge',
          v_order.total, v_settings.currency, 'pending');
  insert into public.order_status_history(order_id, status, is_read, note, changed_by)
  values (v_order.id, 'pending', false, 'Order placed', v_uid);

  delete from public.cart_items where user_id = v_uid and product_id = any (v_pids);

  if p_payment_method = 'cod' and v_settings.cod_invoice_on = 'placed' then
    perform public.issue_invoice(v_order.id);
  end if;

  select * into v_order from public.orders where id = v_order.id;
  return v_order;
end $$;

create or replace function public.issue_invoice(p_order_id uuid)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare
  o public.orders; s public.store_settings; inv public.invoices; v_pay record;
  v_today date; v_fy text; v_n int; v_no text; v_paid numeric; v_state text; v_break jsonb;
begin
  select * into inv from public.invoices where order_id = p_order_id;
  if found then return inv; end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select * into inv from public.invoices where order_id = p_order_id;
  if found then return inv; end if;
  if o.status = 'cancelled' then raise exception 'Cannot invoice a cancelled order'; end if;

  select * into s from public.store_settings limit 1;
  v_today := public.store_today();
  v_fy := public.fy_label(v_today);
  insert into public.invoice_counters(fy, last_no) values (v_fy, 1)
  on conflict (fy) do update set last_no = public.invoice_counters.last_no + 1
  returning last_no into v_n;
  v_no := s.invoice_prefix || '/' || v_fy || '/' || lpad(v_n::text, 6, '0');

  select coalesce(sum(amount) filter (where kind = 'charge' and status = 'succeeded'), 0)
    into v_paid from public.payments where order_id = o.id;
  select provider, provider_order_id, provider_payment_id, method, captured_at into v_pay
    from public.payments
   where order_id = o.id and kind = 'charge' and status = 'succeeded' order by created_at limit 1;

  v_state := o.shipping_address->>'state';
  v_break := case
    when o.tax_total = 0 then jsonb_build_object('type', 'none')
    when coalesce(trim(s.seller_state), '') = '' then
      jsonb_build_object('type', 'single', 'rate', o.tax_rate_percent, 'tax', o.tax_total)
    when lower(trim(s.seller_state)) = lower(trim(v_state)) then
      jsonb_build_object('type', 'cgst_sgst', 'rate_each', o.tax_rate_percent / 2,
                         'cgst', round(o.tax_total / 2, 2), 'sgst', o.tax_total - round(o.tax_total / 2, 2))
    else jsonb_build_object('type', 'igst', 'rate', o.tax_rate_percent, 'igst', o.tax_total) end;

  insert into public.invoices(order_id, invoice_number, seller, buyer, place_of_supply, currency,
      subtotal, discount_total, shipping_fee, taxable_value, tax_total, tax_rate_percent, prices_include_tax,
      tax_breakdown, total, payment_method, payment_status, amount_paid, paid_at,
      payment_provider, provider_order_id, provider_payment_id, payment_instrument)
  values (
      o.id, v_no,
      jsonb_build_object('legal_name', coalesce(s.seller_legal_name, s.store_name), 'gstin', s.seller_gstin,
                         'address', s.seller_address, 'state', s.seller_state, 'email', s.seller_email, 'phone', s.seller_phone),
      jsonb_build_object('name', o.customer_name, 'email', o.customer_email, 'phone', o.customer_phone,
                         'address', o.shipping_address),
      v_state, o.currency, o.subtotal, o.discount_total, o.shipping_fee, o.subtotal - o.discount_total + o.shipping_fee - o.tax_total,
      o.tax_total, o.tax_rate_percent, o.prices_include_tax, v_break, o.total,
      o.payment_method, o.payment_status, v_paid, v_pay.captured_at,
      v_pay.provider, v_pay.provider_order_id, v_pay.provider_payment_id, v_pay.method)
  returning * into inv;

  insert into public.invoice_items(invoice_id, line_no, product_name, size_label, sku, hsn_code, quantity, list_price, unit_price, line_total)
  select inv.id, row_number() over (order by oi.product_name, oi.id), oi.product_name, oi.size_label, oi.sku, oi.hsn_code,
         oi.quantity, oi.list_price, oi.unit_price, oi.line_total
    from public.order_items oi where oi.order_id = o.id;

  update public.orders set confirmed_at = coalesce(confirmed_at, now()) where id = o.id;
  insert into public.order_status_history(order_id, status, is_read, note)
  values (o.id, o.status, o.is_read, 'Invoice ' || v_no || ' issued');
  insert into public.notification_outbox(kind, order_id, invoice_id, recipient)
  values ('invoice_email', o.id, inv.id, o.customer_email) on conflict do nothing;
  return inv;
end $$;
