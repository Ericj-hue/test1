import { describe, expect, it } from 'vitest';

import { createFrame, reduceFrame, replayFrame, validateEvent } from '../frame';
import { frameHistory, matchHistory } from '../history';
import { canRemoveLastShot, createMatch, currentFrame, liveState, recordEvent, removeLastShot, undoLastEvent } from '../match';
import { decodeLog, encodeLog } from '../replayLog';
import { allAvailability, ballOnInfo } from '../selectors';
import type { BallId, FrameEvent, FrameState } from '../types';
import { CLEARANCE, foul, makeConfig, miss, pot, redsWith, run } from './helpers';

const cfg = makeConfig(2);
const byHand = (ball: BallId): FrameEvent => ({ type: 'pot', ball, manual: true });
const points = (state: FrameState, id: string) => state.stats[id].points;
/** All 15 reds and their colours, then into the clearance. */
const intoClearance = () => run(cfg, [...redsWith('black', 15), pot('black')].slice(0, -1).concat(miss()));

describe('free scoring', () => {
  it('any ball scores its points, in any order and as often as you like, with no countdown', () => {
    // Red, blue, red, blue... 20 times over: more reds than any table holds.
    const taps: FrameEvent[] = [];
    for (let i = 0; i < 20; i++) taps.push(byHand('red'), byHand('blue'));
    let state = run(cfg, taps);
    expect(points(state, 'p1')).toBe(20 * 6);
    expect(state.currentBreak).toBe(120);
    expect(state.stats.p1.redsPotted).toBe(20);
    expect(state.stats.p1.coloursPotted).toBe(20);
    // The table is left as it is: nothing counted down, nothing taken off, the frame goes on.
    expect(state.redsRemaining).toBe(15);
    expect(state.colours).toHaveLength(6);
    expect(state.phase).toBe('red');
    // Colours in any order, black twice, red after a colour: each one adds its value.
    for (const ball of ['black', 'yellow', 'black', 'pink', 'green', 'brown', 'red'] as const) {
      expect(validateEvent(state, byHand(ball), cfg)).toBeNull();
      state = reduceFrame(state, byHand(ball), cfg);
    }
    expect(points(state, 'p1')).toBe(120 + 7 + 2 + 7 + 6 + 3 + 4 + 1);
  });

  it('balls can be scored for whoever is at the table after an end turn or a foul', () => {
    let state = run(cfg, [byHand('pink'), miss(), byHand('black'), foul(4, { after: 'next', freeBall: true })]);
    expect(state.strikerId).toBe('p1');
    expect(points(state, 'p1')).toBe(6 + 4);
    expect(points(state, 'p2')).toBe(7);
    state = reduceFrame(state, byHand('green'), cfg);
    expect(points(state, 'p1')).toBe(13);
    // Taking the shot uses up the free ball.
    expect(state.freeBall).toBe(false);
  });

  it('Finish frame gives the frame to the player with the most points', () => {
    const finish = (winnerId: string): FrameEvent => ({ type: 'concede', winnerId, finished: true });
    let state = run(cfg, [byHand('black'), miss(), byHand('pink')]);
    expect(validateEvent(state, finish('p2'), cfg)).toBe('The frame goes to the player with the most points.');
    state = reduceFrame(state, finish('p1'), cfg);
    expect(state.phase).toBe('over');
    expect(state.winnerId).toBe('p1');
    expect(state.endReason).toBe('finished');
    expect(validateEvent(state, byHand('red'), cfg)).toBe('The frame is over.');
    // Level scores: Finish frame cannot pick a winner; "End this frame" can.
    const level = run(cfg, [byHand('blue'), miss(), byHand('blue')]);
    expect(validateEvent(level, finish('p1'), cfg)).toMatch(/level/);
    expect(validateEvent(level, { type: 'concede', winnerId: 'p1' }, cfg)).toBeNull();
    // A correction afterwards keeps the finished result: no re-spotted black.
    const corrected = reduceFrame(state, { type: 'adjustScore', playerId: 'p2', delta: 7 }, cfg);
    expect(corrected.phase).toBe('over');
    expect(corrected.winnerId).toBe('p1');
    expect(corrected.endReason).toBe('finished');
  });

  it('a freely scored break never counts as a maximum, and the flag clears with the next visit', () => {
    let state = run(cfg, [...redsWith('black', 15), ...CLEARANCE].map((event) => ({ ...event, manual: true })) as FrameEvent[]);
    expect(state.currentBreak).toBe(147);
    expect(state.maximumBy).toBeNull();
    expect(state.breakManual).toBe(true);
    state = reduceFrame(state, miss(), cfg);
    expect(state.breakManual).toBe(false);
  });

  it('after a foul with the green on, the next player is not forced to play the green', () => {
    let state = reduceFrame(intoClearance(), pot('yellow'), cfg);
    expect(ballOnInfo(state).ball).toBe('green');
    state = reduceFrame(state, foul(4, { after: 'next' }), cfg);
    expect(state.strikerId).toBe('p1');
    expect(points(state, 'p1')).toBeGreaterThan(0);
    const before = points(state, 'p1');
    // The pad offers every ball still on the table.
    const pad = allAvailability(state, cfg);
    expect(Object.entries(pad).filter(([, a]) => a !== 'gone').map(([b]) => b)).toEqual(['green', 'brown', 'blue', 'pink', 'black']);
    state = reduceFrame(state, byHand('pink'), cfg);
    expect(points(state, 'p1')).toBe(before + 6);
    expect(ballOnInfo(state).ball).toBe('green');
    // The foul values still follow the official ball on (green: at least 4).
    expect(validateEvent(state, foul(4), cfg)).toBeNull();
  });

  it('free ball and foul-and-a-miss are unchanged', () => {
    let state = run(cfg, [foul(4, { freeBall: true })]);
    expect(state.freeBall).toBe(true);
    state = reduceFrame(state, { type: 'freeBallPot', nominated: 'blue' }, cfg);
    expect(state.stats.p2.points).toBe(4 + 1);
    state = run(cfg, [foul(5, { after: 'replace' })]);
    expect(state.strikerId).toBe('p1');
    expect(state.stats.p2.points).toBe(5);
  });

  it('undo reverses a manual pot exactly, and replays and saved logs keep it', () => {
    let match = createMatch('m', cfg, 1000);
    const script = [...redsWith('black', 15), miss(), byHand('pink'), foul(6, { after: 'next' }), byHand('green')];
    const seen = [liveState(match)];
    script.forEach((event, i) => {
      match = recordEvent(match, event, 1000 + i * 1000);
      seen.push(liveState(match));
    });
    for (let i = script.length - 1; i >= script.length - 4; i--) {
      match = undoLastEvent(match, 9999);
      expect(liveState(match)).toEqual(seen[i]);
    }
    const events = currentFrame(recordEvent(match, byHand('pink'), 99_000))!.events;
    expect(decodeLog(encodeLog(events, 1000), 1000)).toEqual(events);
    expect(replayFrame(cfg, 'p1', decodeLog(encodeLog(events, 1000), 1000)!)).toEqual(replayFrame(cfg, 'p1', events));
  });
});

