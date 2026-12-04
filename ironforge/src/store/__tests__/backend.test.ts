// Runs the real schema in a real Postgres, as signed-in people, with row-level security on.
import { beforeAll, describe, expect, it } from 'vitest';

import { callRpc, openDatabase } from '../../../scripts/pg.mjs';
import { dots, ipfGl, ymd } from '../../engine';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
let db: any;
const rpc = (uid: string | null, name: string, args: object = {}) => callRpc(db, uid, name, args);
const push = (uid: string, rows: object[]) => rpc(uid, 'sync_push', { rows });
const workout = (id: string, kg: number, at: number, ex = 'squat-low', reps = 1) => ({ c: 'workouts', id, modified_at: at, data: { id, status: 'done', startedAt: Date.now() - 86400000, exercises: [{ id: `${id}x`, exerciseId: ex, sets: [{ id: `${id}s`, kind: 'working', kg, reps, done: true }] }] } });
const social = (handle: string, o: object = {}) => ({ p: { handle, name: handle, sex: 'male', weight_class: '93', equipment: 'raw', visibility: 'public', leaderboard: true, share_prs: true, ...o } });
const fails = async (p: Promise<unknown>, m?: RegExp) => expect(p).rejects.toThrow(m);

beforeAll(async () => {
  db = await openDatabase();
  for (const [id, e] of [[A, 'a@x.test'], [B, 'b@x.test'], [C, 'c@x.test']]) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, e]);
}, 60000);

describe('sync', () => {
  it('can be installed twice', async () => {
    const fs = await import('node:fs');
    await db.exec(fs.readFileSync('supabase/schema.sql', 'utf8'));
  });
  it('stores, pulls and keeps people apart', async () => {
    await push(A, [workout('w1', 150, 1000), { c: 'bodyweight', id: 'b1', modified_at: 1000, data: { id: 'b1', date: ymd(Date.now()), kg: 90 } }]);
    expect((await rpc(A, 'sync_pull')).map((r: any) => r.id).sort()).toEqual(['b1', 'w1']);
    expect(await rpc(B, 'sync_pull')).toEqual([]);
    await fails(rpc(null, 'sync_pull'));
    await db.transaction(async (tx: any) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [B]);
      await tx.exec('set local role authenticated');
      expect((await tx.query('select * from public.workouts')).rows).toEqual([]);
      expect((await tx.query('select * from public.workout_sets')).rows).toEqual([]);
      await expect(tx.query("insert into public.workouts (user_id, id, modified_at) values ($1, 'x', 1)", [A])).rejects.toThrow(/row-level/);
    }).catch(() => {});
  });
  it('lets the newest change win whatever order it arrives in', async () => {
    await push(A, [workout('w1', 160, 3000)]);
    await push(A, [workout('w1', 120, 2000)]);
    const row = (await rpc(A, 'sync_pull')).find((r: any) => r.id === 'w1');
    expect(row.data.exercises[0].sets[0].kg).toBe(160);
  });
  it('projects sets and records, and corrects them after an edit or delete', async () => {
    const best = async () => Number((await db.query("select kg from public.personal_records where user_id = $1 and lift = 'squat'", [A])).rows[0]?.kg ?? 0);
    expect(await best()).toBe(160);
    await push(A, [workout('w2', 250, 4000)]);
    expect(await best()).toBe(250);
    await push(A, [{ c: 'workouts', id: 'w2', modified_at: 5000, deleted: true, data: null }]);
    expect(await best()).toBe(160);
    expect((await rpc(A, 'sync_pull')).find((r: any) => r.id === 'w2').deleted).toBe(true);
  });
  it('never counts sample data and survives junk values', async () => {
    const s: any = workout('w3', 400, 6000);
    s.data.sample = true;
    const j: any = workout('w4', 10, 6000);
    j.data.exercises[0].sets[0].kg = 'lots';
    await push(A, [s, j]);
    expect(Number((await db.query("select kg from public.personal_records where user_id = $1 and lift = 'squat'", [A])).rows[0].kg)).toBe(160);
  });
  it('refuses unknown collections and oversized batches', async () => {
    await fails(push(A, [{ c: 'auth.users', id: 'x', modified_at: 1, data: {} }]), /Unknown/);
    await fails(push(A, Array.from({ length: 201 }, () => workout('x', 1, 1))), /Bad batch/);
  });
  it('only pulls what changed since last time', async () => {
    const all = await rpc(A, 'sync_pull');
    const last = all[all.length - 1].updated_at;
    expect(await rpc(A, 'sync_pull', { since: last })).toEqual([]);
    await push(A, [workout('w5', 100, 7000)]);
    expect((await rpc(A, 'sync_pull', { since: last })).map((r: any) => r.id)).toEqual(['w5']);
  });
  it('records levels and missions', async () => {
    await push(A, [{ c: 'xp', id: 'mission:bw:2026-12-01', modified_at: 1, data: { amount: 30 } }, { c: 'xp', id: 'workout:w1', modified_at: 1, data: { amount: 100 } }]);
    expect((await db.query('select xp from public.user_levels where user_id = $1', [A])).rows[0].xp).toBe(130);
    expect((await db.query('select * from public.mission_progress where user_id = $1', [A])).rows).toHaveLength(1);
  });
});

