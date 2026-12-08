/**
 * The shot-by-shot list shown under the scoreboard: every ball and every foul,
 * with who played it, the points and the time. Worked out from the saved
 * events, so it is always in step with the score and survives a restart.
 */
import { BALL_VALUES } from './balls';
import { createFrame, foulRecipients, frameConfig, reduceFrame } from './frame';
import { freeBallValue } from './selectors';
import type { BallId, FrameRecord, MatchConfig } from './types';

export interface HistoryEntry {
  /** Unique within the match. */
  key: string;
  frameNumber: number;
  kind: 'pot' | 'freeBall' | 'foul';
  /** The ball potted (for a free ball, the one nominated). */
  ball: BallId | null;
  points: number;
  /** Who played the shot (for a foul, the player who fouled). */
  playerId: string;
  /** Who received the points of a foul. */
  recipientIds: string[];
  /** Recorded outside the official order. */
  manual: boolean;
  at: number | null;
}

const cache = new WeakMap<FrameRecord, HistoryEntry[]>();

/** The balls and fouls of one frame, oldest first. */
export function frameHistory(matchConfig: MatchConfig, frame: FrameRecord): HistoryEntry[] {
  const cached = cache.get(frame);
  if (cached) return cached;
  const config = frameConfig(matchConfig, frame);
  const entries: HistoryEntry[] = [];
  let state = createFrame(config, frame.breakerId);
  frame.events.forEach((event, index) => {
    const base = { key: `${frame.number}-${index}`, frameNumber: frame.number, playerId: state.strikerId, at: event.at ?? null };
    if (event.type === 'pot') {
      entries.push({ ...base, kind: 'pot', ball: event.ball, points: BALL_VALUES[event.ball], recipientIds: [], manual: event.manual === true });
    } else if (event.type === 'freeBallPot') {
      entries.push({ ...base, kind: 'freeBall', ball: event.nominated, points: freeBallValue(state), recipientIds: [], manual: false });
    } else if (event.type === 'foul') {
      const recipientIds = foulRecipients(state, config, event.recipientId, event.toAll === true);
      entries.push({ ...base, kind: 'foul', ball: event.ballInvolved, points: event.penalty, recipientIds, manual: false });
    }
    try {
      state = reduceFrame(state, event, config);
    } catch {
      // A damaged record: show what came before it.
    }
  });
  cache.set(frame, entries);
  return entries;
}

/** Every ball and foul of the match so far, newest first. */
export function matchHistory(config: MatchConfig, frames: readonly FrameRecord[]): HistoryEntry[] {
  return frames.flatMap((frame) => frameHistory(config, frame)).reverse();
}
