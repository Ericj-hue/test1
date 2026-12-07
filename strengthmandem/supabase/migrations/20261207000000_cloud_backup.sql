-- StrengthMandem cloud backup.
-- Each athlete owns one backup row. Row-level security means a signed-in user
-- can only read and write their own row. Coaches can read an athlete's backup
-- only after that athlete grants access, and the athlete can revoke it.
-- Videos are never uploaded: backups hold measurements and logs only.

create table if not exists public.athlete_backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  app_version text,
  updated_at timestamptz not null default now()
);

create table if not exists public.coach_access (
  athlete_id uuid not null references auth.users (id) on delete cascade,
  coach_id uuid not null references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (athlete_id, coach_id),
  check (athlete_id <> coach_id)
);

alter table public.athlete_backups enable row level security;
alter table public.coach_access enable row level security;

-- Backups: the owner has full access.
create policy "owner reads backup" on public.athlete_backups
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner inserts backup" on public.athlete_backups
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner updates backup" on public.athlete_backups
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner deletes backup" on public.athlete_backups
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Backups: an authorised coach can read, never write.
create policy "authorised coach reads backup" on public.athlete_backups
  for select to authenticated using (
    exists (
      select 1 from public.coach_access ca
      where ca.athlete_id = athlete_backups.user_id and ca.coach_id = (select auth.uid())
    )
  );

-- Coach access: only the athlete grants or revokes; both sides can see the grant.
create policy "athlete grants coach" on public.coach_access
  for insert to authenticated with check ((select auth.uid()) = athlete_id);
create policy "athlete revokes coach" on public.coach_access
  for delete to authenticated using ((select auth.uid()) = athlete_id);
create policy "parties read grant" on public.coach_access
  for select to authenticated using ((select auth.uid()) in (athlete_id, coach_id));

create index if not exists coach_access_coach_idx on public.coach_access (coach_id);

-- In-app account deletion (required by the App Store for apps with accounts).
-- Deletes the caller's auth user; their backup and grants cascade.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
