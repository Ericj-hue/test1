import { describe, expect, it } from 'vitest';

import { createAppStore } from '../../store/appStore';
import { createMemoryStorage, sanitiseMatch } from '../../store/persistence';
import { achievementProgress, earnedInMatch } from '../achievements';
import { analyseMatch } from '../analytics';
import { canRedo, createMatch, currentFrame, finishMatch, liveState, recordEvent, redoEvent, startNextFrame, undoLastEvent } from '../match';
import { decodeLog, encodeLog, replaySteps } from '../replayLog';
import { applyResult, createTournament, isPlayable, linkMatch, roundName, standings, unlinkMatch, type Tournament } from '../tournament';
import type { FrameEvent, Match } from '../types';
import { adjust, CLEARANCE, extraRed, foul, freeBall, makeConfig, miss, pot, redsWith } from './helpers';

const T = 1_700_000_000_000;
const concede = (winnerId: string): FrameEvent => ({ type: 'concede', winnerId });

describe('redo', () => {
  it('undo then redo gives exactly the same position, however many steps', () => {
    const script = [pot('red'), pot('black'), pot('red'), extraRed(), pot('pink'), miss(), foul(5, { freeBall: true }), freeBall('green'), pot('blue')];
    let match = createMatch('m', makeConfig(2), T);
    const seen = [liveState(match)];
    for (const event of script) {
      match = recordEvent(match, event, T);
      seen.push(liveState(match));
    }
    for (let i = script.length - 1; i >= 0; i--) {
      match = undoLastEvent(match, T);
      expect(liveState(match)).toEqual(seen[i]);
    }
    for (let i = 1; i <= script.length; i++) {
      expect(canRedo(match)).toBe(true);
      match = redoEvent(match, T);
      expect(liveState(match)).toEqual(seen[i]);
    }
    expect(canRedo(match)).toBe(false);
    expect(redoEvent(match, T)).toBe(match);
  });

  it('a new action clears redo, and redo survives saving', () => {
    let match = recordEvent(createMatch('m', makeConfig(2), T), pot('red'), T);
    match = undoLastEvent(match, T);
    const loaded = sanitiseMatch(JSON.parse(JSON.stringify(match)))!;
    expect(canRedo(loaded)).toBe(true);
    expect(liveState(redoEvent(loaded, T))!.currentBreak).toBe(1);
    expect(canRedo(recordEvent(match, miss(), T))).toBe(false);
  });

  it('can take back and replay the frame-winning shot', () => {
    let match = createMatch('m', makeConfig(2), T);
    for (const event of [...redsWith('black', 15), ...CLEARANCE]) match = recordEvent(match, event, T);
    match = redoEvent(undoLastEvent(match, T), T);
    expect(liveState(match)!.phase).toBe('over');
    expect(liveState(match)!.maximumBy).toBe('p1');
  });
});

describe('replay', () => {
  it('compact logs decode to the same shots', () => {
    const events: FrameEvent[] = [
      pot('red'), pot('black'), pot('red'), extraRed(), pot('yellow'), miss(),
      foul(4, { kind: 'inOff', ballInvolved: 'brown', freeBall: true }), freeBall('pink'), adjust('p1', -3), { type: 'setReds', reds: 4 },
    ].map((event, i) => ({ ...event, at: T + i * 7000 }) as FrameEvent);
    const log = encodeLog(events, T);
    expect(decodeLog(log, T)).toEqual(events);
    expect(decodeLog('rubbish', T)).toBeNull();
    expect(decodeLog('', T)).toEqual([]);
  });

  it('a finished match can be replayed to the exact result', () => {
    let match = createMatch('m', makeConfig(2, { bestOf: 3 }), T);
    for (const event of [pot('red'), pot('pink'), miss(), ...redsWith('black', 14), ...CLEARANCE]) match = recordEvent(match, event, T + 5000);
    match = startNextFrame(match, 'p2', T + 9000);
    match = recordEvent(match, pot('red'), T + 12000);
    match = recordEvent(match, concede('p2'), T + 15000);
    const finished = sanitiseMatch(JSON.parse(JSON.stringify(finishMatch(match, T + 20000))))!;
    for (const frame of finished.frames) {
      expect(frame.events).toEqual([]);
      const steps = replaySteps(finished.config, frame)!;
      expect(steps[0].state.stats.p1.points).toBe(0);
      expect(steps[steps.length - 1].state.stats).toEqual(frame.result!.stats);
    }
    // A full frame stays small on disk.
    expect(finished.frames[0].log!.length).toBeLessThan(400);
  });

  it('old matches without shots simply have no replay', () => {
    let match = recordEvent(createMatch('m', makeConfig(2), T), concede('p1'), T);
    match = finishMatch(match, T);
    expect(replaySteps(match.config, { ...match.frames[0], log: undefined })).toBeNull();
    expect(analyseMatch({ ...match, frames: [{ ...match.frames[0], log: undefined }] }).frames[0].timeline).toBeNull();
  });
});

