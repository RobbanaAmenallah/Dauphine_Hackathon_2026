-- =====================================================================
-- Row Level Security. Defence in depth: the FastAPI backend also enforces
-- authorization explicitly before every privileged operation.
-- =====================================================================

create or replace function public.is_parent_of(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.children c where c.id = p_child and c.parent_id = auth.uid());
$$;

create or replace function public.is_teacher_of(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classroom_memberships m
      join public.classrooms k on k.id = m.classroom_id
     where m.child_id = p_child and m.status = 'active' and k.teacher_id = auth.uid()
  );
$$;

create or replace function public.can_access_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_parent_of(p_child) or public.is_teacher_of(p_child);
$$;

create or replace function public.owns_classroom(p_classroom uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classrooms k where k.id = p_classroom and k.teacher_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.child_educational_context enable row level security;
alter table public.child_medical_info enable row level security;
alter table public.accessibility_preferences enable row level security;
alter table public.educational_concepts enable row level security;
alter table public.concept_relationships enable row level security;
alter table public.curriculum_resources enable row level security;
alter table public.resource_chunks enable row level security;
alter table public.classrooms enable row level security;
alter table public.classroom_memberships enable row level security;
alter table public.teacher_invitations enable row level security;
alter table public.assessment_items enable row level security;
alter table public.assessment_sessions enable row level security;
alter table public.assessment_responses enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_items enable row level security;
alter table public.adapted_variants enable row level security;
alter table public.exercise_attempts enable row level security;
alter table public.educational_recommendations enable row level security;
alter table public.parent_teacher_observations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_events enable row level security;

-- Profiles: own profile; counterparts connected through a shared child (names only via API).
create policy profiles_self_select on public.profiles for select using (id = auth.uid());
create policy profiles_self_update on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));

-- Children
create policy children_select on public.children for select using (public.can_access_child(id));
create policy children_insert on public.children for insert with check (parent_id = auth.uid());
create policy children_update on public.children for update using (parent_id = auth.uid()) with check (parent_id = auth.uid());
create policy children_delete on public.children for delete using (parent_id = auth.uid());

-- Educational context: parent full; teacher read only with consent.
create policy edu_ctx_parent on public.child_educational_context for all
  using (public.is_parent_of(child_id)) with check (public.is_parent_of(child_id));
create policy edu_ctx_teacher on public.child_educational_context for select using (
  public.is_teacher_of(child_id)
  and exists (select 1 from public.children c where c.id = child_id and c.share_educational_context)
);

-- Medical info: parent ONLY.
create policy medical_parent_only on public.child_medical_info for all
  using (public.is_parent_of(child_id)) with check (public.is_parent_of(child_id));

-- Accessibility preferences: parent write, teacher read.
create policy a11y_parent on public.accessibility_preferences for all
  using (public.is_parent_of(child_id)) with check (public.is_parent_of(child_id));
create policy a11y_teacher_read on public.accessibility_preferences for select using (public.is_teacher_of(child_id));

-- Curriculum reference data: readable by any authenticated adult.
create policy concepts_read on public.educational_concepts for select to authenticated using (true);
create policy relationships_read on public.concept_relationships for select to authenticated using (true);
create policy resources_read on public.curriculum_resources for select to authenticated using (
  kind = 'approved_resource' or created_by = auth.uid()
);
create policy chunks_read on public.resource_chunks for select to authenticated using (true);
-- Assessment items contain expected answers: no direct client access (served via API without answers).

-- Classrooms
create policy classrooms_teacher on public.classrooms for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy classrooms_parent_read on public.classrooms for select using (
  exists (select 1 from public.classroom_memberships m join public.children c on c.id = m.child_id
          where m.classroom_id = classrooms.id and m.status = 'active' and c.parent_id = auth.uid())
);
create policy memberships_read on public.classroom_memberships for select using (
  public.owns_classroom(classroom_id) or public.is_parent_of(child_id)
);
-- Membership creation happens only through the invitation redemption API (service role).

-- Invitations: parent sees own; token hashes are never returned by the API.
create policy invitations_parent on public.teacher_invitations for select using (created_by = auth.uid());

-- Assessment sessions / responses
create policy sessions_access on public.assessment_sessions for select using (public.can_access_child(child_id));
create policy responses_access on public.assessment_responses for select using (public.can_access_child(child_id));

-- Assignments
create policy assignments_teacher on public.assignments for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy assignments_parent_read on public.assignments for select using (
  status = 'published' and exists (
    select 1 from public.adapted_variants v
     where v.assignment_id = assignments.id and v.status = 'published' and public.is_parent_of(v.child_id))
);
create policy assignment_items_teacher on public.assignment_items for all using (
  exists (select 1 from public.assignments a where a.id = assignment_id and a.teacher_id = auth.uid())
);

-- Variants: teacher of the assignment; parent only once published.
create policy variants_teacher on public.adapted_variants for all using (
  exists (select 1 from public.assignments a where a.id = assignment_id and a.teacher_id = auth.uid())
);
create policy variants_parent_read on public.adapted_variants for select using (
  public.is_parent_of(child_id) and (status = 'published' or (assignment_id is null and status in ('ready', 'approved')))
);
create policy variants_teacher_practice on public.adapted_variants for select using (
  assignment_id is null and public.is_teacher_of(child_id)
);

-- Attempts / recommendations / observations
create policy attempts_read on public.exercise_attempts for select using (public.can_access_child(child_id));
create policy recommendations_read on public.educational_recommendations for select using (public.can_access_child(child_id));
create policy observations_read on public.parent_teacher_observations for select using (
  author_id = auth.uid() or (shared and public.can_access_child(child_id))
);
create policy observations_insert on public.parent_teacher_observations for insert with check (
  author_id = auth.uid() and public.can_access_child(child_id)
);

-- Messages / notifications
create policy messages_participants on public.messages for select using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy notifications_owner on public.notifications for select using (user_id = auth.uid());
create policy notifications_owner_update on public.notifications for update using (user_id = auth.uid());
-- audit_events: no client policies (service role only).

-- ---------- Private storage buckets ----------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('assignment-sources', 'assignment-sources', false, 10485760,
   array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
  ('answer-photos', 'answer-photos', false, 10485760,
   array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
-- No storage policies for clients: uploads/downloads go through the API using
-- the service role and short-lived signed URLs after server-side authorization.
