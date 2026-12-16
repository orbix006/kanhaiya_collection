-- ============================================================================
-- Migration: 005_refunds_settlement_logging.sql
-- Description: Gateway fee/tax/method breakdown, refund state tracking
--              (pending/processed/failed), and idempotent inventory
--              restoration on cancellation or processed refund.
-- ============================================================================

alter table public.orders
  add column if not exists gateway_payment_method text,
  add column if not exists gateway_fee_paise bigint,
  add column if not exists gateway_tax_paise bigint,
  add column if not exists captured_at timestamptz,
  add column if not exists refund_records jsonb not null default '[]'::jsonb,
  add column if not exists stock_restored boolean not null default false;

create index if not exists idx_orders_captured_at
  on public.orders(captured_at)
  where captured_at is not null;

-- Extend client mutation protection to include refund/settlement columns
create or replace function public.prevent_client_payment_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if (
      new.payment_status is distinct from old.payment_status or
      new.fulfillment_status is distinct from old.fulfillment_status or
      new.shipping_status is distinct from old.shipping_status or
      new.razorpay_order_id is distinct from old.razorpay_order_id or
      new.razorpay_payment_id is distinct from old.razorpay_payment_id or
      new.razorpay_signature is distinct from old.razorpay_signature or
      new.razorpay_refund_ids is distinct from old.razorpay_refund_ids or
      new.refunded_amount_paise is distinct from old.refunded_amount_paise or
      new.refund_records is distinct from old.refund_records or
      new.gateway_payment_method is distinct from old.gateway_payment_method or
      new.gateway_fee_paise is distinct from old.gateway_fee_paise or
      new.gateway_tax_paise is distinct from old.gateway_tax_paise or
      new.captured_at is distinct from old.captured_at or
      new.amount_paise is distinct from old.amount_paise or
      new.currency is distinct from old.currency or
      new.subtotal is distinct from old.subtotal or
      new.discount is distinct from old.discount or
      new.shipping_fee is distinct from old.shipping_fee or
      new.tax is distinct from old.tax or
      new.total is distinct from old.total or
      new.stock_decremented is distinct from old.stock_decremented or
      new.stock_restored is distinct from old.stock_restored or
      new.payment_verified_at is distinct from old.payment_verified_at
    ) then
      raise exception 'Direct client mutation of payment, pricing, settlement, or fulfillment fields is prohibited';
    end if;
  end if;

  return new;
end;
$$;

-- Atomic single-execution inventory restoration on cancellation or processed refund
create or replace function public.apply_order_inventory_restoration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  item record;
begin
  if (new.status in ('cancelled', 'refunded') or new.payment_status = 'refunded')
     and coalesce(old.stock_decremented, false) = true
     and coalesce(old.stock_restored, false) = false then
    for item in select * from public.order_items where order_id = new.id loop
      if item.product_id is not null then
        update public.products
        set stock_quantity = stock_quantity + item.quantity,
            sold_count     = greatest(sold_count - item.quantity, 0)
        where id = item.product_id;
      end if;

      if item.variant_id is not null then
        update public.product_variants
        set stock_quantity = stock_quantity + item.quantity
        where id = item.variant_id;
      end if;
    end loop;

    update public.orders
    set stock_restored = true
    where id = new.id and stock_restored = false;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_order_inventory_restoration on public.orders;
create trigger trg_order_inventory_restoration
  after update on public.orders
  for each row execute function public.apply_order_inventory_restoration();
