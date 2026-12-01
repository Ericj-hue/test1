/** Deeper look at a match, worked out from its results and shot records. */
import { completedFrameTimes } from './match';
import { replaySteps } from './replayLog';
import { matchTotals } from './stats';
import type { BallId, Match } from './types';

export interface ScorePoint {
  seconds: number;
  /** Points per player id after this shot. */
  points: Record<string, number>;
}

export interface FrameAnalysis {
  number: number;
  ms: number | null;
  timeline: ScorePoint[] | null;
  leadChanges: number;
}

export interface PlayerAnalysis {
  id: string;
  visits: number;
  scoringVisits: number;
  pointsPerVisit: number;
  averageBreak: number;
  /** Average seconds per shot; `null` when shots were not kept. */
  secondsPerShot: number | null;
  potted: Record<BallId, number>;
  hasShots: boolean;
}

export interface MatchAnalysis {
  frames: FrameAnalysis[];
  players: PlayerAnalysis[];
  longestFrame: FrameAnalysis | null;
  shortestFrame: FrameAnalysis | null;
}

const NO_BALLS = (): Record<BallId, number> => ({ red: 0, yellow: 0, green: 0, brown: 0, blue: 0, pink: 0, black: 0 });

/** Gaps longer than this are breaks in play, not thinking time. */
const LONG_GAP = 180;

export function analyseMatch(match: Match): MatchAnalysis {
  const ids = match.config.players.map((p) => p.id);
  const totals = matchTotals(match, true);
  const times = new Map(completedFrameTimes(match).map((time) => [time.number, time.ms]));
  const shots: Record<string, { count: number; seconds: number; potted: Record<BallId, number>; seen: boolean }> = {};
  for (const id of ids) shots[id] = { count: 0, seconds: 0, potted: NO_BALLS(), seen: false };

  const frames = match.frames.map((frame): FrameAnalysis => {
    const steps = replaySteps(match.config, frame);
    let leader: string | null = null;
    let leadChanges = 0;
    let previous = 0;
    const timeline = steps?.map((step): ScorePoint => {
      const points = Object.fromEntries(ids.map((id) => [id, step.state.stats[id].points]));
      const top = Math.max(...ids.map((id) => points[id]));
      const ahead = ids.filter((id) => points[id] === top);
      if (ahead.length === 1 && ahead[0] !== leader) {
        if (leader !== null) leadChanges += 1;
        leader = ahead[0];
      }
      const type = step.event?.type;
      if (type === 'pot' || type === 'freeBallPot' || type === 'endTurn' || type === 'foul') {
        const entry = shots[step.strikerId];
        const gap = step.seconds - previous;
        entry.seen = true;
        if (gap <= LONG_GAP && !(step.event?.type === 'pot' && step.event.sameStroke)) {
          entry.count += 1;
          entry.seconds += gap;
        }
        if (step.event?.type === 'pot') entry.potted[step.event.ball] += 1;
      }
      previous = step.seconds;
      return { seconds: step.seconds, points };
    });
    return { number: frame.number, ms: times.get(frame.number) ?? null, timeline: timeline ?? null, leadChanges };
  });

  const players = ids.map((id): PlayerAnalysis => {
    const mine = totals[id];
    const breaks = match.frames.flatMap((frame) => frame.result?.stats[id]?.breaks ?? []).filter((value) => value > 0);
    const entry = shots[id];
    return {
      id,
      visits: mine.visits,
      scoringVisits: breaks.length,
      pointsPerVisit: mine.visits > 0 ? mine.pointsFromPots / mine.visits : 0,
      averageBreak: breaks.length > 0 ? breaks.reduce((a, b) => a + b, 0) / breaks.length : 0,
      secondsPerShot: entry.count > 0 ? entry.seconds / entry.count : null,
      potted: entry.potted,
      hasShots: entry.seen,
    };
  });

  const timed = frames.filter((frame) => frame.ms !== null).sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0));
  return { frames, players, longestFrame: timed[0] ?? null, shortestFrame: timed[timed.length - 1] ?? null };
}
