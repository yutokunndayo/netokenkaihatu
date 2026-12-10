-- server-assistant initial Supabase schema
-- Lesson content remains versioned JSON in the repository. This schema stores
-- authenticated user state, lab capacity, allocations, and command execution data.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.profile_role as enum ('learner', 'admin');
create type public.progress_status as enum ('not_started', 'in_progress', 'completed');
create type public.learning_session_status as enum (
  'starting',
  'active',
  'ending',
  'ended',
  'failed',
  'expired'
);
create type public.lab_host_type as enum ('shared', 'personal');
create type public.lab_host_status as enum ('offline', 'online', 'maintenance', 'disabled');
create type public.vm_status as enum (
  'available',
  'allocating',
  'ready',
  'in_use',
  'releasing',
  'resetting',
  'error',
  'disabled'
);
create type public.vm_allocation_status as enum ('active', 'releasing', 'released', 'failed');
create type public.command_job_status as enum (
  'queued',
  'running',
  'succeeded',
  'failed',
  'timed_out',
  'cancelled'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Learner'
    check (char_length(display_name) between 1 and 50),
  app_role public.profile_role not null default 'learner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 100),
  status public.progress_status not null default 'not_started',
  current_step_id text check (current_step_id is null or char_length(current_step_id) <= 100),
  completed_step_ids text[] not null default '{}',
  xp_earned integer not null default 0 check (xp_earned between 0 and 1000000),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 100),
  status public.learning_session_status not null default 'starting',
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text check (end_reason is null or char_length(end_reason) <= 200),
  updated_at timestamptz not null default now()
);

create table public.lab_hosts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  host_type public.lab_host_type not null,
  owner_user_id uuid references auth.users (id) on delete set null,
  status public.lab_host_status not null default 'offline',
  capacity_vms smallint not null default 1 check (capacity_vms between 1 and 100),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lab_hosts_owner_matches_type check (
    (host_type = 'personal' and owner_user_id is not null)
    or (host_type = 'shared' and owner_user_id is null)
  )
);

create table public.vm_instances (
  id uuid primary key default gen_random_uuid(),
  lab_host_id uuid not null references public.lab_hosts (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  status public.vm_status not null default 'disabled',
  ssh_host text not null check (char_length(ssh_host) between 1 and 255),
  ssh_port integer not null default 22 check (ssh_port between 1 and 65535),
  ssh_username text not null check (char_length(ssh_username) between 1 and 64),
  credential_ref text check (credential_ref is null or char_length(credential_ref) <= 200),
  template_version text not null default 'v1'
    check (char_length(template_version) between 1 and 50),
  last_health_check_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lab_host_id, name)
);

comment on column public.vm_instances.credential_ref is
  'Reference to a secret in Vault or the worker secret store. Never store a password or private key here.';

