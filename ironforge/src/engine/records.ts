/** Records are always worked out from the log, so editing an old set corrects everything after it. */
import type { Competition, Exercise, Lift, Profile, SetEntry, Workout } from './types';
import { LIFTS } from './types';
import { e1rm, type FormulaConfig } from './strength';
import { r3, ymd } from './util';

export interface LoggedSet { set: SetEntry; workout: Workout; exerciseId: string; at: number; date: string; e1?: number }
export type RecordKind = 'weight' | 'rep' | 'total';
export interface RecordEvent {
  id: string;
  kind: RecordKind;
  exerciseId?: string;
  lift?: Lift;
  kg: number;
  reps: number;
  previous: number;
  date: string;
  at: number;
  source: 'gym' | 'meet';
  workoutId?: string;
  setId?: string;
  competitionId?: string;
  sample?: boolean;
}

export const counts = (s: SetEntry) => s.done && !s.missed && s.reps > 0 && s.kg > 0;
export const isHard = (s: SetEntry) => counts(s) && s.kind !== 'warmup';

export function loggedSets(workouts: Workout[], cfg?: FormulaConfig): LoggedSet[] {
  const out: LoggedSet[] = [];
  for (const w of workouts)
    for (const x of w.exercises)
      for (const s of x.sets)
        if (counts(s)) {
          out.push({
            set: s,
            workout: w,
            exerciseId: x.exerciseId,
            at: s.doneAt ?? w.endedAt ?? w.startedAt,
            date: ymd(w.startedAt),
            e1: cfg && s.kind !== 'warmup' ? (e1rm(s.kg, s.reps, cfg, s) ?? undefined) : undefined,
          });
        }
  return out.sort((a, b) => a.workout.startedAt - b.workout.startedAt || a.at - b.at);
}

export interface LiftBest { kg: number; date?: string; source: 'gym' | 'meet' | 'reported'; reps: number; workoutId?: string }
export interface Records {
  events: RecordEvent[];
  /** Heaviest completed weight for at least one repetition. */
  best: Partial<Record<Lift, LiftBest>>;
  /** Heaviest single actually lifted (or reported). */
  tested: Partial<Record<Lift, LiftBest>>;
  e1: Partial<Record<Lift, { kg: number; from: LoggedSet }>>;
  total: number;
  meetTotal?: { kg: number; competition: Competition };
  /** Best weight at each rep count, per exercise. */
  repMax: Record<string, Record<number, LoggedSet>>;
  byExercise: Record<string, LoggedSet>;
}

/** Rep records need this many reps or fewer, so light pump work is never celebrated. */
export const MAX_PR_REPS = 10;

