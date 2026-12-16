-- ============================================================================
-- Migration: ensure_poshak_sizes.sql
-- Description:
--   Idempotent migration ensuring public.product_variants exists for
--   Thakur Ji Poshak sizes (0 No. to 6 No.) with per-size pricing & stock,
--   proper ON DELETE CASCADE foreign key, and public/admin RLS policies.
-- ============================================================================

create table if not exists public.product_variants (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products(id) on delete cascade,
  variant_name      text not null,
  size_label        text,
  sku               text,
  attributes        jsonb not null default '{}'::jsonb,
  price             numeric(12,2) check (price is null or price >= 0),
  compare_at_price  numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  stock_quantity    integer not null default 0 check (stock_quantity >= 0),
  sort_order        integer not null default 0,
  image_url         text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Ensure columns exist if table was previously created with a minimal schema
alter table public.product_variants
  add column if not exists size_label text,
  add column if not exists sku text,
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists compare_at_price numeric(12,2),
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists sort_order integer not null default 0,
  add column if not exists image_url text,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_product_variants_product_id
  on public.product_variants(product_id);

create index if not exists idx_product_variants_active_sort
  on public.product_variants(product_id, is_active, sort_order);

-- Row Level Security
alter table public.product_variants enable row level security;

do $$
begin
  -- Public read access for active variants
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_public_select'
  ) then
    create policy "product_variants_public_select"
      on public.product_variants
      for select
      using (is_active = true);
  end if;

  -- Authenticated admin INSERT/UPDATE/DELETE/SELECT
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_admin_insert'
  ) then
    create policy "product_variants_admin_insert"
      on public.product_variants
      for insert
      to authenticated
      with check (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_admin_update'
  ) then
    create policy "product_variants_admin_update"
      on public.product_variants
      for update
      to authenticated
      using (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      )
      with check (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_admin_delete'
  ) then
    create policy "product_variants_admin_delete"
      on public.product_variants
      for delete
      to authenticated
      using (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;
end $$;

-- Reload PostgREST schema cache so embedded product_variants queries resolve immediately
notify pgrst, 'reload schema';