describe('one-tap fouls (4, 5, 6, 7)', () => {
  const tap = (penalty: number): FrameEvent => foul(penalty, { after: 'next', toAll: true });

  it('give the points to every other player and bring in the next player, for any number of players', () => {
    for (const count of [2, 3, 4, 8]) {
      const c = makeConfig(count, { foulDistribution: 'next' }); // the old setting no longer matters
      let state = run(c, [byHand('red'), tap(5)]);
      const ids = c.players.map((p) => p.id);
      expect(state.strikerId).toBe('p2');
      expect(points(state, 'p1')).toBe(1);
      for (const id of ids.slice(1)) expect(points(state, id)).toBe(5);
      state = reduceFrame(state, tap(4), c);
      expect(state.strikerId).toBe(count === 2 ? 'p1' : 'p3');
      expect(points(state, 'p1')).toBe(1 + 4);
      expect(points(state, 'p2')).toBe(5);
    }
  });

  it('appear in the history with everyone who received the points, and can be removed', () => {
    const c = makeConfig(3);
    let match = createMatch('m', c, 0);
    match = recordEvent(match, tap(7), 1000);
    expect(matchHistory(c, match.frames)[0]).toMatchObject({ kind: 'foul', points: 7, playerId: 'p1', recipientIds: ['p2', 'p3'] });
    const removed = removeLastShot(match, 2000);
    expect(liveState(removed)!.stats.p2.points).toBe(0);
    expect(liveState(removed)!.strikerId).toBe('p1');
  });
});

