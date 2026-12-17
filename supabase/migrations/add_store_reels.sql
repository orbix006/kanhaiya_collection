-- ============================================================================
-- Migration: add_store_reels.sql
-- Description:
--   Creates/updates public.store_reels for the homepage 9:16 "Watch & Shop"
--   video carousel, configures RLS policies (public SELECT on active rows,
--   admin-only writes), and provisions the public `reels` Supabase Storage
--   bucket with public read and admin-only upload/delete policies.
-- ============================================================================

create table if not exists public.store_reels (
  id                uuid primary key default gen_random_uuid(),
  title             text,
  video_url         text not null,
  thumbnail_url     text,
  instagram_url     text,
  linked_product_id uuid references public.products(id) on delete set null,
  product_slug      text,
  sort_order        integer not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

-- Ensure optional title and product_slug columns exist on previously migrated tables
alter table public.store_reels alter column title drop not null;
alter table public.store_reels add column if not exists product_slug text;

create index if not exists idx_store_reels_active_sort
  on public.store_reels(is_active, sort_order asc, created_at desc);

create index if not exists idx_store_reels_linked_product
  on public.store_reels(linked_product_id);

-- Row Level Security for store_reels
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

-- ============================================================================
-- Supabase Storage Bucket: reels
--   Accepts video/mp4, video/webm, image/jpeg, image/png, image/webp (50 MB max)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'reels',
  'reels',
  true,
  52428800,
  array['video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'reels_bucket_public_read'
  ) then
    create policy "reels_bucket_public_read"
      on storage.objects
      for select
      using (bucket_id = 'reels');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'reels_bucket_admin_insert'
  ) then
    create policy "reels_bucket_admin_insert"
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'reels'
        and exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'reels_bucket_admin_update'
  ) then
    create policy "reels_bucket_admin_update"
      on storage.objects
      for update
      to authenticated
      using (
        bucket_id = 'reels'
        and exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'reels_bucket_admin_delete'
  ) then
    create policy "reels_bucket_admin_delete"
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'reels'
        and exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;
end $$;

notify pgrst, 'reload schema';
