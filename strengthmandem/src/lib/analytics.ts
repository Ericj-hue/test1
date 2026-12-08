/**
 * Training analytics over saved sessions. Every function returns null or an
 * empty result when the data does not support a conclusion.
 */
import { getExercise } from '@/data/exercises';

import { DAY_MS, daysBetween, weekStart } from './dates';
import { linearRegression, mean, predictionHalfWidth } from './stats';
import { estimate1RM, MAX_RELIABLE_REPS, type OneRmFormula } from './strength';
import type { LiftFamily, LoggedSet, RecoveryEntry, TrainingSession } from './types';

/** Match by lift family ('squat') or by exact exercise id ('front-squat'). */
export type LiftFilter = { family: LiftFamily } | { exerciseId: string } | 'all';

function matches(exerciseId: string, filter: LiftFilter): boolean {
  if (filter === 'all') return true;
  if ('family' in filter) {
    const ex = getExercise(exerciseId);
    return ex?.family === filter.family && ex.category === 'competition';
  }
  return exerciseId === filter.exerciseId;
}

export function workingSets(session: TrainingSession, filter: LiftFilter = 'all'): (LoggedSet & { exerciseId: string })[] {
  return session.exercises
    .filter((e) => matches(e.exerciseId, filter))
    .flatMap((e) => e.sets.filter((s) => !s.warmup && s.reps > 0 && s.weight > 0).map((s) => ({ ...s, exerciseId: e.exerciseId })));
}

export const sortByDate = (sessions: TrainingSession[]) =>
  [...sessions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

export interface E1RMPoint {
  date: string;
  sessionId: string;
  e1rm: number;
  weight: number;
  reps: number;
  actual: boolean;
}

/** Best estimated 1RM per session. Sets above 12 reps are excluded. */
export function e1rmHistory(sessions: TrainingSession[], filter: LiftFilter, formula: OneRmFormula): E1RMPoint[] {
  const out: E1RMPoint[] = [];
  for (const s of sortByDate(sessions)) {
    let best: E1RMPoint | null = null;
    for (const set of workingSets(s, filter)) {
      if (set.reps > MAX_RELIABLE_REPS) continue;
      const e = estimate1RM(set.weight, set.reps, formula);
      if (!best || e > best.e1rm) best = { date: s.date, sessionId: s.id, e1rm: e, weight: set.weight, reps: set.reps, actual: set.reps === 1 };
    }
    if (best) out.push(best);
  }
  return out;
}

/** Current estimate: the best session estimate in the last 6 weeks, else the latest one. */
export function currentE1RM(history: E1RMPoint[], now = new Date()): E1RMPoint | null {
  if (!history.length) return null;
  const recent = history.filter((p) => daysBetween(p.date, now) <= 42);
  const pool = recent.length ? recent : [history[history.length - 1]];
  return pool.reduce((a, b) => (b.e1rm > a.e1rm ? b : a));
}

/** Heaviest working set of the most recent session that included the lift. */
export function latestTopSet(sessions: TrainingSession[], filter: LiftFilter) {
  const sorted = sortByDate(sessions).reverse();
  for (const s of sorted) {
    const sets = workingSets(s, filter);
    if (sets.length) {
      const top = sets.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a));
      return { session: s, set: top };
    }
  }
  return null;
}

export interface WeekVolume {
  week: string;
  tonnage: number;
  sets: number;
  reps: number;
  sessions: number;
}

export function weeklyVolume(sessions: TrainingSession[], filter: LiftFilter = 'all'): WeekVolume[] {
  const map = new Map<string, WeekVolume>();
  for (const s of sessions) {
    const sets = workingSets(s, filter);
    if (!sets.length && filter !== 'all') continue;
    const key = weekStart(s.date);
    const w = map.get(key) ?? { week: key, tonnage: 0, sets: 0, reps: 0, sessions: 0 };
    w.sessions += 1;
    for (const set of sets) {
      w.tonnage += set.weight * set.reps;
      w.sets += 1;
      w.reps += set.reps;
    }
    map.set(key, w);
  }
  return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
}

export function totalTonnage(sessions: TrainingSession[]): number {
  return sessions.reduce((sum, s) => sum + workingSets(s).reduce((t, x) => t + x.weight * x.reps, 0), 0);
}

