-- Test Code Generator history (SPEC 3, 5.6; Stage 4). Every generation is saved
-- by the client after the llm function answers.

create table public.generated_code (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  -- Saved test cases the code was generated from (up to 5). No foreign key: deleting
  -- a test case keeps the code; the insert trigger checks them when the row is made.
  test_case_ids uuid[] not null default '{}' check (cardinality(test_case_ids) <= 5),
  -- Pasted scenario text, when no saved test case was picked.
  scenario_text text not null default '' check (char_length(scenario_text) <= 8000),
  platform public.platform not null,
  framework text not null check (framework in ('playwright', 'pywinauto', 'appium')),
  -- The structural input (HTML, UI tree, page source) as sent, after cleanup.
  structure_text text not null default '' check (char_length(structure_text) <= 30000),
  -- [{path, content}], requirements.txt included.
  files jsonb not null check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) between 1 and 12),
  -- Validated codegen.generate output without the files: {assumptions, locatorWarnings}.
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(test_case_ids) > 0 or scenario_text <> '')
);

create index generated_code_project_idx on public.generated_code (project_id, created_at desc);

-- Test cases named on insert must be the owner's and in the row's project.
create function public.check_generated_code_cases()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.test_case_ids) as ids(id)
    where not exists (
      select 1 from public.test_cases t
      where t.id = ids.id and t.project_id = new.project_id and t.owner_id = new.owner_id
    )
  ) then
    raise exception 'test cases must belong to project % of the row owner', new.project_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger generated_code_updated_at before update on public.generated_code
  for each row execute function public.set_updated_at();
create trigger generated_code_owner before insert or update on public.generated_code
  for each row execute function public.check_project_owner();
create trigger generated_code_cases before insert on public.generated_code
  for each row execute function public.check_generated_code_cases();

alter table public.generated_code enable row level security;
create policy "generated_code: owner can select" on public.generated_code
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "generated_code: owner can insert" on public.generated_code
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "generated_code: owner can update" on public.generated_code
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "generated_code: owner can delete" on public.generated_code
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.generated_code from anon, authenticated;
grant select, insert, update, delete on table public.generated_code to authenticated;
