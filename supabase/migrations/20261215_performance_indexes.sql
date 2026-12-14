-- Additive performance indexes for hot admin & storefront queries.
-- Safe and idempotent; does not alter tables, columns, data, or RLS policies.

create index if not exists products_active_created_idx
  on public.products(is_active, created_at desc);

create index if not exists products_category_active_idx
  on public.products(category_id, is_active)
  where is_active = true;

create index if not exists product_images_product_sort_idx
  on public.product_images(product_id, sort_order asc);

create index if not exists categories_active_sort_idx
  on public.categories(is_active, sort_order asc);

create index if not exists orders_unread_created_idx
  on public.orders(is_read, created_at desc)
  where is_read = false;

create index if not exists leads_received_at_idx
  on public.leads(received_at desc);

create index if not exists hero_banners_active_order_idx
  on public.hero_banners(is_active, display_order asc);

create index if not exists announcements_active_order_idx
  on public.announcements(is_active, display_order asc);

create index if not exists festive_campaigns_active_order_idx
  on public.festive_campaigns(is_active, display_order asc);
