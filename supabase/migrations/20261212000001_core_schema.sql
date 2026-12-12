-- =====================================================================
-- Core schema — web workstream (shared with AI workstream).
-- Educational inclusion platform. All demo data is fictional.
-- Medical information is isolated in child_medical_info (parent-only).
-- No BKT / mastery probabilities are stored anywhere.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Enumerations ----------------------------------------------
create type public.user_role as enum ('parent', 'teacher');
create type public.representation as enum (
  'standard_text', 'accessible_text', 'diagram', 'objects', 'audio', 'step_by_step', 'multimodal'
);
create type public.assistance_level as enum (
  'independent', 'repeated_instruction', 'hint', 'substantial_help', 'not_completed'
);
create type public.relationship_type as enum ('PREREQUISITE', 'SIMILAR_TO');
create type public.provenance as enum ('live', 'demo_fixture', 'teacher_edit', 'manual');

-- ---------- Users (combined users / parent_profiles / teacher_profiles) -
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  locale text not null default 'fr' check (locale in ('fr', 'ar')),
  school_name text,                      -- teacher only
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Children -----------------------------------------------------
create table public.children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  pseudonym text not null check (char_length(pseudonym) between 1 and 40),
  age smallint check (age between 4 and 16),
  grade text not null default '4e année primaire',
  preferred_language text not null default 'fr' check (preferred_language in ('fr', 'ar')),
  curriculum text not null default 'Programme tunisien',
  avatar text not null default 'owl',
  -- Strengths & interests (stated by the parent; NOT learning styles)
  interests text[] not null default '{}',
  strengths text[] not null default '{}',
  favorite_activities text[] not null default '{}',
  stated_content_preferences text[] not null default '{}',
  -- Consent
  share_educational_context boolean not null default false,
  share_observations boolean not null default true,
  consent_recorded_at timestamptz,
  -- Onboarding progress (resume later)
  onboarding_step smallint not null default 1,
  onboarding_completed boolean not null default false,
  profile_version integer not null default 1,
  current_objective_concept_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index children_parent_idx on public.children (parent_id);

-- Educational context — shareable with teachers only if consent is given.
create table public.child_educational_context (
  child_id uuid primary key references public.children (id) on delete cascade,
  known_barriers text[] not null default '{}',
  existing_accommodations text[] not null default '{}',
  specialist_recommendations text,
  observed_difficulties text,
  updated_at timestamptz not null default now()
);

-- Medical information — parent only, never shared, never printed.
create table public.child_medical_info (
  child_id uuid primary key references public.children (id) on delete cascade,
  disclosed_condition text,
  notes text,
  updated_at timestamptz not null default now()
);

-- Accessibility preferences — separate from performance and content preferences.
create table public.accessibility_preferences (
  child_id uuid primary key references public.children (id) on delete cascade,
  text_scale numeric(3,2) not null default 1.00 check (text_scale between 0.8 and 2.0),
  comfortable_spacing boolean not null default false,
  audio_enabled boolean not null default true,
  show_transcript boolean not null default true,
  reduced_motion boolean not null default false,
  quiet_mode boolean not null default false,
  high_contrast boolean not null default false,
  show_guide boolean not null default true,
  -- Accommodations that must never be removed by an adaptation
  required_accommodations text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------- Knowledge graph seed (owned by AI workstream, read by web) ----
create table public.educational_concepts (
  id text primary key,
  label_fr text not null,
  label_ar text,
  grade text not null,
  subject text not null,
  chapter text not null,
  description text not null,
  learning_objective text not null,
  difficulty_min smallint not null default 1,
  difficulty_max smallint not null default 3,
  created_at timestamptz not null default now()
);

create table public.concept_relationships (
  id bigint generated always as identity primary key,
  source_concept_id text not null references public.educational_concepts (id) on delete cascade,
  target_concept_id text not null references public.educational_concepts (id) on delete cascade,
  relationship public.relationship_type not null,
  rationale text not null,
  reviewed_by_expert boolean not null default false,
  unique (source_concept_id, target_concept_id, relationship),
  check (source_concept_id <> target_concept_id)
);

-- ---------- Resource library ---------------------------------------------
create table public.curriculum_resources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('approved_resource', 'teacher_exercise', 'ai_adaptation', 'ai_practice')),
  title text not null,
  grade text not null,
  subject text not null,
  chapter text not null,
  concept_id text references public.educational_concepts (id),
  learning_objective text not null,
  difficulty smallint not null default 1 check (difficulty between 1 and 5),
  language text not null default 'fr' check (language in ('fr', 'ar')),
  content jsonb not null default '{}'::jsonb,   -- structured exercise / lesson
  source_name text not null,
  source_reference text,
  usage_permission text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index curriculum_resources_concept_idx on public.curriculum_resources (concept_id, grade, subject);

