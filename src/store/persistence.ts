/**
 * Offline storage.
 *
 * Data is kept in a simple key-value store (AsyncStorage on Android and iOS,
 * localStorage on the web). Each match lives under its own key so that a save
 * after every shot only rewrites the match being played, and so no single
 * record can grow past platform row-size limits.
 */
import { MAX_REDS, validateConfig, type Fixture, type FrameEvent, type FrameRecord, type Match, type Tournament } from '../engine';
import { DEFAULT_SETTINGS, PROFILE_COLOURS, type AppData, type PlayerProfile, type Settings } from './types';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
}

export const STORAGE_PREFIX = 'snooker/v1/';
const MATCH_PREFIX = `${STORAGE_PREFIX}match/`;
const TOURNAMENT_PREFIX = `${STORAGE_PREFIX}tournament/`;

export const KEYS = {
  settings: `${STORAGE_PREFIX}settings`,
  profiles: `${STORAGE_PREFIX}profiles`,
  match: (id: string) => `${MATCH_PREFIX}${id}`,
  tournament: (id: string) => `${TOURNAMENT_PREFIX}${id}`,
};

/** In-memory storage used by the unit tests (and as a fallback if storage is unavailable). */
export function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    async getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async setItem(key: string, value: string) {
      map.set(key, value);
    },
    async removeItem(key: string) {
      map.delete(key);
    },
    async getAllKeys() {
      return [...map.keys()];
    },
    /** Snapshot of everything stored - handy for simulating an app restart. */
    dump(): Record<string, string> {
      return Object.fromEntries(map);
    },
  };
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function between(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function sanitiseSettings(raw: unknown): Settings {
  if (!isRecord(raw)) return DEFAULT_SETTINGS;
  const theme = oneOf(raw.theme, ['baize', 'midnight', 'light', 'gold', 'cinematic'] as const, 'baize');
  let lastSetup: Settings['lastSetup'] = null;
  const setup = raw.lastSetup;
  if (isRecord(setup) && Array.isArray(setup.names)) {
    const distribution = setup.foulDistribution;
    lastSetup = {
      names: setup.names.filter((name): name is string => typeof name === 'string').slice(0, 10),
      bestOf: typeof setup.bestOf === 'number' && Number.isInteger(setup.bestOf) ? setup.bestOf : 1,
      totalReds:
        typeof setup.totalReds === 'number' && Number.isInteger(setup.totalReds) && setup.totalReds >= 0 && setup.totalReds <= MAX_REDS
          ? setup.totalReds
          : 15,
      foulDistribution: distribution === 'all' || distribution === 'manual' ? distribution : 'next',
    };
  }
  return {
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
    haptics: typeof raw.haptics === 'boolean' ? raw.haptics : DEFAULT_SETTINGS.haptics,
    keepAwake: typeof raw.keepAwake === 'boolean' ? raw.keepAwake : DEFAULT_SETTINGS.keepAwake,
    theme,
    background: oneOf(raw.background, ['classic', 'club', 'macro', 'arena', 'noir', 'custom'] as const, DEFAULT_SETTINGS.background),
    wallpaper: typeof raw.wallpaper === 'string' ? raw.wallpaper : null,
    blur: between(raw.blur, 0, 20, DEFAULT_SETTINGS.blur),
    brightness: between(raw.brightness, 20, 100, DEFAULT_SETTINGS.brightness),
    graphics: oneOf(raw.graphics, ['low', 'medium', 'high'] as const, DEFAULT_SETTINGS.graphics),
    animation: oneOf(raw.animation, ['off', 'subtle', 'full'] as const, DEFAULT_SETTINGS.animation),
    volume: between(raw.volume, 10, 100, DEFAULT_SETTINGS.volume),
    celebrationSounds: typeof raw.celebrationSounds === 'boolean' ? raw.celebrationSounds : true,
    hapticStrength: oneOf(raw.hapticStrength, ['light', 'normal', 'strong'] as const, DEFAULT_SETTINGS.hapticStrength),
    showTable: typeof raw.showTable === 'boolean' ? raw.showTable : true,
    lastSetup,
  };
}

export function sanitiseProfiles(raw: unknown): PlayerProfile[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const profiles: PlayerProfile[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
    if (!item.name.trim() || seen.has(item.id)) continue;
    seen.add(item.id);
    profiles.push({
      id: item.id,
      name: item.name,
      colour: typeof item.colour === 'string' ? item.colour : PROFILE_COLOURS[profiles.length % PROFILE_COLOURS.length],
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    });
  }
  return profiles;
}

function sanitiseFrame(raw: unknown, playerIds: Set<string>): FrameRecord | null {
  if (!isRecord(raw) || typeof raw.number !== 'number' || typeof raw.breakerId !== 'string') return null;
  if (!playerIds.has(raw.breakerId)) return null;
  const events = Array.isArray(raw.events)
    ? (raw.events.filter((event) => isRecord(event) && typeof event.type === 'string') as unknown as FrameEvent[])
    : [];
  let result: FrameRecord['result'] = null;
  if (isRecord(raw.result) && typeof raw.result.winnerId === 'string' && isRecord(raw.result.stats)) {
    result = raw.result as unknown as FrameRecord['result'];
  }
  const extra: Pick<FrameRecord, 'redo' | 'log' | 'reds'> = {};
  if (Array.isArray(raw.redo) && raw.redo.length > 0) {
    extra.redo = raw.redo.filter((event) => isRecord(event) && typeof event.type === 'string') as unknown as FrameEvent[];
  }
  if (typeof raw.log === 'string') extra.log = raw.log;
  if (typeof raw.reds === 'number' && Number.isInteger(raw.reds) && raw.reds >= 0 && raw.reds <= MAX_REDS) extra.reds = raw.reds;
  return {
    ...extra,
    number: raw.number,
    breakerId: raw.breakerId,
    events,
    startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : 0,
    endedAt: typeof raw.endedAt === 'number' ? raw.endedAt : null,
    pausedAt: typeof raw.pausedAt === 'number' ? raw.pausedAt : null,
    pausedMs: typeof raw.pausedMs === 'number' ? raw.pausedMs : 0,
    result,
  };
}

/** Returns a usable match, or `null` if the stored record is too damaged to load. */
export function sanitiseMatch(raw: unknown): Match | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !isRecord(raw.config)) return null;
  const config = raw.config as unknown as Match['config'];
  if (!Array.isArray(config.players)) return null;
  for (const player of config.players) {
    if (!isRecord(player) || typeof player.id !== 'string' || typeof player.name !== 'string') return null;
  }
  if (validateConfig(config) !== null) return null;

  const playerIds = new Set(config.players.map((p) => p.id));
  const status = raw.status === 'finished' ? 'finished' : 'active';
  const frames: FrameRecord[] = [];
  if (Array.isArray(raw.frames)) {
    for (const item of raw.frames) {
      const frame = sanitiseFrame(item, playerIds);
      if (frame) frames.push(frame);
    }
  }
  if (status === 'active' && frames.length === 0) return null;
  // A finished match only keeps frames that have a result.
  const kept = status === 'finished' ? frames.filter((frame) => frame.result !== null) : frames;

  const createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : 0;
  return {
    id: raw.id,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : createdAt,
    finishedAt: typeof raw.finishedAt === 'number' ? raw.finishedAt : null,
    status,
    config: {
      mode: config.mode,
      players: config.players.map((p) => ({
        id: p.id,
        name: p.name,
        profileId: typeof p.profileId === 'string' ? p.profileId : null,
      })),
      bestOf: config.bestOf,
      totalReds: config.totalReds,
      foulDistribution: config.foulDistribution,
    },
    frames: kept,
    winnerIds: Array.isArray(raw.winnerIds)
      ? raw.winnerIds.filter((id): id is string => typeof id === 'string' && playerIds.has(id))
      : [],
  };
}

