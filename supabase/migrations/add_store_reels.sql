-- ============================================================================
-- Migration: add_store_reels.sql
-- Description:
--   Creates public.store_reels for the homepage 9:16 "Watch & Shop" carousel
--   with optional foreign key link to public.products(id), public SELECT RLS,
--   and authenticated admin write RLS policies.
-- ============================================================================

create table if not exists public.store_reels (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  video_url         text not null,
  thumbnail_url     text,
  instagram_url     text,
  linked_product_id uuid references public.products(id) on delete set null,
  sort_order        integer not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

create index if not exists idx_store_reels_active_sort
  on public.store_reels(is_active, sort_order asc, created_at desc);

create index if not exists idx_store_reels_linked_product
  on public.store_reels(linked_product_id);

-- Row Level Security
alter table public.store_reels enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'store_reels'
      and policyname = 'store_reels_public_select'
  ) then
    create policy "store_reels_public_select"
      on public.store_reels
      for select
      using (is_active = true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'store_reels'
      and policyname = 'store_reels_admin_all'
  ) then
    create policy "store_reels_admin_all"
      on public.store_reels
      for all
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
end $$;

notify pgrst, 'reload schema';
