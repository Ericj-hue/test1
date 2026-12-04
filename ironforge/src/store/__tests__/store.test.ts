import { describe, expect, it } from 'vitest';

import { callRpc, openDatabase } from '../../../scripts/pg.mjs';
import type { Bodyweight, Workout } from '../../engine';
import { createAppStore, type KeyValue, type Remote } from '../core';

function memory(): KeyValue & { data: Map<string, string>; fail?: boolean } {
  const data = new Map<string, string>();
  const self: any = {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => { if (self.fail) throw new Error('full'); data.set(k, v); },
    removeItem: async (k: string) => void data.delete(k),
    getAllKeys: async () => [...data.keys()],
    multiGet: async (ks: string[]) => ks.map((k) => [k, data.get(k) ?? null] as const),
    multiSet: async (ps: [string, string][]) => { if (self.fail) throw new Error('full'); for (const [k, v] of ps) data.set(k, v); },
    multiRemove: async (ks: string[]) => ks.forEach((k) => data.delete(k)),
  };
  return self;
}
const bw = (id: string, kg: number): Bodyweight => ({ id, modifiedAt: 0, date: '2026-01-01', kg });

describe('saving on the device', () => {
  it('survives a restart in the middle of a workout', async () => {
    const kv = memory();
    const s = createAppStore(kv);
    await s.getState().init();
    const w: Workout = { id: 'w', modifiedAt: 0, name: 'Squat', startedAt: 1, status: 'active', exercises: [{ id: 'x', exerciseId: 'squat-low', sets: [{ id: 's', kind: 'working', kg: 140, reps: 5, done: true }] }] };
    s.getState().put('workouts', w);
    await s.getState().flush();
    const t = createAppStore(kv);
    await t.getState().init();
    expect(t.getState().db.workouts.w.exercises[0].sets[0].kg).toBe(140);
    expect(t.getState().db.workouts.w.status).toBe('active');
  });
  it('opens even if one record is damaged, and reports a full phone', async () => {
    const kv = memory();
    kv.data.set('ironforge/guest/bodyweight/bad', '{oops');
    kv.data.set('ironforge/guest/bodyweight/ok', JSON.stringify(bw('ok', 80)));
    const s = createAppStore(kv);
    await s.getState().init();
    expect(Object.keys(s.getState().db.bodyweight)).toEqual(['ok']);
    kv.fail = true;
    s.getState().put('bodyweight', bw('x', 81));
    await s.getState().flush();
    await new Promise((r) => setTimeout(r, 0));
    expect(s.getState().saveError).toMatch(/storage/);
  });
  it('keeps the demo apart from real data', async () => {
    const kv = memory();
    const s = createAppStore(kv);
    await s.getState().init();
    s.getState().put('bodyweight', bw('mine', 80));
    await s.getState().startDemo();
    expect(Object.keys(s.getState().db.workouts).length).toBeGreaterThan(50);
    s.getState().put('bodyweight', bw('extra', 1));
    expect(s.getState().db.bodyweight.extra.sample).toBe(true);
    await s.getState().openSpace('guest');
    expect(Object.keys(s.getState().db.bodyweight)).toEqual(['mine']);
    expect(s.getState().db.workouts).toEqual({});
  });
  it('backs up and restores, never over newer data', async () => {
    const s = createAppStore(memory());
    await s.getState().init();
    s.getState().put('bodyweight', bw('a', 80));
    const file = s.getState().exportJson();
    s.getState().put('bodyweight', bw('a', 90));
    expect(s.getState().importJson(file)).toBe(0);
    s.getState().remove('bodyweight', 'a');
    expect(s.getState().importJson(file)).toBe(1);
    expect(() => s.getState().importJson('{"app":"other"}')).toThrow();
  });
});