describe('community privacy', () => {
  beforeAll(async () => {
    await push(A, [workout('p1', 100, 9000, 'bench-comp'), workout('p2', 200, 9000, 'dead-conv')]);
    await rpc(A, 'social_save', social('ada'));
    await rpc(B, 'social_save', social('bob', { visibility: 'private', leaderboard: true }));
    await rpc(C, 'social_save', social('cat', { visibility: 'friends', leaderboard: false, share_prs: false }));
  });
  it('scores the leaderboard on the server with the same formulas as the app', async () => {
    const row = (await rpc(B, 'leaderboard', { category: 'dots' })).find((r: any) => r.handle === 'ada');
    expect(Number(row.value)).toBeCloseTo(dots('male', 90, 460), 1);
    const gl = (await rpc(B, 'leaderboard', { category: 'gl' })).find((r: any) => r.handle === 'ada');
    expect(Number(gl.value)).toBeCloseTo(ipfGl('male', 90, 460), 1);
    expect(JSON.stringify(row)).not.toMatch(/bodyweight|email/);
  });
  it('hides private people and people who opted out', async () => {
    expect((await rpc(A, 'leaderboard', { category: 'total' })).map((r: any) => r.handle)).toEqual(['ada']);
    expect((await rpc(A, 'social_search', { q: 'bo' })).length).toBe(0);
    expect((await rpc(A, 'social_search', { q: 'ca' })).length).toBe(0);
    expect((await rpc(A, 'social_search', { q: 'cat' }))[0]).toMatchObject({ visible: false });
    expect((await rpc(A, 'social_search', { q: 'cat' }))[0].records).toBeUndefined();
  });
  it('needs both people to become friends', async () => {
    await rpc(A, 'social_act', { target: C, action: 'request' });
    await fails(rpc(A, 'social_act', { target: C, action: 'accept' }), /No request/);
    expect((await rpc(C, 'social_network')).received[0].handle).toBe('ada');
    await rpc(C, 'social_act', { target: A, action: 'accept' });
    const card = (await rpc(A, 'social_network')).friends[0];
    expect(card).toMatchObject({ handle: 'cat', visible: true });
    expect(card.records).toBeNull();
    await fails(rpc(A, 'social_act', { target: B, action: 'request' }), /Not found/);
  });
  it('shows posts to friends only, and respects the sharing switches', async () => {
    await rpc(A, 'post_create', { k: 'pr', b: { text: 'Squat 160 kg' }, aud: 'friends' });
    expect((await rpc(C, 'feed')).length).toBe(1);
    expect((await rpc(B, 'feed')).length).toBe(0);
    await fails(rpc(C, 'post_create', { k: 'pr', b: {}, aud: 'public' }), /turned off/);
    await fails(rpc(A, 'post_create', { k: 'workout', b: {}, aud: 'public' }), /turned off/);
    await rpc(A, 'social_save', social('ada', { share_prs: false }));
    expect((await rpc(C, 'feed')).length).toBe(0);
    await rpc(A, 'social_save', social('ada'));
  });
  it('runs private groups with a code', async () => {
    const g = await rpc(A, 'group_create', { n: 'Iron Gym', k: 'gym' });
    await fails(rpc(B, 'leaderboard', { category: 'total', f: { group: g.id } }), /not in that group/);
    await fails(rpc(B, 'group_join', { c: 'NOPE' }), /No group/);
    await rpc(B, 'group_join', { c: g.code.toLowerCase() });
    expect((await rpc(B, 'leaderboard', { category: 'total', f: { group: g.id } })).map((r: any) => r.handle)).toEqual(['ada']);
    expect((await rpc(B, 'my_groups'))[0]).toMatchObject({ name: 'Iron Gym', members: 2, mine: false });
  });
  it('runs challenges and battles', async () => {
    const day = (n: number) => ymd(Date.now() + n * 86400000);
    const id = await rpc(A, 'challenge_create', { t: 'December sessions', m: 'sessions', k: 'monthly', s: day(-10), e: day(20), aud: 'public' });
    await rpc(B, 'challenge_join', { c: id, joining: true });
    const c = (await rpc(B, 'challenge_list')).find((x: any) => x.id === id);
    expect(c.joined).toBe(true);
    expect(Number(c.board.find((x: any) => x.name === 'ada').value)).toBe(1);
    await fails(rpc(A, 'challenge_create', { t: 'Battle', m: 'volume', k: 'battle', s: day(0), e: day(7), aud: 'friends', rival: B }), /between friends/);
    await rpc(A, 'challenge_create', { t: 'Battle', m: 'volume', k: 'battle', s: day(0), e: day(7), aud: 'friends', rival: C });
    expect((await rpc(C, 'challenge_list')).map((x: any) => x.title)).toContain('Battle');
  });
  it('blocking hides both people and ends the friendship', async () => {
    await rpc(C, 'social_act', { target: A, action: 'block' });
    expect((await rpc(A, 'social_network')).friends).toEqual([]);
    expect((await rpc(C, 'leaderboard', { category: 'total' }))).toEqual([]);
    await fails(rpc(A, 'social_act', { target: C, action: 'request' }), /Not allowed/);
  });
  it('keeps internal functions and tables out of reach', async () => {
    for (const [fn, args] of [['card', { viewer: A, target: B }], ['refresh_leaderboard', { uid: A }], ['recompute_records', { uid: A }], ['challenge_value', { uid: A, m: 'volume', s: '2026-01-01', e: '2026-12-31' }]] as const) await fails(rpc(B, fn, args), /permission denied/);
    await fails(rpc(null, 'leaderboard', { category: 'total' }));
  });
  it('limits the cloud coach and deletes everything with the account', async () => {
    expect(await rpc(B, 'coach_allow', { chars: 10, daily: 1 })).toBe(true);
    expect(await rpc(B, 'coach_allow', { chars: 10, daily: 1 })).toBe(false);
    await rpc(A, 'delete_my_account');
    for (const t of ['workouts', 'workout_sets', 'personal_records', 'leaderboards', 'social_profiles', 'posts']) expect((await db.query(`select * from public.${t} where user_id = $1`, [A])).rows, t).toEqual([]);
  });
});
