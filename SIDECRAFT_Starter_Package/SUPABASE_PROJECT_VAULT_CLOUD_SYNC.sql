-- SIDECRAFT Project Vault Cloud Sync
-- Each signed-in user can access only their own project metadata.
-- File attachments intentionally remain in IndexedDB on the originating device.
create table if not exists public.project_vault_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text not null,
  project_data jsonb not null check (jsonb_typeof(project_data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
alter table public.project_vault_items enable row level security;
revoke all on public.project_vault_items from anon, authenticated;
grant select, insert, update, delete on public.project_vault_items to authenticated;
drop policy if exists "Users can read their own vault items" on public.project_vault_items;
create policy "Users can read their own vault items" on public.project_vault_items
for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own vault items" on public.project_vault_items;
create policy "Users can insert their own vault items" on public.project_vault_items
for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own vault items" on public.project_vault_items;
create policy "Users can update their own vault items" on public.project_vault_items
for update to authenticated using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own vault items" on public.project_vault_items;
create policy "Users can delete their own vault items" on public.project_vault_items
for delete to authenticated using ((select auth.uid()) = user_id);
