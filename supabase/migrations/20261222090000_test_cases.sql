-- Test cases and their links to requirements (SPEC 3, 5.3a; Stage 2 part B1).

create type public.test_type as enum ('positive', 'negative', 'boundary');
create type public.test_technique as enum (
  'equivalence_partitioning', 'boundary_value_analysis', 'decision_table',
  'state_transition', 'error_guessing', 'other'
);
create type public.test_status as enum ('draft', 'approved');

create table public.test_cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  -- TC-001, TC-002, ...: next free number computed in code, never by the model.
  key text not null check (key ~ '^TC-[0-9]{3,}$'),
  title text not null check (char_length(title) between 1 and 200),
  preconditions text not null default '',
  -- [{action, data, expected}]
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  type public.test_type not null default 'positive',
  technique public.test_technique not null default 'other',
  priority public.priority not null default 'medium',
  tags text[] not null default '{}',
  status public.test_status not null default 'draft',
  generated boolean not null default false,
  rationale text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index test_cases_project_key_idx on public.test_cases (project_id, key);

create trigger test_cases_updated_at before update on public.test_cases
  for each row execute function public.set_updated_at();
create trigger test_cases_owner before insert or update on public.test_cases
  for each row execute function public.check_project_owner();

-- ---------------------------------------------------------------------------
-- Links: many-to-many between requirements and test cases of one project.
-- project_id is kept on the row so a project's links load in one query.
-- ---------------------------------------------------------------------------

create table public.requirement_test_links (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  requirement_id uuid not null references public.requirements (id) on delete cascade,
  test_case_id uuid not null references public.test_cases (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requirement_id, test_case_id)
);

create index requirement_test_links_project_idx on public.requirement_test_links (project_id);
create index requirement_test_links_test_case_idx on public.requirement_test_links (test_case_id);

-- Both ends must be the owner's and in the link's project.
create function public.check_link_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.requirements r
    where r.id = new.requirement_id and r.project_id = new.project_id and r.owner_id = new.owner_id
  ) or not exists (
    select 1 from public.test_cases t
    where t.id = new.test_case_id and t.project_id = new.project_id and t.owner_id = new.owner_id
  ) then
    raise exception 'requirement and test case must belong to project % of the row owner',
      new.project_id using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger requirement_test_links_owner before insert or update on public.requirement_test_links
  for each row execute function public.check_project_owner();
create trigger requirement_test_links_project before insert or update on public.requirement_test_links
  for each row execute function public.check_link_project();

-- ---------------------------------------------------------------------------
-- RLS: owner only. Links are added and removed, never edited.
-- ---------------------------------------------------------------------------

alter table public.test_cases enable row level security;
create policy "test_cases: owner can select" on public.test_cases
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "test_cases: owner can insert" on public.test_cases
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "test_cases: owner can update" on public.test_cases
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "test_cases: owner can delete" on public.test_cases
  for delete to authenticated using ((select auth.uid()) = owner_id);

alter table public.requirement_test_links enable row level security;
create policy "requirement_test_links: owner can select" on public.requirement_test_links
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "requirement_test_links: owner can insert" on public.requirement_test_links
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "requirement_test_links: owner can delete" on public.requirement_test_links
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.test_cases, public.requirement_test_links from anon, authenticated;
grant select, insert, update, delete on table public.test_cases to authenticated;
grant select, insert, delete on table public.requirement_test_links to authenticated;
