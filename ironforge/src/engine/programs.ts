import type { Block, BlockKind, Exercise, Lift, PlannedSet, Program, ProgramDay, ProgramExercise, SetEntry, Workout, WorkoutExercise } from './types';
import { LIFTS } from './types';
import { loadFor, type FormulaConfig } from './strength';
import { addDays, daysBetween, makeId, r3, roundTo, weekdayOf, ymd } from './util';

export const BLOCK_LABEL: Record<BlockKind, string> = { hypertrophy: 'Hypertrophy', volume: 'Volume', strength: 'Strength', peak: 'Peak', taper: 'Taper', deload: 'Deload' };
export const BLOCK_DEFAULT: Record<BlockKind, Omit<Block, 'id' | 'name' | 'kind'>> = {
  hypertrophy: { weeks: 4, shift: -8, step: 1.5, setScale: 1.25 },
  volume: { weeks: 4, shift: -4, step: 2, setScale: 1.15 },
  strength: { weeks: 4, shift: 0, step: 2.5, setScale: 1 },
  peak: { weeks: 3, shift: 8, step: 2.5, setScale: 0.7 },
  taper: { weeks: 1, shift: -5, step: 0, setScale: 0.45 },
  deload: { weeks: 1, shift: -15, step: 0, setScale: 0.5 },
};
export const makeBlock = (kind: BlockKind): Block => ({ id: makeId(), kind, name: BLOCK_LABEL[kind], ...BLOCK_DEFAULT[kind] });

export const totalWeeks = (p: Program) => p.blocks.reduce((a, b) => a + b.weeks, 0) || 1;
export interface WeekInfo { week: number; block?: Block; weekInBlock: number }
export function weekInfo(p: Program, week: number): WeekInfo {
  let w = Math.max(0, Math.min(week, totalWeeks(p) - 1));
  for (const block of p.blocks) {
    if (w < block.weeks) return { week, block, weekInBlock: w };
    w -= block.weeks;
  }
  return { week, weekInBlock: 0 };
}
/** Which week of the program a date falls in, or null before the start and after the end. */
export function currentWeek(p: Program, date = ymd(Date.now())): number | null {
  if (!p.startDate || date < p.startDate) return null;
  const w = Math.floor(daysBetween(p.startDate, date) / 7);
  return w < totalWeeks(p) ? w : null;
}

/** The percentage after the block's adjustment, kept inside safe limits. */
export function effectivePct(base: number, info: WeekInfo): number {
  if (!info.block) return base;
  return Math.min(102.5, Math.max(30, base + info.block.shift + info.block.step * info.weekInBlock));
}
export interface PlannedLoad { kg: number | null; label: string; pct?: number; rpe?: number }
export function plannedLoad(p: Program, ex: Exercise | undefined, s: PlannedSet, info: WeekInfo, cfg: FormulaConfig): PlannedLoad {
  const tm = ex && ex.category !== 'accessory' ? p.trainingMax[ex.category as Lift] : undefined;
  const round = (kg: number) => roundTo(kg, p.rounding);
  if (s.load === 'pct') {
    const pct = s.kind === 'warmup' ? s.value : effectivePct(s.value, info);
    return { kg: tm ? round((tm * pct) / 100) : null, label: `${Math.round(pct * 10) / 10}% of training max`, pct };
  }
  if (s.load === 'rpe' || s.load === 'rir') {
    const rpe = s.load === 'rpe' ? s.value : 10 - s.value;
    const eased = info.block && (info.block.kind === 'deload' || info.block.kind === 'taper') ? Math.min(rpe, 6.5) : rpe;
    // A training max is about 90% of a true max.
    return { kg: tm && s.reps <= 12 ? round(loadFor(tm / 0.9, s.reps, eased, cfg)) : null, label: s.load === 'rpe' ? `RPE ${eased}` : `${10 - eased} in reserve`, rpe: eased };
  }
  return s.load === 'kg' ? { kg: round(s.value), label: 'Fixed weight' } : { kg: null, label: 'Your choice' };
}
export const scaledCount = (s: PlannedSet, info: WeekInfo) => (s.kind === 'warmup' ? s.count : Math.max(1, Math.round(s.count * (info.block?.setScale ?? 1))));

