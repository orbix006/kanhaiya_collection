-- =============================================================================
-- Migration: 006_profile_phone_sync.sql
-- Ensure public.profiles stores normalized E.164 phone numbers cleanly, syncs
-- phone metadata on signup without breaking existing users, and provides a safe
-- duplicate-check helper for registration.
-- =============================================================================

-- 1. Ensure phone column exists on public.profiles (non-breaking)
alter table public.profiles
  add column if not exists phone text;

-- 2. Add non-breaking index (or unique partial index when existing data has no conflicts)
do $$
begin
  if not exists (
    select 1
    from public.profiles
    where phone is not null and btrim(phone) <> ''
    group by btrim(phone)
    having count(*) > 1
  ) then
    create unique index if not exists idx_profiles_phone_unique
      on public.profiles (phone)
      where phone is not null and btrim(phone) <> '';
  else
    create index if not exists idx_profiles_phone
      on public.profiles (phone)
      where phone is not null and btrim(phone) <> '';
  end if;
end $$;

-- 3. Keep handle_new_user() in sync with email, full_name, phone, and avatar_url
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone, avatar_url, role)
  values (
    new.id,
    new.email,
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    'user'
  )
  on conflict (id) do update
  set email      = coalesce(nullif(btrim(excluded.email), ''), public.profiles.email),
      full_name  = coalesce(excluded.full_name, public.profiles.full_name),
      phone      = coalesce(excluded.phone, public.profiles.phone),
      avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
      updated_at = now();
  return new;
end;
$$;

-- 4. Backfill phone on existing profiles from auth.users metadata when missing
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users') then
    update public.profiles p
       set phone = nullif(btrim(u.raw_user_meta_data ->> 'phone'), ''),
           updated_at = now()
      from auth.users u
     where p.id = u.id
       and (p.phone is null or btrim(p.phone) = '')
       and nullif(btrim(u.raw_user_meta_data ->> 'phone'), '') is not null;
  end if;
end $$;

-- 5. Privacy-safe RPC to verify whether a normalized phone number is available before signup
create or replace function public.is_phone_available(p_phone text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.profiles
    where phone = nullif(btrim(p_phone), '')
  );
$$;

revoke all on function public.is_phone_available(text) from public;
grant execute on function public.is_phone_available(text) to anon, authenticated, service_role;
