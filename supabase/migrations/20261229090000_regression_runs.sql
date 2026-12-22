-- Regression Selector history (SPEC 3, 5.10; Stage 5C). Saved by the client after
-- each run. requirement_ids are not foreign keys, so deleting a requirement keeps
-- the run.

create table public.regression_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  change_text text not null check (char_length(change_text) between 1 and 10000),
  requirement_ids uuid[] not null default '{}' check (cardinality(requirement_ids) <= 20),
  -- Validated regression.select output.
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index regression_runs_project_idx on public.regression_runs (project_id, created_at desc);

create trigger regression_runs_updated_at before update on public.regression_runs
  for each row execute function public.set_updated_at();
create trigger regression_runs_owner before insert or update on public.regression_runs
  for each row execute function public.check_project_owner();

alter table public.regression_runs enable row level security;
create policy "regression_runs: owner can select" on public.regression_runs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "regression_runs: owner can insert" on public.regression_runs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "regression_runs: owner can update" on public.regression_runs
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "regression_runs: owner can delete" on public.regression_runs
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.regression_runs from anon, authenticated;
grant select, insert, update, delete on table public.regression_runs to authenticated;
