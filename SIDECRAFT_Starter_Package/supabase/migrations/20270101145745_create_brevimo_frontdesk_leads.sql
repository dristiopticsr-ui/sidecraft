create table if not exists public.frontdesk_leads (
  id uuid primary key default gen_random_uuid(),
  workspace_slug text not null default 'brevimo'
    check (workspace_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(workspace_slug) between 2 and 64),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  business_name text check (business_name is null or char_length(btrim(business_name)) <= 120),
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  phone text check (phone is null or phone ~ '^[+0-9 ()-]{7,24}$'),
  message text not null check (char_length(btrim(message)) between 2 and 2000),
  source_path text not null default '/' check (source_path ~ '^/[A-Za-z0-9/_-]{0,159}$'),
  consent boolean not null default false check (consent = true),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'closed')),
  created_at timestamptz not null default now(),
  constraint frontdesk_leads_contact_method check (email is not null or phone is not null)
);

create index if not exists frontdesk_leads_created_at_idx
  on public.frontdesk_leads (created_at desc);
create index if not exists frontdesk_leads_status_created_at_idx
  on public.frontdesk_leads (status, created_at desc);

alter table public.frontdesk_leads enable row level security;

revoke all on table public.frontdesk_leads from public, anon, authenticated;
grant insert on table public.frontdesk_leads to anon, authenticated;
grant select on table public.frontdesk_leads to authenticated;
grant update (status) on table public.frontdesk_leads to authenticated;

create policy "Public can submit consented frontdesk leads"
  on public.frontdesk_leads for insert to anon, authenticated
  with check (
    consent = true
    and workspace_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and char_length(btrim(name)) between 2 and 100
    and char_length(btrim(message)) between 2 and 2000
    and (email is not null or phone is not null)
  );

create policy "BREVIMO admins can read frontdesk leads"
  on public.frontdesk_leads for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

create policy "BREVIMO admins can update frontdesk lead status"
  on public.frontdesk_leads for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  );