/** Returns a usable tournament, or `null` if the stored record is too damaged to load. */
export function sanitiseTournament(raw: unknown): Tournament | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  if (raw.format !== 'knockout' && raw.format !== 'roundRobin') return null;
  if (!Array.isArray(raw.players) || !Array.isArray(raw.fixtures)) return null;
  const players: Tournament['players'] = [];
  for (const p of raw.players) {
    if (!isRecord(p) || typeof p.id !== 'string' || typeof p.name !== 'string') return null;
    players.push({ id: p.id, name: p.name, profileId: typeof p.profileId === 'string' ? p.profileId : null });
  }
  const ids = new Set(players.map((p) => p.id));
  const id = (value: unknown) => (typeof value === 'string' && ids.has(value) ? value : null);
  const fixtures: Fixture[] = [];
  for (const f of raw.fixtures) {
    if (!isRecord(f) || typeof f.id !== 'string' || typeof f.round !== 'number' || typeof f.slot !== 'number') return null;
    fixtures.push({
      id: f.id,
      round: f.round,
      slot: f.slot,
      aId: id(f.aId),
      bId: id(f.bId),
      matchId: typeof f.matchId === 'string' ? f.matchId : null,
      winnerId: id(f.winnerId),
      score: typeof f.score === 'string' ? f.score : null,
      bye: f.bye === true,
    });
  }
  const createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : 0;
  return {
    id: raw.id,
    name: raw.name,
    format: raw.format,
    bestOf: typeof raw.bestOf === 'number' ? raw.bestOf : 1,
    totalReds: typeof raw.totalReds === 'number' ? raw.totalReds : 15,
    players,
    fixtures,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : createdAt,
    championId: id(raw.championId),
  };
}

