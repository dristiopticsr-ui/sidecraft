-- BREVIMO NEXTMOVE — Production Database Schema & Row Level Security
-- Target: Supabase PostgreSQL (uses existing public.profiles & private.is_admin())
-- Privacy: Never stores exact DOB, Aadhaar, PAN, UPI PIN, bank details, or passwords.
-- Integrity: Separates verified official opportunities from community submissions; zero mock listings.

-- 1. Official & Verified Sources Registry
create table if not exists public.nm_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  base_url text not null check (base_url ~ '^https?://[^[:space:]]+$' and char_length(base_url) <= 500),
  source_type text not null default 'official_portal'
    check (source_type in ('government_portal', 'university', 'company_careers', 'scholarship_portal', 'recognized_organizer', 'official_portal')),
  collection_method text not null default 'manual_curation'
    check (collection_method in ('manual_curation', 'official_api', 'rss_feed', 'partner_submission')),
  update_frequency text not null default 'weekly'
    check (char_length(btrim(update_frequency)) between 2 and 60),
  limitations text check (limitations is null or char_length(limitations) <= 600),
  robots_checked boolean not null default false,
  is_active boolean not null default true,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Organizations Directory
create table if not exists public.nm_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  org_type text not null default 'company'
    check (org_type in ('government', 'university', 'company', 'nonprofit', 'creator_network', 'community', 'other')),
  official_website text check (official_website is null or (official_website ~ '^https?://[^[:space:]]+$' and char_length(official_website) <= 500)),
  verified_domain text check (verified_domain is null or char_length(btrim(verified_domain)) <= 200),
  verification_status text not null default 'unverified'
    check (verification_status in ('verified_official', 'reviewed', 'unverified')),
  state_or_region text check (state_or_region is null or char_length(state_or_region) <= 80),
  country text not null default 'India' check (char_length(btrim(country)) between 2 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Opportunities (Opportunity Radar)
create table if not exists public.nm_opportunities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 3 and 120),
  title text not null check (char_length(btrim(title)) between 4 and 180),
  organization_id uuid references public.nm_organizations(id) on delete set null,
  organization_name text not null check (char_length(btrim(organization_name)) between 2 and 140),
  category text not null
    check (category in ('internship', 'entry_level_job', 'scholarship', 'hackathon_competition', 'free_course', 'creator_opportunity', 'student_program', 'fellowship')),
  work_mode text not null default 'not_specified'
    check (work_mode in ('not_specified', 'remote', 'in_person', 'hybrid', 'online_self_paced')),
  location_city text check (location_city is null or char_length(location_city) <= 80),
  location_state text check (location_state is null or char_length(location_state) <= 80),
  is_pan_india boolean not null default false,
  education_levels text[] not null default '{}',
  min_age smallint check (min_age is null or (min_age between 13 and 30)),
  eligibility_summary text not null check (char_length(btrim(eligibility_summary)) between 10 and 1200),
  stipend_or_benefit text check (stipend_or_benefit is null or char_length(stipend_or_benefit) <= 240),
  is_paid boolean,
  required_skills text[] not null default '{}',
  application_url text not null check (application_url ~ '^https?://[^[:space:]]+$' and char_length(application_url) <= 600),
  source_id uuid references public.nm_sources(id) on delete set null,
  source_name text not null check (char_length(btrim(source_name)) between 2 and 120),
  source_url text check (source_url is null or (source_url ~ '^https?://[^[:space:]]+$' and char_length(source_url) <= 600)),
  origin_type text not null default 'official_curated'
    check (origin_type in ('official_curated', 'community_submitted')),
  verification_status text not null default 'unverified'
    check (verification_status in ('verified_official', 'community_reviewed', 'unverified', 'flagged', 'removed')),
  listing_status text not null default 'active'
    check (listing_status in ('draft', 'active', 'closing_soon', 'expired', 'archived', 'removed')),
  deadline_at timestamptz,
  is_rolling boolean not null default false,
  last_checked_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nm_opportunities_status_deadline_idx
  on public.nm_opportunities (listing_status, deadline_at asc nulls last);
