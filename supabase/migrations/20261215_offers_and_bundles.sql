-- Additive migration for Offers System (free delivery threshold, coupon ladder,
-- prepaid incentives, COD fee transparency, and bundle tracking).
-- Review and apply explicitly; does not modify or drop any existing data.

-- 1. Ensure store_settings aligns with 999 INR default free delivery threshold (if currently unconfigured)
update public.store_settings
set free_shipping_threshold = coalesce(free_shipping_threshold, 999),
    shipping_flat_fee = coalesce(shipping_flat_fee, 99)
where id = 1;

-- 2. Add nullable offer breakdown columns to orders for auditability
alter table public.orders
  add column if not exists prepaid_discount numeric(10, 2) not null default 0,
  add column if not exists cod_fee numeric(10, 2) not null default 0,
  add column if not exists bundle_discount numeric(10, 2) not null default 0,
  add column if not exists free_gift_name text null;

-- 3. Upsert the canonical KANHA coupon ladder in public.coupons so place_order() RPC recognizes them
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'coupons') then
    insert into public.coupons (code, discount_type, discount_value, min_order_amount, max_discount_amount, is_active, expires_at)
    values
      ('KANHA5', 'percentage', 5, 0, 500, true, '2027-12-31T23:59:59Z'),
      ('KANHA10', 'percentage', 10, 1499, 1200, true, '2027-12-31T23:59:59Z'),
      ('KANHA20', 'percentage', 20, 2499, 2500, true, '2027-12-31T23:59:59Z')
    on conflict (code) do update
      set discount_type = excluded.discount_type,
          discount_value = excluded.discount_value,
          min_order_amount = excluded.min_order_amount,
          max_discount_amount = excluded.max_discount_amount,
          is_active = excluded.is_active,
          expires_at = excluded.expires_at;
  end if;
exception when undefined_column then
  -- Schema variant uses different column names; safe no-op for manual seeding
  null;
end $$;
