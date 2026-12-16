-- ============================================================================
-- Migration: 004_razorpay_hardening.sql
-- Description: Harden Razorpay payment state machine, idempotent webhooks,
--              unique payment/order indexes, separated fulfillment/shipping
--              statuses, and trigger-enforced client mutation locks.
-- ============================================================================

-- 1. Extend payment_status enum cleanly for strict Razorpay state machine
alter type public.payment_status add value if not exists 'created';
alter type public.payment_status add value if not exists 'authorized';
alter type public.payment_status add value if not exists 'captured';
alter type public.payment_status add value if not exists 'cancelled';

-- 2. Add hardened payment, refund, separation & audit columns to public.orders
alter table public.orders
  add column if not exists fulfillment_status text not null default 'pending',
  add column if not exists shipping_status text not null default 'not_shipped',
  add column if not exists amount_paise bigint,
  add column if not exists currency text not null default 'INR',
  add column if not exists razorpay_refund_ids jsonb not null default '[]'::jsonb,
  add column if not exists refunded_amount_paise bigint not null default 0,
  add column if not exists payment_audit_log jsonb not null default '[]'::jsonb,
  add column if not exists expires_at timestamptz,
  add column if not exists payment_verified_at timestamptz,
  add column if not exists stock_decremented boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_amount_paise_non_negative'
  ) then
    alter table public.orders
      add constraint orders_amount_paise_non_negative
      check (amount_paise is null or amount_paise >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'orders_currency_inr_only'
  ) then
    alter table public.orders
      add constraint orders_currency_inr_only
      check (currency = 'INR');
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'orders_refunded_amount_non_negative'
  ) then
    alter table public.orders
      add constraint orders_refunded_amount_non_negative
      check (refunded_amount_paise >= 0);
  end if;
end $$;

-- 3. Unique partial indexes preventing duplicate Razorpay order / payment bindings
create unique index if not exists idx_orders_razorpay_order_id_unique
  on public.orders(razorpay_order_id)
  where razorpay_order_id is not null;

create unique index if not exists idx_orders_razorpay_payment_id_unique
  on public.orders(razorpay_payment_id)
  where razorpay_payment_id is not null;

create index if not exists idx_orders_expires_at
  on public.orders(expires_at)
  where expires_at is not null;

-- 4. Durable Razorpay Webhook Event Idempotency Table
create table if not exists public.razorpay_webhook_events (
  event_id           text primary key,
  event_type         text not null,
  razorpay_order_id  text,
  razorpay_payment_id text,
  status             text not null default 'processed',
  payload_hash       text not null,
  processed_at       timestamptz not null default now()
);

create index if not exists idx_rzp_webhook_order_id
  on public.razorpay_webhook_events(razorpay_order_id);

alter table public.razorpay_webhook_events enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'razorpay_webhook_events' and policyname = 'rzp_webhook_events_admin_read'
  ) then
    create policy "rzp_webhook_events_admin_read"
      on public.razorpay_webhook_events
      for select
      using (public.is_admin());
  end if;
end $$;

-- 5. Block non-admin authenticated clients from directly mutating payment or monetary fields
create or replace function public.prevent_client_payment_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role (auth.uid() is null) and admins may update payment/order fields via server actions/webhooks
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
      new.amount_paise is distinct from old.amount_paise or
      new.currency is distinct from old.currency or
      new.subtotal is distinct from old.subtotal or
      new.discount is distinct from old.discount or
      new.shipping_fee is distinct from old.shipping_fee or
      new.tax is distinct from old.tax or
      new.total is distinct from old.total or
      new.stock_decremented is distinct from old.stock_decremented or
      new.payment_verified_at is distinct from old.payment_verified_at
    ) then
      raise exception 'Direct client mutation of payment, pricing, or fulfillment fields is prohibited';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_client_payment_mutation on public.orders;
create trigger trg_prevent_client_payment_mutation
  before update on public.orders
  for each row execute function public.prevent_client_payment_mutation();

-- 6. Guarded stock deduction trigger (once per order confirmation)
create or replace function public.apply_order_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  item record;
begin
  if new.status = 'confirmed'
     and old.status is distinct from 'confirmed'
     and coalesce(old.stock_decremented, false) = false then
    for item in select * from public.order_items where order_id = new.id loop
      update public.products
      set sold_count     = sold_count + item.quantity,
          stock_quantity = greatest(stock_quantity - item.quantity, 0)
      where id = item.product_id;

      if item.variant_id is not null then
        update public.product_variants
        set stock_quantity = greatest(stock_quantity - item.quantity, 0)
        where id = item.variant_id;
      end if;
    end loop;

    update public.orders
    set stock_decremented = true
    where id = new.id and stock_decremented = false;
  end if;
  return new;
end;
$$;