/** Average intensity: working-set weight as % of the session-best estimate for that lift. */
export function averageIntensity(sessions: TrainingSession[], filter: LiftFilter, formula: OneRmFormula): number | null {
  const hist = e1rmHistory(sessions, filter, formula);
  const ref = currentE1RM(hist);
  if (!ref) return null;
  const sets = sessions.flatMap((s) => workingSets(s, filter));
  if (!sets.length) return null;
  return mean(sets.map((s) => (s.weight / ref.e1rm) * 100));
}

export function sessionsPerWeek(sessions: TrainingSession[], weeks = 4, now = new Date()): number {
  const from = now.getTime() - weeks * 7 * DAY_MS;
  return sessions.filter((s) => new Date(s.date).getTime() >= from).length / weeks;
}

export interface Trend {
  perWeek: number;
  percentPerWeek: number;
  r2: number;
  n: number;
  spanDays: number;
}

/** Linear trend of a dated series. Needs 3+ points spanning 14+ days. */
export function trend(points: { date: string; value: number }[]): Trend | null {
  if (points.length < 3) return null;
  const t0 = new Date(points[0].date).getTime();
  const span = daysBetween(points[0].date, points[points.length - 1].date);
  if (span < 14) return null;
  const reg = linearRegression(points.map((p) => ({ x: (new Date(p.date).getTime() - t0) / DAY_MS, y: p.value })));
  if (!reg) return null;
  const perWeek = reg.slope * 7;
  return { perWeek, percentPerWeek: (perWeek / mean(points.map((p) => p.value))) * 100, r2: reg.r2, n: reg.n, spanDays: span };
}

export interface Forecast {
  weeks: number;
  conservative: number;
  expected: number;
  optimistic: number;
}

export interface ForecastResult {
  current: number;
  scenarios: Forecast[];
  basis: string;
  caveats: string[];
}

/**
 * Projection from a linear fit of the last 16 weeks of session-best estimates.
 * Conservative and optimistic are the 80% prediction bounds. Needs 6+ sessions
 * across 28+ days. Linear progress does not continue forever, so the
 * projection is clipped at no more than 12 weeks ahead.
 */
export function forecast(history: E1RMPoint[], now = new Date(), horizons = [4, 8, 12]): ForecastResult | null {
  const recent = history.filter((p) => daysBetween(p.date, now) <= 16 * 7);
  if (recent.length < 6) return null;
  const span = daysBetween(recent[0].date, recent[recent.length - 1].date);
  if (span < 28) return null;
  const t0 = new Date(recent[0].date).getTime();
  const reg = linearRegression(recent.map((p) => ({ x: (new Date(p.date).getTime() - t0) / DAY_MS, y: p.e1rm })));
  if (!reg) return null;
  const nowX = (now.getTime() - t0) / DAY_MS;
  const current = reg.intercept + reg.slope * nowX;
  const scenarios = horizons.map((weeks) => {
    const x = nowX + weeks * 7;
    const expected = reg.intercept + reg.slope * x;
    const half = predictionHalfWidth(reg, x, 0.8);
    return {
      weeks,
      expected,
      conservative: Number.isFinite(half) ? expected - half : expected,
      optimistic: Number.isFinite(half) ? expected + half : expected,
    };
  });
  const caveats = [
    'Assumes training continues as it has: the same lifts, frequency and effort.',
    'Linear progress slows over time, so later weeks are more likely to over-estimate.',
    'Estimates come from sets of up to 12 reps, not tested maxima.',
  ];
  if (reg.r2 < 0.5) caveats.push(`Your recent estimates vary a lot around the trend (R² ${reg.r2.toFixed(2)}), so the range is wide.`);
  return { current, scenarios, basis: `${recent.length} sessions over ${Math.round(span)} days`, caveats };
}

export interface LoadReview {
  acute: number;
  chronic: number;
  ratio: number;
  level: 'below' | 'typical' | 'elevated' | 'high';
  measure: 'session RPE × minutes' | 'tonnage';
  reasons: string[];
}

/**
 * Training-load review (acute:chronic ratio). This is a description of how
 * recent load compares with the last month; it is not a measure of fatigue.
 * Needs 21+ days of history.
 */
