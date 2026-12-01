/** A real Postgres (PGlite) with the bits of Supabase the schema needs. Used by the tests and the local backend. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function openDatabase(dir) {
  const db = new PGlite(dir);
  await db.exec(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    end $$;
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text, salt text, created_at timestamptz default now());
    create or replace function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(readFileSync(path.join(root, 'supabase/schema.sql'), 'utf8'));
  return db;
}

/** Calls a database function exactly as the API does: as the signed-in person, under row-level security. */
export async function callRpc(db, uid, name, args = {}) {
  if (!/^[a-z_]+$/.test(name)) throw new Error('Bad function name');
  const keys = Object.keys(args);
  if (keys.some((k) => !/^[a-z_]+$/.test(k))) throw new Error('Bad argument');
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    const { rows: meta } = await tx.query('select proretset from pg_proc where proname = $1', [name]);
    const { rows } = await tx.query(`select * from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as result`, values);
    const out = rows.map((r) => (Object.keys(r).length === 1 && 'result' in r ? r.result : r));
    return meta[0]?.proretset ? out : (out[0] ?? null);
  });
}
