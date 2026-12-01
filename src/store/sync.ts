/**
 * Online sync for signed-in players.
 *
 * Each account has its own private area in the phone's storage. The app always
 * reads and writes there, so scoring works with no connection. Changes are
 * noted as they are made and sent to the account when the internet is
 * available; changes made on the player's other devices are fetched back.
 * If the same thing was changed in two places, the newest change wins.
 */
import { KEYS, sanitiseProfiles, STORAGE_PREFIX, type KeyValueStorage } from './persistence';

export interface RemoteRecord {
  key: string;
  /** Null means deleted. */
  value: string | null;
  modified_at: number;
  updated_at: string;
}

export interface Remote {
  /** Records the server stored after `since`, or every record when it is null. */
  pull(since: string | null): Promise<RemoteRecord[]>;
  push(records: Omit<RemoteRecord, 'updated_at'>[]): Promise<void>;
}

interface SyncMeta {
  /** Server time of the newest record fetched so far. */
  cursor: string | null;
  /** Keys changed on this device that have not been sent yet, and when. */
  dirty: Record<string, number>;
  /** The player list as this device and the account last agreed on it. */
  base: string | null;
}

/** Sound, theme and similar settings belong to the device, so they are not synced. */
function isSynced(key: string): boolean {
  return key === KEYS.profiles || key.startsWith(KEYS.match('')) || key.startsWith(KEYS.tournament(''));
}

/** Records that arrive out of order are caught by asking for a little more than needed. */
const OVERLAP_MS = 2 * 60 * 1000;

export interface AccountStorage extends KeyValueStorage {
  /** Sends and fetches changes. Returns true if anything on this device changed. */
  sync(remote: Remote): Promise<boolean>;
  pendingCount(): Promise<number>;
  /** Removes everything this account has saved on the device. */
  clear(): Promise<void>;
}