create index if not exists nm_opportunities_category_idx
  on public.nm_opportunities (category, work_mode);
create index if not exists nm_opportunities_skills_gin_idx
  on public.nm_opportunities using gin (required_skills);
create index if not exists nm_opportunities_edu_gin_idx
  on public.nm_opportunities using gin (education_levels);

-- 4. User Preferences (Age-aware, minimal data, no DOB or ID numbers)
create table if not exists public.nm_user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  education_level text check (education_level is null or education_level in ('school_10_12', 'diploma', 'undergraduate', 'postgraduate', 'recent_graduate', 'self_taught')),
  broad_interests text[] not null default '{}',
  skills text[] not null default '{}',
  preferred_categories text[] not null default '{}',
  preferred_work_modes text[] not null default '{}',
  broad_location text check (broad_location is null or char_length(broad_location) <= 80),
  consent_ai_matching boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 5. Saved Opportunities
create table if not exists public.nm_saved_opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opportunity_id uuid not null references public.nm_opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, opportunity_id)
);

create index if not exists nm_saved_opportunities_user_idx
  on public.nm_saved_opportunities (user_id, created_at desc);

-- 6. Application & Deadline Tracker (Private to user)
create table if not exists public.nm_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opportunity_id uuid references public.nm_opportunities(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 2 and 180),
  organization_name text not null check (char_length(btrim(organization_name)) between 1 and 140),
  application_url text check (application_url is null or (application_url ~ '^https?://[^[:space:]]+$' and char_length(application_url) <= 600)),
  deadline_at timestamptz,
  status text not null default 'saved'
    check (status in ('saved', 'preparing', 'submitted', 'interview', 'offer', 'rejected', 'withdrawn')),
  interview_stage text check (interview_stage is null or char_length(interview_stage) <= 120),
  notes text check (notes is null or char_length(notes) <= 3000),
  reminder_days_before smallint not null default 3 check (reminder_days_before between 0 and 30),
  reminder_consent boolean not null default false,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nm_applications_user_deadline_idx
  on public.nm_applications (user_id, deadline_at asc nulls last);

-- 7. Saved Skill-to-Opportunity Roadmaps (Private to user)
create table if not exists public.nm_roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opportunity_id uuid references public.nm_opportunities(id) on delete set null,
  target_title text not null check (char_length(btrim(target_title)) between 2 and 180),
  current_level text not null default 'beginner' check (current_level in ('beginner', 'intermediate', 'advanced')),
  weekly_hours smallint not null default 6 check (weekly_hours between 1 and 50),
  roadmap_json jsonb not null check (jsonb_typeof(roadmap_json) = 'object' and pg_column_size(roadmap_json) <= 32768),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nm_roadmaps_user_idx
  on public.nm_roadmaps (user_id, updated_at desc);

-- 8. Scam Shield Reports (Moderation Queue)
create table if not exists public.nm_scam_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references auth.users(id) on delete set null,
  submitted_url text check (submitted_url is null or char_length(submitted_url) <= 600),
  submitted_domain text check (submitted_domain is null or char_length(submitted_domain) <= 200),
  risk_level text not null default 'caution_signals'
    check (risk_level in ('low_signals', 'caution_signals', 'high_warning_signs')),
  signals_json jsonb not null default '[]'::jsonb check (jsonb_typeof(signals_json) = 'array' and pg_column_size(signals_json) <= 8192),
  summary_note text not null check (char_length(btrim(summary_note)) between 10 and 1500),
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'reviewed', 'dismissed', 'actioned')),
  created_at timestamptz not null default now()
);

create index if not exists nm_scam_reports_status_idx
  on public.nm_scam_reports (moderation_status, created_at desc);

