import type { Bodyweight, Exercise, Lift, Muscle, Recovery, Unit, Workout } from './types';
import { LIFTS } from './types';
import { isHard, loggedSets, type LoggedSet } from './records';
import type { FormulaConfig } from './strength';
import { addDays, DAY, daysBetween, fit, fmt, fromYmd, groupBy, maxBy, mean, MONTHS, niceDate, pearson, r1, sum, weekOf, ymd } from './util';

export type Bucket = 'day' | 'week' | 'month' | 'year';
export interface Point { key: string; label: string; x: number; y: number; n?: number; note?: string }

export function bucketOf(date: string, b: Bucket): string {
  return b === 'day' ? date : b === 'week' ? weekOf(date) : b === 'month' ? `${date.slice(0, 7)}-01` : `${date.slice(0, 4)}-01-01`;
}
export function bucketLabel(key: string, b: Bucket): string {
  return b === 'year' ? key.slice(0, 4) : b === 'month' ? `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}` : niceDate(key);
}
export interface Range { from?: string; to?: string }
export const inRange = (d: string, r: Range) => (!r.from || d >= r.from) && (!r.to || d <= r.to);

export type SetFilter = (s: LoggedSet) => boolean;
export const byLift = (ex: Record<string, Exercise>, lift: Lift | 'all', mainOnly = false): SetFilter => (s) => {
  const e = ex[s.exerciseId];
  return !!e && (lift === 'all' || e.category === lift) && (!mainOnly || !!e.main);
};

function series(sets: LoggedSet[], b: Bucket, f: (g: LoggedSet[]) => number | null, note?: (g: LoggedSet[]) => string): Point[] {
  return Object.entries(groupBy(sets, (s) => bucketOf(s.date, b)))
    .map(([key, g]): Point => ({ key, label: bucketLabel(key, b), x: fromYmd(key).getTime(), y: f(g) ?? NaN, n: g.length, note: note?.(g) }))
    .filter((p) => Number.isFinite(p.y))
    .sort((a, c) => a.x - c.x);
}
export const tonnage = (s: LoggedSet[]) => sum(s.map((x) => x.set.kg * x.set.reps));
export const volumeSeries = (s: LoggedSet[], b: Bucket) => series(s.filter((x) => isHard(x.set)), b, tonnage);
export const setCountSeries = (s: LoggedSet[], b: Bucket) => series(s.filter((x) => isHard(x.set)), b, (g) => g.length);
export const e1Series = (s: LoggedSet[], b: Bucket, unit: Unit = 'kg') =>
  series(s.filter((x) => x.e1), b, (g) => Math.max(...g.map((x) => x.e1!)), (g) => {
    const m = maxBy(g, (x) => x.e1!)!;
    return `${fmt(m.set.kg, unit)} × ${m.set.reps}`;
  });
export const heaviestSeries = (s: LoggedSet[], b: Bucket) => series(s.filter((x) => isHard(x.set)), b, (g) => Math.max(...g.map((x) => x.set.kg)));
export const testedSeries = (s: LoggedSet[], b: Bucket) => series(s.filter((x) => x.set.reps === 1 && x.set.kind !== 'warmup'), b, (g) => Math.max(...g.map((x) => x.set.kg)));
export const rpeOf = (x: LoggedSet) => x.set.rpe ?? (x.set.rir !== undefined ? 10 - x.set.rir : undefined);
export function avgRpe(sets: LoggedSet[]): number | null {
  const v = sets.filter((x) => isHard(x.set)).map(rpeOf).filter((r): r is number => r !== undefined);
  return v.length ? mean(v) : null;
}
export const rpeSeries = (s: LoggedSet[], b: Bucket) => series(s, b, avgRpe);
export const rirSeries = (s: LoggedSet[], b: Bucket) => series(s, b, (g) => {
  const r = avgRpe(g);
  return r === null ? null : 10 - r;
});
export const sessionSeries = (s: LoggedSet[], b: Bucket) => series(s, b, (g) => new Set(g.map((x) => x.workout.id)).size);

