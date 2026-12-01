/** Tournaments: knockout or round robin, two players per match. Pure functions. */
import { RuleError, type Match } from './types';

export type TournamentFormat = 'knockout' | 'roundRobin';

export interface TournamentPlayer {
  id: string;
  name: string;
  profileId: string | null;
}

export interface Fixture {
  id: string;
  /** 0-based. */
  round: number;
  /** Position within the round. */
  slot: number;
  aId: string | null;
  bId: string | null;
  /** The match being played, or that was played. */
  matchId: string | null;
  winnerId: string | null;
  /** "3 - 1", kept even if the match is later deleted. */
  score: string | null;
  /** A player went through without an opponent. */
  bye: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  format: TournamentFormat;
  bestOf: number;
  totalReds: number;
  players: TournamentPlayer[];
  fixtures: Fixture[];
  createdAt: number;
  updatedAt: number;
  championId: string | null;
}

export const MIN_TOURNAMENT_PLAYERS = 3;
export const MAX_TOURNAMENT_PLAYERS = 32;

/** Seed order that keeps the top players apart: [1, 4, 2, 3] style for any power of two. */
function bracketOrder(size: number): number[] {
  let order = [0];
  while (order.length < size) {
    const total = order.length * 2;
    order = order.flatMap((seed) => [seed, total - 1 - seed]);
  }
  return order;
}

export function createTournament(
  setup: Pick<Tournament, 'id' | 'name' | 'format' | 'bestOf' | 'totalReds' | 'players'>,
  now: number,
): Tournament {
  const names = new Set(setup.players.map((p) => p.name.trim().toLowerCase()));
  if (!setup.name.trim()) throw new RuleError('Give the tournament a name.');
  if (setup.players.length < MIN_TOURNAMENT_PLAYERS) throw new RuleError(`Add at least ${MIN_TOURNAMENT_PLAYERS} players.`);
  if (setup.players.length > MAX_TOURNAMENT_PLAYERS) throw new RuleError(`A tournament can have at most ${MAX_TOURNAMENT_PLAYERS} players.`);
  if (names.size !== setup.players.length || names.has('')) throw new RuleError('Every player needs a different name.');
  if (!Number.isInteger(setup.bestOf) || setup.bestOf < 1 || setup.bestOf % 2 === 0) {
    throw new RuleError('Choose an odd number of frames, so every match has a winner.');
  }
  const base: Tournament = { ...setup, name: setup.name.trim(), fixtures: [], createdAt: now, updatedAt: now, championId: null };
  const fixture = (round: number, slot: number, aId: string | null, bId: string | null): Fixture => ({
    id: `r${round}s${slot}`, round, slot, aId, bId, matchId: null, winnerId: null, score: null, bye: false,
  });

  if (setup.format === 'roundRobin') {
    // The circle method: everyone meets once, nobody plays twice in a round.
    const ring: (string | null)[] = setup.players.map((p) => p.id);
    if (ring.length % 2) ring.push(null);
    for (let round = 0; round < ring.length - 1; round++) {
      let slot = 0;
      for (let i = 0; i < ring.length / 2; i++) {
        const a = ring[i];
        const b = ring[ring.length - 1 - i];
        if (a && b) base.fixtures.push(fixture(round, slot++, a, b));
      }
      ring.splice(1, 0, ring.pop() as string | null);
    }
    return base;
  }

  const size = 2 ** Math.ceil(Math.log2(setup.players.length));
  const order = bracketOrder(size);
  for (let round = 0, count = size / 2; count >= 1; round++, count /= 2) {
    for (let slot = 0; slot < count; slot++) {
      const seat = (n: number) => (round === 0 ? (setup.players[order[slot * 2 + n]]?.id ?? null) : null);
      base.fixtures.push(fixture(round, slot, seat(0), seat(1)));
    }
  }
  // Empty seats in the first round are byes.
  for (const f of base.fixtures) {
    if (f.round === 0 && (f.aId === null) !== (f.bId === null)) {
      f.winnerId = f.aId ?? f.bId;
      f.bye = true;
    }
  }
  return settle(base);
}

