-- ============================================================================
-- Migration: add_product_variants_and_chitrapatt.sql
-- Description:
--   1. Creates public.product_variants with FK to public.products(id) for
--      Thakur Ji Poshak sizes (0 No. to 6 No.) and per-size pricing/stock.
--   2. Enables RLS with public SELECT (active variants) + admin full write.
--   3. Adds variant_id & Chitrapatt frame customization columns to products,
--      cart_items, and order_items (idempotent IF NOT EXISTS).
--   4. Ensures the "Chitrapatt" category exists and reloads PostgREST schema.
-- ============================================================================

-- 1. Create product_variants table
create table if not exists public.product_variants (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products(id) on delete cascade,
  variant_name      text not null,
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

alter table public.product_variants
  add column if not exists sort_order integer not null default 0;

grant select on public.product_variants to anon, authenticated;
grant insert, update, delete on public.product_variants to authenticated;

create index if not exists idx_product_variants_product_id
  on public.product_variants(product_id);

create index if not exists idx_product_variants_active
  on public.product_variants(product_id, is_active);

-- 2. Attach updated_at trigger if public.set_updated_at() exists
do $$
begin
  if exists (
    select 1 from pg_proc
    where proname = 'set_updated_at'
      and pronamespace = 'public'::regnamespace
  ) then
    drop trigger if exists trg_product_variants_updated_at on public.product_variants;
    create trigger trg_product_variants_updated_at
      before update on public.product_variants
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 3. Row Level Security on product_variants
alter table public.product_variants enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_public_read'
  ) then
    create policy "product_variants_public_read"
      on public.product_variants
      for select
      using (
        is_active = true
        or (
          exists (
            select 1 from pg_proc
            where proname = 'is_admin'
              and pronamespace = 'public'::regnamespace
          )
          and public.is_admin()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_variants'
      and policyname = 'product_variants_admin_all'
  ) then
    create policy "product_variants_admin_all"
      on public.product_variants
      for all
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
end $$;

-- 4. Products table extensions (3-level categories + Chitrapatt frame metadata)
alter table public.products
  add column if not exists sub_subcategory_id uuid references public.categories(id) on delete set null,
  add column if not exists supports_frame_customization boolean not null default false,
  add column if not exists frame_options jsonb not null default '[]'::jsonb;

-- 5. Cart items & Order items extensions (variants + Chitrapatt customization)
alter table public.cart_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_name text,
  add column if not exists customization jsonb not null default '{}'::jsonb;

-- 6. Ensure "Chitrapatt" category exists
insert into public.categories (name, slug, description, sort_order, is_active)
values (
  'Chitrapatt',
  'chitrapatt',
  'Sacred framed Chitrapatt artworks with customizable frame styles, finishes, and dimensions.',
  3,
  true
)
on conflict (slug) do nothing;

-- 7. Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
