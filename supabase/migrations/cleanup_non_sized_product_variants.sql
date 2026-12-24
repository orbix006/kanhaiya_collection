-- ============================================================================
-- Script: cleanup_non_sized_product_variants.sql
-- Description:
--   1. Preview products outside the 5 sized categories (Gopal Ji / Poshak,
--      Lengha Patka, Radha Krishna, Ganesh Laxmi, Photoframes / Chitrapatt)
--      that currently have rows in public.product_variants.
--   2. Safe DELETE statement (commented out by default) so you can inspect
--      affected rows before deleting them.
-- ============================================================================

-- 1. Preview affected non-sized products and their variant rows
select
  p.id as product_id,
  p.name as product_name,
  c.name as category_name,
  c.slug as category_slug,
  count(pv.id) as variant_count
from public.products p
join public.product_variants pv on pv.product_id = p.id
left join public.categories c on c.id = p.category_id
where (
  lower(coalesce(c.name, '') || ' ' || coalesce(c.slug, '') || ' ' || coalesce(p.name, ''))
    !~ '(poshak|vastra|laddu[\s-]*gopal|gopal[\s-]*ji|gopalji|thakur[\s-]*ji|lengha|lehenga|patka|durga|mata[\s-]*rani|hanuman|sai[\s-]*baba|radha[\s-]*krishna|ganesh[\s-]*(laxmi|lakshmi)|chitrapatt|photo[\s-]*frame|photoframe)'
  or lower(coalesce(c.name, '') || ' ' || coalesce(c.slug, ''))
    ~ '(bandarwaal|bandarwal|toran|sider|hanging|sringar|shringar|jewel|mandir|jhula|singhasan|toy|gift|potli|morchadi|hamper|shagun)'
)
group by p.id, p.name, c.name, c.slug
order by p.name asc;

-- 2. Uncomment and run ONLY after verifying the preview list above:
-- delete from public.product_variants pv
-- using public.products p
-- left join public.categories c on c.id = p.category_id
-- where pv.product_id = p.id
--   and (
--     lower(coalesce(c.name, '') || ' ' || coalesce(c.slug, '') || ' ' || coalesce(p.name, ''))
--       !~ '(poshak|vastra|laddu[\s-]*gopal|gopal[\s-]*ji|gopalji|thakur[\s-]*ji|lengha|lehenga|patka|durga|mata[\s-]*rani|hanuman|sai[\s-]*baba|radha[\s-]*krishna|ganesh[\s-]*(laxmi|lakshmi)|chitrapatt|photo[\s-]*frame|photoframe)'
--     or lower(coalesce(c.name, '') || ' ' || coalesce(c.slug, ''))
--       ~ '(bandarwaal|bandarwal|toran|sider|hanging|sringar|shringar|jewel|mandir|jhula|singhasan|toy|gift|potli|morchadi|hamper|shagun)'
--   );
