drop policy if exists "Public can submit consented frontdesk leads" on public.frontdesk_leads;
create policy "Public can submit consented frontdesk leads"
  on public.frontdesk_leads for insert to anon, authenticated
  with check (
    workspace_slug = 'brevimo'
    and status = 'new'
    and consent = true
    and char_length(btrim(name)) between 2 and 100
    and char_length(btrim(message)) between 2 and 2000
    and (email is not null or phone is not null)
  );

revoke insert on table public.frontdesk_leads from anon, authenticated;
grant insert (workspace_slug, name, business_name, email, phone, message, source_path, consent)
  on table public.frontdesk_leads to anon, authenticated;
