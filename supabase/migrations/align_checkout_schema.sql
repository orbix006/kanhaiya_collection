-- ============================================================================
-- Migration: align_checkout_schema.sql
-- Description: Ensure order stock tracking flags exist on public.orders and
--              reload PostgREST schema cache.
-- ============================================================================

alter table public.orders
  add column if not exists stock_decremented boolean not null default false,
  add column if not exists stock_restored boolean not null default false;

notify pgrst, 'reload schema';