export function computeRecords(workouts: Workout[], competitions: Competition[], profile: Profile | undefined, exercises: Record<string, Exercise>, cfg: FormulaConfig): Records {
  const weight: Record<string, number> = {};
  const reps: Record<string, Record<number, number>> = {};
  const lifts: Partial<Record<Lift, number>> = {};
  const out: Records = { events: [], best: {}, tested: {}, e1: {}, total: 0, repMax: {}, byExercise: {} };
  for (const l of LIFTS) {
    const h = profile?.history?.[l];
    if (h && h.kg > 0) {
      lifts[l] = h.kg;
      out.best[l] = { kg: h.kg, date: h.date, source: 'reported', reps: 1 };
      out.tested[l] = out.best[l];
    }
  }
  const total = () => (LIFTS.every((l) => lifts[l]) ? r3(LIFTS.reduce((a, l) => a + (lifts[l] ?? 0), 0)) : 0);
  const atLeast = (id: string, n: number) => Object.entries(reps[id] ?? {}).reduce((b, [r, kg]) => (Number(r) >= n ? Math.max(b, kg) : b), 0);
  type Base = Pick<RecordEvent, 'date' | 'at' | 'source' | 'workoutId' | 'setId' | 'competitionId' | 'sample'>;

  function push(e: Omit<RecordEvent, 'id'>) {
    out.events.push({ ...e, id: `${e.kind}-${e.setId ?? e.competitionId}-${e.lift ?? e.exerciseId ?? ''}` });
  }
  function liftRecord(l: Lift, kg: number, n: number, base: Base) {
    if (kg <= (lifts[l] ?? 0)) return;
    const before = total();
    lifts[l] = kg;
    out.best[l] = { kg, date: base.date, source: base.source, reps: n, workoutId: base.workoutId };
    const after = total();
    if (before > 0 && after > before) push({ kind: 'total', lift: l, kg: after, reps: 1, previous: before, ...base });
  }
  function onSet(ls: LoggedSet) {
    const { set, exerciseId: id, workout } = ls;
    const ex = exercises[id];
    const base: Base = { date: ls.date, at: ls.at, source: 'gym', workoutId: workout.id, setId: set.id, sample: workout.sample };
    const rm = (out.repMax[id] ??= {});
    if (!rm[set.reps] || set.kg > rm[set.reps].set.kg) rm[set.reps] = ls;
    if (!out.byExercise[id] || set.kg > out.byExercise[id].set.kg) out.byExercise[id] = ls;
    const category = ex && ex.category !== 'accessory' ? (ex.category as Lift) : undefined;
    const lift = ex?.main ? category : undefined;
    const prev = Math.max(weight[id] ?? 0, lift ? (lifts[lift] ?? 0) : 0);
    const prevReps = atLeast(id, set.reps);
    if (set.kind !== 'warmup') {
      if (prev > 0 && set.kg > prev) push({ kind: 'weight', exerciseId: id, lift, kg: set.kg, reps: set.reps, previous: prev, ...base });
      else if (set.reps > 1 && set.reps <= MAX_PR_REPS && prevReps > 0 && set.kg > prevReps) push({ kind: 'rep', exerciseId: id, lift: category, kg: set.kg, reps: set.reps, previous: prevReps, ...base });
    }
    weight[id] = Math.max(weight[id] ?? 0, set.kg);
    const byReps = (reps[id] ??= {});
    byReps[set.reps] = Math.max(byReps[set.reps] ?? 0, set.kg);
    if (lift) {
      liftRecord(lift, set.kg, set.reps, base);
      if (set.reps === 1 && set.kg > (out.tested[lift]?.kg ?? 0)) out.tested[lift] = { kg: set.kg, date: ls.date, source: 'gym', reps: 1, workoutId: workout.id };
      if (ls.e1 && ls.e1 > (out.e1[lift]?.kg ?? 0)) out.e1[lift] = { kg: ls.e1, from: ls };
    }
  }
  function onMeet(c: Competition) {
    const r = meetResult(c);
    const base: Base = { date: c.date, at: meetTime(c), source: 'meet', competitionId: c.id, sample: c.sample };
    for (const l of LIFTS) {
      const kg = r.best[l];
      if (!kg) continue;
      const prev = lifts[l] ?? 0;
      if (prev > 0 && kg > prev) push({ kind: 'weight', lift: l, kg, reps: 1, previous: prev, ...base });
      liftRecord(l, kg, 1, base);
      if (kg > (out.tested[l]?.kg ?? 0)) out.tested[l] = { kg, date: c.date, source: 'meet', reps: 1 };
    }
    if (r.total && r.total > (out.meetTotal?.kg ?? 0)) out.meetTotal = { kg: r.total, competition: c };
  }

  const timeline: { at: number; go: () => void }[] = [];
  loggedSets(workouts, cfg).forEach((ls, i) => timeline.push({ at: ls.workout.startedAt + i / 1e6, go: () => onSet(ls) }));
  for (const c of competitions) if (c.status === 'done') timeline.push({ at: meetTime(c), go: () => onMeet(c) });
  timeline.sort((a, b) => a.at - b.at);
  for (const e of timeline) e.go();
  out.total = total();
  return out;
}

const meetTime = (c: Competition) => new Date(`${c.date}T12:00:00`).getTime();

/** What a just-completed set achieved, for the celebration. */
export const recordsForSet = (records: Records, setId: string) => records.events.filter((e) => e.setId === setId);

export interface MeetResult { best: Partial<Record<Lift, number>>; total: number | null; good: number; taken: number; bombed: Lift[] }
export function meetResult(c: Pick<Competition, 'attempts'>): MeetResult {
  const best: Partial<Record<Lift, number>> = {};
  let good = 0;
  let taken = 0;
  const bombed: Lift[] = [];
  for (const l of LIFTS) {
    const a = c.attempts[l];
    for (const x of a) {
      if (x.result) taken++;
      if (x.result === 'good' && x.kg && x.kg > 0) {
        good++;
        best[l] = Math.max(best[l] ?? 0, x.kg);
      }
    }
    if (a.every((x) => x.result === 'miss')) bombed.push(l);
  }
  const all = LIFTS.every((l) => best[l]);
  return { best, total: all ? r3(LIFTS.reduce((s, l) => s + (best[l] ?? 0), 0)) : null, good, taken, bombed };
}
