-- ============================================================================
-- Migration: ensure_variant_pricing_grants.sql
-- Description:
--   Ensures GRANT permissions on public.product_variants allow public SELECT
--   (anon, authenticated) and authenticated admin writes, and reloads PostgREST.
-- ============================================================================

grant select on public.product_variants to anon, authenticated;
grant insert, update, delete on public.product_variants to authenticated;

notify pgrst, 'reload schema';
