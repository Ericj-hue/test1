/**
 * A finished frame keeps its shot-by-shot record in a compact text form, so
 * matches can be replayed and analysed without taking up much storage.
 *
 * Each shot is a short code followed by the seconds since the one before:
 * "r12 7:5" = a red after 12 s, then the black after 5 s. Rare actions are
 * kept as JSON. Anything that cannot be read makes the whole log unavailable.
 */
import { frameConfig, replayFrame } from './frame';
import type { BallId, FrameEvent, FrameRecord, FrameState, MatchConfig } from './types';

const CODES: Record<BallId, string> = { red: 'r', yellow: 'y', green: 'g', brown: 'n', blue: 'b', pink: 'p', black: 'k' };
const BALLS = Object.fromEntries(Object.entries(CODES).map(([ball, code]) => [code, ball as BallId]));

export function encodeLog(events: readonly FrameEvent[], startedAt: number): string {
  let previous = startedAt;
  return events
    .map((event) => {
      const at = event.at ?? previous;
      const gap = Math.max(0, Math.round((at - previous) / 1000));
      previous += gap * 1000;
      if (event.type === 'pot') return `${event.sameStroke ? '+' : ''}${event.manual ? '!' : ''}${CODES[event.ball]}${gap}`;
      if (event.type === 'endTurn') return `.${gap}`;
      const { at: _at, ...rest } = event;
      return `${gap}${JSON.stringify(rest)}`;
    })
    .join('\n');
}

export function decodeLog(log: string, startedAt: number): FrameEvent[] | null {
  if (log === '') return [];
  try {
    let at = startedAt;
    return log.split('\n').map((line): FrameEvent => {
      const short = /^(\+?)(!?)([.rygnbpk])(\d+)$/.exec(line);
      if (short) {
        at += Number(short[4]) * 1000;
        if (short[3] === '.') return { type: 'endTurn', at };
        const event: FrameEvent = { type: 'pot', ball: BALLS[short[3]], at };
        if (short[1]) event.sameStroke = true;
        if (short[2]) event.manual = true;
        return event;
      }
      const long = /^(\d+)(\{.*\})$/.exec(line);
      if (!long) throw new Error('unreadable');
      at += Number(long[1]) * 1000;
      return { ...(JSON.parse(long[2]) as FrameEvent), at };
    });
  } catch {
    return null;
  }
}

/** The shots of a frame, live or finished, or `null` when they were not kept. */
export function frameEvents(frame: FrameRecord): FrameEvent[] | null {
  if (frame.events.length > 0) return frame.events;
  return frame.log ? decodeLog(frame.log, frame.startedAt) : null;
}

export interface ReplayStep {
  /** The shot that led here; `null` for the break-off position. */
  event: FrameEvent | null;
  /** Player at the table when the shot was played. */
  strikerId: string;
  state: FrameState;
  /** Seconds since the frame started. */
  seconds: number;
}

/** Every position of a frame in order, starting before the break-off. */
export function replaySteps(config: MatchConfig, frame: FrameRecord): ReplayStep[] | null {
  const events = frameEvents(frame);
  if (!events || events.length === 0) return null;
  config = frameConfig(config, frame);
  try {
    const first = replayFrame(config, frame.breakerId, []);
    const steps: ReplayStep[] = [{ event: null, strikerId: frame.breakerId, state: first, seconds: 0 }];
    for (let i = 0; i < events.length; i++) {
      const before = steps[i].state;
      steps.push({
        event: events[i],
        strikerId: before.strikerId,
        state: replayFrame(config, frame.breakerId, events.slice(0, i + 1)),
        seconds: Math.max(0, Math.round(((events[i].at ?? frame.startedAt) - frame.startedAt) / 1000)),
      });
    }
    return steps;
  } catch {
    return null;
  }
}
