-- ============================================================================
-- Migration: add_product_colors_and_image_tags.sql
-- Description: Add multi-colour product support and per-image/per-variant
--              colour tagging for PDP gallery filtering & colour swatches.
-- ============================================================================

alter table public.products
  add column if not exists product_colors jsonb not null default '[]'::jsonb,
  add column if not exists color_group_slug text;

alter table public.product_images
  add column if not exists color_name text;

alter table public.product_variants
  add column if not exists color_name text;

create index if not exists idx_products_color_group_slug
  on public.products (color_group_slug)
  where color_group_slug is not null;

notify pgrst, 'reload schema';
