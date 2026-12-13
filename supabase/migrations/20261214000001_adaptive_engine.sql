-- Adaptive engine (BKT + rule-based decisions + dual RAG metadata). Additive only: no destructive statement.
create extension if not exists vector;

create table if not exists public.adaptive_learners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  child_id uuid references public.children (id) on delete set null,
  label text not null,
  is_fictional boolean not null default false,
  profile jsonb not null,                    -- LearnerProfile (requirements / preferences kept separate)
  created_at timestamptz not null default now()
);
create table if not exists public.adaptive_exercises (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  skill_id text not null, representation text not null, difficulty smallint not null,
  operands jsonb not null, role text not null, origin_exercise_id uuid,
  status text not null default 'open' check (status in ('open','answered','pending_signoff','rejected')),
  spec jsonb not null, validation jsonb, plan jsonb, provenance text not null,
  created_at timestamptz not null default now()
);
create index if not exists adaptive_exercises_learner_idx on public.adaptive_exercises (learner_id, status);
-- Answer keys are isolated: RLS enabled with NO policy => only the server (service key) can read them.
create table if not exists public.adaptive_exercise_keys (
  exercise_id uuid primary key references public.adaptive_exercises (id) on delete cascade,
  expected_answer text not null
);
create table if not exists public.learner_mastery (
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  skill_id text not null,
  mastery double precision not null check (mastery >= 0 and mastery <= 1),
  params jsonb not null, n_counted integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (learner_id, skill_id)
);
create table if not exists public.adaptive_attempts (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  exercise_id uuid not null references public.adaptive_exercises (id) on delete cascade,
  skill_id text not null, seq integer not null,
  correct boolean, grading_status text not null check (grading_status in ('validated','needs_human_review')),
  representation text not null, difficulty smallint not null,
  hints_used integer not null default 0, solution_revealed boolean not null default false,
  counted_in_bkt boolean not null,
  child_answer text, mastery_before double precision, p_correct_predicted double precision, mastery_after double precision,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  unique (learner_id, skill_id, seq)
);
create table if not exists public.adaptation_decisions (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  attempt_id uuid not null unique references public.adaptive_attempts (id) on delete cascade,
  action text not null, rule_id text not null, decision jsonb not null, trace jsonb not null,
  next_exercise_id uuid, created_at timestamptz not null default now()
);
-- Knowledge bases (schema prepared for pgvector; runtime currently uses the in-process cosine store).
create table if not exists public.kb_chunks (
  id text not null, kb text not null check (kb in ('pedagogical','accessibility')),
  content text not null, source text not null, metadata jsonb not null default '{}',
  embedding_model text not null, embedding vector(1024),
  primary key (kb, id)
);

alter table public.adaptive_learners enable row level security;
alter table public.adaptive_exercises enable row level security;
alter table public.adaptive_exercise_keys enable row level security;
alter table public.learner_mastery enable row level security;
alter table public.adaptive_attempts enable row level security;
alter table public.adaptation_decisions enable row level security;
alter table public.kb_chunks enable row level security;

create policy adaptive_learners_owner on public.adaptive_learners for select using (
  owner_id = auth.uid() or child_id in (select id from public.children where parent_id = auth.uid()));
create policy adaptive_exercises_read on public.adaptive_exercises for select using (
  learner_id in (select id from public.adaptive_learners));  -- inherits adaptive_learners RLS
create policy learner_mastery_read on public.learner_mastery for select using (learner_id in (select id from public.adaptive_learners));
create policy adaptive_attempts_read on public.adaptive_attempts for select using (learner_id in (select id from public.adaptive_learners));
create policy adaptation_decisions_read on public.adaptation_decisions for select using (learner_id in (select id from public.adaptive_learners));
create policy kb_chunks_read on public.kb_chunks for select using (auth.role() = 'authenticated');
-- All writes go through the backend (service key) which enforces authorization and BKT atomicity.


