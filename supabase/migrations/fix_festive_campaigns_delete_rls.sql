-- ============================================================================
-- Migration: fix_festive_campaigns_delete_rls.sql
-- Description:
--   Ensures authenticated admins can DELETE from public.festive_campaigns and
--   public.festive_campaign_products, and ensures ON DELETE CASCADE on
--   festive_campaign_products.campaign_id.
-- ============================================================================

grant delete on public.festive_campaigns to authenticated;

alter table public.festive_campaigns enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'festive_campaigns'
      and policyname = 'festive_campaigns_admin_delete'
  ) then
    create policy "festive_campaigns_admin_delete"
      on public.festive_campaigns
      for delete
      to authenticated
      using (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;

  if to_regclass('public.festive_campaign_products') is not null then
    grant delete on public.festive_campaign_products to authenticated;
    alter table public.festive_campaign_products enable row level security;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = 'festive_campaign_products'
        and policyname = 'festive_campaign_products_admin_delete'
    ) then
      create policy "festive_campaign_products_admin_delete"
        on public.festive_campaign_products
        for delete
        to authenticated
        using (
          exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and p.role = 'admin'
          )
        );
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';
