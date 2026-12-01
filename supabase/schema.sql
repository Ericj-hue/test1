-- Snooker Scoreboard: online accounts.
-- Paste all of this into the Supabase SQL Editor and press Run. Safe to run again.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 200),
  -- The saved match or player list, exactly as the app stores it. Null = deleted.
  value text check (char_length(value) <= 1000000),
  -- When it was changed on the phone (milliseconds). The newest change wins.
  modified_at bigint not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);

create index if not exists records_user_updated on public.records (user_id, updated_at);

-- Every person can only ever see and change their own rows.
alter table public.records enable row level security;

drop policy if exists "Own records: read" on public.records;
create policy "Own records: read" on public.records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Own records: add" on public.records;
create policy "Own records: add" on public.records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Own records: change" on public.records;
create policy "Own records: change" on public.records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;

-- Ignore changes older than what is already saved, and stop a phone with a
-- wrong clock from writing dates in the future.
create or replace function public.records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.modified_at := least(new.modified_at, (extract(epoch from clock_timestamp()) * 1000)::bigint + 60000);
  if tg_op = 'UPDATE' and new.modified_at < old.modified_at then
    return null;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();

-- Lets a signed-in person delete their own account (and, with it, their data).
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
