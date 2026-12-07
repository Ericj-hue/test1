/**
 * Pure state transitions for the whole app (matches, players, settings).
 * Nothing here touches storage or React, so it is all unit-tested directly.
 */
import {
  applyResult,
  buildConfig,
  createMatch,
  createTournament,
  finishMatch,
  linkMatch,
  pauseFrame,
  recordEvent,
  redoEvent,
  removeLastShot,
  restartFrame,
  resumeFrame,
  RuleError,
  startNextFrame,
  undoLastEvent,
  unlinkMatch,
  type FrameEvent,
  type Match,
  type MatchPlayer,
  type TournamentPlayer,
} from '../engine';
import { PROFILE_COLOURS, type AppData, type NewMatchInput, type NewTournamentInput, type PlayerProfile, type Settings } from './types';

export const MAX_NAME_LENGTH = 24;

type MakeId = (prefix?: string) => string;

export function findMatch(data: AppData, matchId: string | null | undefined): Match | undefined {
  return matchId ? data.matches.find((match) => match.id === matchId) : undefined;
}

function replaceMatch(data: AppData, match: Match): AppData {
  return { ...data, matches: data.matches.map((existing) => (existing.id === match.id ? match : existing)) };
}

function requireMatch(data: AppData, matchId: string): Match {
  const match = findMatch(data, matchId);
  if (!match) throw new RuleError('This match could not be found.');
  return match;
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function nextColour(profiles: PlayerProfile[]): string {
  return PROFILE_COLOURS[profiles.length % PROFILE_COLOURS.length];
}

/** Unfinished matches, most recently played first. */
export function unfinishedMatches(data: Pick<AppData, 'matches'>): Match[] {
  return data.matches.filter((match) => match.status === 'active').sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Finished matches, most recent first. */
export function finishedMatches(data: Pick<AppData, 'matches'>): Match[] {
  return data.matches
    .filter((match) => match.status === 'finished')
    .sort((a, b) => (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt));
}

/**
 * Starts a match. Every entrant is linked to a saved player profile - an
 * existing one when the name matches, otherwise a new profile is created.
 */
export function startMatch(
  data: AppData,
  input: NewMatchInput,
  now: number,
  makeId: MakeId,
): { data: AppData; matchId: string } {
  let profiles = data.profiles;
  const players: MatchPlayer[] = [];

  input.players.forEach((entry, index) => {
    const typed = cleanName(entry.name);
    let profile = entry.profileId ? profiles.find((p) => p.id === entry.profileId) : undefined;
    if (!profile && typed) profile = profiles.find((p) => sameName(p.name, typed));
    if (!profile && typed) {
      profile = { id: makeId('pl_'), name: typed, colour: nextColour(profiles), createdAt: now };
      profiles = [...profiles, profile];
    }
    players.push({ id: `p${index + 1}`, name: profile?.name ?? typed, profileId: profile?.id ?? null });
  });

  const profileIds = players.map((p) => p.profileId).filter((id): id is string => id !== null);
  if (new Set(profileIds).size !== profileIds.length) {
    throw new RuleError('The same player has been added twice.');
  }

  const config = buildConfig({
    players,
    bestOf: input.bestOf,
    totalReds: input.totalReds,
    foulDistribution: input.foulDistribution,
  });
  const match = createMatch(makeId('m_'), config, now); // throws RuleError if the set-up is invalid

  const settings: Settings = {
    ...data.settings,
    lastSetup: {
      names: players.map((p) => p.name),
      bestOf: input.bestOf,
      totalReds: input.totalReds,
      foulDistribution: input.foulDistribution,
    },
  };
  return { data: { ...data, settings, profiles, matches: [match, ...data.matches] }, matchId: match.id };
}

export function recordMatchEvent(data: AppData, matchId: string, event: FrameEvent, now: number): AppData {
  return replaceMatch(data, recordEvent(requireMatch(data, matchId), event, now));
}

export function undoMatchEvent(data: AppData, matchId: string, now: number): AppData {
  const match = requireMatch(data, matchId);
  const undone = undoLastEvent(match, now);
  return undone === match ? data : replaceMatch(data, undone);
}

export function removeMatchShot(data: AppData, matchId: string, now: number): AppData {
  const match = requireMatch(data, matchId);
  const next = removeLastShot(match, now);
  return next === match ? data : replaceMatch(data, next);
}

export function redoMatchEvent(data: AppData, matchId: string, now: number): AppData {
  const match = requireMatch(data, matchId);
  const redone = redoEvent(match, now);
  return redone === match ? data : replaceMatch(data, redone);
}

export function restartMatchFrame(data: AppData, matchId: string, now: number): AppData {
  return replaceMatch(data, restartFrame(requireMatch(data, matchId), now));
}

/** Pauses or restarts the frame clock. */
export function setMatchPaused(data: AppData, matchId: string, paused: boolean, now: number): AppData {
  const match = findMatch(data, matchId);
  if (!match) return data;
  const next = paused ? pauseFrame(match, now) : resumeFrame(match, now);
  return next === match ? data : replaceMatch(data, next);
}

export function advanceMatch(data: AppData, matchId: string, breakerId: string, now: number, reds?: number): AppData {
  return replaceMatch(data, startNextFrame(requireMatch(data, matchId), breakerId, now, reds));
}

/**
 * Ends a match and files it in the history. A match with no completed frame
 * has nothing worth keeping, so it is removed instead.
 */
export function completeMatch(data: AppData, matchId: string, now: number): AppData {
  const finished = finishMatch(requireMatch(data, matchId), now);
  if (finished.frames.length === 0) return deleteMatch(data, matchId);
  const next = replaceMatch(data, finished);
  return { ...next, tournaments: mapChanged(next.tournaments, (t) => applyResult(t, finished, now)) };
}

/** Like `map`, but returns the same array when nothing changed. */
function mapChanged<T>(items: T[], change: (item: T) => T): T[] {
  const next = items.map(change);
  return next.some((item, index) => item !== items[index]) ? next : items;
}

export function startTournament(
  data: AppData,
  input: NewTournamentInput,
  now: number,
  makeId: MakeId,
): { data: AppData; tournamentId: string } {
  let profiles = data.profiles;
  const players: TournamentPlayer[] = input.names.map((raw, index) => {
    const name = cleanName(raw);
    let profile = profiles.find((p) => sameName(p.name, name));
    if (!profile && name) {
      profile = { id: makeId('pl_'), name, colour: nextColour(profiles), createdAt: now };
      profiles = [...profiles, profile];
    }
    return { id: `t${index + 1}`, name: profile?.name ?? name, profileId: profile?.id ?? null };
  });
  const { name, format, bestOf, totalReds } = input;
  const tournament = createTournament({ id: makeId('t_'), name: cleanName(name), format, bestOf, totalReds, players }, now);
  return { data: { ...data, profiles, tournaments: [tournament, ...data.tournaments] }, tournamentId: tournament.id };
}

/** Starts (or returns to) the match of a fixture. */
export function playFixture(
  data: AppData,
  tournamentId: string,
  fixtureId: string,
  now: number,
  makeId: MakeId,
): { data: AppData; matchId: string } {
  const tournament = data.tournaments.find((t) => t.id === tournamentId);
  const fixture = tournament?.fixtures.find((f) => f.id === fixtureId);
  if (!tournament || !fixture) throw new RuleError('This match could not be found.');
  const open = findMatch(data, fixture.matchId);
  if (open) return { data, matchId: open.id };
  const seat = (id: string | null) => tournament.players.find((p) => p.id === id);
  const a = seat(fixture.aId);
  const b = seat(fixture.bId);
  if (!a || !b) throw new RuleError('This match cannot be played yet.');
  const profileId = (p: TournamentPlayer) => (data.profiles.some((x) => x.id === p.profileId) ? p.profileId : null);
  const started = startMatch(
    data,
    {
      players: [a, b].map((p) => ({ name: p.name, profileId: profileId(p) })),
      bestOf: tournament.bestOf,
      totalReds: tournament.totalReds,
      foulDistribution: 'next',
    },
    now,
    makeId,
  );
  const linked = linkMatch(tournament, fixtureId, started.matchId, now);
  return {
    data: {
      ...started.data,
      // A tournament match should not change what "New match" offers next time.
      settings: data.settings,
      tournaments: data.tournaments.map((t) => (t.id === tournamentId ? linked : t)),
    },
    matchId: started.matchId,
  };
}

export function deleteTournament(data: AppData, tournamentId: string): AppData {
  return { ...data, tournaments: data.tournaments.filter((t) => t.id !== tournamentId) };
}

/** Adds everything from a backup. What is already here is kept unless the backup is newer. */
export function mergeBackup(data: AppData, backup: AppData): AppData {
  const profileIds = new Set(data.profiles.map((p) => p.id));
  const newest = <T extends { id: string; updatedAt: number }>(mine: T[], theirs: T[]): T[] => {
    const all = new Map(mine.map((item) => [item.id, item]));
    for (const item of theirs) {
      const existing = all.get(item.id);
      if (!existing || item.updatedAt > existing.updatedAt) all.set(item.id, item);
    }
    return [...all.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  };
  return {
    ...data,
    profiles: [...data.profiles, ...backup.profiles.filter((p) => !profileIds.has(p.id))],
    matches: newest(data.matches, backup.matches),
    tournaments: newest(data.tournaments, backup.tournaments),
  };
}

export function deleteMatch(data: AppData, matchId: string): AppData {
  return {
    ...data,
    matches: data.matches.filter((match) => match.id !== matchId),
    tournaments: mapChanged(data.tournaments, (t) => unlinkMatch(t, matchId, t.updatedAt)),
  };
}

function validateProfileName(profiles: PlayerProfile[], name: string, ignoreId?: string): string {
  const cleaned = cleanName(name);
  if (!cleaned) throw new RuleError('Enter a name.');
  if (profiles.some((p) => p.id !== ignoreId && sameName(p.name, cleaned))) {
    throw new RuleError(`There is already a player called "${cleaned}".`);
  }
  return cleaned;
}

export function addProfile(
  data: AppData,
  name: string,
  now: number,
  makeId: MakeId,
): { data: AppData; profile: PlayerProfile } {
  const cleaned = validateProfileName(data.profiles, name);
  const profile: PlayerProfile = { id: makeId('pl_'), name: cleaned, colour: nextColour(data.profiles), createdAt: now };
  return { data: { ...data, profiles: [...data.profiles, profile] }, profile };
}

/** Renames or drops a name that "New match" would otherwise offer again (and so re-create). */
function changeLastSetup(settings: Settings, name: string | undefined, next: string | null): Settings {
  const setup = settings.lastSetup;
  if (!setup || name === undefined || !setup.names.some((n) => sameName(n, name))) return settings;
  const names = setup.names.flatMap((n) => (!sameName(n, name) ? [n] : next === null ? [] : [next]));
  return { ...settings, lastSetup: { ...setup, names } };
}

/** Renames a player everywhere: the profile and every saved match they played in. */
export function renameProfile(data: AppData, profileId: string, name: string): AppData {
  const cleaned = validateProfileName(data.profiles, name, profileId);
  const old = data.profiles.find((p) => p.id === profileId)?.name;
  const profiles = data.profiles.map((p) => (p.id === profileId ? { ...p, name: cleaned } : p));
  const matches = data.matches.map((match) => {
    if (!match.config.players.some((p) => p.profileId === profileId)) return match;
    return {
      ...match,
      config: {
        ...match.config,
        players: match.config.players.map((p) => (p.profileId === profileId ? { ...p, name: cleaned } : p)),
      },
    };
  });
  return { ...data, settings: changeLastSetup(data.settings, old, cleaned), profiles, matches };
}

export function setProfileColour(data: AppData, profileId: string, colour: string): AppData {
  return { ...data, profiles: data.profiles.map((p) => (p.id === profileId ? { ...p, colour } : p)) };
}

/** Removes a profile. Past matches keep the player's name but are no longer linked. */
export function deleteProfile(data: AppData, profileId: string): AppData {
  const matches = data.matches.map((match) => {
    if (!match.config.players.some((p) => p.profileId === profileId)) return match;
    return {
      ...match,
      config: {
        ...match.config,
        players: match.config.players.map((p) => (p.profileId === profileId ? { ...p, profileId: null } : p)),
      },
    };
  });
  const old = data.profiles.find((p) => p.id === profileId)?.name;
  return {
    ...data,
    settings: changeLastSetup(data.settings, old, null),
    profiles: data.profiles.filter((p) => p.id !== profileId),
    matches,
  };
}

export function updateSettings(data: AppData, patch: Partial<Settings>): AppData {
  return { ...data, settings: { ...data.settings, ...patch } };
}
