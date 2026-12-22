-- Requirement Reviewer history (SPEC 3, 5.5; Stage 3). Every review is saved by
-- the client after the llm function answers.

create table public.requirement_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  -- The saved requirement that was reviewed; null for pasted text or after the requirement is deleted.
  requirement_id uuid references public.requirements (id) on delete set null,
  input_text text not null check (char_length(input_text) between 1 and 8000),
  -- Validated requirements.review output: {issues, suggestedAcceptanceCriteria, testabilityScore, ...}
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  -- Copied from the result for the requirement list badge and sorting.
  testability_score smallint not null check (testability_score between 1 and 5),
  output_language text not null default 'en' check (output_language in ('en', 'pl')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index requirement_reviews_project_idx on public.requirement_reviews (project_id, created_at desc);
create index requirement_reviews_requirement_idx on public.requirement_reviews (requirement_id);

-- A linked requirement must be the owner's and in the review's project.
create function public.check_review_requirement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.requirement_id is not null and not exists (
    select 1 from public.requirements r
    where r.id = new.requirement_id and r.project_id = new.project_id and r.owner_id = new.owner_id
  ) then
    raise exception 'requirement must belong to project % of the row owner', new.project_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger requirement_reviews_updated_at before update on public.requirement_reviews
  for each row execute function public.set_updated_at();
create trigger requirement_reviews_owner before insert or update on public.requirement_reviews
  for each row execute function public.check_project_owner();
create trigger requirement_reviews_requirement before insert or update on public.requirement_reviews
  for each row execute function public.check_review_requirement();

alter table public.requirement_reviews enable row level security;
create policy "requirement_reviews: owner can select" on public.requirement_reviews
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "requirement_reviews: owner can insert" on public.requirement_reviews
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "requirement_reviews: owner can update" on public.requirement_reviews
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "requirement_reviews: owner can delete" on public.requirement_reviews
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (new Supabase projects grant nothing by default).
revoke all on table public.requirement_reviews from anon, authenticated;
grant select, insert, update, delete on table public.requirement_reviews to authenticated;