create table public.vm_allocations (
  id uuid primary key default gen_random_uuid(),
  vm_instance_id uuid not null references public.vm_instances (id) on delete restrict,
  learning_session_id uuid not null references public.learning_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.vm_allocation_status not null default 'active',
  allocated_at timestamptz not null default now(),
  release_requested_at timestamptz,
  released_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.command_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  learning_session_id uuid not null references public.learning_sessions (id) on delete cascade,
  vm_allocation_id uuid not null references public.vm_allocations (id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 100),
  step_id text not null check (char_length(step_id) between 1 and 100),
  action_id text not null check (char_length(action_id) between 1 and 120),
  submitted_input text not null check (octet_length(submitted_input) between 1 and 512),
  status public.command_job_status not null default 'queued',
  claimed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  timeout_at timestamptz not null default (now() + interval '30 seconds'),
  worker_error_code text check (worker_error_code is null or char_length(worker_error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.command_jobs.action_id is
  'Allow-listed action identifier. The canonical shell command is owned by the worker and is never accepted from the browser.';

create table public.command_results (
  job_id uuid primary key references public.command_jobs (id) on delete cascade,
  exit_code integer check (exit_code is null or exit_code between 0 and 255),
  stdout text not null default '' check (octet_length(stdout) <= 65536),
  stderr text not null default '' check (octet_length(stderr) <= 65536),
  output_truncated boolean not null default false,
  duration_ms integer not null check (duration_ms between 0 and 300000),
  created_at timestamptz not null default now()
);

create unique index learning_sessions_one_live_per_user
  on public.learning_sessions (user_id)
  where status in ('starting', 'active', 'ending');

create unique index vm_allocations_one_live_per_vm
  on public.vm_allocations (vm_instance_id)
  where status in ('active', 'releasing');

create unique index vm_allocations_one_live_per_session
  on public.vm_allocations (learning_session_id)
  where status in ('active', 'releasing');

create index lesson_progress_user_updated
  on public.lesson_progress (user_id, updated_at desc);
create index learning_sessions_user_started
  on public.learning_sessions (user_id, started_at desc);
create index lab_hosts_status
  on public.lab_hosts (status);
create index vm_instances_host_status
  on public.vm_instances (lab_host_id, status);
create index vm_allocations_user_status
  on public.vm_allocations (user_id, status);
create index command_jobs_user_created
  on public.command_jobs (user_id, created_at desc);
create index command_jobs_worker_queue
  on public.command_jobs (created_at)
  where status = 'queued';

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger lesson_progress_set_updated_at
before update on public.lesson_progress
for each row execute function private.set_updated_at();

create trigger learning_sessions_set_updated_at
before update on public.learning_sessions
for each row execute function private.set_updated_at();

create trigger lab_hosts_set_updated_at
before update on public.lab_hosts
for each row execute function private.set_updated_at();

create trigger vm_instances_set_updated_at
before update on public.vm_instances
for each row execute function private.set_updated_at();

create trigger vm_allocations_set_updated_at
before update on public.vm_allocations
for each row execute function private.set_updated_at();

create trigger command_jobs_set_updated_at
before update on public.command_jobs
for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 'Learner'),
      50
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- Atomically claims one available VM. Personal hosts owned by the learner are
-- preferred, then the shared pool. Only the server-side service role may call it.
create or replace function public.claim_vm_for_session(p_session_id uuid)
returns public.vm_allocations
language plpgsql
security invoker
set search_path = ''
as $$
declare
  selected_session public.learning_sessions%rowtype;
  selected_vm public.vm_instances%rowtype;
  new_allocation public.vm_allocations%rowtype;
begin
  select *
  into selected_session
  from public.learning_sessions
  where id = p_session_id
    and status = 'starting'
  for update;

  if not found then
    raise exception 'SESSION_NOT_ALLOCATABLE' using errcode = 'P0001';
  end if;

  select vm.*
  into selected_vm
  from public.vm_instances as vm
  join public.lab_hosts as host on host.id = vm.lab_host_id
  where vm.status = 'available'
    and host.status = 'online'
    and (
      host.host_type = 'shared'
      or host.owner_user_id = selected_session.user_id
    )
  order by
    case when host.host_type = 'personal' then 0 else 1 end,
    vm.created_at
  for update of vm skip locked
  limit 1;

  if not found then
    raise exception 'NO_VM_AVAILABLE' using errcode = 'P0001';
  end if;

  update public.vm_instances
  set status = 'allocating'
  where id = selected_vm.id;

  insert into public.vm_allocations (
    vm_instance_id,
    learning_session_id,
    user_id,
    status
  )
  values (
    selected_vm.id,
    selected_session.id,
    selected_session.user_id,
    'active'
  )
  returning * into new_allocation;

  return new_allocation;
end;
$$;

revoke all on function public.claim_vm_for_session(uuid) from public, anon, authenticated;
grant execute on function public.claim_vm_for_session(uuid) to service_role;

alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.lab_hosts enable row level security;
alter table public.vm_instances enable row level security;
alter table public.vm_allocations enable row level security;
alter table public.command_jobs enable row level security;
alter table public.command_results enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.lesson_progress from anon, authenticated;
revoke all on table public.learning_sessions from anon, authenticated;
revoke all on table public.lab_hosts from anon, authenticated;
revoke all on table public.vm_instances from anon, authenticated;
revoke all on table public.vm_allocations from anon, authenticated;
revoke all on table public.command_jobs from anon, authenticated;
revoke all on table public.command_results from anon, authenticated;

grant all on table public.profiles to service_role;
grant all on table public.lesson_progress to service_role;
grant all on table public.learning_sessions to service_role;
grant all on table public.lab_hosts to service_role;
grant all on table public.vm_instances to service_role;
grant all on table public.vm_allocations to service_role;
grant all on table public.command_jobs to service_role;
grant all on table public.command_results to service_role;

grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;
grant select on table public.lesson_progress to authenticated;
grant select on table public.learning_sessions to authenticated;
grant select on table public.vm_allocations to authenticated;
grant select on table public.command_jobs to authenticated;
grant select on table public.command_results to authenticated;

create policy "Users can read their own profile"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id);

create policy "Users can update their own display name"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Users can read their own lesson progress"
on public.lesson_progress for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own learning sessions"
on public.learning_sessions for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own VM allocations"
on public.vm_allocations for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own command jobs"
on public.command_jobs for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read results for their own command jobs"
on public.command_results for select
to authenticated
using (
  exists (
    select 1
    from public.command_jobs as job
    where job.id = command_results.job_id
      and job.user_id = (select auth.uid())
  )
);
