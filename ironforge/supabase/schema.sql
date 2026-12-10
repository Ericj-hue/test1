-- IRONFORGE database. Paste all of this into the Supabase SQL Editor and press Run. Safe to run again.
-- The app talks to the database only through the functions at the end. Tables have row-level security on,
-- and people can never read or change each other's training data directly.

-- 1. Synced records ------------------------------------------------------------------------
-- Each record keeps its full document in `data` (what the app saves offline). Triggers copy workouts,
-- programs, competitions and videos into relational child tables for queries and leaderboards.

do $$
declare t text;
begin
  foreach t in array array[
    'athlete_profiles','user_preferences','exercises','workouts','bodyweight_logs','recovery_logs','nutrition_logs',
    'training_programs','training_cycles','competitions','federations','goals','xp_transactions','user_achievements',
    'videos','ai_coaching_sessions','notifications','equipment_profiles']
  loop
    execute format($f$
      create table if not exists public.%1$I (
        user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
        id text not null check (char_length(id) between 1 and 80),
        data jsonb check (data is null or (jsonb_typeof(data) = 'object' and pg_column_size(data) < 400000)),
        deleted boolean not null default false,
        modified_at bigint not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default clock_timestamp(),
        primary key (user_id, id));
      create index if not exists %2$I on public.%1$I (user_id, updated_at);
      alter table public.%1$I enable row level security;
      drop policy if exists own on public.%1$I;
      create policy own on public.%1$I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
      revoke all on public.%1$I from anon;
      grant select, insert, update, delete on public.%1$I to authenticated;
    $f$, t, t || '_sync');
  end loop;
end $$;

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.users enable row level security;
drop policy if exists own on public.users;
create policy own on public.users for select to authenticated using ((select auth.uid()) = id);

create table if not exists public.exercise_categories (id text primary key, name text not null);
insert into public.exercise_categories values ('squat','Squat'),('bench','Bench press'),('deadlift','Deadlift'),('accessory','Accessory') on conflict do nothing;
-- The movements that set a squat, bench or deadlift record.
create table if not exists public.main_lifts (exercise_id text primary key, lift text not null references public.exercise_categories (id));
insert into public.main_lifts values ('squat-low','squat'),('squat-high','squat'),('bench-comp','bench'),('bench-pause','bench'),('bench-tng','bench'),('dead-conv','deadlift'),('dead-sumo','deadlift') on conflict do nothing;
alter table public.exercise_categories enable row level security;
alter table public.main_lifts enable row level security;
drop policy if exists everyone on public.exercise_categories;
create policy everyone on public.exercise_categories for select to authenticated using (true);
drop policy if exists everyone on public.main_lifts;
create policy everyone on public.main_lifts for select to authenticated using (true);

-- 2. Relational children, written only by triggers ----------------------------------------------
create table if not exists public.workout_exercises (
  user_id uuid not null, workout_id text not null, id text not null, position int not null, exercise_id text not null, superset text, technique jsonb, notes text,
  primary key (user_id, workout_id, id),
  foreign key (user_id, workout_id) references public.workouts (user_id, id) on delete cascade);
create table if not exists public.workout_sets (
  user_id uuid not null, workout_id text not null, workout_exercise_id text not null, id text not null, position int not null,
  exercise_id text not null, performed_on date not null, kind text not null,
  kg numeric(7,3) not null check (kg between 0 and 1000), reps int not null check (reps between 0 and 200),
  rpe numeric(3,1) check (rpe between 1 and 10), rir numeric(3,1) check (rir between 0 and 10),
  rest_seconds int, missed boolean not null default false, gear jsonb, notes text, video_id text,
  primary key (user_id, workout_id, id),
  foreign key (user_id, workout_id, workout_exercise_id) references public.workout_exercises (user_id, workout_id, id) on delete cascade);
create index if not exists workout_sets_lift on public.workout_sets (user_id, exercise_id, performed_on);
create table if not exists public.program_days (
  user_id uuid not null, program_id text not null, id text not null, position int not null, name text, weekday int,
  primary key (user_id, program_id, id),
  foreign key (user_id, program_id) references public.training_programs (user_id, id) on delete cascade);
create table if not exists public.program_exercises (
  user_id uuid not null, program_id text not null, day_id text not null, id text not null, position int not null, exercise_id text not null, sets jsonb,
  primary key (user_id, program_id, day_id, id),
  foreign key (user_id, program_id, day_id) references public.program_days (user_id, program_id, id) on delete cascade);
create table if not exists public.competition_attempts (
  user_id uuid not null, competition_id text not null, lift text not null, attempt int not null check (attempt between 1 and 3), kg numeric(7,3), result text check (result in ('good','miss')), notes text,
  primary key (user_id, competition_id, lift, attempt),
  foreign key (user_id, competition_id) references public.competitions (user_id, id) on delete cascade);
create table if not exists public.video_notes (
  user_id uuid not null, video_id text not null, id text not null, at_seconds numeric, body text,
  primary key (user_id, video_id, id),
  foreign key (user_id, video_id) references public.videos (user_id, id) on delete cascade);
create table if not exists public.personal_records (
  user_id uuid not null references auth.users (id) on delete cascade, lift text not null references public.exercise_categories (id), kg numeric(7,3) not null, set_on date,
  primary key (user_id, lift));