export function createAccountStorage(
  base: KeyValueStorage,
  userId: string,
  options: { now?: () => number; onChange?: () => void } = {},
): AccountStorage {
  const now = options.now ?? Date.now;
  const prefix = `snooker/account/${userId}/`;
  const metaKey = `${prefix}sync`;

  // One operation at a time, so a save can never interleave with a sync step.
  let queue: Promise<unknown> = Promise.resolve();
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
  }

  async function readMeta(): Promise<SyncMeta> {
    try {
      const raw = JSON.parse((await base.getItem(metaKey)) ?? '{}') as Partial<SyncMeta>;
      return {
        cursor: typeof raw.cursor === 'string' ? raw.cursor : null,
        dirty: raw.dirty && typeof raw.dirty === 'object' ? raw.dirty : {},
        base: typeof raw.base === 'string' ? raw.base : null,
      };
    } catch {
      return { cursor: null, dirty: {}, base: null };
    }
  }

  const writeMeta = (meta: SyncMeta) => base.setItem(metaKey, JSON.stringify(meta));

  async function markDirty(key: string): Promise<void> {
    if (!isSynced(key)) return;
    const meta = await readMeta();
    meta.dirty[key] = now();
    await writeMeta(meta);
    options.onChange?.();
  }

  /** Applies one fetched record. Returns true if the device's copy changed. */
  async function apply(record: RemoteRecord, meta: SyncMeta, seenUpTo: string | null): Promise<boolean> {
    if (!isSynced(record.key)) return false;
    const key = prefix + record.key;
    const local = await base.getItem(key);
    const localChange = meta.dirty[record.key];

    if (localChange !== undefined) {
      if (record.key === KEYS.profiles && record.value !== null && local !== null) {
        // Changed here and possibly elsewhere: combine both sets of changes since
        // the last agreed list, so that a deleted player is not brought back.
        const seen = seenUpTo !== null && Date.parse(record.updated_at) <= Date.parse(seenUpTo);
        const merged = mergeProfiles(local, record.value, meta.base ?? (seen ? record.value : null));
        meta.dirty[record.key] = Math.max(localChange, record.modified_at + 1);
        meta.base = record.value;
        if (merged === local) return false;
        await base.setItem(key, merged);
        return true;
      }
      if (localChange >= record.modified_at) return false;
      delete meta.dirty[record.key];
    }
    if (record.key === KEYS.profiles) meta.base = record.value;
    if (record.value === local) return false;
    if (record.value === null) await base.removeItem(key);
    else await base.setItem(key, record.value);
    return true;
  }

  return {
    getItem: (key) => exclusive(() => base.getItem(prefix + key)),
    setItem: (key, value) =>
      exclusive(async () => {
        if ((await base.getItem(prefix + key)) === value) return;
        await base.setItem(prefix + key, value);
        await markDirty(key);
      }),
    removeItem: (key) =>
      exclusive(async () => {
        await base.removeItem(prefix + key);
        await markDirty(key);
      }),
    getAllKeys: () =>
      exclusive(async () =>
        (await base.getAllKeys())
          .filter((key) => key.startsWith(prefix + STORAGE_PREFIX))
          .map((key) => key.slice(prefix.length)),
      ),

    async sync(remote) {
      // Fetch first, so that a merge is included in what is sent.
      const { cursor } = await exclusive(readMeta);
      const since = cursor === null ? null : new Date(Date.parse(cursor) - OVERLAP_MS).toISOString();
      const records = await remote.pull(since);

      const changed = await exclusive(async () => {
        const meta = await readMeta();
        const seenUpTo = meta.cursor;
        let any = false;
        for (const record of records) {
          if (await apply(record, meta, seenUpTo)) any = true;
          if (meta.cursor === null || Date.parse(record.updated_at) > Date.parse(meta.cursor)) {
            meta.cursor = record.updated_at;
          }
        }
        await writeMeta(meta);
        return any;
      });

      const outgoing = await exclusive(async () => {
        const { dirty } = await readMeta();
        return Promise.all(
          Object.entries(dirty).map(async ([key, modified_at]) => ({
            key,
            value: await base.getItem(prefix + key),
            modified_at,
          })),
        );
      });

      for (let i = 0; i < outgoing.length; i += 50) {
        const batch = outgoing.slice(i, i + 50);
        await remote.push(batch);
        await exclusive(async () => {
          const meta = await readMeta();
          for (const record of batch) {
            if (record.key === KEYS.profiles) meta.base = record.value;
            // Changed again while it was being sent? Then it still has to go.
            if (meta.dirty[record.key] === record.modified_at) delete meta.dirty[record.key];
          }
          await writeMeta(meta);
        });
      }
      return changed;
    },

    pendingCount: () => exclusive(async () => Object.keys((await readMeta()).dirty).length),

    clear: () =>
      exclusive(async () => {
        for (const key of await base.getAllKeys()) {
          if (key.startsWith(prefix)) await base.removeItem(key);
        }
      }),
  };
}

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Combines two player lists that both started from `base`. A player missing
 * from one list was deleted there if they were in `base`, or added on the
 * other device if they were not. Without a base, both lists are kept.
 */
function mergeProfiles(mine: string, theirs: string, base: string | null = null): string {
  const read = (raw: string | null) => new Map(sanitiseProfiles(parse(raw)).map((profile) => [profile.id, profile]));
  const local = read(mine);
  const remote = read(theirs);
  const before = read(base);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  const merged = [...local.values()].flatMap((profile) => {
    const other = remote.get(profile.id);
    const old = before.get(profile.id);
    if (!other) return old ? [] : [profile];
    // Renamed or recoloured on the other device only: take that change.
    return [old && same(profile, old) ? other : profile];
  });
  for (const profile of remote.values()) {
    if (!local.has(profile.id) && !before.has(profile.id)) merged.push(profile);
  }
  return same(merged, [...local.values()]) ? mine : JSON.stringify(merged);
}

/** How many matches were saved on this device without an account. */
export async function countGuestMatches(base: KeyValueStorage): Promise<number> {
  return (await base.getAllKeys()).filter((key) => key.startsWith(KEYS.match(''))).length;
}

/** Moves matches and players saved without an account into the account. */
export async function importGuestData(base: KeyValueStorage, account: KeyValueStorage): Promise<void> {
  const guestKeys = (await base.getAllKeys()).filter(isSynced);
  for (const key of guestKeys) {
    const value = await base.getItem(key);
    if (value === null) continue;
    const existing = await account.getItem(key);
    if (existing === null) await account.setItem(key, value);
    else if (key === KEYS.profiles) await account.setItem(key, mergeProfiles(existing, value));
  }
  // Only remove the originals once everything has been copied.
  for (const key of guestKeys) await base.removeItem(key);
}
