-- API Helper history (SPEC 3, 5.8; Stage 5A). Every generated suite is saved by
-- the client after the llm function answers. source_text has secrets replaced
-- in the browser before it is sent or saved.

create table public.api_suites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  source_kind text not null check (source_kind in ('openapi', 'curl')),
  -- Empty when the source was too large to keep.
  source_text text not null default '' check (char_length(source_text) <= 200000),
  title text not null default '' check (char_length(title) <= 200),
  base_url text not null default '' check (char_length(base_url) <= 500),
  -- The picked operations: [{id, method, path, summary, statuses, secured}].
  operations jsonb not null check (
    jsonb_typeof(operations) = 'array' and jsonb_array_length(operations) between 1 and 10
  ),
  -- Validated api.generate output.
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  case_count integer not null check (case_count between 1 and 60),
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index api_suites_project_idx on public.api_suites (project_id, created_at desc);

create trigger api_suites_updated_at before update on public.api_suites
  for each row execute function public.set_updated_at();
create trigger api_suites_owner before insert or update on public.api_suites
  for each row execute function public.check_project_owner();

alter table public.api_suites enable row level security;
create policy "api_suites: owner can select" on public.api_suites
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "api_suites: owner can insert" on public.api_suites
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "api_suites: owner can update" on public.api_suites
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "api_suites: owner can delete" on public.api_suites
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.api_suites from anon, authenticated;
grant select, insert, update, delete on table public.api_suites to authenticated;
