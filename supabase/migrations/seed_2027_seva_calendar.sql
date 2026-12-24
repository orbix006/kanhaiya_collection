-- ============================================================================
-- Migration: seed_2027_seva_calendar.sql
-- Description:
--   Idempotently seeds all 29 festival & observance dates for 2027 into
--   public.seva_events (Jan 2027 - Nov 2027). Safe to re-run without duplicates.
-- ============================================================================

with seed_rows (title, event_date, end_date, event_type, is_featured) as (
  values
    ('Makar Sankranti', date '2027-01-15', date '2027-01-15', 'major_festival', false),
    ('Vasant Panchami / Saraswati Puja', date '2027-02-11', date '2027-02-11', 'puja', false),
    ('Maha Shivaratri', date '2027-03-06', date '2027-03-06', 'major_festival', false),
    ('Holika Dahan', date '2027-03-21', date '2027-03-21', 'utsav', false),
    ('Holi (Rangwali Holi / Dol Purnima)', date '2027-03-22', date '2027-03-22', 'major_festival', true),
    ('Chaitra Navratri Begins', date '2027-04-07', date '2027-04-07', 'major_festival', false),
    ('Baisakhi / Pohela Boishakh', date '2027-04-14', date '2027-04-14', 'utsav', false),
    ('Rama Navami', date '2027-04-15', date '2027-04-15', 'major_festival', false),
    ('Hanuman Jayanti', date '2027-04-20', date '2027-04-20', 'major_festival', false),
    ('Akshaya Tritiya', date '2027-05-09', date '2027-05-09', 'puja', false),
    ('Nirjala Ekadashi', date '2027-06-14', date '2027-06-14', 'ekadashi', false),
    ('Jagannath Rath Yatra', date '2027-07-05', date '2027-07-05', 'major_festival', false),
    ('Devshayani Ekadashi', date '2027-07-14', date '2027-07-14', 'ekadashi', false),
    ('Guru Purnima', date '2027-07-18', date '2027-07-18', 'puja', false),
    ('Raksha Bandhan', date '2027-08-17', date '2027-08-17', 'major_festival', false),
    ('Krishna Janmashtami', date '2027-08-25', date '2027-08-25', 'major_festival', true),
    ('Ganesh Chaturthi', date '2027-09-04', date '2027-09-04', 'major_festival', false),
    ('Pitru Paksha (Ends with Sarva Pitru Amavasya on Sep 29)', date '2027-09-16', date '2027-09-29', 'puja', false),
    ('Sharad Navratri Begins / Mahalaya Amavasya', date '2027-09-30', date '2027-09-30', 'major_festival', false),
    ('Durga Ashtami', date '2027-10-07', date '2027-10-07', 'major_festival', true),
    ('Maha Navami', date '2027-10-08', date '2027-10-08', 'major_festival', false),
    ('Dussehra / Vijayadashami', date '2027-10-09', date '2027-10-09', 'major_festival', false),
    ('Sharad Purnima / Kojagari Lakshmi Puja', date '2027-10-14', date '2027-10-14', 'puja', false),
    ('Karwa Chauth', date '2027-10-18', date '2027-10-18', 'puja', false),
    ('Dhanteras', date '2027-10-27', date '2027-10-27', 'major_festival', false),
    ('Diwali / Kali Puja / Lakshmi Puja', date '2027-10-29', date '2027-10-29', 'major_festival', true),
    ('Govardhan Puja', date '2027-10-30', date '2027-10-30', 'major_festival', false),
    ('Bhai Dooj / Bhai Phonta', date '2027-10-31', date '2027-10-31', 'utsav', false),
    ('Chhath Puja (Main Sandhya Arghya on Nov 4)', date '2027-11-02', date '2027-11-05', 'puja', false)
)
insert into public.seva_events (
  title,
  event_date,
  end_date,
  event_type,
  is_featured,
  is_published
)
select
  s.title,
  s.event_date,
  s.end_date,
  s.event_type,
  s.is_featured,
  true
from seed_rows s
where not exists (
  select 1
  from public.seva_events e
  where lower(trim(e.title)) = lower(trim(s.title))
    and e.event_date = s.event_date
);
