-- Stage 1 foundation: projects, assets, requirements, bug reports, LLM usage, screenshots bucket.
-- Every table is owned by one user and protected by RLS on owner_id = auth.uid() (SPEC 3).

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create type public.platform as enum ('web', 'desktop', 'mobile');
create type public.severity as enum ('critical', 'major', 'minor', 'trivial');
create type public.priority as enum ('highest', 'high', 'medium', 'low', 'lowest');
create type public.llm_status as enum ('ok', 'error', 'rate_limited');

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text not null default '',
  platform public.platform not null default 'web',
  glossary jsonb not null default '[]'::jsonb check (jsonb_typeof(glossary) = 'array'),
  roles jsonb not null default '[]'::jsonb check (jsonb_typeof(roles) = 'array'),
  environments jsonb not null default '[]'::jsonb check (jsonb_typeof(environments) = 'array'),
  devices jsonb not null default '[]'::jsonb check (jsonb_typeof(devices) = 'array'),
  is_confidential boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_owner_id_idx on public.projects (owner_id);

-- ---------------------------------------------------------------------------
-- project_assets (screenshots; the file lives in Storage)
-- ---------------------------------------------------------------------------

create table public.project_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  storage_path text not null unique,
  caption text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Path must be {owner_id}/{project_id}/... so it matches the Storage policies.
  constraint project_assets_path_check
    check (storage_path like owner_id::text || '/' || project_id::text || '/%')
);

create index project_assets_project_id_idx on public.project_assets (project_id);

-- ---------------------------------------------------------------------------
-- requirements (SPEC 5.0)
-- ---------------------------------------------------------------------------

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  key text not null check (char_length(btrim(key)) between 1 and 64),
  title text not null check (char_length(title) between 1 and 300),
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keys are unique per project, case-insensitive.
create unique index requirements_project_key_idx on public.requirements (project_id, lower(key));

-- ---------------------------------------------------------------------------
-- bug_reports (SPEC 5.1)
-- ---------------------------------------------------------------------------

create table public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  raw_notes text not null default '',
  title text not null check (char_length(title) between 1 and 120),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  expected text not null default '',
  actual text not null default '',
  environment text not null default '',
  severity public.severity not null default 'major',
  priority public.priority not null default 'medium',
  notes_for_reporter jsonb not null default '[]'::jsonb
    check (jsonb_typeof(notes_for_reporter) = 'array'),
  asset_ids uuid[] not null default '{}',
  markdown text not null default '',
  generated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bug_reports_project_created_idx on public.bug_reports (project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- llm_usage (written by the llm Edge Function; read by Settings)
-- ---------------------------------------------------------------------------

create table public.llm_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Null for system.ping. Usage rows outlive a deleted project.
  project_id uuid references public.projects (id) on delete set null,
  task text not null,
  status public.llm_status not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  duration_ms integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index llm_usage_owner_created_idx on public.llm_usage (owner_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger project_assets_updated_at before update on public.project_assets
  for each row execute function public.set_updated_at();
create trigger requirements_updated_at before update on public.requirements
  for each row execute function public.set_updated_at();
create trigger bug_reports_updated_at before update on public.bug_reports
  for each row execute function public.set_updated_at();
create trigger llm_usage_updated_at before update on public.llm_usage
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Child rows must belong to a project of the same owner. RLS alone would let a
-- user insert a row pointing at someone else's project id, so check it.
-- ---------------------------------------------------------------------------

create function public.check_project_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p where p.id = new.project_id and p.owner_id = new.owner_id
  ) then
    raise exception 'project % does not belong to the row owner', new.project_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger project_assets_owner before insert or update on public.project_assets
  for each row execute function public.check_project_owner();
create trigger requirements_owner before insert or update on public.requirements
  for each row execute function public.check_project_owner();
create trigger bug_reports_owner before insert or update on public.bug_reports
  for each row execute function public.check_project_owner();
create trigger llm_usage_owner before insert or update on public.llm_usage
  for each row execute function public.check_project_owner();

-- ---------------------------------------------------------------------------
-- Row Level Security: owner only, for every table.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'project_assets', 'requirements', 'bug_reports', 'llm_usage']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: owner can select" on public.%1$I for select to authenticated using ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "%1$s: owner can insert" on public.%1$I for insert to authenticated with check ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "%1$s: owner can update" on public.%1$I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "%1$s: owner can delete" on public.%1$I for delete to authenticated using ((select auth.uid()) = owner_id)', t);
  end loop;
end;
$$;

-- Usage rows are an audit log: the client may read them, only the function writes them.
drop policy "llm_usage: owner can update" on public.llm_usage;
drop policy "llm_usage: owner can delete" on public.llm_usage;

-- ---------------------------------------------------------------------------
-- Storage: private bucket "screenshots", objects at {uid}/{projectId}/{uuid}.{ext}
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 4194304, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "screenshots: owner can select" on storage.objects
  for select to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "screenshots: owner can insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "screenshots: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "screenshots: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);
