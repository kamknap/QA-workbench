-- Debug Assistant history (SPEC 3, 5.7; Stage 4C). Every analysis is saved by
-- the client after the llm function answers.

create table public.debug_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  platform public.platform not null,
  -- What was analysed: {code, error, logs, assetId}. assetId is not a foreign key,
  -- so deleting a screenshot keeps the session.
  input jsonb not null check (
    jsonb_typeof(input) = 'object'
    and char_length(coalesce(input ->> 'code', '')) <= 20000
    and char_length(coalesce(input ->> 'error', '')) between 1 and 10000
    and char_length(coalesce(input ->> 'logs', '')) <= 10000
  ),
  -- Validated debug.analyze output.
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  category text not null check (
    category in ('timing_flaky', 'locator', 'test_data', 'environment', 'product_bug', 'test_logic')
  ),
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index debug_sessions_project_idx on public.debug_sessions (project_id, created_at desc);

create trigger debug_sessions_updated_at before update on public.debug_sessions
  for each row execute function public.set_updated_at();
create trigger debug_sessions_owner before insert or update on public.debug_sessions
  for each row execute function public.check_project_owner();

alter table public.debug_sessions enable row level security;
create policy "debug_sessions: owner can select" on public.debug_sessions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "debug_sessions: owner can insert" on public.debug_sessions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "debug_sessions: owner can update" on public.debug_sessions
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "debug_sessions: owner can delete" on public.debug_sessions
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.debug_sessions from anon, authenticated;
grant select, insert, update, delete on table public.debug_sessions to authenticated;
