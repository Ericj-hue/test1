import { describe, expect, it } from 'vitest';

import { createAppStore } from '../appStore';
import { createMemoryStorage } from '../persistence';
import { createAccountStorage, type Remote, type RemoteRecord } from '../sync';

function fakeServer() {
  const rows = new Map<string, RemoteRecord>();
  let clock = Date.parse('2026-12-01T00:00:00Z');
  const remote: Remote = {
    pull: async (since) => [...rows.values()].filter((row) => since === null || row.updated_at >= since),
    push: async (records) => {
      for (const record of records) {
        const old = rows.get(record.key);
        if (old && record.modified_at < old.modified_at) continue;
        rows.set(record.key, { ...record, updated_at: new Date((clock += 1000)).toISOString() });
      }
    },
  };
  return remote;
}

let time = 1000;
async function device(remote: Remote) {
  const storage = createAccountStorage(createMemoryStorage(), 'me', { now: () => (time += 10) });
  const store = createAppStore(storage);
  await store.getState().hydrate();
  return {
    app: () => store.getState(),
    names: () => store.getState().profiles.map((p) => p.name).sort(),
    sync: async () => {
      await store.getState().flush();
      if (await storage.sync(remote)) await store.getState().reload();
    },
  };
}
type Device = Awaited<ReturnType<typeof device>>;

const remove = (d: Device, name: string) => d.app().deleteProfile(d.app().profiles.find((p) => p.name === name)!.id);

describe('a deleted player', () => {
  it('does not come back after syncing, however many times', async () => {
    const phone = await device(fakeServer());
    phone.app().addProfile('Old');
    phone.app().addProfile('Keep');
    await phone.sync();
    await phone.sync();
    remove(phone, 'Old');
    await phone.sync();
    await phone.sync();
    await phone.sync();
    expect(phone.names()).toEqual(['Keep']);
    phone.app().addProfile('New');
    await phone.sync();
    await phone.sync();
    expect(phone.names()).toEqual(['Keep', 'New']);
  });

  it('does not come back when deleted straight after the first sync', async () => {
    const phone = await device(fakeServer());
    phone.app().addProfile('Old');
    await phone.sync();
    remove(phone, 'Old');
    phone.app().addProfile('New');
    await phone.sync();
    await phone.sync();
    expect(phone.names()).toEqual(['New']);
  });

  it('can be added again with the same name, once', async () => {
    const phone = await device(fakeServer());
    phone.app().addProfile('Old');
    await phone.sync();
    remove(phone, 'Old');
    expect(phone.app().addProfile('Old').ok).toBe(true);
    await phone.sync();
    await phone.sync();
    expect(phone.names()).toEqual(['Old']);
  });

  it('disappears from the other phone, even while players are added there', async () => {
    const remote = fakeServer();
    const a = await device(remote);
    const b = await device(remote);
    a.app().addProfile('Old');
    a.app().addProfile('Keep');
    await a.sync();
    await b.sync();
    expect(b.names()).toEqual(['Keep', 'Old']);
    remove(a, 'Old');
    b.app().addProfile('FromB');
    for (const d of [a, b, a, b, a]) await d.sync();
    expect(a.names()).toEqual(['FromB', 'Keep']);
    expect(b.names()).toEqual(['FromB', 'Keep']);
  });

  it('a new name given on one phone is kept when the other phone adds a player', async () => {
    const remote = fakeServer();
    const a = await device(remote);
    const b = await device(remote);
    a.app().addProfile('Before');
    await a.sync();
    await b.sync();
    a.app().renameProfile(a.app().profiles[0].id, 'After');
    await a.sync();
    b.app().addProfile('FromB');
    for (const d of [b, a, b]) await d.sync();
    expect(a.names()).toEqual(['After', 'FromB']);
    expect(b.names()).toEqual(['After', 'FromB']);
  });

  it('is not offered by New match any more, and a renamed player is offered by the new name', async () => {
    const phone = await device(fakeServer());
    const started = phone.app().startMatch({ players: ['Old', 'Keep', 'Third'].map((name) => ({ name, profileId: null })), bestOf: 1, totalReds: 15, foulDistribution: 'next' });
    expect(started.ok).toBe(true);
    remove(phone, 'Old');
    phone.app().renameProfile(phone.app().profiles.find((p) => p.name === 'Keep')!.id, 'Kept');
    expect(phone.app().settings.lastSetup?.names).toEqual(['Kept', 'Third']);
  });
});
