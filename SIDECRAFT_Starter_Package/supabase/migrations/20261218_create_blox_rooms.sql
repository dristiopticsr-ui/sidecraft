-- SideCraft Blox: tiny matchmaking registry only. Gameplay is PeerJS/WebRTC P2P.
create extension if not exists pg_cron with schema pg_catalog;
create table if not exists public.blox_rooms (
  room_code text primary key check (room_code ~ '^SC-[A-Z0-9]{4,8}$'),
  host_peer_id text not null check (length(host_peer_id) between 3 and 120),
  game_type text not null default 'lobby' check (game_type in ('lobby','steal','obby','color')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  constraint blox_room_expiry_window check (expires_at <= created_at + interval '6 minutes' and expires_at > created_at)
);
create index if not exists blox_rooms_expires_at_idx on public.blox_rooms (expires_at);
alter table public.blox_rooms enable row level security;
revoke all on public.blox_rooms from public, anon, authenticated;
grant select, insert, delete on public.blox_rooms to anon, authenticated;
drop policy if exists "Blox rooms visible while live" on public.blox_rooms;
create policy "Blox rooms visible while live" on public.blox_rooms for select to anon, authenticated using (expires_at > now());
drop policy if exists "Blox clients create short lived rooms" on public.blox_rooms;
create policy "Blox clients create short lived rooms" on public.blox_rooms for insert to anon, authenticated with check (
  room_code ~ '^SC-[A-Z0-9]{4,8}$' and length(host_peer_id) between 3 and 120
  and game_type = 'lobby' and created_at <= now() + interval '1 minute'
  and expires_at > now() and expires_at <= now() + interval '6 minutes'
);
drop policy if exists "Blox clients delete expired rooms" on public.blox_rooms;
create policy "Blox clients delete expired rooms" on public.blox_rooms for delete to anon, authenticated using (expires_at <= now());
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'sidecraft-blox-room-cleanup') then
    perform cron.schedule('sidecraft-blox-room-cleanup', '*/5 * * * *', 'delete from public.blox_rooms where expires_at <= now()');
  end if;
end $$;
