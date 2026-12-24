-- ============================================================================
-- Migration: fix_announcements_delete_rls.sql
-- Description:
--   Ensures authenticated admins can DELETE from public.announcements under RLS.
-- ============================================================================

grant select on public.announcements to anon, authenticated;
grant insert, update, delete on public.announcements to authenticated;

alter table public.announcements enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'announcements'
      and policyname = 'announcements_admin_delete'
  ) then
    create policy "announcements_admin_delete"
      on public.announcements
      for delete
      to authenticated
      using (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.role = 'admin'
        )
      );
  end if;
end $$;

notify pgrst, 'reload schema';