create table if not exists public.user_levels (user_id uuid primary key references auth.users (id) on delete cascade, xp int not null default 0, updated_at timestamptz not null default now());
create table if not exists public.achievements (id text primary key, title text);
create table if not exists public.daily_missions (id text primary key, title text not null);
insert into public.daily_missions values ('train','Finish your planned session'),('rest','Log how you recovered on your rest day'),('recovery','Complete a recovery check-in'),('bw','Record your bodyweight'),('review','Review your weekly progress') on conflict do nothing;
create table if not exists public.mission_progress (
  user_id uuid not null references auth.users (id) on delete cascade, mission_id text not null references public.daily_missions (id), done_on date not null,
  primary key (user_id, mission_id, done_on));
create table if not exists public.ai_insights (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users (id) on delete cascade, question_chars int not null, model text, created_at timestamptz not null default now());
create index if not exists ai_insights_user on public.ai_insights (user_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['workout_exercises','workout_sets','program_days','program_exercises','competition_attempts','video_notes','personal_records','user_levels','mission_progress','ai_insights'] loop
    execute format('alter table public.%1$I enable row level security; drop policy if exists own on public.%1$I; create policy own on public.%1$I for select to authenticated using ((select auth.uid()) = user_id); revoke all on public.%1$I from anon, authenticated; grant select on public.%1$I to authenticated;', t);
  end loop;
end $$;
alter table public.achievements enable row level security;
alter table public.daily_missions enable row level security;

-- Ignore changes older than what is saved, and stop a device with a wrong clock writing dates in the future.
create or replace function public.sync_before_write() returns trigger language plpgsql set search_path = '' as $$
begin
  new.modified_at := least(new.modified_at, (extract(epoch from clock_timestamp()) * 1000)::bigint + 60000);
  if tg_op = 'UPDATE' and new.modified_at < old.modified_at then return null; end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;

create or replace function public.num(v text, lo numeric, hi numeric) returns numeric language plpgsql immutable set search_path = '' as $$
declare n numeric;
begin
  if v is null or v !~ '^-?\d{1,15}(\.\d{1,15})?$' then return null; end if;
  n := v::numeric;
  return case when n between lo and hi then n end;
end $$;

create or replace function public.recompute_records(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.personal_records where user_id = uid;
  insert into public.personal_records (user_id, lift, kg, set_on)
  select distinct on (lift) uid, lift, kg, d from (
    select m.lift, s.kg, s.performed_on as d from public.workout_sets s join public.main_lifts m using (exercise_id)
      where s.user_id = uid and not s.missed and s.reps > 0 and s.kg > 0
    union all
    select a.lift, a.kg, left(c.data->>'date', 10)::date from public.competition_attempts a join public.competitions c on c.user_id = a.user_id and c.id = a.competition_id
      where a.user_id = uid and a.result = 'good' and a.kg > 0 and c.data->>'status' = 'done' and c.data->>'date' ~ '^\d{4}-\d{2}-\d{2}$'
  ) x order by lift, kg desc, d;
end $$;

create or replace function public.project_workout() returns trigger language plpgsql security definer set search_path = '' as $$
declare x jsonb; s jsonb; i int := 0; j int; d date;
begin
  delete from public.workout_exercises where user_id = new.user_id and workout_id = new.id;
  if not new.deleted and new.data->>'status' = 'done' and coalesce(new.data->>'sample', 'false') <> 'true' and public.num(new.data->>'startedAt', 0, 99999999999999) is not null then
    d := (to_timestamp((new.data->>'startedAt')::numeric / 1000))::date;
    -- Prefer the lifter's own calendar day, when it is a real date within a day of the UTC one.
    if new.data->>'date' ~ '^\d{4}-\d{2}-\d{2}$' then
      begin
        if abs((new.data->>'date')::date - d) <= 1 then d := (new.data->>'date')::date; end if;
      exception when others then null;
      end;
    end if;
    for x in select * from jsonb_array_elements(case when jsonb_typeof(new.data->'exercises') = 'array' then new.data->'exercises' else '[]'::jsonb end) loop
      continue when x->>'id' is null or x->>'exerciseId' is null;
      insert into public.workout_exercises values (new.user_id, new.id, x->>'id', i, x->>'exerciseId', x->>'superset', x->'technique', left(x->>'notes', 2000)) on conflict do nothing;
      i := i + 1; j := 0;
      for s in select * from jsonb_array_elements(case when jsonb_typeof(x->'sets') = 'array' then x->'sets' else '[]'::jsonb end) loop
        continue when s->>'done' is distinct from 'true' or public.num(s->>'kg', 0, 1000) is null or public.num(s->>'reps', 0, 200) is null;
        insert into public.workout_sets values (new.user_id, new.id, x->>'id', s->>'id', j, x->>'exerciseId', d, coalesce(s->>'kind', 'working'), (s->>'kg')::numeric, (s->>'reps')::numeric::int,
          public.num(s->>'rpe', 1, 10), public.num(s->>'rir', 0, 10), public.num(s->>'rest', 0, 36000)::int, coalesce(s->>'missed', '') = 'true', s->'gear', left(s->>'notes', 2000), s->>'videoId') on conflict do nothing;
        j := j + 1;
      end loop;
    end loop;
  end if;
  perform public.recompute_records(new.user_id);
  return null;
end $$;

create or replace function public.project_program() returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb; x jsonb; i int := 0; j int;
begin
  delete from public.program_days where user_id = new.user_id and program_id = new.id;
  if new.deleted or jsonb_typeof(new.data->'days') is distinct from 'array' then return null; end if;
  for d in select * from jsonb_array_elements(new.data->'days') loop
    insert into public.program_days values (new.user_id, new.id, d->>'id', i, left(d->>'name', 200), public.num(d->>'weekday', 0, 6)::int) on conflict do nothing;
    i := i + 1; j := 0;
    for x in select * from jsonb_array_elements(case when jsonb_typeof(d->'exercises') = 'array' then d->'exercises' else '[]'::jsonb end) loop
      insert into public.program_exercises values (new.user_id, new.id, d->>'id', x->>'id', j, x->>'exerciseId', x->'sets') on conflict do nothing;
      j := j + 1;
    end loop;
  end loop;
  return null;
end $$;

create or replace function public.project_competition() returns trigger language plpgsql security definer set search_path = '' as $$
declare l text; a jsonb; i int;
begin
  delete from public.competition_attempts where user_id = new.user_id and competition_id = new.id;
  if not new.deleted and coalesce(new.data->>'sample', 'false') <> 'true' then
    foreach l in array array['squat','bench','deadlift'] loop
      for i in 0..2 loop
        a := new.data->'attempts'->l->i;
        continue when a is null or public.num(a->>'kg', 0, 1000) is null;
        insert into public.competition_attempts values (new.user_id, new.id, l, i + 1, (a->>'kg')::numeric, case when a->>'result' in ('good','miss') then a->>'result' end, left(a->>'notes', 1000));
      end loop;
    end loop;
  end if;
  perform public.recompute_records(new.user_id);
  return null;
end $$;

create or replace function public.project_video() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.video_notes where user_id = new.user_id and video_id = new.id;
  if not new.deleted and jsonb_typeof(new.data->'marks') = 'array' then
    insert into public.video_notes select new.user_id, new.id, m->>'id', public.num(m->>'t', 0, 99999), left(m->>'text', 1000) from jsonb_array_elements(new.data->'marks') m where m->>'id' is not null on conflict do nothing;
  end if;
  return null;
end $$;

create or replace function public.project_xp() returns trigger language plpgsql security definer set search_path = '' as $$
declare m text := split_part(new.id, ':', 2);
begin
  insert into public.user_levels (user_id, xp) select new.user_id, coalesce(sum(public.num(data->>'amount', 0, 5000)), 0)::int from public.xp_transactions where user_id = new.user_id and not deleted
    on conflict (user_id) do update set xp = excluded.xp, updated_at = now();
  if split_part(new.id, ':', 1) = 'mission' and split_part(new.id, ':', 3) ~ '^\d{4}-\d{2}-\d{2}$' and exists (select 1 from public.daily_missions where id = m) then
    insert into public.mission_progress values (new.user_id, m, split_part(new.id, ':', 3)::date) on conflict do nothing;
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['athlete_profiles','user_preferences','exercises','workouts','bodyweight_logs','recovery_logs','nutrition_logs','training_programs','training_cycles','competitions','federations','goals','xp_transactions','user_achievements','videos','ai_coaching_sessions','notifications','equipment_profiles'] loop
    execute format('drop trigger if exists before_write on public.%1$I; create trigger before_write before insert or update on public.%1$I for each row execute function public.sync_before_write();', t);
  end loop;
end $$;
drop trigger if exists project on public.workouts;
create trigger project after insert or update on public.workouts for each row execute function public.project_workout();
drop trigger if exists project on public.training_programs;
create trigger project after insert or update on public.training_programs for each row execute function public.project_program();
drop trigger if exists project on public.competitions;
create trigger project after insert or update on public.competitions for each row execute function public.project_competition();
drop trigger if exists project on public.videos;
create trigger project after insert or update on public.videos for each row execute function public.project_video();
drop trigger if exists project on public.xp_transactions;
create trigger project after insert or update on public.xp_transactions for each row execute function public.project_xp();

-- 3. Sync functions ------------------------------------------------------------------------
create or replace function public.sync_table(c text) returns text language sql immutable set search_path = '' as $$
  select case c when 'profile' then 'athlete_profiles' when 'prefs' then 'user_preferences' when 'exercises' then 'exercises' when 'workouts' then 'workouts'
    when 'bodyweight' then 'bodyweight_logs' when 'recovery' then 'recovery_logs' when 'nutrition' then 'nutrition_logs' when 'programs' then 'training_programs'
    when 'cycles' then 'training_cycles' when 'competitions' then 'competitions' when 'federations' then 'federations' when 'goals' then 'goals' when 'xp' then 'xp_transactions'
    when 'unlocked' then 'user_achievements' when 'videos' then 'videos' when 'coach' then 'ai_coaching_sessions' when 'notices' then 'notifications' when 'racks' then 'equipment_profiles' end
$$;

create or replace function public.sync_push(rows jsonb) returns int language plpgsql security invoker set search_path = '' as $$
declare r jsonb; t text; n int := 0;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 200 then raise exception 'Bad batch'; end if;
  for r in select * from jsonb_array_elements(rows) loop
    t := public.sync_table(r->>'c');
    if t is null then raise exception 'Unknown collection'; end if;
    execute format('insert into public.%1$I as x (user_id, id, data, deleted, modified_at) values ($1, $2, $3, $4, $5)
      on conflict (user_id, id) do update set data = excluded.data, deleted = excluded.deleted, modified_at = excluded.modified_at where excluded.modified_at >= x.modified_at', t)
      using auth.uid(), r->>'id', case when jsonb_typeof(r->'data') = 'object' then r->'data' end, coalesce((r->>'deleted')::boolean, false), (r->>'modified_at')::bigint;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.sync_pull(since timestamptz default null, lim int default 500) returns table (c text, id text, data jsonb, deleted boolean, modified_at bigint, updated_at timestamptz)
language plpgsql security invoker stable set search_path = '' as $$
declare k text; q text := '';
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  foreach k in array array['profile','prefs','exercises','workouts','bodyweight','recovery','nutrition','programs','cycles','competitions','federations','goals','xp','unlocked','videos','coach','notices','racks'] loop
    q := q || case when q = '' then '' else ' union all ' end || format('select %L::text, x.id, x.data, x.deleted, x.modified_at, x.updated_at from public.%I x where x.user_id = auth.uid() and ($1 is null or x.updated_at > $1)', k, public.sync_table(k));
  end loop;
  return query execute 'select * from (' || q || ') z order by 6, 1, 2 limit $2' using since, least(greatest(lim, 1), 1000);
end $$;

create or replace function public.delete_my_account() returns void language sql security definer set search_path = '' as $$ delete from auth.users where id = (select auth.uid()) $$;

-- 4. Community --------------------------------------------------------------------------------
create table if not exists public.social_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  name text not null check (char_length(name) between 1 and 40),
  country text check (char_length(country) <= 2), sex text check (sex in ('male','female')), birth_year int check (birth_year between 1920 and 2020),
  weight_class text check (char_length(weight_class) <= 8), equipment text check (equipment in ('raw','wraps','single','multi')),
  experience text check (char_length(experience) <= 20), federation text check (char_length(federation) <= 40),
  visibility text not null default 'private' check (visibility in ('public','friends','private')),
  leaderboard boolean not null default false, share_bodyweight boolean not null default false, share_prs boolean not null default false, share_workouts boolean not null default false,
  updated_at timestamptz not null default now());
create table if not exists public.friends (
  a uuid not null references auth.users (id) on delete cascade, b uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending','friend','follow','blocked')), created_at timestamptz not null default now(),
  primary key (a, b, status), check (a <> b));
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users (id) on delete cascade, name text not null check (char_length(name) between 2 and 40),
  kind text not null default 'group' check (kind in ('group','gym')), code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)), created_at timestamptz not null default now());
