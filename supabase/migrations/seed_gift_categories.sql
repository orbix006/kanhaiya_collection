-- ============================================================================
-- Migration: seed_gift_categories.sql
-- Description:
--   Idempotently seeds the parent "Gift Items" category and its 4 child
--   categories (Potlis, Morchadi, Pooja Hampers, Shagun Envelopes) in
--   public.categories so they are immediately active on the storefront and
--   fully editable inside /admin/categories and /admin/products.
-- ============================================================================

insert into public.categories (
  parent_id,
  name,
  slug,
  description,
  thumbnail_url,
  sort_order,
  is_active,
  is_visible
)
values (
  null,
  'Gift Items',
  'gift-items',
  'Curated devotional gifting essentials, potlis, morchadi, pooja hampers, and shagun envelopes.',
  '/images/default-category.svg',
  90,
  true,
  true
)
on conflict (slug) do nothing;

with gift_parent as (
  select id from public.categories where slug = 'gift-items' limit 1
)
insert into public.categories (
  parent_id,
  name,
  slug,
  description,
  thumbnail_url,
  sort_order,
  is_active,
  is_visible
)
select
  gift_parent.id,
  v.name,
  v.slug,
  v.description,
  '/images/default-category.svg',
  v.sort_order,
  true,
  true
from gift_parent
cross join (
  values
    (
      'Potlis',
      'potlis',
      'Embroidered shagun & prasad potli bags for festive gifting',
      1
    ),
    (
      'Morchadi',
      'morchadi',
      'Handcrafted peacock-feather morchadi fans for Thakur Ji & temple gifts',
      2
    ),
    (
      'Pooja Hampers',
      'pooja-hampers',
      'Curated brass diya, incense, and festive return-gift boxes',
      3
    ),
    (
      'Shagun Envelopes',
      'shagun-envelopes',
      'Zari & silk-finish shagun envelopes for weddings, Griha Pravesh & utsavs',
      4
    )
) as v(name, slug, description, sort_order)
on conflict (slug) do nothing;
