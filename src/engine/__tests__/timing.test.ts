import { describe, expect, it } from 'vitest';

import { sanitiseMatch } from '../../store/persistence';
import {
  completedFrameTimes,
  createMatch,
  currentFrame,
  finishMatch,
  pauseFrame,
  recordEvent,
  restartFrame,
  resumeFrame,
  startNextFrame,
  totalFrameTime,
  undoLastEvent,
} from '../match';
import { formatMatchText } from '../summary';
import { formatClock, formatDuration, frameDuration } from '../timing';
import type { FrameEvent, Match } from '../types';
import { adjust, CLEARANCE, makeConfig, miss, pot, redsWith } from './helpers';

const T = 1_700_000_000_000;
const MIN = 60_000;
const HOUR = 60 * MIN;
const concede = (winnerId: string): FrameEvent => ({ type: 'concede', winnerId });
const start = (bestOf = 1) => createMatch('m', makeConfig(2, { bestOf }), T);
const live = (match: Match, now: number) => frameDuration(currentFrame(match)!, false, now);
const times = (match: Match) => completedFrameTimes(match).map((time) => time.ms);

describe('frame time', () => {
  it('runs from the break-off and stops at the deciding shot', () => {
    let match = start();
    expect(live(match, T + 3 * MIN)).toBe(3 * MIN);
    expect(times(match)).toEqual([]);
    for (const event of [...redsWith('black', 15), ...CLEARANCE]) match = recordEvent(match, event, T + 20 * MIN);
    expect(times(match)).toEqual([20 * MIN]);
    // Time spent looking at the summary does not count.
    expect(times(finishMatch(match, T + 90 * MIN))).toEqual([20 * MIN]);
  });

  it('times each frame of a match separately', () => {
    let match = recordEvent(start(3), concede('p1'), T + 10 * MIN);
    match = startNextFrame(match, 'p2', T + 15 * MIN);
    match = recordEvent(match, concede('p1'), T + 45 * MIN);
    expect(times(match)).toEqual([10 * MIN, 30 * MIN]);
    const finished = finishMatch(match, T + 50 * MIN);
    expect(times(finished)).toEqual([10 * MIN, 30 * MIN]);
    expect(totalFrameTime(finished)).toBe(40 * MIN);
    const text = formatMatchText(finished);
    expect(text).toContain('time 10:00');
    expect(text).toContain('time 30:00');
    expect(text).toContain('Playing time: 40 min 0 sec');
  });

  it('leaves out pauses', () => {
    let match = pauseFrame(start(), T + 5 * MIN);
    expect(live(match, T + 9 * MIN)).toBe(5 * MIN);
    expect(pauseFrame(match, T + 6 * MIN)).toBe(match);
    match = resumeFrame(match, T + 25 * MIN);
    expect(live(match, T + 30 * MIN)).toBe(10 * MIN);
    match = recordEvent(match, concede('p1'), T + 35 * MIN);
    expect(times(finishMatch(match, T + 36 * MIN))).toEqual([15 * MIN]);
  });

  it('scoring restarts a paused clock', () => {
    let match = pauseFrame(start(), T + 5 * MIN);
    match = recordEvent(match, pot('red'), T + 15 * MIN);
    expect(currentFrame(match)!.pausedAt).toBeNull();
    expect(live(match, T + 16 * MIN)).toBe(6 * MIN);
  });

  it('ignores a long gap when the app was closed without pausing', () => {
    let match = recordEvent(start(), miss(), T + 10 * MIN);
    expect(resumeFrame(match, T + 40 * MIN)).toBe(match); // a short gap is still play
    match = resumeFrame(match, T + 14 * HOUR);
    expect(live(match, T + 14 * HOUR + MIN)).toBe(11 * MIN);
    // Being closed again before the next score does not count the gap twice.
    expect(resumeFrame(match, T + 14 * HOUR + 2 * MIN)).toBe(match);
    expect(live(match, T + 14 * HOUR + 2 * MIN)).toBe(12 * MIN);
  });

  it('does not count time after the frame when the last shot is undone', () => {
    let match = recordEvent(start(), miss(), T + MIN);
    match = recordEvent(match, concede('p1'), T + 10 * MIN);
    match = undoLastEvent(match, T + 30 * MIN);
    expect(live(match, T + 30 * MIN)).toBe(10 * MIN);
    match = recordEvent(match, concede('p2'), T + 32 * MIN);
    expect(times(match)).toEqual([12 * MIN]);
  });

  it('a finished frame cannot be paused, and corrections do not lengthen it', () => {
    let match = start();
    for (const event of [...redsWith('black', 15), ...CLEARANCE]) match = recordEvent(match, event, T + 20 * MIN);
    expect(pauseFrame(match, T + 21 * MIN)).toBe(match);
    match = recordEvent(match, adjust('p2', 5), T + 40 * MIN);
    expect(times(match)).toEqual([20 * MIN]);
  });

  it('restarting a frame resets the clock', () => {
    let match = resumeFrame(pauseFrame(start(), T + 5 * MIN), T + 8 * MIN);
    match = restartFrame(match, T + 10 * MIN);
    expect(live(match, T + 11 * MIN)).toBe(MIN);
  });

  it('survives saving, and copes with matches saved before timing existed', () => {
    const paused = resumeFrame(pauseFrame(start(), T + 5 * MIN), T + 8 * MIN);
    const loaded = sanitiseMatch(JSON.parse(JSON.stringify(paused)))!;
    expect(live(loaded, T + 10 * MIN)).toBe(7 * MIN);
    const stopped = sanitiseMatch(JSON.parse(JSON.stringify(pauseFrame(start(), T + MIN))))!;
    expect(live(stopped, T + HOUR)).toBe(MIN);

    const old = JSON.parse(JSON.stringify(finishMatch(recordEvent(start(), concede('p1'), T + MIN), T + MIN)));
    delete old.frames[0].startedAt;
    const restored = sanitiseMatch(old)!;
    expect(totalFrameTime(restored)).toBeNull();
    expect(formatMatchText(restored)).not.toContain('Playing time');
  });

  it('formats times', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(425_900)).toBe('7:05');
    expect(formatClock(HOUR + 2 * MIN + 33_000)).toBe('1:02:33');
    expect(formatDuration(45_000)).toBe('45 sec');
    expect(formatDuration(23 * MIN + 14_000)).toBe('23 min 14 sec');
    expect(formatDuration(HOUR + 2 * MIN)).toBe('1 hr 2 min');
  });
});