describe('analysis', () => {
  it('follows the score, lead changes, shot times and balls potted', () => {
    let match = createMatch('m', makeConfig(2), T);
    const script = [pot('red'), miss(), pot('red'), pot('black'), miss(), pot('red'), pot('black'), concede('p1')];
    script.forEach((event, i) => (match = recordEvent(match, event, T + (i + 1) * 10_000)));
    const a = analyseMatch(finishMatch(match, T + 100_000));
    expect(a.frames[0].leadChanges).toBe(2);
    expect(a.frames[0].timeline!.at(-1)!.points).toEqual({ p1: 9, p2: 8 });
    expect(a.players[0].potted.red).toBe(2);
    expect(a.players[0].secondsPerShot).toBe(10);
    expect(a.players[1].averageBreak).toBe(8);
    expect(a.longestFrame!.ms).toBe(80_000);
  });
});

describe('achievements', () => {
  const win = (id: string, at: number, events: FrameEvent[], bestOf = 1): Match => {
    const config = makeConfig(2, { bestOf });
    config.players = config.players.map((p) => ({ ...p, profileId: `prof-${p.id}` }));
    let match = createMatch(id, config, at);
    for (const event of events) match = recordEvent(match, event, at + 1000);
    return finishMatch(match, at + 2000);
  };
  const got = (matches: Match[], id: string) => achievementProgress(matches, 'prof-p1').find((p) => p.achievement.id === id)!;

  it('are earned from finished matches, on the day they happened', () => {
    const maximum = win('a', T, [...redsWith('black', 15), ...CLEARANCE]);
    for (const id of ['break20', 'break50', 'break100', 'break147', 'win1', 'cleanFrame', 'quick']) expect(got([maximum], id).unlockedAt).toBe(T + 2000);
    expect(got([maximum], 'win10')).toMatchObject({ value: 1, unlockedAt: null });
    expect(earnedInMatch([maximum], maximum, 'prof-p1').map((a) => a.id)).toContain('break147');
    expect(earnedInMatch([maximum], maximum, 'prof-p2')).toEqual([]);
  });

  it('a losing match breaks a streak', () => {
    const w = (id: string, n: number) => win(id, T + n * 10_000, [pot('red'), concede('p1')]);
    const l = win('l', T + 2 * 10_000, [concede('p2')]);
    expect(got([w('a', 0), w('b', 1), l, w('c', 3)], 'streak3').value).toBe(2);
    expect(got([w('a', 0), w('b', 1), w('c', 3)], 'streak3').unlockedAt).not.toBeNull();
  });
});

