import { describe, expect, it } from 'vitest';

import { createAppStore } from '../appStore';
import { createMemoryStorage, KEYS } from '../persistence';
import { countGuestMatches, createAccountStorage, importGuestData, type Remote, type RemoteRecord } from '../sync';

/** Behaves like the database table: one copy per key, older changes ignored. */
function fakeServer() {
  const rows = new Map<string, RemoteRecord>();
  let clock = Date.parse('2026-12-01T00:00:00Z');
  const state = { online: true, pushes: 0 };
  const remote: Remote = {
    async pull(since) {
      if (!state.online) throw new Error('offline');
      return [...rows.values()].filter((row) => since === null || row.updated_at >= since);
    },
    async push(records) {
      if (!state.online) throw new Error('offline');
      for (const record of records) {
        const old = rows.get(record.key);
        if (old && record.modified_at < old.modified_at) continue;
        state.pushes += 1;
        rows.set(record.key, { ...record, updated_at: new Date((clock += 1000)).toISOString() });
      }
    },
  };
  return { rows, remote, state };
}

const M1 = KEYS.match('m1');
const profile = (id: string, name: string) => ({ id, name, colour: '#fff', createdAt: 1 });

describe('account storage', () => {
  it('keeps accounts on the same phone apart, and away from guest data', async () => {
    const base = createMemoryStorage({ [M1]: 'guest' });
    const ann = createAccountStorage(base, 'ann');
    const bob = createAccountStorage(base, 'bob');
    await ann.setItem(M1, 'ann');
    expect(await bob.getItem(M1)).toBeNull();
    expect(await bob.getAllKeys()).toEqual([]);
    expect(await ann.getAllKeys()).toEqual([M1]);
    expect(await base.getItem(M1)).toBe('guest');
    await ann.clear();
    expect(await ann.getItem(M1)).toBeNull();
    expect(await base.getItem(M1)).toBe('guest');
  });

  it('brings matches to a second phone, including later changes and deletions', async () => {
    const server = fakeServer();
    let time = 1000;
    const now = () => (time += 1);
    const phone = createAccountStorage(createMemoryStorage(), 'ann', { now });
    const tablet = createAccountStorage(createMemoryStorage(), 'ann', { now });

    await phone.setItem(M1, 'one');
    await phone.sync(server.remote);
    expect(await phone.pendingCount()).toBe(0);
    expect(await tablet.sync(server.remote)).toBe(true);
    expect(await tablet.getItem(M1)).toBe('one');
    expect(await tablet.sync(server.remote)).toBe(false);

    await tablet.setItem(M1, 'two');
    await tablet.sync(server.remote);
    await phone.sync(server.remote);
    expect(await phone.getItem(M1)).toBe('two');

    await phone.removeItem(M1);
    await phone.sync(server.remote);
    await tablet.sync(server.remote);
    expect(await tablet.getItem(M1)).toBeNull();
  });

  it('keeps changes made offline and sends them later', async () => {
    const server = fakeServer();
    server.state.online = false;
    const base = createMemoryStorage();
    await createAccountStorage(base, 'ann').setItem(M1, 'offline');
    await expect(createAccountStorage(base, 'ann').sync(server.remote)).rejects.toThrow('offline');
    // The app is closed and reopened before the connection returns.
    const reopened = createAccountStorage(base, 'ann');
    expect(await reopened.pendingCount()).toBe(1);
    server.state.online = true;
    await reopened.sync(server.remote);
    expect(server.rows.get(M1)?.value).toBe('offline');
    expect(await reopened.pendingCount()).toBe(0);
  });

  it('the newest change wins, whichever phone syncs first', async () => {
    for (const newerFirst of [true, false]) {
      const server = fakeServer();
      const older = createAccountStorage(createMemoryStorage(), 'ann', { now: () => 100 });
      const newer = createAccountStorage(createMemoryStorage(), 'ann', { now: () => 200 });
      await older.setItem(M1, 'older');
      await newer.setItem(M1, 'newer');
      for (const device of newerFirst ? [newer, older] : [older, newer]) await device.sync(server.remote);
      for (const device of [older, newer]) await device.sync(server.remote);
      expect(await older.getItem(M1)).toBe('newer');
      expect(await newer.getItem(M1)).toBe('newer');
      expect(await older.pendingCount()).toBe(0);
    }
  });

  it('keeps players added on two phones at once', async () => {
    const server = fakeServer();
    let time = 1000;
    const now = () => (time += 1);
    const a = createAccountStorage(createMemoryStorage(), 'ann', { now });
    const b = createAccountStorage(createMemoryStorage(), 'ann', { now });
    await a.setItem(KEYS.profiles, JSON.stringify([profile('1', 'Ann')]));
    await b.setItem(KEYS.profiles, JSON.stringify([profile('2', 'Bob')]));
    await a.sync(server.remote);
    await b.sync(server.remote);
    await a.sync(server.remote);
    for (const device of [a, b]) {
      const names = JSON.parse((await device.getItem(KEYS.profiles))!).map((p: { name: string }) => p.name);
      expect(names.sort()).toEqual(['Ann', 'Bob']);
    }
  });

  it('does not lose a change made while an earlier one is being sent', async () => {
    const server = fakeServer();
    let time = 1000;
    const phone = createAccountStorage(createMemoryStorage(), 'ann', { now: () => (time += 1) });
    await phone.setItem(M1, 'one');
    const slow: Remote = {
      pull: server.remote.pull,
      push: async (records) => {
        await phone.setItem(M1, 'two');
        await server.remote.push(records);
      },
    };
    await phone.sync(slow);
    expect(await phone.pendingCount()).toBe(1);
    await phone.sync(server.remote);
    expect(server.rows.get(M1)?.value).toBe('two');
    expect(await phone.getItem(M1)).toBe('two');
  });

  it('settings stay on the device, and saving the same thing twice sends nothing', async () => {
    const phone = createAccountStorage(createMemoryStorage(), 'ann');
    await phone.setItem(KEYS.settings, '{}');
    expect(await phone.pendingCount()).toBe(0);
    const server = fakeServer();
    await phone.setItem(M1, 'x');
    await phone.sync(server.remote);
    await phone.setItem(M1, 'x');
    expect(await phone.pendingCount()).toBe(0);
  });

  it('moves matches saved without an account into the account', async () => {
    const base = createMemoryStorage({
      [M1]: 'guest match',
      [KEYS.profiles]: JSON.stringify([profile('1', 'Ann')]),
      [KEYS.settings]: '{"sound":false}',
    });
    const account = createAccountStorage(base, 'ann');
    await account.setItem(KEYS.profiles, JSON.stringify([profile('2', 'Bob')]));
    expect(await countGuestMatches(base)).toBe(1);
    await importGuestData(base, account);
    expect(await countGuestMatches(base)).toBe(0);
    expect(await account.getItem(M1)).toBe('guest match');
    expect(JSON.parse((await account.getItem(KEYS.profiles))!)).toHaveLength(2);
    expect(await base.getItem(KEYS.settings)).toBe('{"sound":false}');
  });
});

