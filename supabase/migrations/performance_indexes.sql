-- ============================================================================
-- Migration: performance_indexes.sql
-- Description: Additive performance indexes for storefront product listings,
--              slug lookups, variants, images, and combo lookbooks.
-- ============================================================================

create index if not exists idx_products_category_active_created
  on public.products (category_id, is_active, created_at desc);

create index if not exists idx_products_slug
  on public.products (slug);

create index if not exists idx_product_variants_product_active
  on public.product_variants (product_id, is_active);

create index if not exists idx_product_images_product_primary_sort
  on public.product_images (product_id, is_primary desc, sort_order asc);

create index if not exists idx_shringar_combo_items_combo_order
  on public.shringar_combo_items (combo_id, display_order asc);

notify pgrst, 'reload schema';
