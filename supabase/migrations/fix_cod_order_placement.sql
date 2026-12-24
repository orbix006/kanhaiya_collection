-- ============================================================================
-- Migration: fix_cod_order_placement.sql
-- Description:
--   1. Ensures orders & order_items have variant/hardening columns.
--   2. Ensures authenticated customers have INSERT/SELECT grants & RLS policies
--      for their own orders, order_items, and DELETE on cart_items.
--   3. Adds a SECURITY DEFINER helper decrement_variant_stock() so checkout
--      can safely deduct product_variants.stock_quantity without admin RLS.
-- ============================================================================

-- 1. Ensure order_items & orders columns exist
alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_name text;

alter table public.orders
  add column if not exists fulfillment_status text default 'pending',
  add column if not exists shipping_status text default 'not_shipped',
  add column if not exists amount_paise integer,
  add column if not exists currency text default 'INR',
  add column if not exists payment_audit_log jsonb default '[]'::jsonb,
  add column if not exists stock_decremented boolean default false;

-- 2. Grants for authenticated customers
grant select, insert, update on public.orders to authenticated;
grant select, insert on public.order_items to authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;

-- 3. Customer RLS policies (idempotent)
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.cart_items enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'orders' and policyname = 'orders_customer_insert_own'
  ) then
    create policy "orders_customer_insert_own"
      on public.orders
      for insert
      to authenticated
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'orders' and policyname = 'orders_customer_select_own'
  ) then
    create policy "orders_customer_select_own"
      on public.orders
      for select
      to authenticated
      using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'order_items' and policyname = 'order_items_customer_insert_own'
  ) then
    create policy "order_items_customer_insert_own"
      on public.order_items
      for insert
      to authenticated
      with check (
        exists (
          select 1 from public.orders o
          where o.id = order_id and o.user_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'order_items' and policyname = 'order_items_customer_select_own'
  ) then
    create policy "order_items_customer_select_own"
      on public.order_items
      for select
      to authenticated
      using (
        exists (
          select 1 from public.orders o
          where o.id = order_id and o.user_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'cart_items' and policyname = 'cart_items_customer_manage_own'
  ) then
    create policy "cart_items_customer_manage_own"
      on public.cart_items
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-- 4. SECURITY DEFINER stock decrement for product_variants
create or replace function public.decrement_variant_stock(
  p_variant_id uuid,
  p_qty integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if p_variant_id is null or p_qty is null or p_qty <= 0 then
    return false;
  end if;

  update public.product_variants
  set stock_quantity = greatest(0, stock_quantity - p_qty)
  where id = p_variant_id
    and stock_quantity >= p_qty;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

grant execute on function public.decrement_variant_stock(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
