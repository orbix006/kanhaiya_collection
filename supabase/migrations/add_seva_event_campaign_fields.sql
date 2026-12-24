alter table public.seva_events
  add column if not exists campaign_url text,
  add column if not exists campaign_label text;

notify pgrst, 'reload schema';