/** Average load as a share of the best estimated max in the previous 90 days for that movement. Pass `all` (unfiltered history) so the baseline is not cut off by a range. */
export function intensitySeries(sets: LoggedSet[], b: Bucket, all: LoggedSet[] = sets): Point[] {
  const ratio = new Map<LoggedSet, number>();
  const want = new Set(sets);
  const ids = new Set(sets.map((s) => s.exerciseId));
  for (const g of Object.values(groupBy(all.filter((s) => ids.has(s.exerciseId)), (s) => s.exerciseId)))
    g.forEach((s, i) => {
      const past = g.slice(0, i + 1).filter((p) => p.e1 && s.at - p.at < 90 * DAY);
      if (want.has(s) && past.length && isHard(s.set)) ratio.set(s, (s.set.kg / Math.max(...past.map((p) => p.e1!))) * 100);
    });
  return series(sets.filter((s) => ratio.has(s)), b, (g) => mean(g.map((s) => ratio.get(s)!)));
}

export interface Overview {
  weekVolume: number;
  prevVolume: number;
  weekSessions: number;
  weekSets: number;
  /** Share of the last 8 full weeks that met the weekly target. */
  consistency: number | null;
  weeksMet: number;
  weeksSeen: number;
  streakWeeks: number;
  lastWorkout?: Workout;
}
export function overview(workouts: Workout[], weeklyTarget: number, now = Date.now()): Overview {
  const done = workouts.filter((w) => w.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  const week = weekOf(now);
  const prev = addDays(week, -7);
  const sets = loggedSets(done);
  const inWeek = (k: string) => sets.filter((s) => weekOf(s.date) === k && isHard(s.set));
  const perWeek: Record<string, number> = {};
  for (const w of done) perWeek[weekOf(w.startedAt)] = (perWeek[weekOf(w.startedAt)] ?? 0) + 1;
  const first = done[0] ? weekOf(done[0].startedAt) : null;
  let met = 0;
  let seen = 0;
  for (let i = 1; i <= 8 && first; i++) {
    const k = addDays(week, -7 * i);
    if (k < first) break;
    seen++;
    if ((perWeek[k] ?? 0) >= weeklyTarget) met++;
  }
  // Weeks, not days: rest days never break a streak. One easy week a month is allowed for deloads.
  let streak = (perWeek[week] ?? 0) >= weeklyTarget ? 1 : 0;
  let grace = 1;
  for (let i = 1; first; i++) {
    const k = addDays(week, -7 * i);
    if (k < first) break;
    if ((perWeek[k] ?? 0) >= weeklyTarget) {
      streak++;
      if (streak % 4 === 0) grace = 1;
    } else if (grace > 0 && (perWeek[k] ?? 0) > 0) grace--;
    else break;
  }
  return {
    weekVolume: tonnage(inWeek(week)),
    prevVolume: tonnage(inWeek(prev)),
    weekSessions: perWeek[week] ?? 0,
    weekSets: inWeek(week).length,
    consistency: seen ? met / seen : null,
    weeksMet: met,
    weeksSeen: seen,
    streakWeeks: streak,
    lastWorkout: done[done.length - 1],
  };
}

// --- Trends ---------------------------------------------------------------------------

export interface Trend {
  n: number;
  weeks: number;
  /** Kilograms of estimated max per week. */
  perWeek: number;
  pct: number;
  r2: number;
  verdict: 'rising' | 'steady' | 'falling' | 'unknown';
  first?: number;
  last?: number;
}
/**
 * Sessions that say something about strength. A deload or an easy day gives a low estimate that would
 * otherwise look like a loss, and the next hard day like a huge gain.
 */
export function effortSeries(sets: LoggedSet[]): Point[] {
  const pts = e1Series(sets.filter((s) => {
    const r = rpeOf(s);
    return r === undefined || r >= 6.5;
  }), 'day');
  return pts.filter((p) => {
    const near = pts.filter((q) => Math.abs(q.x - p.x) <= 28 * DAY).map((q) => q.y).sort((a, b) => a - b);
    return near.length < 3 || p.y >= near[Math.floor(near.length * 0.75)] * 0.92;
  });
}
/** Direction of the estimated max. "Unknown" unless there are four sessions over three weeks. */
export function trend(sets: LoggedSet[], weeks = 8, now = Date.now()): Trend {
  const from = now - weeks * 7 * DAY;
  const pts = effortSeries(sets).filter((p) => p.x >= from && p.x <= now + DAY);
  const span = pts.length > 1 ? (pts[pts.length - 1].x - pts[0].x) / DAY : 0;
  const f = fit(pts.map((p) => [(p.x - from) / (7 * DAY), p.y]));
  if (!f || pts.length < 4 || span < 21) return { n: pts.length, weeks, perWeek: 0, pct: 0, r2: 0, verdict: 'unknown' };
  const change = f.slope * (span / 7);
  const base = f.intercept + f.slope * ((pts[0].x - from) / (7 * DAY));
  const pct = (change / base) * 100;
  const clear = f.r2 >= 0.2;
  return { n: pts.length, weeks, perWeek: f.slope, pct, r2: f.r2, verdict: pct > 1 && clear ? 'rising' : pct < -1.5 && clear ? 'falling' : 'steady', first: pts[0].y, last: pts[pts.length - 1].y };
}

export interface Plateau { lift: Lift; weeks: number; best: number; since: string; volumeChange: number | null; rpeChange: number | null }
/** No new best estimated max for at least `min` weeks while the lift was being trained. */
export function plateau(sets: LoggedSet[], lift: Lift, min = 5, now = Date.now()): Plateau | null {
  const pts = effortSeries(sets);
  if (pts.length < 6) return null;
  let best = pts[0];
  for (const p of pts) if (p.y > best.y * 1.005) best = p;
  const weeks = (now - best.x) / (7 * DAY);
  const after = pts.filter((p) => p.x > best.x);
  if (weeks < min || after.length < 4 || now - pts[pts.length - 1].x > 21 * DAY) return null;
  const recent = sets.filter((s) => s.at > now - 28 * DAY);
  const before = sets.filter((s) => s.at > now - 56 * DAY && s.at <= now - 28 * DAY);
  const v0 = tonnage(before.filter((s) => isHard(s.set)));
  const a = avgRpe(recent);
  const b = avgRpe(before);
  return { lift, weeks: Math.floor(weeks), best: best.y, since: best.key, volumeChange: v0 > 0 ? (tonnage(recent.filter((s) => isHard(s.set))) / v0 - 1) * 100 : null, rpeChange: a !== null && b !== null ? a - b : null };
}

export interface Forecast { points: { x: number; y: number; lo: number; hi: number }[]; r2: number; n: number; perWeek: number }
/** Continues the recent straight-line trend, with a widening 80% prediction band. A trend, never a promise. */
export function forecast(sets: LoggedSet[], weeksAhead = 8, now = Date.now()): Forecast | null {
  const pts = effortSeries(sets).filter((p) => p.x > now - 120 * DAY);
  if (pts.length < 6 || pts[pts.length - 1].x - pts[0].x < 28 * DAY) return null;
  const f = fit(pts.map((p) => [(p.x - now) / (7 * DAY), p.y]));
  if (!f) return null;
  const points = [];
  for (let w = 0; w <= weeksAhead; w++) {
    const y = f.intercept + f.slope * w;
    const half = 1.35 * f.se * Math.sqrt(1 + 1 / f.n + (w - f.mx) ** 2 / f.sxx);
    points.push({ x: now + w * 7 * DAY, y, lo: y - half, hi: y + half });
  }
  return { points, r2: f.r2, n: f.n, perWeek: f.slope };
}

// --- Distribution ---------------------------------------------------------------------

export function liftShare(sets: LoggedSet[], ex: Record<string, Exercise>): { key: Lift | 'accessory'; kg: number; sets: number; share: number }[] {
  const hard = sets.filter((s) => isHard(s.set));
  const all = tonnage(hard) || 1;
  return ([...LIFTS, 'accessory'] as const).map((key) => {
    const g = hard.filter((s) => (ex[s.exerciseId]?.category ?? 'accessory') === key);
    return { key, kg: tonnage(g), sets: g.length, share: tonnage(g) / all };
  });
}
export function muscleSets(sets: LoggedSet[], ex: Record<string, Exercise>): { muscle: Muscle; sets: number }[] {
  const m: Partial<Record<Muscle, number>> = {};
  for (const s of sets) if (isHard(s.set)) (ex[s.exerciseId]?.muscles ?? []).forEach((k, i) => (m[k] = (m[k] ?? 0) + (i === 0 ? 1 : 0.5)));
  return Object.entries(m).map(([muscle, n]) => ({ muscle: muscle as Muscle, sets: r1(n!) })).sort((a, b) => b.sets - a.sets);
}
export function variations(sets: LoggedSet[], ex: Record<string, Exercise>) {
  return Object.entries(groupBy(sets.filter((s) => isHard(s.set)), (s) => s.exerciseId))
    .map(([id, g]) => ({ id, name: ex[id]?.name ?? 'Removed exercise', sets: g.length, kg: tonnage(g), best: Math.max(...g.map((s) => s.set.kg)), e1: Math.max(0, ...g.map((s) => s.e1 ?? 0)), sessions: new Set(g.map((s) => s.workout.id)).size, last: g[g.length - 1].date }))
    .sort((a, b) => b.sets - a.sets);
}
export function intensityZones(sets: LoggedSet[], e1: number): { label: string; sets: number }[] {
  const z = [['< 60%', 0, 60], ['60–70%', 60, 70], ['70–80%', 70, 80], ['80–90%', 80, 90], ['90%+', 90, 999]] as const;
  return z.map(([label, lo, hi]) => ({ label, sets: sets.filter((s) => isHard(s.set) && (s.set.kg / e1) * 100 >= lo && (s.set.kg / e1) * 100 < hi).length }));
}

// --- Bodyweight and recovery ------------------------------------------------------------

export interface BwStats { latest?: Bodyweight; weekAvg: number | null; monthAvg: number | null; ratePerWeek: number | null; n: number }
export function bwStats(list: Bodyweight[], now = Date.now()): BwStats {
  const s = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const t = ymd(now);
  const within = (d: number) => s.filter((b) => daysBetween(b.date, t) >= 0 && daysBetween(b.date, t) < d);
  const week = within(7);
  const month = within(30);
  const span = month.length > 1 ? daysBetween(month[0].date, month[month.length - 1].date) : 0;
  const f = span >= 10 && month.length >= 4 ? fit(month.map((b) => [daysBetween(month[0].date, b.date) / 7, b.kg])) : null;
  return { latest: s[s.length - 1], weekAvg: week.length ? mean(week.map((b) => b.kg)) : null, monthAvg: month.length ? mean(month.map((b) => b.kg)) : null, ratePerWeek: f ? f.slope : null, n: s.length };
}
export function weeklyBw(list: Bodyweight[]): Point[] {
  return Object.entries(groupBy(list, (b) => weekOf(b.date)))
    .map(([k, g]) => ({ key: k, label: niceDate(k), x: fromYmd(k).getTime(), y: mean(g.map((b) => b.kg)), n: g.length }))
    .sort((a, b) => a.x - b.x);
}

/** 0–100 from what was reported, or null when too little was. A summary of your own answers, not a medical measure. */
export function readiness(r: Recovery | undefined): number | null {
  if (!r) return null;
  const p: [number, number][] = [];
  const add = (v: number | undefined, w: number, f: (x: number) => number) => {
    if (v !== undefined) p.push([Math.min(1, Math.max(0, f(v))), w]);
  };
  add(r.sleepH, 2, (h) => (h - 4) / 4);
  add(r.sleepQ, 1.5, (q) => (q - 1) / 4);
  add(r.energy, 1.5, (q) => (q - 1) / 4);
  add(r.motivation, 1, (q) => (q - 1) / 4);
  add(r.fatigue, 1.5, (q) => (5 - q) / 4);
  add(r.stress, 1, (q) => (5 - q) / 4);
  const sore = Object.values(r.soreness);
  if (sore.length) p.push([1 - Math.max(...sore) / 5, 1.5]);
  if (p.length < 3) return null;
  return Math.round((sum(p.map(([v, w]) => v * w)) / sum(p.map(([, w]) => w))) * 100);
}
export const RED_FLAGS = ['Numbness or tingling', 'Pain spreading down an arm or leg', 'Chest pain', 'Dizziness or fainting', 'Swelling', 'A pop or sudden sharp pain', 'Loss of strength'];
/** A safety message when pain, unusual symptoms or worsening discomfort has been reported. */
export function painWarning(list: Recovery[], now = Date.now()): { level: 'stop' | 'care'; text: string } | null {
  const s = [...list].filter((r) => daysBetween(r.date, ymd(now)) <= 10 && r.date <= ymd(now)).sort((a, b) => a.date.localeCompare(b.date));
  const last = s[s.length - 1];
  if (!last) return null;
  if (last.symptoms?.length) return { level: 'stop', text: `You reported: ${last.symptoms.join(', ').toLowerCase()}. Please stop heavy lifting and have this looked at by a doctor. Chest pain, fainting or loss of feeling needs urgent care.` };
  if ((last.pain ?? 0) >= 6) return { level: 'stop', text: `You reported pain of ${last.pain} out of 10. Avoid loading the affected movement and see a physiotherapist or doctor before training it heavy again.` };
  const p = s.map((r) => r.pain ?? 0);
  if (p.length >= 3 && p[p.length - 1] >= 3 && p[p.length - 1] > p[p.length - 3]) return { level: 'care', text: 'Your reported pain has risen over your last check-ins. Consider easing off the affected movement and getting professional advice.' };
  if ((last.pain ?? 0) >= 3) return { level: 'care', text: `You reported pain of ${last.pain} out of 10. Keep loads comfortable today and stop if it gets worse.` };
  return null;
}

export interface Correlation { a: string; b: string; r: number; n: number; text: string }
/** Simple same-week correlations. Shown only with six or more weeks, and never as cause and effect. */
export function correlations(sets: LoggedSet[], bw: Bodyweight[], rec: Recovery[]): Correlation[] {
  const hard = sets.filter((s) => isHard(s.set));
  const wk = (f: (k: string) => number | null | undefined) => f;
  const vol = groupBy(hard, (s) => weekOf(s.date));
  const rv = groupBy(rec, (r) => weekOf(r.date));
  const bv = groupBy(bw, (b) => weekOf(b.date));
  const avg = (k: string, f: (r: Recovery) => number | null | undefined) => {
    const v = (rv[k] ?? []).map(f).filter((x): x is number => x !== undefined && x !== null);
    return v.length ? mean(v) : null;
  };
  const m: Record<string, (k: string) => number | null | undefined> = {
    'Training volume': wk((k) => (vol[k] ? tonnage(vol[k]) : null)),
    'Average RPE': wk((k) => (vol[k] ? avgRpe(vol[k]) : null)),
    Sleep: wk((k) => avg(k, (r) => r.sleepH)),
    Readiness: wk((k) => avg(k, readiness)),
    Fatigue: wk((k) => avg(k, (r) => r.fatigue)),
    Bodyweight: wk((k) => (bv[k] ? mean(bv[k].map((b) => b.kg)) : null)),
  };
  const pairs: [string, string][] = [['Training volume', 'Readiness'], ['Training volume', 'Fatigue'], ['Sleep', 'Average RPE'], ['Sleep', 'Readiness'], ['Bodyweight', 'Training volume'], ['Average RPE', 'Fatigue']];
  const weeks = [...new Set([...Object.keys(vol), ...Object.keys(rv)])];
  const out: Correlation[] = [];
  for (const [a, b] of pairs) {
    const pts = weeks.map((k) => [m[a](k), m[b](k)]).filter((p): p is [number, number] => p[0] !== null && p[0] !== undefined && p[1] !== null && p[1] !== undefined);
    const r = pts.length >= 6 ? pearson(pts) : null;
    if (r === null) continue;
    const s = Math.abs(r) < 0.3 ? 'No clear link' : `${Math.abs(r) < 0.6 ? 'Moderate' : 'Strong'} ${r > 0 ? 'positive' : 'negative'} link`;
    out.push({ a, b, r, n: pts.length, text: `${s} over ${pts.length} weeks` });
  }
  return out;
}

// --- Comparison and Strength DNA -----------------------------------------------------

export interface PeriodStats { sessions: number; kg: number; sets: number; rpe: number | null; e1: Partial<Record<Lift, number>> }
export function periodStats(sets: LoggedSet[], ex: Record<string, Exercise>, r: Range): PeriodStats {
  const g = sets.filter((s) => inRange(s.date, r));
  const e1: Partial<Record<Lift, number>> = {};
  for (const l of LIFTS) {
    const v = g.filter(byLift(ex, l, true)).map((s) => s.e1 ?? 0);
    if (v.length && Math.max(...v) > 0) e1[l] = Math.max(...v);
  }
  const hard = g.filter((s) => isHard(s.set));
  return { sessions: new Set(g.map((s) => s.workout.id)).size, kg: tonnage(hard), sets: hard.length, rpe: avgRpe(g), e1 };
}

export interface Dna { axes: { label: string; value: number; text: string }[]; enough: boolean }
/** Each axis runs 0–1 against the athlete's own best or target, never against other people. */
export function strengthDna(sets: LoggedSet[], ex: Record<string, Exercise>, o: Overview, weeklyTarget: number, now = Date.now()): Dna {
  const week4 = sets.filter((s) => s.at > now - 28 * DAY);
  const axes: Dna['axes'] = [];
  for (const l of LIFTS) {
    const mine = sets.filter(byLift(ex, l, true)).filter((s) => s.e1);
    const best = Math.max(0, ...mine.map((s) => s.e1!));
    const cur = Math.max(0, ...mine.filter((s) => s.at > now - 42 * DAY).map((s) => s.e1!));
    axes.push({ label: l === 'bench' ? 'Bench' : l === 'squat' ? 'Squat' : 'Deadlift', value: best ? cur / best : 0, text: best ? `${Math.round((cur / best) * 100)}% of your best e1RM in the last 6 weeks` : 'No data yet' });
  }
  const freq = new Set(week4.map((s) => s.workout.id)).size / 4;
  axes.push({ label: 'Frequency', value: Math.min(1, freq / weeklyTarget), text: `${r1(freq)} sessions a week, target ${weeklyTarget}` });
  const weeks = Object.entries(groupBy(sets.filter((s) => isHard(s.set)), (s) => weekOf(s.date))).map(([, g]) => tonnage(g));
  const cur = tonnage(week4.filter((s) => isHard(s.set))) / 4;
  axes.push({ label: 'Volume', value: weeks.length ? Math.min(1, cur / Math.max(...weeks)) : 0, text: weeks.length ? `${Math.round((cur / Math.max(...weeks)) * 100)}% of your biggest week` : 'No data yet' });
  axes.push({ label: 'Consistency', value: o.consistency ?? 0, text: o.weeksSeen ? `${o.weeksMet} of the last ${o.weeksSeen} weeks on target` : 'No full weeks yet' });
  return { axes, enough: sets.length >= 20 };
}

export function previousSession(workouts: Workout[], exerciseId: string, before: number): { workout: Workout; sets: Workout['exercises'][number]['sets'] } | null {
  const w = workouts
    .filter((x) => x.status === 'done' && x.startedAt < before && x.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done)))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  return w ? { workout: w, sets: w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done)) } : null;
}
export function setsFor(workouts: Workout[], cfg: FormulaConfig): LoggedSet[] {
  return loggedSets(workouts.filter((w) => w.status === 'done'), cfg);
}