describe('changing account in the app', () => {
  const input = (a: string, b: string) => ({
    players: [a, b].map((name) => ({ name, profileId: null })),
    bestOf: 1,
    totalReds: 15,
    foulDistribution: 'next' as const,
  });

  it('shows only that account, and saves to the right place', async () => {
    const base = createMemoryStorage();
    const ann = createAccountStorage(base, 'ann');
    const bob = createAccountStorage(base, 'bob');
    const store = createAppStore(base);
    await store.getState().switchStorage(ann);
    store.getState().startMatch(input('Ann', 'Cy'));
    // Switching waits for the save, so nothing leaks into the next account.
    await store.getState().switchStorage(bob);
    expect(store.getState().matches).toEqual([]);
    store.getState().startMatch(input('Bob', 'Dee'));
    await store.getState().flush();
    expect((await ann.getAllKeys()).filter((k) => k.includes('match/'))).toHaveLength(1);
    expect((await bob.getAllKeys()).filter((k) => k.includes('match/'))).toHaveLength(1);
    await store.getState().switchStorage(ann);
    expect(store.getState().profiles.map((p) => p.name)).toEqual(['Ann', 'Cy']);
  });

  it('shows matches fetched from another phone without marking them as changed', async () => {
    const server = fakeServer();
    const phone = createAccountStorage(createMemoryStorage(), 'ann');
    const first = createAppStore(phone);
    await first.getState().hydrate();
    first.getState().startMatch(input('Ann', 'Bob'));
    await first.getState().flush();
    await phone.sync(server.remote);

    const tablet = createAccountStorage(createMemoryStorage(), 'ann');
    const second = createAppStore(tablet);
    await second.getState().hydrate();
    expect(await tablet.sync(server.remote)).toBe(true);
    await second.getState().reload();
    await second.getState().flush();
    expect(second.getState().matches).toEqual(first.getState().matches);
    expect(await tablet.pendingCount()).toBe(0);
  });
});
