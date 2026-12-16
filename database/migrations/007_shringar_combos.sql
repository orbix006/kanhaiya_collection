-- ============================================================================
-- Migration: 007_shringar_combos.sql
-- Description: Complete Shringar Lookbook ("Shop the Combo") tables,
--              foreign key links to real products, hotspot pin coordinates,
--              updated_at trigger, and strict admin/public RLS policies.
-- ============================================================================

-- 1. Main Lookbook Combo Ensembles Table
create table if not exists public.shringar_combos (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  subtitle      text,
  image_url     text not null,
  image_path    text,
  display_order integer not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists idx_shringar_combos_active_order
  on public.shringar_combos(is_active, display_order asc, created_at desc);

-- 2. Individual Products & Visual Hotspot Coordinates Linked to Each Combo
create table if not exists public.shringar_combo_items (
  id            uuid primary key default gen_random_uuid(),
  combo_id      uuid not null references public.shringar_combos(id) on delete cascade,
  product_id    uuid not null references public.products(id) on delete cascade,
  custom_label  text,
  size_info     text,
  hotspot_x     numeric(5,2) not null default 50 check (hotspot_x >= 0 and hotspot_x <= 100),
  hotspot_y     numeric(5,2) not null default 50 check (hotspot_y >= 0 and hotspot_y <= 100),
  display_order integer not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists idx_shringar_combo_items_combo_order
  on public.shringar_combo_items(combo_id, display_order asc, created_at asc);

create index if not exists idx_shringar_combo_items_product
  on public.shringar_combo_items(product_id);

-- 3. Automatic updated_at trigger when public.set_updated_at exists
do $$
begin
  if exists (
    select 1 from pg_proc
    where proname = 'set_updated_at'
      and pronamespace = 'public'::regnamespace
  ) then
    drop trigger if exists trg_set_updated_at on public.shringar_combos;
    create trigger trg_set_updated_at
      before update on public.shringar_combos
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 4. Row Level Security Policies
alter table public.shringar_combos enable row level security;
alter table public.shringar_combo_items enable row level security;

do $$
begin
  -- Public read for active combos
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'shringar_combos' and policyname = 'shringar_combos_public_read'
  ) then
    create policy "shringar_combos_public_read"
      on public.shringar_combos
      for select
      using (is_active = true or public.is_admin());
  end if;

  -- Admin full management on shringar_combos
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'shringar_combos' and policyname = 'shringar_combos_admin_all'
  ) then
    create policy "shringar_combos_admin_all"
      on public.shringar_combos
      for all
      using (public.is_admin())
      with check (public.is_admin());
  end if;

  -- Public read for items belonging to active combos (or admin)
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'shringar_combo_items' and policyname = 'shringar_combo_items_public_read'
  ) then
    create policy "shringar_combo_items_public_read"
      on public.shringar_combo_items
      for select
      using (
        public.is_admin() or exists (
          select 1 from public.shringar_combos c
          where c.id = combo_id and c.is_active = true
        )
      );
  end if;

  -- Admin full management on shringar_combo_items
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'shringar_combo_items' and policyname = 'shringar_combo_items_admin_all'
  ) then
    create policy "shringar_combo_items_admin_all"
      on public.shringar_combo_items
      for all
      using (public.is_admin())
      with check (public.is_admin());
  end if;
end $$;
