-- Run this once in Supabase Dashboard > SQL Editor.
-- Creates the private notes feature for the SIDECRAFT Admin Panel.
create table if not exists public.private_notes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  content text not null check (char_length(content) between 1 and 10000),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.private_notes enable row level security;
revoke all on public.private_notes from anon, authenticated;
grant select, insert, update, delete on public.private_notes to authenticated;
drop policy if exists "Admins can read private notes" on public.private_notes;
create policy "Admins can read private notes" on public.private_notes for select to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin=true));
drop policy if exists "Admins can create private notes" on public.private_notes;
create policy "Admins can create private notes" on public.private_notes for insert to authenticated
with check (created_by=(select auth.uid()) and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin=true));
drop policy if exists "Admins can update private notes" on public.private_notes;
create policy "Admins can update private notes" on public.private_notes for update to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin=true))
with check (created_by=(select auth.uid()) and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin=true));
drop policy if exists "Admins can delete private notes" on public.private_notes;
create policy "Admins can delete private notes" on public.private_notes for delete to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin=true));