/** Turns a program day into a workout ready to log. */
export function startDay(p: Program, day: ProgramDay, week: number, exercises: Record<string, Exercise>, cfg: FormulaConfig, last: (exerciseId: string) => SetEntry[] | null, now = Date.now()): Workout {
  const info = weekInfo(p, week);
  const list: WorkoutExercise[] = day.exercises.map((x) => {
    const ex = exercises[x.exerciseId];
    const prev = last(x.exerciseId)?.filter((s) => s.kind !== 'warmup');
    const sets: SetEntry[] = [];
    for (const s of x.sets) {
      const l = plannedLoad(p, ex, s, info, cfg);
      for (let i = 0; i < scaledCount(s, info); i++) {
        const kg = l.kg ?? prev?.[Math.min(i, prev.length - 1)]?.kg ?? 0;
        sets.push({ id: makeId(), kind: s.kind, kg, reps: s.reps, rest: s.rest, done: false, target: { kg: l.kg ?? undefined, reps: s.reps, rpe: l.rpe ?? s.rpe, pct: l.pct } });
      }
    }
    return { id: makeId(), exerciseId: x.exerciseId, superset: x.superset, notes: x.note, sets };
  });
  const plan = list.map((x) => {
    const w = x.sets.filter((s) => s.kind !== 'warmup');
    return { exerciseId: x.exerciseId, sets: w.length, reps: w.reduce((a, s) => a + s.reps, 0), kg: r3(w.reduce((a, s) => a + s.reps * (s.target?.kg ?? 0), 0)) };
  });
  return { id: makeId(), modifiedAt: now, name: day.name, startedAt: now, date: ymd(now), status: 'active', exercises: list, programId: p.id, dayId: day.id, week, plan };
}

export interface Scheduled { date: string; day: ProgramDay; week: number; done?: Workout }
/** The next `days` days of planned sessions. Days without a weekday are spread in order over the week. */
/** Whether a workout belongs to the program's current run, not an earlier one. */
export const inRun = (p: Program, w: Workout): boolean => w.programId === p.id && (!p.startDate || ymd(w.startedAt) >= p.startDate);
export function schedule(p: Program | undefined, workouts: Workout[], from = ymd(Date.now()), days = 14): Scheduled[] {
  if (!p || !p.startDate) return [];
  const out: Scheduled[] = [];
  const spread = p.days.map((d, i) => d.weekday ?? Math.floor((i * 7) / p.days.length));
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const week = currentWeek(p, date);
    if (week === null) continue;
    const wd = weekdayOf(date);
    p.days.forEach((day, k) => {
      if (spread[k] !== wd) return;
      out.push({ date, day, week, done: workouts.find((w) => w.status === 'done' && w.programId === p.id && w.dayId === day.id && w.week === week && inRun(p, w)) });
    });
  }
  return out;
}

export interface Adherence { planned: number; done: number; sets: number; plannedSets: number; kg: number; plannedKg: number }
export function adherence(p: Program, workouts: Workout[], upTo = ymd(Date.now())): Adherence {
  const mine = workouts.filter((w) => w.status === 'done' && inRun(p, w));
  const planned = p.startDate ? schedule(p, workouts, p.startDate, Math.max(0, Math.min(totalWeeks(p) * 7, daysBetween(p.startDate, upTo) + 1))).length : 0;
  let sets = 0;
  let plannedSets = 0;
  let kg = 0;
  let plannedKg = 0;
  for (const w of mine) {
    for (const x of w.plan ?? []) {
      plannedSets += x.sets;
      plannedKg += x.kg;
    }
    const ids = new Set((w.plan ?? []).filter((x) => x.kg > 0).map((x) => x.exerciseId));
    for (const x of w.exercises)
      for (const s of x.sets)
        if (s.done && !s.missed && s.kind !== 'warmup') {
          sets++;
          if (ids.has(x.exerciseId)) kg += s.kg * s.reps;
        }
  }
  return { planned, done: mine.length, sets, plannedSets, kg, plannedKg };
}

// --- Templates ----------------------------------------------------------------------

let n = 0;
const id = () => `t${(n++).toString(36)}`;
const S = (count: number, reps: number, load: PlannedSet['load'], value: number, kind: PlannedSet['kind'] = 'working', rest = 180): PlannedSet => ({ id: id(), kind, count, reps, load, value, rest });
const X = (exerciseId: string, ...sets: PlannedSet[]): ProgramExercise => ({ id: id(), exerciseId, sets });
const acc = (exerciseId: string, count = 3, reps = 10, superset?: string): ProgramExercise => ({ id: id(), exerciseId, superset, sets: [S(count, reps, 'rir', 2, 'working', 90)] });
const main = (exerciseId: string, top: [number, number], back: [number, number, number]) => X(exerciseId, S(1, top[0], 'pct', top[1], 'top', 240), S(back[0], back[1], 'pct', back[2], 'backoff', 180));
const D = (name: string, weekday: number, ...exercises: ProgramExercise[]): ProgramDay => ({ id: id(), name, weekday, exercises });

