-- Additive migration to support 301 redirects from retired size-wise product slugs
-- to grouped parent product URLs (?size=...) and variant MRP / tags fields.

create table if not exists public.product_slug_redirects (
  old_slug text primary key,
  parent_product_id uuid not null references public.products(id) on delete cascade,
  parent_slug text not null,
  size_label text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_slug_redirects_parent
  on public.product_slug_redirects(parent_product_id);

alter table public.product_slug_redirects enable row level security;

drop policy if exists "product_slug_redirects_public_read" on public.product_slug_redirects;
create policy "product_slug_redirects_public_read"
  on public.product_slug_redirects
  for select
  using (true);

drop policy if exists "product_slug_redirects_admin_write" on public.product_slug_redirects;
create policy "product_slug_redirects_admin_write"
  on public.product_slug_redirects
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- Ensure optional tags column exists on public.products if not already present
alter table public.products
  add column if not exists tags text[] null;
