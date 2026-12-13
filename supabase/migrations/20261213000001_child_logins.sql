-- Child space access created by the parent: identifier + 4-digit code (hashed).
-- Children never have an e-mail account. Only the backend (service role) reads these tables:
-- RLS is enabled with no client policy, so the PIN hash and session hashes are never exposed.

create table if not exists public.child_logins (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null unique references public.children(id) on delete cascade,
  login_id text not null unique check (login_id ~ '^[a-z0-9]+-[a-z0-9]+$'),
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.child_sessions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists child_sessions_child_idx on public.child_sessions(child_id);

alter table public.child_logins enable row level security;
alter table public.child_sessions enable row level security;
