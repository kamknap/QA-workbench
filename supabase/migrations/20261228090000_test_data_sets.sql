-- Test Data Generator history (SPEC 3, 5.9; Stage 5B). Saved by the client after
-- each generation. Valid rows come from the llm function (or from code when AI
-- is off for a confidential project); boundary and invalid rows from code.

create table public.test_data_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  -- Field definitions: [{name, type, required, minLength, ..., unique}].
  fields jsonb not null check (
    jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) between 1 and 20
  ),
  purpose text not null default '' check (char_length(purpose) <= 500),
  -- Rows as arrays of text values, in field order.
  valid_rows jsonb not null check (
    jsonb_typeof(valid_rows) = 'array' and jsonb_array_length(valid_rows) <= 50
  ),
  boundary_rows jsonb not null check (jsonb_typeof(boundary_rows) = 'array'),
  invalid_rows jsonb not null check (jsonb_typeof(invalid_rows) = 'array'),
  notes jsonb not null default '[]' check (jsonb_typeof(notes) = 'array'),
  ai_used boolean not null,
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index test_data_sets_project_idx on public.test_data_sets (project_id, created_at desc);

create trigger test_data_sets_updated_at before update on public.test_data_sets
  for each row execute function public.set_updated_at();
create trigger test_data_sets_owner before insert or update on public.test_data_sets
  for each row execute function public.check_project_owner();

alter table public.test_data_sets enable row level security;
create policy "test_data_sets: owner can select" on public.test_data_sets
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "test_data_sets: owner can insert" on public.test_data_sets
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "test_data_sets: owner can update" on public.test_data_sets
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "test_data_sets: owner can delete" on public.test_data_sets
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.test_data_sets from anon, authenticated;
grant select, insert, update, delete on table public.test_data_sets to authenticated;