/** Moves winners into the next round and crowns the champion. */
function settle(t: Tournament): Tournament {
  const fixtures = t.fixtures.map((f) => ({ ...f }));
  if (t.format === 'knockout') {
    for (const f of fixtures) {
      const next = fixtures.find((n) => n.round === f.round + 1 && n.slot === Math.floor(f.slot / 2));
      if (!next) continue;
      if (f.slot % 2 === 0) next.aId = f.winnerId;
      else next.bId = f.winnerId;
    }
    const final = fixtures[fixtures.length - 1];
    return { ...t, fixtures, championId: final?.winnerId ?? null };
  }
  const done = fixtures.length > 0 && fixtures.every((f) => f.winnerId !== null);
  const next = { ...t, fixtures };
  return { ...next, championId: done ? standings(next)[0].id : null };
}

export interface Standing {
  id: string;
  played: number;
  won: number;
  framesFor: number;
  framesAgainst: number;
}

/** Round robin table: wins, then frame difference, then frames won, then the order entered. */
export function standings(t: Tournament): Standing[] {
  const table = new Map(t.players.map((p) => [p.id, { id: p.id, played: 0, won: 0, framesFor: 0, framesAgainst: 0 }]));
  for (const f of t.fixtures) {
    if (!f.winnerId || f.bye || !f.aId || !f.bId) continue;
    const [a, b] = (f.score ?? '0 - 0').split(' - ').map(Number);
    const A = table.get(f.aId);
    const B = table.get(f.bId);
    if (!A || !B) continue;
    A.played += 1; B.played += 1;
    A.framesFor += a; A.framesAgainst += b;
    B.framesFor += b; B.framesAgainst += a;
    (f.winnerId === f.aId ? A : B).won += 1;
  }
  const order = new Map(t.players.map((p, i) => [p.id, i]));
  return [...table.values()].sort(
    (x, y) =>
      y.won - x.won ||
      y.framesFor - y.framesAgainst - (x.framesFor - x.framesAgainst) ||
      y.framesFor - x.framesFor ||
      (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0),
  );
}

export function isPlayable(f: Fixture): boolean {
  return f.aId !== null && f.bId !== null && f.winnerId === null;
}

export function linkMatch(t: Tournament, fixtureId: string, matchId: string, now: number): Tournament {
  const f = t.fixtures.find((x) => x.id === fixtureId);
  if (!f || !isPlayable(f)) throw new RuleError('This match cannot be played yet.');
  return { ...t, updatedAt: now, fixtures: t.fixtures.map((x) => (x.id === fixtureId ? { ...x, matchId } : x)) };
}

/** Takes the result of a finished match. A match with no single winner can be played again. */
export function applyResult(t: Tournament, match: Match, now: number): Tournament {
  const f = t.fixtures.find((x) => x.matchId === match.id);
  if (!f || f.winnerId || match.status !== 'finished') return t;
  const [a, b] = match.config.players;
  const winner = match.winnerIds.length === 1 ? match.winnerIds[0] : null;
  if (!winner) return unlinkMatch(t, match.id, now);
  const frames = (id: string) => match.frames.filter((frame) => frame.result?.winnerId === id).length;
  const done: Fixture = { ...f, winnerId: winner === a.id ? f.aId : f.bId, score: `${frames(a.id)} - ${frames(b.id)}` };
  return settle({ ...t, updatedAt: now, fixtures: t.fixtures.map((x) => (x.id === f.id ? done : x)) });
}

/** The match was abandoned or deleted before it produced a result. */
export function unlinkMatch(t: Tournament, matchId: string, now: number): Tournament {
  if (!t.fixtures.some((f) => f.matchId === matchId && !f.winnerId)) return t;
  return {
    ...t,
    updatedAt: now,
    fixtures: t.fixtures.map((f) => (f.matchId === matchId && !f.winnerId ? { ...f, matchId: null } : f)),
  };
}

export function roundName(t: Tournament, round: number): string {
  if (t.format === 'roundRobin') return `Round ${round + 1}`;
  const left = Math.max(...t.fixtures.map((f) => f.round)) - round;
  return left === 0 ? 'Final' : left === 1 ? 'Semi-finals' : left === 2 ? 'Quarter-finals' : `Round ${round + 1}`;
}