export interface Template { id: string; name: string; split: string; level: string; text: string; days: ProgramDay[]; blocks: BlockKind[] }
export const TEMPLATES: Template[] = [
  {
    id: 'sbd3', name: 'Foundation SBD', split: 'Full body', level: 'Beginner to intermediate', text: 'Three full-body days. Every lift twice a week, percentage based.', blocks: ['volume', 'deload', 'strength', 'deload'],
    days: [
      D('Squat focus', 0, main('squat-low', [5, 80], [3, 5, 72]), X('bench-comp', S(4, 6, 'pct', 72)), acc('row-bar', 3, 8), acc('plank', 3, 10)),
      D('Bench focus', 2, main('bench-comp', [4, 82], [4, 6, 74]), X('dead-rdl', S(3, 8, 'pct', 55)), acc('pulldown'), acc('lateral', 3, 15)),
      D('Deadlift focus', 4, main('dead-conv', [4, 82], [2, 5, 74]), X('squat-pause', S(3, 4, 'pct', 66)), acc('bench-close', 3, 8), acc('leg-curl')),
    ],
  },
  {
    id: 'sbd4', name: 'Iron Four', split: 'Powerlifting split', level: 'Intermediate', text: 'Four days with heavy and volume work for each lift.', blocks: ['volume', 'deload', 'strength', 'deload', 'peak', 'taper'],
    days: [
      D('Heavy squat', 0, main('squat-low', [3, 86], [3, 5, 76]), X('dead-rdl', S(3, 8, 'pct', 55)), acc('leg-press', 3, 10), acc('ab-wheel', 3, 12)),
      D('Heavy bench', 1, main('bench-comp', [3, 86], [4, 5, 77]), X('bench-close', S(3, 8, 'pct', 65)), acc('row-chest', 4, 10, 'A'), acc('tri-push', 3, 12, 'A')),
      D('Heavy deadlift', 3, main('dead-conv', [3, 86], [3, 4, 76]), X('squat-pause', S(3, 4, 'pct', 68)), acc('leg-curl', 3, 12), acc('back-ext', 3, 12)),
      D('Volume bench', 5, X('bench-pause', S(5, 5, 'pct', 72)), X('bench-incline', S(3, 8, 'rpe', 8)), acc('pullup', 4, 8, 'B'), acc('lateral', 3, 15, 'B')),
    ],
  },
  {
    id: 'ul5', name: 'Steel Five', split: 'Upper / lower', level: 'Intermediate to advanced', text: 'Five days. Upper and lower alternate, with a bench specialisation day.', blocks: ['hypertrophy', 'deload', 'strength', 'deload', 'peak', 'taper'],
    days: [
      D('Lower: squat', 0, main('squat-low', [4, 84], [4, 5, 75]), acc('leg-press', 3, 12), acc('leg-curl', 3, 10), acc('calf', 3, 15)),
      D('Upper: bench', 1, main('bench-comp', [4, 84], [4, 6, 75]), acc('row-bar', 4, 8), acc('db-shoulder', 3, 10), acc('curl-bar', 3, 12)),
      D('Lower: deadlift', 3, main('dead-conv', [3, 85], [3, 5, 75]), X('squat-front', S(3, 6, 'pct', 58)), acc('hip-thrust', 3, 10), acc('leg-raise', 3, 12)),
      D('Upper: volume', 4, X('bench-spoto', S(4, 6, 'pct', 70)), acc('pulldown', 4, 10), acc('dip', 3, 8), acc('face-pull', 3, 15)),
      D('Bench speciality', 5, X('bench-pause', S(5, 3, 'pct', 78)), X('bench-larsen', S(3, 6, 'pct', 66)), acc('row-db', 3, 12), acc('tri-skull', 3, 10)),
    ],
  },
  {
    id: 'ppl6', name: 'Forge PPL', split: 'Push / pull / legs', level: 'Advanced', text: 'Six-day push, pull, legs run twice a week: heavy, then volume.', blocks: ['hypertrophy', 'deload', 'volume', 'deload'],
    days: [
      D('Push heavy', 0, main('bench-comp', [4, 84], [3, 6, 75]), acc('ohp', 3, 6), acc('dip', 3, 8), acc('tri-push', 3, 12)),
      D('Pull heavy', 1, main('dead-conv', [3, 85], [2, 5, 75]), acc('row-bar', 4, 8), acc('pulldown', 3, 10), acc('curl-bar', 3, 10)),
      D('Legs heavy', 2, main('squat-low', [4, 84], [3, 5, 75]), acc('leg-press', 3, 10), acc('leg-curl', 3, 10), acc('calf', 4, 12)),
      D('Push volume', 3, X('bench-incline', S(4, 8, 'rpe', 8)), X('bench-close', S(3, 8, 'pct', 64)), acc('lateral', 4, 15), acc('fly', 3, 15)),
      D('Pull volume', 4, X('dead-rdl', S(3, 8, 'pct', 56)), acc('row-chest', 4, 10), acc('pullup', 4, 8), acc('curl-hammer', 3, 12)),
      D('Legs volume', 5, X('squat-high', S(4, 8, 'pct', 66)), acc('bulgarian', 3, 10), acc('leg-ext', 3, 15), acc('ab-wheel', 3, 12)),
    ],
  },
  {
    id: 'peak', name: 'Meet Peak', split: 'Powerlifting split', level: 'Competing lifters', text: 'Eight weeks into a competition: strength, peak, then a taper into meet day.', blocks: ['strength', 'peak', 'taper'],
    days: [
      D('Squat + bench', 0, main('squat-low', [2, 88], [3, 3, 80]), X('bench-comp', S(4, 4, 'pct', 78))),
      D('Bench', 2, main('bench-comp', [2, 88], [3, 3, 80]), acc('row-chest', 3, 10)),
      D('Deadlift', 3, main('dead-conv', [1, 90], [3, 3, 78]), acc('back-ext', 2, 12)),
      D('Bench + light squat', 5, X('bench-pause', S(4, 3, 'pct', 82)), X('squat-low', S(3, 3, 'pct', 70)), acc('tri-push', 2, 15)),
    ],
  },
  {
    id: 'back', name: 'Rebuild', split: 'Full body', level: 'Returning after a break', text: 'Three moderate days by feel (RPE 6–7), no maxes. Rebuilds tolerance first.', blocks: ['volume', 'deload', 'strength'],
    days: [
      D('A', 0, X('squat-high', S(3, 6, 'rpe', 6.5)), X('bench-tng', S(3, 6, 'rpe', 6.5)), acc('row-cable', 3, 10)),
      D('B', 2, X('dead-rdl', S(3, 8, 'rpe', 6.5)), X('bench-incline', S(3, 8, 'rpe', 6.5)), acc('lunge', 2, 10)),
      D('C', 4, X('dead-conv', S(3, 4, 'rpe', 6.5)), X('squat-pause', S(3, 4, 'rpe', 6.5)), acc('pulldown', 3, 10)),
    ],
  },
];

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** Fresh ids, so copies can be edited without touching the original. */
export function freshDays(days: ProgramDay[]): ProgramDay[] {
  return clone(days).map((d) => ({ ...d, id: makeId(), exercises: d.exercises.map((x) => ({ ...x, id: makeId(), sets: x.sets.map((s) => ({ ...s, id: makeId() })) })) }));
}
export function fromTemplate(t: Template, tm: Program['trainingMax'], rounding: number): Program {
  return { id: makeId(), modifiedAt: Date.now(), name: t.name, split: t.split, notes: t.text, days: freshDays(t.days), blocks: t.blocks.map(makeBlock), trainingMax: tm, rounding, active: false };
}
export const duplicateProgram = (p: Program): Program => ({ ...clone(p), id: makeId(), modifiedAt: Date.now(), name: `${p.name} (copy)`, days: freshDays(p.days), blocks: p.blocks.map((b) => ({ ...b, id: makeId() })), active: false, startDate: undefined, endedDate: undefined, sample: undefined });
export const emptyProgram = (tm: Program['trainingMax'], rounding: number): Program => ({ id: makeId(), modifiedAt: Date.now(), name: 'New program', split: 'Custom', days: [], blocks: [makeBlock('strength')], trainingMax: tm, rounding, active: false });
/** 90% of the best tested or estimated max. */
export function suggestedTm(best: Partial<Record<Lift, number>>, step = 2.5): Program['trainingMax'] {
  const out: Program['trainingMax'] = {};
  for (const l of LIFTS) if (best[l]) out[l] = roundTo(best[l]! * 0.9, step);
  return out;
}
/** Problems that would make a program confusing or unsafe to follow. */
export function checkProgram(p: Program, exercises: Record<string, Exercise>): string[] {
  const out: string[] = [];
  if (!p.name.trim()) out.push('Give the program a name.');
  if (!p.days.length) out.push('Add at least one training day.');
  if (p.days.some((d) => !d.exercises.length)) out.push('Every training day needs an exercise.');
  for (const d of p.days)
    for (const x of d.exercises)
      for (const s of x.sets) {
        const name = exercises[x.exerciseId]?.name ?? 'An exercise';
        if (s.reps < 1 || s.reps > 50 || s.count < 1 || s.count > 20) out.push(`${name}: sets must be 1–20 and reps 1–50.`);
        if (s.load === 'pct' && (s.value < 20 || s.value > 105)) out.push(`${name}: percentages must be 20–105%.`);
        if (s.load === 'rpe' && (s.value < 4 || s.value > 10)) out.push(`${name}: RPE must be 4–10.`);
        const cat = exercises[x.exerciseId]?.category;
        if (s.load === 'pct' && (!cat || cat === 'accessory')) out.push(`${name}: percentages only work for squat, bench and deadlift movements.`);
        else if (s.load === 'pct' && !p.trainingMax[cat as Lift]) out.push(`Set a ${cat} training max so weights can be worked out.`);
      }
  return [...new Set(out)];
}
