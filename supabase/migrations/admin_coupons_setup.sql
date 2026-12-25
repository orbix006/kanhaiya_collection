-- ============================================================================
-- Migration: admin_coupons_setup.sql
-- Description: Ensure public.coupons has all promo code columns and RLS
--              policies for admin management and public active coupon reads.
-- ============================================================================

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type text not null default 'percent' check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  min_order_amount numeric(12,2) not null default 0,
  max_discount numeric(12,2),
  usage_limit integer,
  used_count integer not null default 0,
  per_user_limit integer not null default 1,
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.coupons
  add column if not exists description text,
  add column if not exists discount_type text not null default 'percent',
  add column if not exists discount_value numeric(12,2) not null default 0,
  add column if not exists min_order_amount numeric(12,2) not null default 0,
  add column if not exists max_discount numeric(12,2),
  add column if not exists usage_limit integer,
  add column if not exists used_count integer not null default 0,
  add column if not exists per_user_limit integer not null default 1,
  add column if not exists starts_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.coupons enable row level security;

grant select on public.coupons to anon, authenticated;
grant insert, update, delete on public.coupons to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'coupons' and policyname = 'coupons_public_select_active'
  ) then
    create policy "coupons_public_select_active"
      on public.coupons
      for select
      to anon, authenticated
      using (is_active = true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'coupons' and policyname = 'coupons_admin_all'
  ) then
    create policy "coupons_admin_all"
      on public.coupons
      for all
      to authenticated
      using ((select public.is_admin()))
      with check ((select public.is_admin()));
  end if;
end $$;

notify pgrst, 'reload schema';