create table if not exists public.group_members (group_id uuid not null references public.groups (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade, joined_at timestamptz not null default now(), primary key (group_id, user_id));
create table if not exists public.posts (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users (id) on delete cascade, kind text not null check (kind in ('pr','workout','achievement','meet')),
  body jsonb not null check (pg_column_size(body) < 4000), audience text not null check (audience in ('friends','public')), created_at timestamptz not null default now());
create index if not exists posts_user on public.posts (user_id, created_at desc);
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users (id) on delete cascade, title text not null check (char_length(title) between 3 and 60),
  metric text not null check (metric in ('sessions','volume','improvement')), kind text not null check (kind in ('monthly','battle')), starts date not null, ends date not null check (ends >= starts and ends - starts <= 92),
  audience text not null check (audience in ('friends','public')), created_at timestamptz not null default now());
create table if not exists public.challenge_members (challenge_id uuid not null references public.challenges (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade, primary key (challenge_id, user_id));
create table if not exists public.reports (id bigint generated always as identity primary key, reporter uuid not null references auth.users (id) on delete cascade, target uuid not null, reason text check (char_length(reason) <= 300), created_at timestamptz not null default now());
-- What leaderboards read: refreshed from the lifter's own synced log.
create table if not exists public.leaderboards (
  user_id uuid primary key references auth.users (id) on delete cascade, squat numeric, bench numeric, deadlift numeric, total numeric, bodyweight numeric, dots numeric, gl numeric, relative numeric,
  squat_gain numeric, bench_gain numeric, deadlift_gain numeric, improvement numeric, consistency numeric, updated_at timestamptz not null default now());
do $$
declare t text;
begin
  foreach t in array array['social_profiles','friends','groups','group_members','posts','challenges','challenge_members','reports','leaderboards'] loop
    execute format('alter table public.%1$I enable row level security; revoke all on public.%1$I from anon, authenticated;', t);
  end loop;
end $$;

create or replace function public.dots_score(sex text, bw numeric, total numeric) returns numeric language sql immutable set search_path = '' as $$
  select case when bw is null or bw <= 0 or total is null or total <= 0 or sex is null then null
    when sex = 'male' then round(total * 500 / (-307.75076 + 24.0900756*w - 0.1918759221*w^2 + 0.0007391293*w^3 - 0.000001093*w^4), 2)
    else round(total * 500 / (-57.96288 + 13.6175032*w - 0.1126655495*w^2 + 0.0005158568*w^3 - 0.0000010706*w^4), 2) end
  from (select least(greatest(bw, 40), case when sex = 'male' then 210 else 150 end) as w) q
$$;
create or replace function public.gl_score(sex text, bw numeric, total numeric, equipped boolean) returns numeric language sql immutable set search_path = '' as $$
  select case when bw is null or bw < 35 or total is null or total <= 0 or sex is null then null else round(total * 100 / (a - b * exp(-c * bw)), 2) end
  from (select case when sex = 'male' then case when equipped then 1236.25115 else 1199.72839 end else case when equipped then 758.63878 else 610.32796 end end as a,
    case when sex = 'male' then case when equipped then 1449.21864 else 1025.18162 end else case when equipped then 949.31382 else 1045.59282 end end as b,
    case when sex = 'male' then case when equipped then 0.01644 else 0.00921 end else case when equipped then 0.02435 else 0.03048 end end as c) k
$$;

create or replace function public.are_friends(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friends where status = 'friend' and ((a = x and b = y) or (a = y and b = x))) $$;
create or replace function public.is_blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friends where status = 'blocked' and ((a = x and b = y) or (a = y and b = x))) $$;
create or replace function public.can_see(viewer uuid, target uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select viewer = target or (not public.is_blocked(viewer, target) and exists (select 1 from public.social_profiles p where p.user_id = target and (p.visibility = 'public' or (p.visibility = 'friends' and public.are_friends(viewer, target))))) $$;

create or replace function public.refresh_leaderboard(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s numeric; b numeric; d numeric; t numeric; w numeric; p public.social_profiles; g jsonb; k numeric;
begin
  select * into p from public.social_profiles where user_id = uid;
  if not found or not p.leaderboard then delete from public.leaderboards where user_id = uid; return; end if;
  select max(kg) filter (where lift = 'squat'), max(kg) filter (where lift = 'bench'), max(kg) filter (where lift = 'deadlift') into s, b, d from public.personal_records where user_id = uid;
  t := s + b + d;
  select public.num(data->>'kg', 25, 400) into w from public.bodyweight_logs where user_id = uid and not deleted and coalesce(data->>'sample','') <> 'true' order by data->>'date' desc limit 1;
  -- Best estimate (Epley, 8 reps or fewer) in the last 30 days against the 90 days before.
  select jsonb_object_agg(lift, gain) into g from (
    select m.lift, round((max(e) filter (where x.performed_on > current_date - 30) / nullif(max(e) filter (where x.performed_on <= current_date - 30), 0) - 1) * 100, 2) as gain
    from (select exercise_id, performed_on, case when reps = 1 then kg else kg * (1 + reps / 30.0) end as e from public.workout_sets where user_id = uid and not missed and reps between 1 and 8 and kg > 0 and kind <> 'warmup' and performed_on between current_date - 120 and current_date) x
    join public.main_lifts m using (exercise_id) group by m.lift) q;
  select round(count(distinct date_trunc('week', performed_on)) / 8.0 * 100) into k from public.workout_sets where user_id = uid and performed_on > current_date - 56;
  insert into public.leaderboards values (uid, s, b, d, t, w, public.dots_score(p.sex, w, t), public.gl_score(p.sex, w, t, p.equipment in ('single','multi')), round(t / nullif(w, 0), 3),
    (g->>'squat')::numeric, (g->>'bench')::numeric, (g->>'deadlift')::numeric, (select round(avg(v::numeric), 2) from jsonb_each_text(coalesce(g, '{}')) e(k2, v) where v is not null), least(k, 100), now())
  on conflict (user_id) do update set squat = excluded.squat, bench = excluded.bench, deadlift = excluded.deadlift, total = excluded.total, bodyweight = excluded.bodyweight, dots = excluded.dots, gl = excluded.gl, relative = excluded.relative,
    squat_gain = excluded.squat_gain, bench_gain = excluded.bench_gain, deadlift_gain = excluded.deadlift_gain, improvement = excluded.improvement, consistency = excluded.consistency, updated_at = now();
end $$;

create or replace function public.social_save(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  insert into public.users (id) values (uid) on conflict do nothing;
  insert into public.social_profiles (user_id, handle, name, country, sex, birth_year, weight_class, equipment, experience, federation, visibility, leaderboard, share_bodyweight, share_prs, share_workouts)
  values (uid, lower(p->>'handle'), p->>'name', p->>'country', p->>'sex', (p->>'birth_year')::int, p->>'weight_class', p->>'equipment', p->>'experience', p->>'federation', coalesce(p->>'visibility', 'private'),
    coalesce((p->>'leaderboard')::boolean, false), coalesce((p->>'share_bodyweight')::boolean, false), coalesce((p->>'share_prs')::boolean, false), coalesce((p->>'share_workouts')::boolean, false))
  on conflict (user_id) do update set handle = excluded.handle, name = excluded.name, country = excluded.country, sex = excluded.sex, birth_year = excluded.birth_year, weight_class = excluded.weight_class, equipment = excluded.equipment,
    experience = excluded.experience, federation = excluded.federation, visibility = excluded.visibility, leaderboard = excluded.leaderboard, share_bodyweight = excluded.share_bodyweight, share_prs = excluded.share_prs, share_workouts = excluded.share_workouts, updated_at = now();
  if not coalesce((p->>'share_prs')::boolean, false) then delete from public.posts where user_id = uid and kind in ('pr','achievement','meet'); end if;
  if not coalesce((p->>'share_workouts')::boolean, false) then delete from public.posts where user_id = uid and kind = 'workout'; end if;
  perform public.refresh_leaderboard(uid);
end $$;

-- One public card, showing only what its owner allows this viewer to see.
create or replace function public.card(viewer uuid, target uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.user_id, 'handle', p.handle, 'name', p.name, 'me', viewer = target, 'visible', v.ok,
    'relation', case when public.are_friends(viewer, target) then 'friend'
      when exists (select 1 from public.friends where a = viewer and b = target and status = 'pending') then 'sent'
      when exists (select 1 from public.friends where a = target and b = viewer and status = 'pending') then 'received' else 'none' end,
    'following', exists (select 1 from public.friends where a = viewer and b = target and status = 'follow'))
    || case when v.ok then jsonb_build_object('country', p.country, 'weight_class', p.weight_class, 'equipment', p.equipment, 'experience', p.experience, 'federation', p.federation,
        'level_xp', (select xp from public.user_levels where user_id = target),
        'bodyweight', case when p.share_bodyweight or viewer = target then (select public.num(data->>'kg', 25, 400) from public.bodyweight_logs where user_id = target and not deleted order by data->>'date' desc limit 1) end,
        'records', case when p.share_prs or viewer = target then (select jsonb_object_agg(lift, kg) from public.personal_records where user_id = target) end) else '{}'::jsonb end
  from public.social_profiles p, lateral (select public.can_see(viewer, target) as ok) v where p.user_id = target
$$;

create or replace function public.social_me() returns jsonb language sql stable security definer set search_path = '' as $$ select to_jsonb(p) - 'user_id' || jsonb_build_object('id', p.user_id) from public.social_profiles p where user_id = auth.uid() $$;
create or replace function public.social_search(q text) returns setof jsonb language sql stable security definer set search_path = '' as $$
  select public.card(auth.uid(), p.user_id) from public.social_profiles p
  where auth.uid() is not null and p.user_id <> auth.uid() and not public.is_blocked(auth.uid(), p.user_id) and char_length(q) >= 2
    and ((p.visibility = 'public' and (p.handle like lower(replace(replace(q, '%', ''), '_', '\_')) || '%' or p.name ilike '%' || replace(q, '%', '') || '%')) or (p.visibility = 'friends' and p.handle = lower(q)))
  order by p.handle limit 20 $$;
create or replace function public.social_network() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'friends', coalesce((select jsonb_agg(public.card(auth.uid(), case when a = auth.uid() then b else a end)) from public.friends where status = 'friend' and auth.uid() in (a, b)), '[]'),
    'received', coalesce((select jsonb_agg(public.card(auth.uid(), a)) from public.friends where status = 'pending' and b = auth.uid()), '[]'),
    'sent', coalesce((select jsonb_agg(public.card(auth.uid(), b)) from public.friends where status = 'pending' and a = auth.uid()), '[]'),
    'following', coalesce((select jsonb_agg(public.card(auth.uid(), b)) from public.friends where status = 'follow' and a = auth.uid()), '[]')) $$;

create or replace function public.social_act(target uuid, action text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or target is null or me = target then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.social_profiles where user_id = me) then raise exception 'Create your community profile first'; end if;
  if action = 'block' then
    delete from public.friends where (a = me and b = target) or (a = target and b = me and status <> 'blocked');
    insert into public.friends values (me, target, 'blocked') on conflict do nothing; return;
  elsif action = 'unblock' then delete from public.friends where a = me and b = target and status = 'blocked'; return; end if;
  if public.is_blocked(me, target) then raise exception 'Not allowed'; end if;
  if action = 'request' then
    if not exists (select 1 from public.social_profiles where user_id = target and visibility <> 'private') then raise exception 'Not found'; end if;
    if public.are_friends(me, target) then return; end if;
    if exists (select 1 from public.friends where a = target and b = me and status = 'pending') then
      delete from public.friends where status = 'pending' and a = target and b = me; insert into public.friends values (me, target, 'friend') on conflict do nothing;
    else insert into public.friends values (me, target, 'pending') on conflict do nothing; end if;
  elsif action = 'accept' then
    delete from public.friends where status = 'pending' and a = target and b = me;
    if not found then raise exception 'No request to accept'; end if;
    insert into public.friends values (target, me, 'friend') on conflict do nothing;
  elsif action = 'decline' then delete from public.friends where status = 'pending' and a = target and b = me;
  elsif action = 'remove' then delete from public.friends where status in ('friend','pending') and ((a = me and b = target) or (a = target and b = me));
  elsif action = 'follow' then
    if not exists (select 1 from public.social_profiles where user_id = target and visibility = 'public') then raise exception 'Only public profiles can be followed'; end if;
    insert into public.friends values (me, target, 'follow') on conflict do nothing;
  elsif action = 'unfollow' then delete from public.friends where a = me and b = target and status = 'follow';
  else raise exception 'Unknown action'; end if;
end $$;
create or replace function public.social_report(target uuid, why text) returns void language sql security definer set search_path = '' as $$ insert into public.reports (reporter, target, reason) select auth.uid(), target, left(why, 300) where auth.uid() is not null $$;

create or replace function public.group_create(n text, k text default 'group') returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  if not exists (select 1 from public.social_profiles where user_id = auth.uid()) then raise exception 'Create your community profile first'; end if;
  if (select count(*) from public.groups where owner = auth.uid()) >= 10 then raise exception 'You can own up to 10 groups'; end if;
  insert into public.groups (owner, name, kind) values (auth.uid(), n, k) returning * into g;
  insert into public.group_members values (g.id, auth.uid());
  return to_jsonb(g);
end $$;
create or replace function public.group_join(c text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  if not exists (select 1 from public.social_profiles where user_id = auth.uid()) then raise exception 'Create your community profile first'; end if;
  select * into g from public.groups where code = upper(trim(c));
  if not found then raise exception 'No group has that code'; end if;
  insert into public.group_members values (g.id, auth.uid()) on conflict do nothing;
  return to_jsonb(g);
end $$;
create or replace function public.group_leave(g uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.group_members where group_id = g and user_id = auth.uid();
  delete from public.groups where id = g and owner = auth.uid();
end $$;
create or replace function public.my_groups() returns setof jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(g) - 'owner' || jsonb_build_object('mine', g.owner = auth.uid(), 'members', (select count(*) from public.group_members where group_id = g.id))
  from public.groups g join public.group_members m on m.group_id = g.id where m.user_id = auth.uid() order by g.name $$;

-- Only people who chose to appear are listed, and only in the detail they chose.
create or replace function public.leaderboard(category text, f jsonb default '{}') returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); col text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  col := case category when 'total' then 'total' when 'dots' then 'dots' when 'gl' then 'gl' when 'relative' then 'relative' when 'squat' then 'squat_gain' when 'bench' then 'bench_gain' when 'deadlift' then 'deadlift_gain' when 'improvement' then 'improvement' when 'consistency' then 'consistency' end;
  if col is null then raise exception 'Unknown leaderboard'; end if;
  if f->>'group' is not null and not exists (select 1 from public.group_members where group_id = (f->>'group')::uuid and user_id = me) then raise exception 'You are not in that group'; end if;
  return query execute format($q$
    select jsonb_build_object('rank', rank() over (order by l.%1$I desc), 'id', p.user_id, 'me', p.user_id = $1, 'name', p.name, 'handle', p.handle, 'country', p.country, 'weight_class', p.weight_class, 'equipment', p.equipment, 'sex', p.sex,
      'experience', p.experience, 'value', l.%1$I, 'total', case when %1$L in ('relative', 'dots', 'gl') and not (p.share_bodyweight or p.user_id = $1) then null else l.total end)
    from public.leaderboards l join public.social_profiles p using (user_id)
    where p.leaderboard and l.%1$I is not null and not public.is_blocked($1, p.user_id)
      and (%1$L <> 'relative' or p.share_bodyweight or p.user_id = $1)
      and (p.user_id = $1 or p.visibility = 'public' or (p.visibility = 'friends' and public.are_friends($1, p.user_id)) or ($2->>'group' is not null and p.visibility <> 'private' and exists (select 1 from public.group_members m where m.group_id = ($2->>'group')::uuid and m.user_id = p.user_id)))
      and ($2->>'group' is null or exists (select 1 from public.group_members m where m.group_id = ($2->>'group')::uuid and m.user_id = p.user_id))
      and ($2->>'friends' is distinct from 'true' or p.user_id = $1 or public.are_friends($1, p.user_id))
      and ($2->>'weight_class' is null or p.weight_class = $2->>'weight_class') and ($2->>'sex' is null or p.sex = $2->>'sex')
      and ($2->>'equipment' is null or p.equipment = $2->>'equipment') and ($2->>'country' is null or p.country = $2->>'country')
      and ($2->>'experience' is null or p.experience = $2->>'experience') and ($2->>'federation' is null or p.federation = $2->>'federation')
      and ($2->>'age' is null or case $2->>'age' when 'junior' then extract(year from current_date) - p.birth_year <= 23 when 'open' then extract(year from current_date) - p.birth_year between 24 and 39 when 'master' then extract(year from current_date) - p.birth_year >= 40 end)
    order by l.%1$I desc limit 100 $q$, col) using me, f;
end $$;

create or replace function public.post_create(k text, b jsonb, aud text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.social_profiles;
begin
  select * into p from public.social_profiles where user_id = auth.uid();
  if not found then raise exception 'Create your community profile first'; end if;
  if (k = 'workout' and not p.share_workouts) or (k <> 'workout' and not p.share_prs) then raise exception 'Sharing is turned off in your privacy settings'; end if;
  if p.visibility = 'private' then raise exception 'Your community profile is private'; end if;
  if (select count(*) from public.posts where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'That is enough posts for today'; end if;
  insert into public.posts (user_id, kind, body, audience) values (auth.uid(), k, b, case when p.visibility = 'public' then aud else 'friends' end);
end $$;
create or replace function public.post_delete(pid bigint) returns void language sql security definer set search_path = '' as $$ delete from public.posts where id = pid and user_id = auth.uid() $$;
create or replace function public.feed() returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'kind', o.kind, 'body', o.body, 'at', o.created_at, 'me', o.user_id = auth.uid(), 'name', p.name, 'handle', p.handle, 'user', p.user_id)
  from public.posts o join public.social_profiles p using (user_id)
  where auth.uid() is not null and not public.is_blocked(auth.uid(), o.user_id) and (o.user_id = auth.uid() or (public.can_see(auth.uid(), o.user_id) and (public.are_friends(auth.uid(), o.user_id)
    or (o.audience = 'public' and p.visibility = 'public' and exists (select 1 from public.friends where a = auth.uid() and b = o.user_id and status = 'follow')))))
  order by o.created_at desc limit 60 $$;

create or replace function public.challenge_create(t text, m text, k text, s date, e date, aud text, rival uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if not exists (select 1 from public.social_profiles where user_id = auth.uid()) then raise exception 'Create your community profile first'; end if;
  if (select count(*) from public.challenges where owner = auth.uid() and ends >= current_date) >= 10 then raise exception 'You already have 10 running challenges'; end if;
  if k = 'battle' and not public.are_friends(auth.uid(), rival) then raise exception 'Battles are between friends'; end if;
  insert into public.challenges (owner, title, metric, kind, starts, ends, audience) values (auth.uid(), t, m, k, s, e, case when k = 'battle' then 'friends' else aud end) returning id into cid;
  insert into public.challenge_members values (cid, auth.uid());
  if k = 'battle' then insert into public.challenge_members values (cid, rival); end if;
  return cid;
end $$;
create or replace function public.challenge_join(c uuid, joining boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not joining then
    delete from public.challenge_members where challenge_id = c and user_id = auth.uid();
    delete from public.challenges where id = c and owner = auth.uid();
    return;
  end if;
  if not exists (select 1 from public.social_profiles where user_id = auth.uid()) then raise exception 'Create your community profile first'; end if;
  if not exists (select 1 from public.challenges x where x.id = c and x.kind = 'monthly' and x.ends >= current_date and (x.audience = 'public' or public.are_friends(auth.uid(), x.owner)) and not public.is_blocked(auth.uid(), x.owner)) then raise exception 'Not found'; end if;
  insert into public.challenge_members values (c, auth.uid()) on conflict do nothing;
end $$;
create or replace function public.challenge_value(uid uuid, m text, s date, e date) returns numeric language sql stable security definer set search_path = '' as $$
  select case m when 'sessions' then (select count(distinct performed_on) from public.workout_sets where user_id = uid and performed_on between s and e)
    when 'volume' then (select coalesce(sum(kg * reps), 0) from public.workout_sets where user_id = uid and performed_on between s and e and not missed and kind <> 'warmup')
    else (select round(avg(g), 2) from (select (max(x) filter (where performed_on between s and e) / nullif(max(x) filter (where performed_on < s), 0) - 1) * 100 as g
      from (select ml.lift, w.performed_on, w.kg * case when w.reps = 1 then 1 else 1 + w.reps / 30.0 end as x from public.workout_sets w join public.main_lifts ml using (exercise_id) where w.user_id = uid and not w.missed and w.reps between 1 and 8 and w.performed_on between s - 90 and e) q group by lift) z) end $$;
create or replace function public.challenge_list() returns setof jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) - 'owner' || jsonb_build_object('mine', c.owner = auth.uid(), 'joined', exists (select 1 from public.challenge_members where challenge_id = c.id and user_id = auth.uid()),
    'board', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'me', p.user_id = auth.uid(), 'value', public.challenge_value(p.user_id, c.metric, c.starts, c.ends))), '[]')
      from public.challenge_members m join public.social_profiles p using (user_id) where m.challenge_id = c.id and (p.user_id = auth.uid() or public.can_see(auth.uid(), p.user_id))))
  from public.challenges c where auth.uid() is not null and c.ends >= current_date - 30 and not public.is_blocked(auth.uid(), c.owner)
    and (exists (select 1 from public.challenge_members where challenge_id = c.id and user_id = auth.uid()) or (c.kind = 'monthly' and c.ends >= current_date and (c.audience = 'public' or public.are_friends(auth.uid(), c.owner))))
  order by c.ends limit 40 $$;

create or replace function public.refresh_me() returns void language sql security definer set search_path = '' as $$ select public.refresh_leaderboard(auth.uid()) $$;

-- Cloud coach: the server function calls this first. Returns false over the daily limit.
create or replace function public.coach_allow(chars int, daily int default 30) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.ai_insights where user_id = auth.uid() and created_at > now() - interval '1 day') >= least(daily, 100) then return false; end if;
  insert into public.ai_insights (user_id, question_chars) values (auth.uid(), chars);
  return true;
end $$;

-- 5. Who may call what ------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in (
    'sync_push','sync_pull','sync_table','num','delete_my_account','social_save','social_me','social_search','social_network','social_act','social_report','group_create','group_join','group_leave','my_groups','leaderboard',
    'post_create','post_delete','feed','challenge_create','challenge_join','challenge_list','refresh_me','coach_allow','card','can_see','are_friends','is_blocked','challenge_value','refresh_leaderboard','recompute_records','project_workout','project_program','project_competition','project_video','project_xp','sync_before_write')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('card','can_see','are_friends','is_blocked','challenge_value','refresh_leaderboard','recompute_records','project_workout','project_program','project_competition','project_video','project_xp','sync_before_write') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- 6. Private video storage --------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('videos', 'videos', false, 209715200, array['video/mp4','video/quicktime','video/webm','video/x-m4v']) on conflict (id) do nothing;
    execute 'drop policy if exists "own videos" on storage.objects';
    execute 'create policy "own videos" on storage.objects for all to authenticated using (bucket_id = ''videos'' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = ''videos'' and (storage.foldername(name))[1] = (select auth.uid())::text)';
  end if;
end $$;
