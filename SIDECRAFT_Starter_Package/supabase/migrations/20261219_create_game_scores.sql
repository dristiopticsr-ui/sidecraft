create table if not exists public.game_scores (id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,nickname text not null check(char_length(btrim(nickname)) between 1 and 24),game_slug text not null check(game_slug=any(array['apex-rivals','apex-survival','apex-steal','apex-obby','apex-color','apex-clash','reaction-speed','color-sniper','typing-sprint'])),score integer not null check(score between 0 and 1000000),match_id uuid not null,created_at timestamptz not null default now(),constraint game_scores_user_match_unique unique(user_id,match_id));create index if not exists game_scores_daily_rank_idx on public.game_scores(created_at desc,score desc);create index if not exists game_scores_user_idx on public.game_scores(user_id,created_at desc);alter table public.game_scores enable row level security;grant select on public.game_scores to anon,authenticated;grant insert on public.game_scores to authenticated;grant select,insert,update,delete on public.game_scores to service_role;revoke update,delete on public.game_scores from anon,authenticated;do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='game_scores' and policyname='Daily scores are public') then
    create policy "Daily scores are public" on public.game_scores for select to anon, authenticated
      using (created_at >= now() - interval '24 hours');
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='game_scores' and policyname='Users submit their own scores') then
    create policy "Users submit their own scores" on public.game_scores for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;
end $$;