-- 9. Community Opportunity Submissions (Moderated before publishing)
create table if not exists public.nm_opportunity_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 4 and 180),
  organization_name text not null check (char_length(btrim(organization_name)) between 2 and 140),
  category text not null
    check (category in ('internship', 'entry_level_job', 'scholarship', 'hackathon_competition', 'free_course', 'creator_opportunity', 'student_program', 'fellowship')),
  application_url text not null check (application_url ~ '^https?://[^[:space:]]+$' and char_length(application_url) <= 600),
  deadline_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 1500),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists nm_submissions_status_idx
  on public.nm_opportunity_submissions (review_status, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
-- ============================================================================

alter table public.nm_sources enable row level security;
alter table public.nm_organizations enable row level security;
alter table public.nm_opportunities enable row level security;
alter table public.nm_user_preferences enable row level security;
alter table public.nm_saved_opportunities enable row level security;
alter table public.nm_applications enable row level security;
alter table public.nm_roadmaps enable row level security;
alter table public.nm_scam_reports enable row level security;
alter table public.nm_opportunity_submissions enable row level security;

revoke all on public.nm_sources from public, anon, authenticated;
revoke all on public.nm_organizations from public, anon, authenticated;
revoke all on public.nm_opportunities from public, anon, authenticated;
revoke all on public.nm_user_preferences from public, anon, authenticated;
revoke all on public.nm_saved_opportunities from public, anon, authenticated;
revoke all on public.nm_applications from public, anon, authenticated;
revoke all on public.nm_roadmaps from public, anon, authenticated;
revoke all on public.nm_scam_reports from public, anon, authenticated;
revoke all on public.nm_opportunity_submissions from public, anon, authenticated;

-- Public read for active sources, verified/reviewed organizations, and live opportunities
grant select on public.nm_sources to anon, authenticated;
grant insert, update, delete on public.nm_sources to authenticated;

grant select on public.nm_organizations to anon, authenticated;
grant insert, update, delete on public.nm_organizations to authenticated;

grant select on public.nm_opportunities to anon, authenticated;
grant insert, update, delete on public.nm_opportunities to authenticated;

-- Authenticated private CRUD for user-owned tables
grant select, insert, update, delete on public.nm_user_preferences to authenticated;
grant select, insert, update, delete on public.nm_saved_opportunities to authenticated;
grant select, insert, update, delete on public.nm_applications to authenticated;
grant select, insert, update, delete on public.nm_roadmaps to authenticated;

-- Public/authenticated insert for scam reports & community submissions; admin-only read/update
grant insert (submitted_url, submitted_domain, risk_level, signals_json, summary_note) on public.nm_scam_reports to anon, authenticated;
grant select, update, delete on public.nm_scam_reports to authenticated;

grant insert (title, organization_name, category, application_url, deadline_at, notes) on public.nm_opportunity_submissions to anon, authenticated;
grant select, update, delete on public.nm_opportunity_submissions to authenticated;

-- Policies: nm_sources. Keep anonymous access independent of private.is_admin():
-- anon has no USAGE on the private schema by design.
drop policy if exists "Public can read active sources" on public.nm_sources;
create policy "Public can read active sources" on public.nm_sources
  for select to anon
  using (is_active = true);

drop policy if exists "Authenticated can read active sources or administer" on public.nm_sources;
create policy "Authenticated can read active sources or administer" on public.nm_sources
  for select to authenticated
  using (is_active = true or private.is_admin());

drop policy if exists "Admins manage sources" on public.nm_sources;
create policy "Admins manage sources" on public.nm_sources
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Policies: nm_organizations
drop policy if exists "Public can read organizations" on public.nm_organizations;
create policy "Public can read organizations" on public.nm_organizations
  for select to anon, authenticated
  using (true);

drop policy if exists "Admins manage organizations" on public.nm_organizations;
create policy "Admins manage organizations" on public.nm_organizations
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Policies: nm_opportunities. Only reviewed listings are public. Keep anon separate
-- from private.is_admin(), because the private schema is intentionally inaccessible to anon.
drop policy if exists "Public can read published opportunities" on public.nm_opportunities;
create policy "Public can read published opportunities" on public.nm_opportunities
  for select to anon
  using (
    listing_status in ('active', 'closing_soon', 'expired')
    and verification_status in ('verified_official', 'community_reviewed')
  );

drop policy if exists "Authenticated can read published opportunities or administer" on public.nm_opportunities;
create policy "Authenticated can read published opportunities or administer" on public.nm_opportunities
  for select to authenticated
  using (
    (listing_status in ('active', 'closing_soon', 'expired')
      and verification_status in ('verified_official', 'community_reviewed'))
    or private.is_admin()
  );

drop policy if exists "Admins manage opportunities" on public.nm_opportunities;
create policy "Admins manage opportunities" on public.nm_opportunities
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Policies: nm_user_preferences (strictly owner-only)
drop policy if exists "Users manage own preferences" on public.nm_user_preferences;
create policy "Users manage own preferences" on public.nm_user_preferences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policies: nm_saved_opportunities (strictly owner-only)
drop policy if exists "Users manage own saved opportunities" on public.nm_saved_opportunities;
create policy "Users manage own saved opportunities" on public.nm_saved_opportunities
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policies: nm_applications (strictly owner-only)
drop policy if exists "Users manage own applications" on public.nm_applications;
create policy "Users manage own applications" on public.nm_applications
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policies: nm_roadmaps (strictly owner-only)
drop policy if exists "Users manage own roadmaps" on public.nm_roadmaps;
create policy "Users manage own roadmaps" on public.nm_roadmaps
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policies: nm_scam_reports
drop policy if exists "Anyone can submit scam report" on public.nm_scam_reports;
create policy "Anyone can submit scam report" on public.nm_scam_reports
  for insert to anon, authenticated
  with check (char_length(btrim(summary_note)) between 10 and 1500);

drop policy if exists "Admins manage scam reports" on public.nm_scam_reports;
create policy "Admins manage scam reports" on public.nm_scam_reports
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Policies: nm_opportunity_submissions
drop policy if exists "Anyone can submit opportunity for review" on public.nm_opportunity_submissions;
create policy "Anyone can submit opportunity for review" on public.nm_opportunity_submissions
  for insert to anon, authenticated
  with check (
    char_length(btrim(title)) between 4 and 180
    and application_url ~ '^https?://[^[:space:]]+$'
  );

drop policy if exists "Admins manage opportunity submissions" on public.nm_opportunity_submissions;
create policy "Admins manage opportunity submissions" on public.nm_opportunity_submissions
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- ============================================================================
-- OFFICIAL INDIA SOURCE REGISTRY SEED (Sources only — zero mock listings)
-- ============================================================================
insert into public.nm_sources (name, base_url, source_type, collection_method, update_frequency, limitations)
values
  ('National Scholarship Portal (NSP)', 'https://scholarships.gov.in/', 'scholarship_portal', 'manual_curation', 'Manual review', 'Scheme windows open seasonally; verify scheme-specific state/central eligibility on NSP.'),
  ('AICTE Internship Portal', 'https://internship.aicte-india.org/', 'government_portal', 'manual_curation', 'Manual review', 'Requires student portal login to apply; dates and seats change by organization.'),
  ('PM Internship Scheme Portal', 'https://pminternship.mca.gov.in/', 'government_portal', 'manual_curation', 'Manual review', 'Eligibility includes age, education, and family income criteria set by MCA; check latest cycle notice.'),
  ('SWAYAM / NPTEL', 'https://swayam.gov.in/', 'university', 'manual_curation', 'Manual review', 'Learning is free; optional proctored certification exams carry an official exam fee.'),
  ('MyGov / Smart India Hackathon', 'https://www.mygov.in/', 'government_portal', 'manual_curation', 'Manual review', 'Official contests, fellowships, and hackathons; check exact closing timestamps on MyGov.'),
  ('National Career Service (NCS)', 'https://www.ncs.gov.in/', 'government_portal', 'manual_curation', 'Manual review', 'Public employment portal under Ministry of Labour & Employment; verify employer details before applying.')
on conflict (name) do nothing;
