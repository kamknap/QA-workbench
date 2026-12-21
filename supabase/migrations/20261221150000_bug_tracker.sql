-- Bug tracker (SPEC 5.1a, Stage 2): saved bug reports get a key (BUG-n) and a
-- status, and every status change is kept in bug_status_changes.

create type public.bug_status as enum (
  'new', 'in_progress', 'ready_for_retest', 'closed', 'reopened', 'rejected'
);

alter table public.bug_reports
  add column key text,
  add column status public.bug_status not null default 'new',
  add column status_changed_at timestamptz not null default now();

-- Existing reports get BUG-1, BUG-2, ... per project in creation order.
update public.bug_reports b
set key = 'BUG-' || n.rn, status_changed_at = b.created_at
from (
  select id, row_number() over (partition by project_id order by created_at, id) as rn
  from public.bug_reports
) n
where n.id = b.id;

alter table public.bug_reports
  alter column key set not null,
  add constraint bug_reports_key_format check (key ~ '^BUG-[0-9]+$');

create unique index bug_reports_project_key_idx on public.bug_reports (project_id, key);

-- ---------------------------------------------------------------------------
-- Status history: one row per change, written by a trigger so the client
-- cannot forget it.
-- ---------------------------------------------------------------------------

create table public.bug_status_changes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  bug_id uuid not null references public.bug_reports (id) on delete cascade,
  from_status public.bug_status,
  to_status public.bug_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bug_status_changes_bug_idx on public.bug_status_changes (bug_id, created_at);

create trigger bug_status_changes_owner before insert or update on public.bug_status_changes
  for each row execute function public.check_project_owner();

create function public.record_bug_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.bug_status_changes (owner_id, project_id, bug_id, from_status, to_status)
    values (new.owner_id, new.project_id, new.id, null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.bug_status_changes (owner_id, project_id, bug_id, from_status, to_status)
    values (new.owner_id, new.project_id, new.id, old.status, new.status);
  end if;
  return new;
end;
$$;

create function public.touch_bug_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at = now();
  end if;
  return new;
end;
$$;

create trigger bug_reports_status_touch before update on public.bug_reports
  for each row execute function public.touch_bug_status();
create trigger bug_reports_status_history after insert or update of status on public.bug_reports
  for each row execute function public.record_bug_status();

-- History for the reports that existed before this migration.
insert into public.bug_status_changes (owner_id, project_id, bug_id, from_status, to_status, created_at)
select owner_id, project_id, id, null, status, created_at from public.bug_reports;

-- RLS: owner only. Users read history; the trigger writes it (as the user, so
-- insert is granted), and nobody edits or deletes it.
alter table public.bug_status_changes enable row level security;
create policy "bug_status_changes: owner can select" on public.bug_status_changes
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "bug_status_changes: owner can insert" on public.bug_status_changes
  for insert to authenticated with check ((select auth.uid()) = owner_id);

revoke all on table public.bug_status_changes from anon, authenticated;
grant select, insert on table public.bug_status_changes to authenticated;