-- ===== Professional space (pédopsychiatre / ergothérapeute): consent-gated oversight =====
alter type public.user_role add value if not exists 'professional';
alter table public.profiles add column if not exists specialty text;

create table if not exists public.professional_access (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  professional_id uuid not null references public.profiles (id) on delete cascade,
  scopes text[] not null default '{progress}',
  granted_by uuid not null references public.profiles (id),
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now(), revoked_at timestamptz
);
create unique index if not exists professional_access_active_uniq on public.professional_access (child_id, professional_id) where status = 'active';
create table if not exists public.adaptive_controls (
  learner_id uuid primary key references public.adaptive_learners (id) on delete cascade,
  adaptation_paused boolean not null default false,
  forced_representation text check (forced_representation in ('abstract_text','visual_objects','step_sequence','diagram')),
  max_difficulty smallint check (max_difficulty between 1 and 3),
  require_signoff boolean not null default false,
  note text, updated_by uuid references public.profiles (id), updated_at timestamptz not null default now()
);
create table if not exists public.professional_reviews (
  decision_id uuid primary key references public.adaptation_decisions (id) on delete cascade,
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  professional_id uuid not null references public.profiles (id),
  verdict text not null check (verdict in ('endorse','override','flag')), note text,
  created_at timestamptz not null default now()
);
create table if not exists public.professional_notes (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  professional_id uuid not null references public.profiles (id),
  professional_name text, kind text not null check (kind in ('recommendation','observation','profile_change_request')),
  text text not null, created_at timestamptz not null default now()
);
alter table public.professional_access enable row level security;
alter table public.adaptive_controls enable row level security;
alter table public.professional_reviews enable row level security;
alter table public.professional_notes enable row level security;
create policy pro_access_parent on public.professional_access for select using (
  professional_id = auth.uid() or child_id in (select id from public.children where parent_id = auth.uid()));
create policy pro_notes_read on public.professional_notes for select using (
  professional_id = auth.uid() or child_id in (select id from public.children where parent_id = auth.uid()));
-- A professional reads adaptive data only through the backend while an ACTIVE consent exists; writes go through the backend.
create policy adaptive_learners_pro on public.adaptive_learners for select using (
  child_id in (select child_id from public.professional_access where professional_id = auth.uid() and status = 'active'));

-- ===== Module 1: textbooks =====
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  classroom_id uuid references public.classrooms (id) on delete set null,
  title text not null, filename text not null, sha256 text not null, version integer not null default 1,
  storage_path text not null, page_count integer, status text not null default 'processing' check (status in ('processing','ready','failed')),
  metadata jsonb, parse_info jsonb, tree jsonb, error text, created_at timestamptz not null default now(),
  unique (owner_id, sha256)
);
create table if not exists public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  kind text not null, steps jsonb not null default '[]', status text not null default 'running', created_at timestamptz not null default now()
);
create table if not exists public.personalized_contents (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  learner_id uuid not null references public.adaptive_learners (id) on delete cascade,
  section_id text not null, content jsonb not null, validation jsonb not null,
  status text not null default 'pending_teacher_approval' check (status in ('pending_teacher_approval','approved','rejected')),
  version integer not null default 1, is_current boolean not null default true, provenance text not null,
  reviewed_by uuid references public.profiles (id), reviewed_at timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists personalized_current_uniq on public.personalized_contents (book_id, learner_id, section_id) where is_current;
alter table public.books enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.personalized_contents enable row level security;
create policy books_owner on public.books for select using (owner_id = auth.uid());
create policy jobs_owner on public.generation_jobs for select using (book_id in (select id from public.books));
create policy personalized_read on public.personalized_contents for select using (
  book_id in (select id from public.books) or (status = 'approved' and learner_id in (select id from public.adaptive_learners)));
-- Private storage bucket 'textbooks' must be created with public=false (storage.buckets) — writes via backend only.
