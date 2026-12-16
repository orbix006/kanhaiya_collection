-- ============================================================================
-- Migration: 003_storage_media_buckets.sql
-- Description: Provision Supabase storage buckets ('media', 'avatars') and RLS policies
-- ============================================================================

-- 1. Create 'media' and 'avatars' storage buckets if not already present
insert into storage.buckets (id, name, public)
values 
  ('media', 'media', true),
  ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

-- 2. Storage Policies for 'media' bucket (Product photos, CMS images, banners)
do $$
begin
  -- Public Read
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'media_public_read'
  ) then
    create policy "media_public_read" on storage.objects 
      for select using (bucket_id = 'media');
  end if;

  -- Admin / Authenticated Insert
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'media_admin_insert'
  ) then
    create policy "media_admin_insert" on storage.objects 
      for insert with check (bucket_id = 'media');
  end if;

  -- Admin / Authenticated Update
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'media_admin_update'
  ) then
    create policy "media_admin_update" on storage.objects 
      for update using (bucket_id = 'media');
  end if;

  -- Admin / Authenticated Delete
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'media_admin_delete'
  ) then
    create policy "media_admin_delete" on storage.objects 
      for delete using (bucket_id = 'media');
  end if;
end $$;

-- 3. Storage Policies for 'avatars' bucket (Customer / Admin profile pictures)
do $$
begin
  -- Public Read
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_public_read'
  ) then
    create policy "avatars_public_read" on storage.objects 
      for select using (bucket_id = 'avatars');
  end if;

  -- Owner / Authenticated Insert
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_owner_insert'
  ) then
    create policy "avatars_owner_insert" on storage.objects 
      for insert with check (bucket_id = 'avatars');
  end if;

  -- Owner / Authenticated Update
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_owner_update'
  ) then
    create policy "avatars_owner_update" on storage.objects 
      for update using (bucket_id = 'avatars');
  end if;
end $$;

