-- Row-level security checks. Run after auth_stub.sql and the migration; see supabase/tests/run.sh.
grant select, insert, update, delete on public.athlete_backups, public.coach_access to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
insert into public.athlete_backups (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{"sessions":[1]}');
\echo '1. A writes a row for B (expect RLS error):'
insert into public.athlete_backups (user_id, data) values ('00000000-0000-0000-0000-00000000000b', '{}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
\echo '2. B reads before grant (expect 0):'
select count(*) from public.athlete_backups;
\echo '3. B grants itself access to A (expect RLS error):'
insert into public.coach_access values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
insert into public.coach_access values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
\echo '4. B reads after A grants (expect 1):'
select count(*) from public.athlete_backups;
\echo '5. B overwrites A backup (expect 0 rows changed):'
with u as (update public.athlete_backups set data = '{}' returning 1) select count(*) from u;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \g /dev/null
\echo '6. Stranger C reads (expect 0):'
select count(*) from public.athlete_backups;
reset role;
set role anon;
\echo '7. Signed-out reads (expect permission error):'
select count(*) from public.athlete_backups;
\echo '8. Signed-out calls delete_my_account (expect permission error):'
select public.delete_my_account();
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
\echo '9. A deletes own account:'
select public.delete_my_account();
reset role;
\echo '10. users, backups, grants left (expect 2, 0, 0):'
select (select count(*) from auth.users) users, (select count(*) from public.athlete_backups) backups, (select count(*) from public.coach_access) grants;