create table public.resource_chunks (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.curriculum_resources (id) on delete cascade,
  concept_id text references public.educational_concepts (id),
  position integer not null default 0,
  content text not null
);
create index resource_chunks_concept_idx on public.resource_chunks (concept_id);

-- ---------- Classrooms -----------------------------------------------------
create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  grade text not null,
  subject text not null,
  school_year text not null default '2026-2027',
  created_at timestamptz not null default now()
);
create index classrooms_teacher_idx on public.classrooms (teacher_id);

create table public.classroom_memberships (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'removed', 'revoked')),
  invitation_id uuid,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index classroom_memberships_active_uniq
  on public.classroom_memberships (classroom_id, child_id) where status = 'active';
create index classroom_memberships_child_idx on public.classroom_memberships (child_id);

-- Invitation tokens are stored hashed (sha256). The child id is never in the token.
create table public.teacher_invitations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  code_hint text not null,             -- last 2 characters, for display only
  status text not null default 'active' check (status in ('active', 'used', 'revoked')),
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  classroom_id uuid references public.classrooms (id) on delete set null,
  revoked_at timestamptz,
  failed_attempts integer not null default 0,
  created_at timestamptz not null default now()
);
create index teacher_invitations_child_idx on public.teacher_invitations (child_id);

-- ---------- Assessment (supervised learning adventure) --------------------
create table public.assessment_items (
  id text primary key,
  concept_id text not null references public.educational_concepts (id),
  mission text not null,                   -- A, B, C, D
  representation public.representation not null,
  response_type text not null check (response_type in ('choice', 'count_objects', 'tap_region', 'short_answer', 'drag_drop')),
  difficulty smallint not null default 1,
  content jsonb not null,                  -- structured renderer spec (no answer here)
  expected_answer jsonb not null,          -- never sent to the child view
  created_at timestamptz not null default now()
);

create table public.assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  started_by uuid not null references public.profiles (id),
  concept_id text not null references public.educational_concepts (id),
  status text not null default 'in_progress' check (status in ('in_progress', 'paused', 'completed', 'abandoned')),
  item_order text[] not null,
  current_index integer not null default 0,
  settings jsonb not null default '{}'::jsonb,
  stated_preference text,
  parent_observation text,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index assessment_sessions_child_idx on public.assessment_sessions (child_id);

create table public.assessment_responses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.assessment_sessions (id) on delete cascade,
  item_id text not null references public.assessment_items (id),
  child_id uuid not null references public.children (id) on delete cascade,
  concept_id text not null,
  representation public.representation not null,
  difficulty smallint not null,
  -- 'skipped' / 'unclear' / 'break' are NOT failures
  outcome text not null check (outcome in ('correct', 'incorrect', 'skipped', 'unclear')),
  answer jsonb,
  attempts smallint not null default 1,
  help_requested boolean not null default false,
  instruction_replays smallint not null default 0,
  assistance public.assistance_level not null default 'independent',
  response_ms integer,                     -- recorded, never used as a penalty
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index assessment_responses_session_idx on public.assessment_responses (session_id);

