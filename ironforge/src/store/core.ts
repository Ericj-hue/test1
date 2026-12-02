/**
 * Offline-first data. Everything is saved on the device straight away, one key per record, so closing
 * the app mid-set loses nothing. Signed-in people also sync: changes are queued on the device and sent
 * when there is a connection. If two devices changed the same record, the newest change wins.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

import { COLLECTIONS, type CollectionName, type Collections, type Db, type Doc } from '@/engine/types';
import { defaultPrefs, defaultProfile } from '@/engine/defaults';
import { emptyDb, sampleDb } from '@/engine/sample';

export interface KeyValue {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiGet(keys: string[]): Promise<readonly (readonly [string, string | null])[]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
}
export interface RemoteRow { c: string; id: string; data: Doc | null; deleted: boolean; modified_at: number; updated_at: string }
export interface Remote {
  pull(since: string | null): Promise<RemoteRow[]>;
  push(rows: { c: string; id: string; data: Doc | null; deleted: boolean; modified_at: number }[]): Promise<void>;
}

/** 'guest', 'demo' or an account id. Each has its own separate records. */
export type Space = string;

export interface State {
  ready: boolean;
  space: Space;
  db: Db;
  pending: number;
  syncing: boolean;
  lastSync: number | null;
  syncError: string | null;
  saveError: string | null;
  init(): Promise<void>;
  put<C extends CollectionName>(c: C, doc: Collections[C]): void;
  patch<C extends CollectionName>(c: C, id: string, change: Partial<Collections[C]>): void;
  remove(c: CollectionName, id: string): void;
  openSpace(space: Space): Promise<void>;
  startDemo(): Promise<void>;
  /** Copies guest records into the open account, then empties the guest area. */
  adoptGuest(): Promise<number>;
  /** Deletes a space's records on this device (the open one by default). Waits for a running sync first. */
  wipe(space?: Space): Promise<void>;
  sync(remote: Remote): Promise<boolean>;
  /** Resolves once no sync is running. */
  idle(): Promise<void>;
  exportJson(): string;
  importJson(text: string): number;
  flush(): Promise<void>;
}

const ROOT = 'ironforge';
const docKey = (s: Space, c: string, id: string) => `${ROOT}/${s}/${c}/${id}`;
const dirtyKey = (s: Space, c: string, id: string) => `${ROOT}/${s}/_dirty/${c}/${id}`;
/** Device-only details that are not sent anywhere. */
const strip = (c: string, d: Doc): Doc => (c === 'videos' ? ({ ...d, uri: undefined } as Doc) : d);
const OVERLAP_MS = 120000;

function withDefaults(db: Db): Db {
  const prefs = defaultPrefs();
  const p = db.prefs.me;
  const known = new Set((p?.cards ?? []).map((c) => c.id));
  return {
    ...db,
    prefs: { me: p ? { ...prefs, ...p, notify: { ...prefs.notify, ...p.notify }, xp: { ...prefs.xp, ...p.xp }, privacy: { ...prefs.privacy, ...p.privacy }, cards: [...(p.cards ?? []), ...prefs.cards.filter((c) => !known.has(c.id))] } : prefs },
    profile: { me: { ...defaultProfile(), ...db.profile.me, avatar: { ...defaultProfile().avatar, ...db.profile.me?.avatar } } },
  };
}

