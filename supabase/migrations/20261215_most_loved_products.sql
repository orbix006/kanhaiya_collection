-- Additive migration for the "Our Most Loved" curated homepage section.
-- Safe and idempotent; does not modify existing columns, triggers, or RLS policies.
-- Existing public_read and admin_select policies on public.products automatically cover these columns.

alter table public.products
  add column if not exists is_loved boolean not null default false,
  add column if not exists loved_rank integer null,
  add column if not exists loved_at timestamptz null;

create index if not exists products_is_loved_idx
  on public.products(loved_rank asc nulls last, loved_at asc nulls last)
  where is_loved = true;
