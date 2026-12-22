-- ============================================================================
-- Migration: add_seva_events.sql
-- Description:
--   Creates public.seva_events for the admin-managed Annual Utsav & Seva
--   Calendar, sets indexes, Postgres GRANTs, and RLS policies (public SELECT
--   on published rows, admin-only INSERT/UPDATE/DELETE).
-- ============================================================================

create table if not exists public.seva_events (
  id                     uuid primary key default gen_random_uuid(),
  title                  text not null,
  event_date             date not null,
  end_date               date,
  event_type             text not null default 'utsav'
                           check (event_type in ('ekadashi', 'major_festival', 'puja', 'utsav', 'seasonal')),
  short_note             text,
  discount_label         text,
  discount_code          text,
  offer_valid_until      date,
  linked_collection_slug text,
  is_featured            boolean not null default false,
  is_published           boolean not null default true,
  created_at             timestamptz not null default now()
);

-- Ensure columns exist if an older public.seva_events table was already present
alter table public.seva_events add column if not exists end_date date;
alter table public.seva_events add column if not exists event_type text not null default 'utsav';
alter table public.seva_events add column if not exists short_note text;
alter table public.seva_events add column if not exists discount_label text;
alter table public.seva_events add column if not exists discount_code text;
alter table public.seva_events add column if not exists offer_valid_until date;
alter table public.seva_events add column if not exists linked_collection_slug text;
alter table public.seva_events add column if not exists is_featured boolean not null default false;
alter table public.seva_events add column if not exists is_published boolean not null default true;
alter table public.seva_events add column if not exists created_at timestamptz not null default now();

create index if not exists idx_seva_events_published_date
  on public.seva_events(is_published, event_date asc);

create index if not exists idx_seva_events_type_date
  on public.seva_events(event_type, event_date asc);

grant select on public.seva_events to anon, authenticated;
grant insert, update, delete on public.seva_events to authenticated;

alter table public.seva_events enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'seva_events'
      and policyname = 'seva_events_public_select'
  ) then
    create policy "seva_events_public_select"
      on public.seva_events
      for select
      using (is_published = true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'seva_events'
      and policyname = 'seva_events_admin_all'
  ) then
    create policy "seva_events_admin_all"
      on public.seva_events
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