export function createAppStore(kv: KeyValue, now: () => number = Date.now): StoreApi<State> {
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
  };
  const isAccount = (s: Space) => s !== 'guest' && s !== 'demo';
  /** Bumped whenever the open space changes or is erased, so a sync in flight stops writing. */
  let epoch = 0;
  let running: Promise<boolean> | null = null;

  async function load(space: Space): Promise<{ db: Db; pending: number; cursor: string | null }> {
    const prefix = `${ROOT}/${space}/`;
    const keys = (await kv.getAllKeys()).filter((k) => k.startsWith(prefix));
    const db = emptyDb();
    let pending = 0;
    const docs = keys.filter((k) => {
      const c = k.slice(prefix.length).split('/')[0];
      if (c === '_dirty') pending++;
      return (COLLECTIONS as string[]).includes(c);
    });
    for (let i = 0; i < docs.length; i += 200) {
      for (const [k, v] of await kv.multiGet(docs.slice(i, i + 200))) {
        if (!v) continue;
        try {
          const c = k.slice(prefix.length).split('/')[0] as CollectionName;
          const doc = JSON.parse(v) as Doc;
          if (doc && typeof doc.id === 'string') (db[c] as Record<string, Doc>)[doc.id] = doc;
        } catch {
          // One damaged record must never stop the rest from opening.
        }
      }
    }
    return { db: withDefaults(db), pending, cursor: await kv.getItem(`${prefix}_cursor`) };
  }

  return createStore<State>((set, get) => {
    function save(c: CollectionName, id: string, doc: Doc | null, at: number) {
      const { space } = get();
      const acc = isAccount(space);
      void enqueue(async () => {
        if (doc) await kv.multiSet([...(acc ? [[dirtyKey(space, c, id), String(at)] as [string, string]] : []), [docKey(space, c, id), JSON.stringify(doc)]]);
        else {
          if (acc) await kv.setItem(dirtyKey(space, c, id), String(at));
          await kv.removeItem(docKey(space, c, id));
        }
      }).then(
        () => get().saveError && set({ saveError: null }),
        () => set({ saveError: 'Your phone could not save the last change. Free some storage, then try again.' }),
      );
      if (acc) set({ pending: get().pending + 1 });
    }
    const apply = (c: CollectionName, id: string, doc: Doc | null) => {
      const col = { ...(get().db[c] as Record<string, Doc>) };
      if (doc) col[id] = doc;
      else delete col[id];
      set({ db: { ...get().db, [c]: col } });
    };

    async function runSync(remote: Remote, space: Space): Promise<boolean> {
      const gen = epoch;
      const alive = () => get().space === space && epoch === gen;
      set({ syncing: true, syncError: null });
      const prefix = `${ROOT}/${space}/`;
      try {
        const cursor = await kv.getItem(`${prefix}_cursor`);
        const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null;
        const rows = await remote.pull(since);
        if (!alive()) return false;
        let last = cursor;
        let changed = false;
        for (const r of rows) {
          if (!last || Date.parse(r.updated_at) > Date.parse(last)) last = r.updated_at;
          if (!(COLLECTIONS as string[]).includes(r.c)) continue;
          const c = r.c as CollectionName;
          const local = (get().db[c] as Record<string, Doc>)[r.id];
          const dirty = Number((await kv.getItem(dirtyKey(space, c, r.id))) ?? 0);
          if (!alive()) return false;
          if (Math.max(dirty, dirty ? 0 : (local?.modifiedAt ?? 0)) >= r.modified_at && (local || dirty)) continue;
          const doc = r.deleted || !r.data ? null : ({ ...r.data, id: r.id, modifiedAt: r.modified_at, ...(c === 'videos' && local ? { uri: (local as { uri?: string }).uri } : {}) } as Doc);
          if (!doc && !local) continue;
          apply(c, r.id, doc);
          await enqueue(async () => {
            if (!alive()) return;
            if (doc) await kv.setItem(docKey(space, c, r.id), JSON.stringify(doc));
            else await kv.removeItem(docKey(space, c, r.id));
            if (dirty) await kv.removeItem(dirtyKey(space, c, r.id));
          });
          changed = true;
        }
        if (!alive()) return false;
        if (changed) set({ db: withDefaults(get().db) });
        await get().flush();
        if (!alive()) return false;
        const keys = (await kv.getAllKeys()).filter((k) => k.startsWith(`${prefix}_dirty/`));
        for (let i = 0; i < keys.length; i += 100) {
          const batch = await kv.multiGet(keys.slice(i, i + 100));
          const out: { k: string; at: string | null; row: { c: string; id: string; data: Doc | null; deleted: boolean; modified_at: number } }[] = [];
          for (const [k, at] of batch) {
            const [c, ...rest] = k.slice(`${prefix}_dirty/`.length).split('/');
            const id = rest.join('/');
            const raw = await kv.getItem(docKey(space, c, id));
            out.push({ k, at, row: { c, id, data: raw ? strip(c, JSON.parse(raw) as Doc) : null, deleted: !raw, modified_at: Number(at) } });
          }
          if (!alive()) return false;
          await remote.push(out.map((o) => o.row));
          await enqueue(async () => {
            if (!alive()) return;
            for (const o of out) if ((await kv.getItem(o.k)) === o.at) await kv.removeItem(o.k);
          });
        }
        if (!alive()) return false;
        const left = await enqueue(async () => {
          if (!alive()) return null;
          if (last) await kv.setItem(`${prefix}_cursor`, last);
          return (await kv.getAllKeys()).filter((k) => k.startsWith(`${prefix}_dirty/`)).length;
        });
        if (left === null || !alive()) return false;
        set({ pending: left, lastSync: now() });
        return changed;
      } catch (e) {
        if (alive()) set({ syncError: e instanceof Error ? e.message : 'Could not sync' });
        return false;
      } finally {
        set({ syncing: false });
      }
    }

    return {
      ready: false,
      space: 'guest',
      db: withDefaults(emptyDb()),
      pending: 0,
      syncing: false,
      lastSync: null,
      syncError: null,
      saveError: null,

      async init() {
        const space = (await kv.getItem(`${ROOT}/_space`)) ?? 'guest';
        const { db, pending } = await load(space);
        set({ space, db, pending, ready: true });
      },
      put(c, doc) {
        const d = { ...doc, modifiedAt: Math.max(now(), (get().db[c] as Record<string, Doc>)[doc.id]?.modifiedAt + 1 || 0) };
        if (get().space === 'demo') d.sample = true;
        apply(c, d.id, d);
        save(c, d.id, d, d.modifiedAt);
      },
      patch(c, id, change) {
        const cur = (get().db[c] as Record<string, Collections[typeof c]>)[id];
        if (cur) get().put(c, { ...cur, ...change, id });
      },
      remove(c, id) {
        if (!(get().db[c] as Record<string, Doc>)[id]) return;
        apply(c, id, null);
        save(c, id, null, now());
      },
      async openSpace(space) {
        epoch++;
        await enqueue(async () => kv.setItem(`${ROOT}/_space`, space));
        const { db, pending } = await load(space);
        set({ space, db, pending, syncError: null, lastSync: null, ready: true });
      },
      async startDemo() {
        const db = sampleDb(now());
        const pairs: [string, string][] = [];
        for (const c of COLLECTIONS) for (const d of Object.values(db[c]) as Doc[]) pairs.push([docKey('demo', c, d.id), JSON.stringify(d)]);
        await enqueue(async () => {
          const old = (await kv.getAllKeys()).filter((k) => k.startsWith(`${ROOT}/demo/`));
          if (old.length) await kv.multiRemove([...old]);
          for (let i = 0; i < pairs.length; i += 200) await kv.multiSet(pairs.slice(i, i + 200));
        });
        await get().openSpace('demo');
      },
      async adoptGuest() {
        const { db } = await load('guest');
        let n = 0;
        for (const c of COLLECTIONS)
          for (const d of Object.values(db[c]) as Doc[]) {
            const mine = (get().db[c] as Record<string, Doc>)[d.id];
            if (d.modifiedAt > 0 && (!mine || mine.modifiedAt < d.modifiedAt) && !(mine && c === 'profile' && (mine as { onboarded?: boolean }).onboarded)) {
              apply(c, d.id, d);
              save(c, d.id, d, d.modifiedAt);
              n++;
            }
          }
        await enqueue(async () => {
          const old = (await kv.getAllKeys()).filter((k) => k.startsWith(`${ROOT}/guest/`));
          if (old.length) await kv.multiRemove([...old]);
        });
        return n;
      },
      async wipe(target) {
        await get().idle();
        const space = target ?? get().space;
        const open = space === get().space;
        if (open) epoch++;
        await enqueue(async () => {
          const old = (await kv.getAllKeys()).filter((k) => k.startsWith(`${ROOT}/${space}/`));
          if (old.length) await kv.multiRemove([...old]);
        });
        if (!open) return;
        if (space === 'guest') set({ db: withDefaults(emptyDb()), pending: 0 });
        else await get().openSpace('guest');
      },
      async idle() {
        while (running) await running.catch(() => false);
      },

      sync(remote) {
        const { space, syncing } = get();
        if (!isAccount(space) || syncing || running) return Promise.resolve(false);
        const run = runSync(remote, space).finally(() => {
          if (running === run) running = null;
        });
        running = run;
        return run;
      },

      exportJson() {
        const { db } = get();
        return JSON.stringify({ app: 'ironforge', version: 1, exported: new Date(now()).toISOString(), db }, null, 1);
      },
      importJson(text) {
        const j = JSON.parse(text) as { app?: string; db?: Partial<Db> };
        if (j.app !== 'ironforge' || !j.db) throw new Error('This is not an IRONFORGE backup file.');
        let n = 0;
        for (const c of COLLECTIONS)
          for (const d of Object.values(j.db[c] ?? {}) as Doc[]) {
            if (!d || typeof d.id !== 'string' || typeof d.modifiedAt !== 'number' || d.modifiedAt === 0 || d.sample) continue;
            const mine = (get().db[c] as Record<string, Doc>)[d.id];
            if (mine && mine.modifiedAt >= d.modifiedAt) continue;
            // A record missing here may have been deleted on purpose; stamp it now so the restore beats that deletion when syncing.
            const doc = !mine && isAccount(get().space) ? { ...d, modifiedAt: Math.max(now(), d.modifiedAt) } : d;
            apply(c, doc.id, doc);
            save(c, doc.id, doc, doc.modifiedAt);
            n++;
          }
        set({ db: withDefaults(get().db) });
        return n;
      },
      flush: () => enqueue(async () => {}),
    };
  });
}