describe('sync against the real database', async () => {
  const db = await openDatabase();
  const U = '00000000-0000-0000-0000-000000000001';
  await db.query('insert into auth.users (id, email) values ($1, $2)', [U, 's@x.test']);
  let online = true;
  const remote: Remote = {
    async pull(since) {
      if (!online) throw new Error('offline');
      return (await callRpc(db, U, 'sync_pull', { since })).map((r: any) => ({ ...r, modified_at: Number(r.modified_at), updated_at: new Date(r.updated_at).toISOString() }));
    },
    async push(rows) {
      if (!online) throw new Error('offline');
      await callRpc(db, U, 'sync_push', { rows });
    },
  };
  const device = async () => {
    const kv = memory();
    const s = createAppStore(kv);
    await s.getState().openSpace(U);
    return s;
  };

  it('logs offline, then sends everything when back online', async () => {
    const a = await device();
    online = false;
    a.getState().put('bodyweight', bw('d1', 80));
    a.getState().put('bodyweight', bw('d2', 81));
    await a.getState().sync(remote);
    expect(a.getState()).toMatchObject({ pending: 2, syncError: 'offline' });
    online = true;
    await a.getState().sync(remote);
    expect(a.getState()).toMatchObject({ pending: 0, syncError: null });
    const b = await device();
    await b.getState().sync(remote);
    expect(Object.keys(b.getState().db.bodyweight).sort()).toEqual(['d1', 'd2']);
  });
  it('resolves edits on two devices to the newest, and carries deletes over', async () => {
    const a = await device();
    const b = await device();
    await a.getState().sync(remote);
    await b.getState().sync(remote);
    a.getState().put('bodyweight', bw('d1', 85));
    await new Promise((r) => setTimeout(r, 5));
    b.getState().put('bodyweight', bw('d1', 86));
    await b.getState().sync(remote);
    await a.getState().sync(remote);
    expect(a.getState().db.bodyweight.d1.kg).toBe(86);
    a.getState().remove('bodyweight', 'd2');
    await a.getState().sync(remote);
    await b.getState().sync(remote);
    expect(b.getState().db.bodyweight.d2).toBeUndefined();
  });
  it('brings guest records into a new account', async () => {
    const kv = memory();
    const s = createAppStore(kv);
    await s.getState().init();
    s.getState().put('bodyweight', bw('g1', 77));
    await s.getState().openSpace(U);
    expect(await s.getState().adoptGuest()).toBe(1);
    await s.getState().sync(remote);
    const other = await device();
    await other.getState().sync(remote);
    expect(other.getState().db.bodyweight.g1.kg).toBe(77);
  });
  it('never sends where a video is kept on the phone', async () => {
    const a = await device();
    a.getState().put('videos', { id: 'v', modifiedAt: 0, title: 'T', lift: 'squat', date: 1, marks: [{ id: 'm', t: 1.5, text: 'Knees' }], tags: [], uri: 'file:///private/x.mp4' });
    await a.getState().sync(remote);
    const row = (await remote.pull(null)).find((r) => r.id === 'v')!;
    expect(JSON.stringify(row)).not.toContain('private');
    expect((await db.query('select body from public.video_notes')).rows).toEqual([{ body: 'Knees' }]);
    expect(a.getState().db.videos.v.uri).toBe('file:///private/x.mp4');
  });
  it('keeps a record restored from a backup after it was deleted and synced', async () => {
    const a = await device();
    a.getState().put('bodyweight', bw('r1', 90));
    await a.getState().sync(remote);
    const file = a.getState().exportJson();
    await new Promise((r) => setTimeout(r, 5));
    a.getState().remove('bodyweight', 'r1');
    await a.getState().sync(remote);
    expect(a.getState().importJson(file)).toBeGreaterThan(0);
    await a.getState().sync(remote);
    await a.getState().sync(remote);
    expect(a.getState().db.bodyweight.r1?.kg).toBe(90);
    const b = await device();
    await b.getState().sync(remote);
    expect(b.getState().db.bodyweight.r1?.kg).toBe(90);
  });
  it('stops a sync in flight when the person logs out, leaving nothing in guest', async () => {
    const a = await device();
    a.getState().put('bodyweight', bw('m1', 70));
    await a.getState().sync(remote);
    const kv = memory();
    const s = createAppStore(kv);
    await s.getState().openSpace(U);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow: Remote = { async pull(since) { await gate; return remote.pull(since); }, push: remote.push };
    const run = s.getState().sync(slow);
    await s.getState().openSpace('guest');
    release();
    await run;
    await s.getState().idle();
    expect(s.getState().db.bodyweight.m1).toBeUndefined();
    expect((await kv.getAllKeys()).filter((k) => k.includes('/guest/'))).toEqual([]);
    expect(await kv.getItem(`ironforge/${U}/_cursor`)).toBeNull();
    await s.getState().openSpace(U);
    await s.getState().sync(remote);
    expect(s.getState().db.bodyweight.m1.kg).toBe(70);
  });
});
