-- =============================================================================
-- Migration: 006_admin_delete_order.sql
-- Description:
--   Hardened Atomic Administrative Order Deletion Function
--
-- Security Specifications:
--   1. Encapsulated Execution: All order deletions are strictly restricted to
--      a single atomic SECURITY DEFINER RPC function (public.admin_delete_order).
--   2. Principle of Least Privilege: Direct DELETE policies on orders and
--      dependent tables (order_items, invoices, payments, etc.) are NOT created.
--      Direct client deletes remain blocked by Row-Level Security (RLS).
--   3. Search Path Hardening: SET search_path = '' prevents schema-spoofing /
--      search_path injection attacks. All tables, functions, and types are schema-qualified.
--   4. Privilege Restriction: EXECUTE is revoked from PUBLIC and anon, granted
--      strictly to authenticated users.
--   5. Authoritative RBAC: Internal verification via public.is_admin() checks
--      public.profiles (role = 'admin' AND is_active = true) using auth.uid().
--   6. Data Integrity Preservation:
--      - Foreign-key restricted invoices and notifications are safely cleaned.
--      - products table is NEVER deleted (product_id is set null or preserved).
--      - profiles and auth.users tables are NEVER deleted.
--      - inventory records are NEVER altered or deleted.
--      - No existing orders are deleted during the execution of this migration.
-- =============================================================================

begin;

-- 1. Ensure no direct DELETE policies exist on any tables (enforce RPC encapsulation)
do $$
declare
  t pg_catalog.text;
begin
  for t in select pg_catalog.unnest(array[
    'orders',
    'order_items',
    'order_status_history',
    'payments',
    'coupon_redemptions',
    'return_requests',
    'return_request_items',
    'invoices',
    'invoice_items',
    'notification_outbox'
  ]) loop
    execute 'drop policy if exists "admin_delete" on public.' || pg_catalog.quote_ident(t);
  end loop;
end;
$$;

-- 2. Atomic SECURITY DEFINER function for safe administrative order deletion
create or replace function public.admin_delete_order(p_order_id pg_catalog.uuid)
returns pg_catalog.jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_number pg_catalog.text;
  v_invoice_id pg_catalog.uuid;
begin
  -- Enforce administrator privileges strictly against database profiles table
  if not public.is_admin() then
    raise exception 'Admin only: Administrator role required to delete orders.';
  end if;

  -- Verify target order existence
  select o.order_number
    into v_order_number
    from public.orders as o
   where o.id = p_order_id;

  if not found or v_order_number is null then
    raise exception 'Order not found in database.';
  end if;

  -- Invoices and notifications have ON DELETE RESTRICT foreign keys.
  -- Safely remove dependent invoice notifications, items, and invoices for this order.
  for v_invoice_id in (
    select inv.id
      from public.invoices as inv
     where inv.order_id = p_order_id
  ) loop
    delete from public.notification_outbox where invoice_id = v_invoice_id;
    delete from public.invoice_items where invoice_id = v_invoice_id;
    delete from public.invoices where id = v_invoice_id;
  end loop;

  -- Delete any remaining notification outbox items referencing this order directly
  delete from public.notification_outbox where order_id = p_order_id;

  -- Delete the order itself.
  -- Foreign key ON DELETE CASCADE automatically cleans up:
  -- - order_items
  -- - order_status_history
  -- - payments
  -- - coupon_redemptions
  -- - return_requests & return_request_items
  -- CRITICAL INTEGRITY NOTE:
  -- - public.products is NEVER deleted.
  -- - public.profiles and auth.users are NEVER deleted.
  -- - public.inventory_movements is NEVER altered or deleted.
  delete from public.orders where id = p_order_id;

  return pg_catalog.jsonb_build_object(
    'success', true,
    'deleted', true,
    'order_id', p_order_id,
    'order_number', v_order_number
  );
end;
$$;

-- 3. Explicit privilege restrictions
-- Revoke all default execution privileges from public and anon
revoke all on function public.admin_delete_order(pg_catalog.uuid) from public;
revoke all on function public.admin_delete_order(pg_catalog.uuid) from anon;

-- Grant execution strictly to authenticated users (internal public.is_admin() enforces role)
grant execute on function public.admin_delete_order(pg_catalog.uuid) to authenticated;

commit;
