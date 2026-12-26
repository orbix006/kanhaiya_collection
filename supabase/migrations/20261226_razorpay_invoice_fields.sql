-- Additive migration for Razorpay Invoices API integration (non-GST invoice tracking)
-- Safe to run multiple times; adds nullable columns only.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS razorpay_invoice_id text NULL,
  ADD COLUMN IF NOT EXISTS invoice_url text NULL;

CREATE INDEX IF NOT EXISTS idx_orders_razorpay_invoice_id
  ON public.orders (razorpay_invoice_id)
  WHERE razorpay_invoice_id IS NOT NULL;