describe('tournaments', () => {
  const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `P${i + 1}`, profileId: null }));
  const make = (n: number, format: Tournament['format'], bestOf = 1) =>
    createTournament({ id: 't', name: 'Cup', format, bestOf, totalReds: 15, players: players(n) }, T);
  const play = (t: Tournament, fixtureId: string, winner: 'p1' | 'p2') => {
    const linked = linkMatch(t, fixtureId, `m-${fixtureId}`, T);
    const match = finishMatch(recordEvent(createMatch(`m-${fixtureId}`, makeConfig(2, { bestOf: t.bestOf }), T), concede(winner), T), T);
    return applyResult(linked, match, T);
  };

  it.each([3, 4, 5, 8, 13, 16, 32])('a knockout of %i always ends with one champion after n - 1 matches', (n) => {
    let t = make(n, 'knockout');
    let count = 0;
    while (!t.championId) {
      const next = t.fixtures.find(isPlayable)!;
      t = play(t, next.id, count % 3 === 0 ? 'p2' : 'p1');
      count += 1;
    }
    expect(count).toBe(n - 1);
    expect(t.players.map((p) => p.id)).toContain(t.championId);
    expect(roundName(t, Math.max(...t.fixtures.map((f) => f.round)))).toBe('Final');
  });

  it.each([3, 4, 5, 8])('a round robin of %i has everyone meet once', (n) => {
    let t = make(n, 'roundRobin');
    expect(t.fixtures).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(t.fixtures.map((f) => [f.aId, f.bId].sort().join())).size).toBe(t.fixtures.length);
    for (let round = 0; round < n; round++) {
      const seats = t.fixtures.filter((f) => f.round === round).flatMap((f) => [f.aId, f.bId]);
      expect(new Set(seats).size).toBe(seats.length);
    }
    // The earlier entry wins every match, so the first player is champion.
    for (const f of t.fixtures) t = play(t, f.id, Number(f.aId!.slice(1)) < Number(f.bId!.slice(1)) ? 'p1' : 'p2');
    expect(t.championId).toBe('t1');
    expect(standings(t).map((s) => s.won)).toEqual(Array.from({ length: n }, (_, i) => n - 1 - i));
  });

  it('refuses bad set-ups', () => {
    expect(() => make(2, 'knockout')).toThrow('at least 3');
    expect(() => make(4, 'knockout', 4)).toThrow('odd number');
    expect(() => createTournament({ id: 't', name: ' ', format: 'knockout', bestOf: 1, totalReds: 15, players: players(4) }, T)).toThrow('name');
  });

  it('an abandoned or deleted match can be played again', () => {
    const t = linkMatch(make(4, 'knockout'), 'r0s0', 'm1', T);
    expect(unlinkMatch(t, 'm1', T).fixtures[0].matchId).toBeNull();
  });

  it('runs through the app: play, finish, save, reload, back up and restore', async () => {
    const storage = createMemoryStorage();
    const store = createAppStore(storage);
    await store.getState().hydrate();
    const made = store.getState().startTournament({ name: 'Club Cup', format: 'knockout', bestOf: 1, totalReds: 15, names: ['Ann', 'Bob', 'Cy'] });
    if (!made.ok) throw new Error(made.error);
    const get = () => store.getState().tournaments[0];
    while (!get().championId) {
      const started = store.getState().playFixture(get().id, get().fixtures.find(isPlayable)!.id);
      if (!started.ok) throw new Error(started.error);
      store.getState().record(started.matchId, concede('p1'));
      store.getState().finishMatch(started.matchId);
    }
    await store.getState().flush();
    const again = createAppStore(createMemoryStorage(storage.dump()));
    await again.getState().hydrate();
    expect(again.getState().tournaments).toEqual(store.getState().tournaments);
    expect(again.getState().matches).toHaveLength(2);

    const fresh = createAppStore(createMemoryStorage());
    await fresh.getState().hydrate();
    const { settings, profiles, matches, tournaments } = again.getState();
    fresh.getState().mergeBackup({ settings, profiles, matches, tournaments });
    fresh.getState().mergeBackup({ settings, profiles, matches, tournaments });
    expect(fresh.getState().matches).toHaveLength(2);
    expect(fresh.getState().profiles).toHaveLength(3);
    expect(fresh.getState().tournaments[0].championId).toBe(get().championId);
  });

  it('keeps the frame in play when an unfinished match is undone and redone through the store', async () => {
    const store = createAppStore(createMemoryStorage());
    await store.getState().hydrate();
    const started = store.getState().startMatch({ players: [{ name: 'A', profileId: null }, { name: 'B', profileId: null }], bestOf: 1, totalReds: 15, foulDistribution: 'next' });
    if (!started.ok) throw new Error(started.error);
    store.getState().record(started.matchId, pot('red'));
    store.getState().undo(started.matchId);
    store.getState().redo(started.matchId);
    expect(currentFrame(store.getState().matches[0])!.events).toHaveLength(1);
  });
});