describe('shot history', () => {
  it('lists every ball and foul with the player, points and time, newest first', () => {
    let match = createMatch('m', cfg, 0);
    const script: FrameEvent[] = [pot('red'), pot('black'), miss(), pot('red'), foul(4, { after: 'next', freeBall: true }), { type: 'freeBallPot', nominated: 'pink' }];
    script.forEach((event, i) => (match = recordEvent(match, event, 1000 * (i + 1))));
    const list = matchHistory(cfg, match.frames);
    expect(list.map((e) => [e.kind, e.ball, e.points, e.playerId, e.at])).toEqual([
      ['freeBall', 'pink', 1, 'p1', 6000],
      ['foul', null, 4, 'p2', 5000],
      ['pot', 'red', 1, 'p2', 4000],
      ['pot', 'black', 7, 'p1', 2000],
      ['pot', 'red', 1, 'p1', 1000],
    ]);
    expect(list[1].recipientIds).toEqual(['p1']);
    // Removing the last entry takes it off the list too.
    expect(matchHistory(cfg, undoLastEvent(match, 0).frames)).toHaveLength(4);
  });

  it('is the same after a restart', () => {
    let match = createMatch('m', cfg, 0);
    for (const event of [pot('red'), byHand('blue'), miss()]) match = recordEvent(match, event, 5000);
    const copy = JSON.parse(JSON.stringify(match));
    expect(matchHistory(cfg, copy.frames)).toEqual(matchHistory(cfg, match.frames));
    expect(frameHistory(cfg, copy.frames[0])[1]).toMatchObject({ ball: 'blue', manual: true, points: 5 });
  });

  it('starting state matches a fresh frame', () => {
    expect(frameHistory(cfg, { number: 1, breakerId: 'p1', events: [], startedAt: 0, endedAt: null, result: null })).toEqual([]);
    expect(createFrame(cfg, 'p1').breakManual).toBe(false);
  });
});

describe('remove last entry', () => {
  it('takes back the newest ball or foul even when End turn came after it', () => {
    let match = createMatch('m', cfg, 0);
    for (const event of [pot('red'), pot('black'), miss()]) match = recordEvent(match, event, 1000);
    const removed = removeLastShot(match, 2000);
    expect(liveState(removed)!.stats.p1.points).toBe(1);
    expect(liveState(removed)!.strikerId).toBe('p1');
    expect(liveState(removed)!.currentBreak).toBe(1);
    expect(matchHistory(cfg, removed.frames).map((e) => e.ball)).toEqual(['red']);
    // Exactly the position before the black was potted.
    expect(liveState(removed)).toEqual(liveState(recordEvent(createMatch('m', cfg, 0), pot('red'), 1000)));
  });

  it('removes a foul with its points, and does nothing when there is no entry', () => {
    let match = recordEvent(createMatch('m', cfg, 0), foul(5, { after: 'next' }), 1000);
    match = recordEvent(match, miss(), 1000);
    const removed = removeLastShot(match, 2000);
    expect(liveState(removed)!.stats.p2.points).toBe(0);
    expect(liveState(removed)!.strikerId).toBe('p1');
    expect(canRemoveLastShot(removed)).toBe(false);
    expect(removeLastShot(removed, 3000)).toBe(removed);
    expect(canRemoveLastShot(recordEvent(createMatch('m', cfg, 0), miss(), 1000))).toBe(false);
  });
});
