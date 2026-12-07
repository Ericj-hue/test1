import { describe, expect, it } from 'vitest';

import { sanitiseMatch } from '../../store/persistence';
import { maximumBreak } from '../balls';
import { matchHistory } from '../history';
import {
  createMatch,
  currentFrame,
  finishMatch,
  liveState,
  matchStanding,
  recordEvent,
  restartFrame,
  startNextFrame,
  undoLastEvent,
} from '../match';
import { replaySteps } from '../replayLog';
import { pointsRemaining, snookersRequired } from '../selectors';
import { matchTotals } from '../stats';
import type { FrameEvent, Match } from '../types';
import { CLEARANCE, makeConfig, miss, pot, redsWith, run } from './helpers';

const T = 1_000_000;
const setReds = (reds: number): FrameEvent => ({ type: 'setReds', reds });
const play = (match: Match, events: FrameEvent[]) => events.reduce((m, e, i) => recordEvent(m, e, T + i * 1000), match);

describe('any number of reds', () => {
  it.each([0, 1, 7, 15, 21, 30])('a %i-red frame has the right points, and clearing it is a maximum', (reds) => {
    const cfg = makeConfig(2, { totalReds: reds });
    const start = run(cfg, []);
    expect(start.redsRemaining).toBe(reds);
    expect(pointsRemaining(start)).toBe(maximumBreak(reds));
    const cleared = run(cfg, [...redsWith('black', reds), ...CLEARANCE]);
    expect(cleared.stats.p1.points).toBe(maximumBreak(reds));
    expect(cleared.stats.p1.highestBreak).toBe(maximumBreak(reds));
    expect(cleared.phase).toBe('over');
    // A colours-only frame (no reds) is not called a maximum.
    expect(cleared.maximumBy).toBe(reds > 0 ? 'p1' : null);
  });

  it('remaining points, snookers and the colour order follow the reds actually on the table', () => {
    const cfg = makeConfig(2, { totalReds: 21 });
    let state = run(cfg, [...redsWith('black', 3), miss()]);
    expect(state.redsRemaining).toBe(18);
    expect(pointsRemaining(state)).toBe(18 * 8 + 27);
    expect(snookersRequired(state, cfg, 'p2')).toBe(0);
    state = run(cfg, [...redsWith('black', 18), pot('yellow')], state);
    expect(state.phase).toBe('clearance');
    expect(state.colours).toEqual(['green', 'brown', 'blue', 'pink', 'black']);
  });

  it('adding reds mid-frame keeps every score and the break', () => {
    const cfg = makeConfig(2);
    let match = play(createMatch('m', cfg, T), [pot('red'), pot('black'), miss(), pot('red'), pot('pink')]);
    const before = liveState(match)!;
    match = recordEvent(match, setReds(20), T + 9000);
    const after = liveState(match)!;
    expect(after.redsRemaining).toBe(20);
    expect(after.stats).toEqual(before.stats);
    expect(after.currentBreak).toBe(7);
    expect(pointsRemaining(after)).toBe(20 * 8 + 27);
    // ...and it is a correction like any other: undo puts the old count back.
    expect(liveState(undoLastEvent(match, T))).toEqual(before);
    // A frame with the reds changed part-way cannot be a maximum.
    const changed = run(cfg, [setReds(2), ...redsWith('black', 2), ...CLEARANCE]);
    expect(changed.stats.p1.highestBreak).toBe(maximumBreak(2));
    expect(changed.maximumBy).toBeNull();
  });

  it('each frame can start with its own number of reds, without changing earlier frames', () => {
    const cfg = makeConfig(2, { bestOf: 3, totalReds: 15 });
    let match = play(createMatch('m', cfg, T), [...redsWith('black', 15), ...CLEARANCE]);
    const first = liveState(match)!;
    match = startNextFrame(match, 'p2', T + 99_000, 9);
    expect(currentFrame(match)!.reds).toBe(9);
    expect(liveState(match)!.redsRemaining).toBe(9);
    match = play(match, [...redsWith('black', 9), ...CLEARANCE]);
    expect(liveState(match)!.stats.p2.points).toBe(maximumBreak(9));
    expect(matchStanding(match).wins).toEqual({ p1: 1, p2: 1 });
    // The first frame still replays exactly as it was played.
    expect(replaySteps(cfg, match.frames[0])!.at(-1)!.state.stats).toEqual(first.stats);
    expect(matchHistory(cfg, match.frames.slice(0, 1))).toHaveLength(15 * 2 + 6);
    // The next frame keeps the 9 unless changed; restarting keeps it too.
    const third = startNextFrame(match, 'p1', T + 199_000);
    expect(currentFrame(third)!.reds).toBe(9);
    expect(liveState(restartFrame(play(third, [pot('red')]), T))!.redsRemaining).toBe(9);
    expect(() => startNextFrame(match, 'p1', T, 100)).toThrow('Choose between 0 and 99 reds.');
    // Statistics add up over frames of different sizes.
    const finished = finishMatch(match, T + 300_000);
    expect(matchTotals(finished).p1.points).toBe(147);
    expect(matchTotals(finished).p2.points).toBe(maximumBreak(9));
    expect(matchTotals(finished).p1.maximums + matchTotals(finished).p2.maximums).toBe(2);
  });

  it('matches saved before this change load and replay exactly as before', () => {
    const cfg = makeConfig(2, { bestOf: 3, totalReds: 10 });
    let match = play(createMatch('m', cfg, T), [...redsWith('black', 4), miss(), pot('red')]);
    const live = liveState(match);
    const old = JSON.parse(JSON.stringify(match));
    for (const frame of old.frames) delete frame.reds;
    const loaded = sanitiseMatch(old)!;
    expect(loaded.frames[0].reds).toBeUndefined();
    expect(liveState(loaded)).toEqual(live);
    match = sanitiseMatch(JSON.parse(JSON.stringify(match)))!;
    expect(match.frames[0].reds).toBe(10);
  });
});
