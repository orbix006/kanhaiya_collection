-- ============================================================================
-- Migration: fix_shringar_combos_grants.sql
-- Description:
--   Grants Postgres table privileges on public.shringar_combos and
--   public.shringar_combo_items so anon/authenticated roles can read active
--   combos and authenticated admins can manage them under RLS.
-- ============================================================================

grant select on public.shringar_combos to anon, authenticated;
grant insert, update, delete on public.shringar_combos to authenticated;

grant select on public.shringar_combo_items to anon, authenticated;
grant insert, update, delete on public.shringar_combo_items to authenticated;

notify pgrst, 'reload schema';
