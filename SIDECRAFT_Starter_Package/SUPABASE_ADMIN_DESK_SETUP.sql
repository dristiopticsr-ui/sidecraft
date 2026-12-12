-- SIDECRAFT Admin Desk: website controls, public project showcase and analytics.
-- Run once in the SQL Editor of the Supabase project configured in js/config.js.
-- This migration does not alter auth users, existing notes or visitor feedback.

create table if not exists public.site_settings (
  id smallint primary key default 1 check (id = 1),
  announcement_enabled boolean not null default false,
  announcement_text text not null default '',
  hero_line_one text not null default 'Ideas deserve',
  hero_line_two text not null default 'good craft.',
  hero_subtitle text not null default 'We turn thoughtful ideas into clear, useful digital experiences. From a first sketch to a finished product, every detail has a reason.',
  hero_cta_label text not null default 'Explore the toolkit',
  hero_cta_url text not null default '/tools.html',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to authenticated;
grant select (id, announcement_enabled, announcement_text, hero_line_one, hero_line_two, hero_subtitle, hero_cta_label, hero_cta_url) on public.site_settings to anon;
grant update (announcement_enabled, announcement_text, hero_line_one, hero_line_two, hero_subtitle, hero_cta_label, hero_cta_url, updated_by, updated_at) on public.site_settings to authenticated;
drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings" on public.site_settings
for select to anon, authenticated using (true);
drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings" on public.site_settings
for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true));

create table if not exists public.site_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  category text not null default 'Project' check (char_length(category) between 1 and 60),
  description text not null check (char_length(description) between 1 and 800),
  project_url text not null default '',
  status text not null default 'In progress' check (status in ('In progress','Prototype','Completed','On hold')),
  is_published boolean not null default true,
  sort_order integer not null default 10 check (sort_order between 0 and 9999),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists site_projects_public_order_idx on public.site_projects (is_published, sort_order, created_at desc);
alter table public.site_projects enable row level security;
revoke all on public.site_projects from anon, authenticated;
grant select (id, title, category, description, project_url, status, is_published, sort_order, created_at, updated_at) on public.site_projects to anon;
grant select, insert, update, delete on public.site_projects to authenticated;
drop policy if exists "Public can read published projects" on public.site_projects;
create policy "Public can read published projects" on public.site_projects
for select to anon using (is_published = true);
drop policy if exists "Authenticated users can read published projects or admins can read drafts" on public.site_projects;
create policy "Authenticated users can read published projects or admins can read drafts" on public.site_projects
for select to authenticated
using (
  is_published = true
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true)
);
drop policy if exists "Admins can create projects" on public.site_projects;
create policy "Admins can create projects" on public.site_projects
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true)
);
drop policy if exists "Admins can update projects" on public.site_projects;
create policy "Admins can update projects" on public.site_projects
for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true));
drop policy if exists "Admins can delete projects" on public.site_projects;
create policy "Admins can delete projects" on public.site_projects
for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true));

create table if not exists public.site_analytics (
  id bigint generated by default as identity primary key,
  session_id uuid not null,
  page_path text not null check (char_length(page_path) between 1 and 240 and left(page_path, 1) = '/'),
  created_at timestamptz not null default now()
);
create index if not exists site_analytics_created_at_idx on public.site_analytics (created_at desc);
create index if not exists site_analytics_path_idx on public.site_analytics (page_path, created_at desc);
alter table public.site_analytics enable row level security;
revoke all on public.site_analytics from anon, authenticated;
grant insert (session_id, page_path) on public.site_analytics to anon, authenticated;
grant select on public.site_analytics to authenticated;
grant usage on sequence public.site_analytics_id_seq to anon, authenticated;
drop policy if exists "Visitors can record anonymous page views" on public.site_analytics;
create policy "Visitors can record anonymous page views" on public.site_analytics
for insert to anon, authenticated
with check (char_length(page_path) between 1 and 240 and left(page_path, 1) = '/');
drop policy if exists "Admins can read analytics" on public.site_analytics;
create policy "Admins can read analytics" on public.site_analytics
for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin = true));

-- Existing private_notes and feedback tables are intentionally preserved.
-- Their existing Admin-only RLS policies should remain enabled.