/** Reads everything back from storage. Never throws: unreadable data falls back to defaults. */
export async function loadAppData(storage: KeyValueStorage): Promise<AppData> {
  let keys: readonly string[] = [];
  try {
    keys = await storage.getAllKeys();
  } catch {
    keys = [];
  }
  const read = async (key: string): Promise<unknown> => {
    try {
      return parseJson(await storage.getItem(key));
    } catch {
      return null;
    }
  };

  const [settingsRaw, profilesRaw] = await Promise.all([read(KEYS.settings), read(KEYS.profiles)]);
  const matchKeys = keys.filter((key) => key.startsWith(MATCH_PREFIX));
  const matchesRaw = await Promise.all(matchKeys.map(read));

  const matches: Match[] = [];
  for (const raw of matchesRaw) {
    const match = sanitiseMatch(raw);
    if (match) matches.push(match);
  }
  matches.sort((a, b) => b.updatedAt - a.updatedAt);

  const tournamentsRaw = await Promise.all(keys.filter((key) => key.startsWith(TOURNAMENT_PREFIX)).map(read));
  const tournaments = tournamentsRaw
    .map(sanitiseTournament)
    .filter((t): t is Tournament => t !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    settings: sanitiseSettings(settingsRaw),
    profiles: sanitiseProfiles(profilesRaw),
    matches,
    tournaments,
  };
}

export interface Persister {
  /** Queues a write for every part of the data that changed between two snapshots. */
  save(previous: AppData, next: AppData): void;
  /** Resolves once everything queued has reached storage. */
  flush(): Promise<void>;
}

/**
 * Writes changes in the background, one at a time and in order. If the same
 * key is changed again before its write starts, only the newest value is
 * written - so rapid scoring never builds a backlog.
 */
export function createPersister(storage: KeyValueStorage, onError: (error: unknown) => void = () => {}): Persister {
  const pending = new Map<string, string | null>(); // null = delete the key
  let draining: Promise<void> | null = null;

  async function drain(): Promise<void> {
    while (pending.size > 0) {
      const [key, value] = pending.entries().next().value as [string, string | null];
      pending.delete(key);
      try {
        if (value === null) await storage.removeItem(key);
        else await storage.setItem(key, value);
      } catch (error) {
        onError(error);
      }
    }
  }

  function schedule(key: string, value: string | null): void {
    pending.set(key, value);
    if (!draining) {
      draining = drain().finally(() => {
        draining = null;
      });
    }
  }

  return {
    save(previous, next) {
      if (previous.settings !== next.settings) schedule(KEYS.settings, JSON.stringify(next.settings));
      if (previous.profiles !== next.profiles) schedule(KEYS.profiles, JSON.stringify(next.profiles));
      if (previous.matches !== next.matches) {
        const before = new Map(previous.matches.map((match) => [match.id, match]));
        for (const match of next.matches) {
          if (before.get(match.id) !== match) schedule(KEYS.match(match.id), JSON.stringify(match));
          before.delete(match.id);
        }
        for (const id of before.keys()) schedule(KEYS.match(id), null);
      }
      if (previous.tournaments !== next.tournaments) {
        const before = new Map(previous.tournaments.map((t) => [t.id, t]));
        for (const t of next.tournaments) {
          if (before.get(t.id) !== t) schedule(KEYS.tournament(t.id), JSON.stringify(t));
          before.delete(t.id);
        }
        for (const id of before.keys()) schedule(KEYS.tournament(id), null);
      }
    },
    async flush() {
      while (draining) await draining;
    },
  };
}
