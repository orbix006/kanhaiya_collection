-- Additive migration for responsive hero banner art direction, dimensions, and focal point.
-- Idempotent; preserves all existing columns, triggers, and RLS policies on public.hero_banners.

alter table public.hero_banners
  add column if not exists mobile_image_url text null,
  add column if not exists mobile_image_path text null,
  add column if not exists focal_x integer not null default 50 check (focal_x >= 0 and focal_x <= 100),
  add column if not exists focal_y integer not null default 50 check (focal_y >= 0 and focal_y <= 100),
  add column if not exists desktop_width integer null check (desktop_width is null or desktop_width > 0),
  add column if not exists desktop_height integer null check (desktop_height is null or desktop_height > 0),
  add column if not exists mobile_width integer null check (mobile_width is null or mobile_width > 0),
  add column if not exists mobile_height integer null check (mobile_height is null or mobile_height > 0);