export function loadReview(sessions: TrainingSession[], now = new Date()): LoadReview | null {
  const sorted = sortByDate(sessions);
  if (!sorted.length || daysBetween(sorted[0].date, now) < 21) return null;
  const useRpe = sorted.filter((s) => s.sessionRpe && s.durationMin).length >= sorted.length * 0.8;
  const load = (s: TrainingSession) => (useRpe ? (s.sessionRpe ?? 0) * (s.durationMin ?? 0) : workingSets(s).reduce((t, x) => t + x.weight * x.reps, 0));
  const within = (days: number) => sorted.filter((s) => { const d = daysBetween(s.date, now); return d >= 0 && d < days; });
  const acute = within(7).reduce((t, s) => t + load(s), 0);
  const chronic = within(28).reduce((t, s) => t + load(s), 0) / 4;
  if (chronic <= 0) return null;
  const ratio = acute / chronic;
  const level = ratio < 0.8 ? 'below' : ratio <= 1.3 ? 'typical' : ratio <= 1.5 ? 'elevated' : 'high';
  const reasons: string[] = [];
  if (level === 'elevated' || level === 'high') reasons.push(`This week's load is ${(ratio * 100 - 100).toFixed(0)}% above your 4-week weekly average.`);
  if (level === 'below') reasons.push(`This week's load is ${(100 - ratio * 100).toFixed(0)}% below your 4-week weekly average.`);
  const rpes = within(14).map((s) => s.sessionRpe).filter((x): x is number => !!x);
  const olderRpes = sorted.filter((s) => { const d = daysBetween(s.date, now); return d >= 14 && d < 42; }).map((s) => s.sessionRpe).filter((x): x is number => !!x);
  if (rpes.length >= 3 && olderRpes.length >= 3 && mean(rpes) - mean(olderRpes) >= 1)
    reasons.push(`Session RPE has risen from ${mean(olderRpes).toFixed(1)} to ${mean(rpes).toFixed(1)} on average.`);
  return { acute, chronic, ratio, level, measure: useRpe ? 'session RPE × minutes' : 'tonnage', reasons };
}

/** Velocity points for a load-velocity profile: the fastest rep of each set. */
export function velocityPoints(sessions: TrainingSession[], filter: LiftFilter) {
  const pts: { load: number; velocity: number; date: string; source?: string }[] = [];
  for (const s of sessions)
    for (const set of workingSets(s, filter))
      if (set.repVelocities?.length) pts.push({ load: set.weight, velocity: Math.max(...set.repVelocities), date: s.date, source: set.velocitySource });
  return pts;
}

export interface Readiness {
  score: number;
  baselineDays: number;
  components: { label: string; z: number }[];
}

/**
 * Readiness compares today's check-in with the athlete's own last 28 entries
 * (z-scores, higher = better). Needs 7+ prior entries. Not a medical measure.
 */
export function readiness(entries: RecoveryEntry[], today?: RecoveryEntry): Readiness | null {
  if (!today) return null;
  const prior = entries.filter((e) => e.date < today.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 28);
  if (prior.length < 7) return null;
  const fields: { key: keyof RecoveryEntry; label: string; better: 1 | -1 }[] = [
    { key: 'sleepH', label: 'Sleep duration', better: 1 },
    { key: 'sleepQuality', label: 'Sleep quality', better: 1 },
    { key: 'energy', label: 'Energy', better: 1 },
    { key: 'soreness', label: 'Soreness', better: -1 },
    { key: 'stress', label: 'Stress', better: -1 },
    { key: 'restingHr', label: 'Resting heart rate', better: -1 },
    { key: 'hrvMs', label: 'HRV', better: 1 },
  ];
  const components: { label: string; z: number }[] = [];
  for (const f of fields) {
    const value = today[f.key];
    const history = prior.map((e) => e[f.key]).filter((x): x is number => typeof x === 'number');
    if (typeof value !== 'number' || history.length < 5) continue;
    const m = mean(history);
    const s = Math.sqrt(history.reduce((t, x) => t + (x - m) ** 2, 0) / (history.length - 1));
    const z = s > 0 ? ((value - m) / s) * f.better : 0;
    components.push({ label: f.label, z: Math.max(-3, Math.min(3, z)) });
  }
  if (components.length < 2) return null;
  const avg = mean(components.map((c) => c.z));
  return { score: Math.round(Math.max(0, Math.min(100, 50 + avg * 20))), baselineDays: prior.length, components };
}
