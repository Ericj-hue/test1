/**
 * How long a frame takes: from the break-off to the shot that decided it,
 * leaving out any time the clock was paused.
 */
import type { FrameEvent, FrameRecord } from './types';

/** Reopening a match after this long without a score means play had stopped. */
export const IDLE_LIMIT_MS = 60 * 60 * 1000;

const SHOTS: readonly FrameEvent['type'][] = ['pot', 'freeBallPot', 'foul', 'concede'];

/** When the last shot (or concession) was recorded. Later score corrections do not count as play. */
export function lastShotAt(frame: FrameRecord): number | null {
  for (let i = frame.events.length - 1; i >= 0; i--) {
    const event = frame.events[i];
    if (SHOTS.includes(event.type) && event.at !== undefined) return event.at;
  }
  return null;
}

/** Playing time in milliseconds, or `null` when it is not known. `over` = the frame has a winner. */
export function frameDuration(frame: FrameRecord, over: boolean, now: number): number | null {
  if (!frame.startedAt) return null;
  let end: number | null;
  if (frame.result) end = frame.endedAt;
  else if (over) end = lastShotAt(frame);
  else end = frame.pausedAt ?? now;
  if (end === null) return null;
  return Math.max(0, end - frame.startedAt - (frame.pausedMs ?? 0));
}

/** Leaves the time between `from` and `now` out of the frame, and sets the clock running. */
export function addPause(frame: FrameRecord, from: number, now: number): FrameRecord {
  return { ...frame, pausedAt: null, pausedMs: (frame.pausedMs ?? 0) + Math.max(0, now - from) };
}

/** Clock style: "7:05", "1:02:33". */
export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** In words: "45 sec", "23 min 14 sec", "1 hr 2 min". */
export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} hr ${minutes} min`;
  return minutes > 0 ? `${minutes} min ${total % 60} sec` : `${total} sec`;
}