-- ---------- Assignments ------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  subject text not null default 'Mathématiques',
  status text not null default 'draft' check (status in (
    'draft', 'extracting', 'extraction_failed', 'requires_review', 'verified', 'generating', 'in_review', 'published'
  )),
  source_file_path text,
  source_mime text,
  correction_file_path text,
  correction_mime text,
  manual_text text,
  manual_correction text,
  extraction jsonb,
  extraction_provenance public.provenance,
  extraction_error text,
  verified_at timestamptz,
  published_at timestamptz,
  due_date date,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assignments_classroom_idx on public.assignments (classroom_id);

create table public.assignment_items (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  position integer not null default 0,
  question text not null,
  instructions text,
  numbers jsonb not null default '[]'::jsonb,
  expected_answer text,
  correction_explanation text,
  concept_id text references public.educational_concepts (id),
  learning_objective text,
  difficulty smallint not null default 2 check (difficulty between 1 and 5),
  source_page integer,
  uncertain_fields text[] not null default '{}',
  locked boolean not null default false,   -- immutable after publication
  created_at timestamptz not null default now()
);
create index assignment_items_assignment_idx on public.assignment_items (assignment_id);

create table public.adapted_variants (
  id uuid primary key default gen_random_uuid(),
  -- assignment_id is null for practice exercises produced by the feedback loop
  -- or for adapted lessons requested by a parent from the resource library.
  assignment_id uuid references public.assignments (id) on delete cascade,
  assignment_item_id uuid references public.assignment_items (id) on delete cascade,
  resource_id uuid references public.curriculum_resources (id) on delete set null,
  child_id uuid not null references public.children (id) on delete cascade,
  title text,
  version integer not null default 1,
  is_current boolean not null default true,
  generation_mode text not null default 'adaptation' check (generation_mode in ('adaptation', 'equivalent_practice', 'progression')),
  status text not null default 'pending' check (status in (
    'pending', 'generating', 'requires_review', 'ready', 'failed', 'approved', 'published', 'rejected'
  )),
  representation public.representation,
  content jsonb,                -- AdaptedExercise contract v1 (structured, never HTML)
  validation jsonb,             -- validation report from AI service + web boundary checks
  rationale text,
  source_references jsonb not null default '[]'::jsonb,
  provenance public.provenance,
  profile_version integer,
  cache_key text,
  error text,
  recommendation_id uuid,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index adapted_variants_assignment_idx on public.adapted_variants (assignment_id, child_id);
create index adapted_variants_child_idx on public.adapted_variants (child_id, created_at desc);
create unique index adapted_variants_current_uniq
  on public.adapted_variants (assignment_id, child_id, coalesce(assignment_item_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_current and assignment_id is not null;

-- ---------- Confirmed results & observations -------------------------------
create table public.exercise_attempts (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  variant_id uuid references public.adapted_variants (id) on delete set null,
  assignment_id uuid references public.assignments (id) on delete set null,
  concept_id text not null references public.educational_concepts (id),
  representation public.representation not null,
  difficulty smallint not null,
  child_answer text,
  is_correct boolean,               -- null when not completed
  assistance public.assistance_level not null,
  completion_mode text not null check (completion_mode in ('digital', 'paper')),
  answer_source text not null default 'adult_entry' check (answer_source in ('adult_entry', 'child_digital', 'photo_extraction_confirmed')),
  confirmed_by uuid not null references public.profiles (id),
  confirmed_role public.user_role not null,
  observation text,
  idempotency_key text not null unique,   -- duplicates never distort observations
  created_at timestamptz not null default now()
);
create index exercise_attempts_child_idx on public.exercise_attempts (child_id, concept_id, created_at desc);

create table public.educational_recommendations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  action text not null check (action in (
    'KEEP_CURRENT_FORMAT', 'TRY_ALTERNATIVE_FORMAT', 'GENERATE_EQUIVALENT_PRACTICE', 'PRACTICE_PREREQUISITE',
    'CONTRAST_SIMILAR_CONCEPT', 'INCREASE_DIFFICULTY', 'ADVANCE_TO_NEXT_CONCEPT', 'REQUEST_TEACHER_REVIEW',
    'REQUEST_ADDITIONAL_OBSERVATION'
  )),
  target_concept_id text references public.educational_concepts (id),
  representation public.representation,
  difficulty smallint,
  supporting_observations jsonb not null default '[]'::jsonb,
  explanation text not null,
  requires_teacher_review boolean not null default false,
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'modified', 'rejected', 'superseded')),
  provenance public.provenance not null,
  contract_version text not null default 'v1',
  triggered_by_attempt uuid references public.exercise_attempts (id) on delete set null,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create index educational_recommendations_child_idx on public.educational_recommendations (child_id, created_at desc);

create table public.parent_teacher_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_role public.user_role not null,
  content text not null check (char_length(content) between 1 and 2000),
  context text,                     -- e.g. 'home', 'classroom', 'homework'
  concept_id text references public.educational_concepts (id),
  shared boolean not null default true,
  created_at timestamptz not null default now()
);
create index observations_child_idx on public.parent_teacher_observations (child_id, created_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_child_idx on public.messages (child_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_entity_idx on public.audit_events (entity, entity_id);

-- ---------- Format observations (derived, always consistent with attempts) ---
-- Observed counts per child / concept / representation. Not a learning style.
create view public.format_observations
with (security_invoker = true) as
select
  child_id,
  concept_id,
  representation,
  difficulty,
  count(*)::int as attempts,
  count(*) filter (where is_correct and assistance = 'independent')::int as independent_successes,
  count(*) filter (where is_correct and assistance <> 'independent')::int as assisted_successes,
  count(*) filter (where is_correct = false)::int as unsuccessful,
  count(*) filter (where assistance in ('hint', 'substantial_help'))::int as needed_help,
  max(created_at) as last_observed_at
from public.exercise_attempts
group by child_id, concept_id, representation, difficulty;

-- ---------- updated_at triggers ------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger children_touch before update on public.children for each row execute function public.touch_updated_at();
create trigger assignments_touch before update on public.assignments for each row execute function public.touch_updated_at();
create trigger variants_touch before update on public.adapted_variants for each row execute function public.touch_updated_at();
create trigger sessions_touch before update on public.assessment_sessions for each row execute function public.touch_updated_at();

-- Published original items are immutable (explicit revisions only).
create or replace function public.protect_locked_items() returns trigger
language plpgsql as $$
begin
  if old.locked and (new.question is distinct from old.question
      or new.expected_answer is distinct from old.expected_answer
      or new.source_page is distinct from old.source_page) then
    raise exception 'assignment item % is locked after publication; create a revision', old.id;
  end if;
  return new;
end $$;
create trigger assignment_items_lock before update on public.assignment_items
  for each row execute function public.protect_locked_items();

-- Prevent cycles in the PREREQUISITE subgraph (SIMILAR_TO edges are ignored).
create or replace function public.prevent_prerequisite_cycle() returns trigger
language plpgsql as $$
declare has_cycle boolean;
begin
  if new.relationship <> 'PREREQUISITE' then return new; end if;
  with recursive reach(node) as (
    select new.target_concept_id
    union
    select r.target_concept_id from public.concept_relationships r
      join reach on r.source_concept_id = reach.node
     where r.relationship = 'PREREQUISITE'
  )
  select exists(select 1 from reach where node = new.source_concept_id) into has_cycle;
  if has_cycle then
    raise exception 'prerequisite cycle detected: % -> %', new.source_concept_id, new.target_concept_id;
  end if;
  return new;
end $$;
create trigger concept_relationships_acyclic before insert or update on public.concept_relationships
  for each row execute function public.prevent_prerequisite_cycle();

-- Auto-create profile on sign-up from user metadata (role chosen at registration).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, display_name, locale)
  values (
    new.id,
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'parent'),
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'fr')
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
