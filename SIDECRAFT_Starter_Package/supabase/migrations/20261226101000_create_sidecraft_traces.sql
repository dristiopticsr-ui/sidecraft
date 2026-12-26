-- SIDECRAFT Trace Phase 1
-- Metadata only. Screenshot/WebP binaries are stored in Cloudflare R2, never Supabase Storage.

create table if not exists public.traces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]{12}$'),
  user_id uuid null references auth.users(id) on delete cascade,
  guest_token_hash text null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  mode text not null check (mode in ('sop','bug','agent')),
  visibility text not null default 'unlisted' check (visibility in ('public','unlisted','private')),
  steps_json jsonb not null check (jsonb_typeof(steps_json) = 'array' and jsonb_array_length(steps_json) between 1 and 25),
  bug_markdown text null,
  playwright_code text null,
  skill_md text null,
  views_count integer not null default 0 check (views_count >= 0),
  expires_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint traces_owner_xor check (
    (user_id is not null and guest_token_hash is null)
    or (user_id is null and guest_token_hash is not null)
  )
);

create index if not exists traces_slug_idx on public.traces (slug);
create index if not exists traces_user_id_idx on public.traces (user_id);
create index if not exists traces_expires_at_idx on public.traces (expires_at);

alter table public.traces enable row level security;

drop policy if exists "Trace readable public unlisted or owner" on public.traces;
create policy "Trace readable public unlisted or owner"
  on public.traces for select
  to anon, authenticated
  using (
    (visibility in ('public','unlisted') and (expires_at is null or expires_at > now()))
    or (select auth.uid()) = user_id
  );

drop policy if exists "Trace insert owner only" on public.traces;
create policy "Trace insert owner only"
  on public.traces for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Trace update owner only" on public.traces;
create policy "Trace update owner only"
  on public.traces for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Trace delete owner only" on public.traces;
create policy "Trace delete owner only"
  on public.traces for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.traces to anon, authenticated;
grant insert, update, delete on public.traces to authenticated;
grant all on public.traces to service_role;

create or replace function public.increment_trace_views(trace_slug text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.traces
  set views_count = views_count + 1
  where slug = trace_slug
    and (expires_at is null or expires_at > now())
    and visibility in ('public','unlisted');
$$;

revoke all on function public.increment_trace_views(text) from public, anon, authenticated;
grant execute on function public.increment_trace_views(text) to service_role;
