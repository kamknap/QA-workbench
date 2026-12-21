-- Explicit Data API grants (SPEC 7). New Supabase projects no longer grant table
-- privileges to anon/authenticated automatically, so the Stage 1 tables were
-- unreachable in production ("permission denied"), while the local stack still
-- had the old defaults. Revoke whatever the defaults gave and grant exactly what
-- the app uses, so local, CI and production behave the same. RLS still limits
-- every row to its owner.

revoke all on table
  public.projects,
  public.project_assets,
  public.requirements,
  public.bug_reports,
  public.llm_usage
from anon, authenticated;

grant select, insert, update, delete on table
  public.projects,
  public.project_assets,
  public.requirements,
  public.bug_reports
to authenticated;

-- Usage rows are append-only for users (the update/delete policies were dropped).
grant select, insert on table public.llm_usage to authenticated;

-- The keepalive workflow reads one row anonymously; RLS returns none, but the
-- query reaches Postgres and keeps the free project from pausing.
grant select (id) on table public.projects to anon;
