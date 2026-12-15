-- Additive migration: database-driven bilingual announcements + free delivery settings
-- Non-destructive: adds nullable/defaulted columns only; does not alter existing rows or drop columns.

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS text_hi text,
  ADD COLUMN IF NOT EXISTS text_en text,
  ADD COLUMN IF NOT EXISTS link text,
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS ends_at timestamptz;

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS free_delivery_enabled boolean DEFAULT false;

-- Intentionally do NOT seed default announcements or a default threshold.
-- Empty tables render no announcement bar and no free-delivery progress UI.
