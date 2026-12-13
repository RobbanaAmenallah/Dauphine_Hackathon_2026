-- =====================================================================
-- Initial educational assessment v2 — "Le monde des découvertes".
-- Extends the existing assessment tables (no rebuild). Educational
-- observations only: no score, no mastery probability, no clinical label.
-- =====================================================================

-- ---------- Session extensions -------------------------------------------
alter table public.assessment_sessions
  add column if not exists engine_version text not null default 'v1',
  add column if not exists display_mode text not null default 'adventure' check (display_mode in ('adventure', 'calm')),
  add column if not exists interaction_mode text not null default 'tap' check (interaction_mode in ('tap', 'drag', 'keyboard', 'adult_assisted')),
  add column if not exists calibration jsonb not null default '{}'::jsonb,
  add column if not exists comfort_preferences jsonb not null default '{}'::jsonb,
  -- Server-held current activity INCLUDING its expected response. Never returned to the client.
  add column if not exists current_activity jsonb,
  add column if not exists decision_log jsonb not null default '[]'::jsonb,
  add column if not exists active_seconds integer not null default 0,
  add column if not exists paused_at timestamptz;

alter table public.assessment_sessions alter column item_order set default '{}';

-- ---------- Parent educational questionnaire (steps A–F) -----------------
create table if not exists public.parent_questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null unique references public.children (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  current_step smallint not null default 1 check (current_step between 1 and 7),
  completed boolean not null default false,
  -- { context:{}, school_difficulties:[], strengths:{}, accessibility:[], autonomy:{}, priorities:[] }
  answers jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------- Activity-level observations ----------------------------------
create table if not exists public.assessment_observations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.assessment_sessions (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  world_id text not null,
  mission_id text not null,
  activity_id text not null,
  activity_type text not null,
  educational_domain text not null,
  learning_objective text not null,
  presentation_format text not null,
  difficulty smallint not null,
  child_response jsonb,
  expected_response jsonb,
  is_correct boolean,                       -- null when not objectively applicable / not attempted
  attempts smallint not null default 1,
  instruction_replays smallint not null default 0,
  assistance_level text not null default 'none'
    check (assistance_level in ('none', 'clarification', 'hint', 'substantial', 'adult_answer')),
  interaction_method text not null default 'tap',
  applied_accommodations text[] not null default '{}',
  parent_observation text,
  completion_status text not null check (completion_status in (
    'completed_independently', 'completed_after_clarification', 'completed_with_hint',
    'completed_with_substantial_assistance', 'answer_supplied_by_adult', 'skipped',
    'not_completed', 'not_applicable', 'not_assessed')),
  response_ms integer,                      -- contextual only, never a penalty
  details jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists assessment_observations_session_idx on public.assessment_observations (session_id);
create index if not exists assessment_observations_child_idx on public.assessment_observations (child_id);

-- ---------- Individual learning profiles (baseline kept, current evolves) -
create table if not exists public.individual_learning_profiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  session_id uuid references public.assessment_sessions (id) on delete set null,
  kind text not null check (kind in ('initial_baseline', 'current')),
  version integer not null default 1,
  profile jsonb not null,
  generated_by text not null default 'deterministic',   -- deterministic | deterministic+ai
  parent_validated_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists ilp_baseline_once on public.individual_learning_profiles (session_id) where kind = 'initial_baseline';
create index if not exists ilp_child_idx on public.individual_learning_profiles (child_id, kind, version desc);

-- Baselines are historical records: never updated after creation.
create or replace function public.protect_baseline_profile() returns trigger language plpgsql as $$
begin
  if old.kind = 'initial_baseline' and (new.profile is distinct from old.profile) then
    raise exception 'initial baseline profile is immutable';
  end if;
  return new;
end $$;
drop trigger if exists ilp_protect_baseline on public.individual_learning_profiles;
create trigger ilp_protect_baseline before update on public.individual_learning_profiles
  for each row execute function public.protect_baseline_profile();

-- ---------- Reports (private storage, versioned) --------------------------
create table if not exists public.assessment_reports (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  session_id uuid references public.assessment_sessions (id) on delete set null,
  profile_id uuid references public.individual_learning_profiles (id) on delete set null,
  report_type text not null check (report_type in ('parent_full', 'teacher_summary')),
  language text not null check (language in ('fr', 'ar')),
  version integer not null default 1,
  version_label text not null,
  storage_path text not null,               -- private bucket "reports"
  pages integer,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index if not exists assessment_reports_child_idx on public.assessment_reports (child_id, report_type, language);

create table if not exists public.report_sharing_permissions (
  child_id uuid primary key references public.children (id) on delete cascade,
  share_teacher_summary boolean not null default false,
  -- sections the parent authorises in the teacher summary
  sections text[] not null default '{context,strengths,objectives,accommodations,representations,assistance,classroom}',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- ---------- RLS (defence in depth; the API also enforces authorization) ---
alter table public.parent_questionnaire_responses enable row level security;
alter table public.assessment_observations enable row level security;
alter table public.individual_learning_profiles enable row level security;
alter table public.assessment_reports enable row level security;
alter table public.report_sharing_permissions enable row level security;

create policy questionnaire_parent on public.parent_questionnaire_responses for all
  using (public.is_parent_of(child_id)) with check (public.is_parent_of(child_id));
create policy observations_v2_parent on public.assessment_observations for select using (public.is_parent_of(child_id));
create policy ilp_parent on public.individual_learning_profiles for select using (public.is_parent_of(child_id));
create policy reports_parent on public.assessment_reports for select using (public.is_parent_of(child_id));
create policy reports_teacher_summary on public.assessment_reports for select using (
  report_type = 'teacher_summary' and public.is_teacher_of(child_id)
  and exists (select 1 from public.report_sharing_permissions p where p.child_id = assessment_reports.child_id and p.share_teacher_summary)
);
create policy sharing_parent on public.report_sharing_permissions for all
  using (public.is_parent_of(child_id)) with check (public.is_parent_of(child_id));

insert into storage.buckets (id, name, public) values ('reports', 'reports', false) on conflict (id) do nothing;
