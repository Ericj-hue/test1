/** What happens when the athlete does something: saving, records, XP, achievements, notices. */
import { create } from 'zustand';

import { ACHIEVEMENT_BY_ID, ACHIEVEMENTS, achievementCtx, addDays, award, computeRecords, currentWeek, dailyMissions, dots, earned, inRun, lastWeek, makeId, overview, previousSession, rankFor, recordsForSet, schedule, startDay, totalXp, weeklyChallenges, weekOf, weekTargetMet, ymd, type Achievement, type Db, type Notice, type Program, type ProgramDay, type Rank, type RecordEvent, type SetEntry, type Workout, type WorkoutExercise, type XpKind } from '@/engine';
import { haptic, sound } from '@/services/feedback';
import { derive, get } from '.';

export interface Celebration { id: string; record?: RecordEvent; achievement?: Achievement; rank?: Rank; total: number; xp: number; also: RecordEvent[]; meet?: { id: string; name: string; total: number } }
/** `blocked` names a session that was opened instead of starting a new one. */
interface Flow { queue: Celebration[]; restUntil: number | null; restTotal: number; blocked: string | null }
export const useFlow = create<Flow>(() => ({ queue: [], restUntil: null, restTotal: 0, blocked: null }));
/** Records come first; ranks and trophies they lead to follow. */
export const celebrate = (x: Celebration) => useFlow.setState((s) => ({ queue: x.record || x.meet ? [...s.queue.filter((q) => q.record || q.meet), x, ...s.queue.filter((q) => !q.record && !q.meet)] : [...s.queue, x] }));
export const nextCelebration = () => useFlow.setState((s) => ({ queue: s.queue.slice(1) }));

export function notice(kind: string, title: string, body: string, link?: string, id = makeId()) {
  const { db, put } = get();
  if (db.prefs.me.notify[kind] === false || db.notices[id]) return;
  put('notices', { id, modifiedAt: 0, date: Date.now(), kind, title, body, read: false, link } satisfies Notice);
  const old = Object.values(get().db.notices).sort((a, b) => b.date - a.date).slice(60);
  for (const o of old) get().remove('notices', o.id);
}

/** Adds XP once, and celebrates a new rank. */
export function giveXp(kind: XpKind, ref: string, reason?: string): number {
  const { db, put } = get();
  const before = totalXp(Object.values(db.xp));
  const e = award(db.xp, db.prefs.me, kind, ref, reason);
  if (!e) return 0;
  put('xp', e);
  const a = rankFor(before).rank;
  const b = rankFor(before + e.amount).rank;
  if (b.level > a.level) {
    celebrate({ id: makeId(), rank: b, total: 0, xp: e.amount, also: [] });
    notice('challenge', `Rank reached: ${b.name}`, b.text, '/achievements', `rank-${b.level}`);
  }
  return e.amount;
}

export const bodyweightNow = (db: Db): number | undefined => Object.values(db.bodyweight).sort((a, b) => b.date.localeCompare(a.date))[0]?.kg ?? db.profile.me.bodyweightKg;

/** Unlocks anything newly earned. */
export function checkAchievements(): Achievement[] {
  const { db, put } = get();
  const d = derive(db);
  const bw = bodyweightNow(db);
  const ctx = achievementCtx(db, d.records, db.prefs.me.weeklyTarget, bw && db.profile.me.sex ? dots(db.profile.me.sex, bw, d.records.total) : 0);
  const fresh = earned(ctx).filter((id) => !db.unlocked[id]);
  for (const id of fresh) {
    const a = ACHIEVEMENT_BY_ID[id];
    put('unlocked', { id, modifiedAt: 0, date: Date.now() });
    const xp = giveXp('achievement', id, a.title);
    notice('challenge', `Unlocked: ${a.title}`, a.unlocks ? `${a.text} New avatar item available.` : a.text, '/achievements', `ach-${id}`);
    // One trophy takes the screen; the rest wait in Achievements. Lifts from before joining unlock quietly.
    if (id === fresh[fresh.length - 1] && Date.now() - (d.over.lastWorkout?.endedAt ?? 0) < 60000) celebrate({ id: makeId(), achievement: a, total: d.records.total, xp, also: [] });
  }
  return fresh.map((id) => ACHIEVEMENT_BY_ID[id]);
}

/** Missions, weekly target, streak milestones. Safe to call often: everything is awarded once. */
export function checkProgress() {
  const { db } = get();
  finishedProgram(Object.values(db.programs).find((x) => x.active)?.id);
  const p = Object.values(get().db.programs).find((x) => x.active);
  const today = schedule(p, Object.values(db.workouts), ymd(Date.now()), 1);
  for (const m of dailyMissions(db, today.length > 0)) if (m.done && giveXp('mission', m.id, m.title)) notice('challenge', 'Mission complete', m.title, '/missions', `m-${m.id}`);
  const week = schedule(p, Object.values(db.workouts), weekOf(Date.now()), 7).length;
  for (const m of weeklyChallenges(get().db, week, db.prefs.me.weeklyTarget)) if (m.done && giveXp('challenge', m.id, m.title)) notice('challenge', 'Weekly challenge complete', m.title, '/missions', `c-${m.id}`);
  for (const k of [weekOf(Date.now()), lastWeek()]) if (weekTargetMet(get().db, db.prefs.me.weeklyTarget, k)) giveXp('week', k);
  const streak = overview(Object.values(get().db.workouts), db.prefs.me.weeklyTarget).streakWeeks;
  for (const n of [4, 8, 12, 26, 52]) if (streak >= n) giveXp('streak', `${n}:${addDays(weekOf(Date.now()), -7 * (streak - n)).slice(0, 4)}`, `${n} steady weeks`);
  checkAchievements();
}

// --- Workouts ------------------------------------------------------------------------

export const activeWorkout = (db: Db): Workout | undefined => Object.values(db.workouts).find((w) => w.status === 'active');
export const doneWorkouts = (db: Db): Workout[] => Object.values(db.workouts).filter((w) => w.status === 'done').sort((a, b) => b.startedAt - a.startedAt);

export function beginEmpty(name = 'Training session'): string {
  const a = activeWorkout(get().db);
  if (a) return a.id;
  const w: Workout = { id: makeId(), modifiedAt: 0, name, startedAt: Date.now(), date: ymd(Date.now()), status: 'active', exercises: [] };
  get().put('workouts', w);
  return w.id;
}
/** Opens the unfinished session instead, and says so. */
function blocked(a: Workout): string {
  useFlow.setState({ blocked: a.id });
  return a.id;
}
export function beginDay(p: Program, day: ProgramDay, week?: number): string {
  const { db } = get();
  const a = activeWorkout(db);
  if (a) return blocked(a);
  const d = derive(db);
  const last = (id: string) => previousSession(Object.values(db.workouts), id, Date.now())?.sets ?? null;
  const w = startDay(p, day, week ?? currentWeek(p) ?? 0, d.ex, d.cfg, last);
  get().put('workouts', w);
  return w.id;
}
export function repeatWorkout(src: Workout): string {
  const a = activeWorkout(get().db);
  if (a) return blocked(a);
  const w: Workout = {
    id: makeId(), modifiedAt: 0, name: src.name, startedAt: Date.now(), date: ymd(Date.now()), status: 'active',
    exercises: src.exercises.map((x) => ({ ...x, id: makeId(), sets: x.sets.map((s) => ({ id: makeId(), kind: s.kind, kg: s.kg, reps: s.reps, gear: s.gear, done: false, target: { kg: s.kg, reps: s.reps, rpe: s.rpe } })) })),
    plan: src.exercises.map((x) => { const g = x.sets.filter((s) => s.kind !== 'warmup'); return { exerciseId: x.exerciseId, sets: g.length, reps: g.reduce((n, s) => n + s.reps, 0), kg: g.reduce((n, s) => n + s.reps * s.kg, 0) }; }),
  };
  get().put('workouts', w);
  return w.id;
}

/** `bodyweight` allows 0 kg added, for movements without a barbell. */
export const validSet = (s: Pick<SetEntry, 'kg' | 'reps'>, bodyweight = false): string | null => {
  if (!(s.kg > 0) && !(bodyweight && s.kg === 0)) return 'Enter a weight first.';
  if (s.kg > 600) return 'That weight is over 600 kg. Check it and try again.';
  if (!Number.isInteger(s.reps) || s.reps < 1) return 'Enter at least 1 rep.';
  if (s.reps > 100) return 'That is over 100 reps. Check it and try again.';
  return null;
};

function editSet(wid: string, xid: string, sid: string, f: (s: SetEntry) => SetEntry) {
  const w = get().db.workouts[wid];
  if (!w) return;
  get().put('workouts', { ...w, exercises: w.exercises.map((x) => (x.id === xid ? { ...x, sets: x.sets.map((s) => (s.id === sid ? f(s) : s)) } : x)) });
}
export const updateSet = (wid: string, xid: string, sid: string, p: Partial<SetEntry>) => editSet(wid, xid, sid, (s) => ({ ...s, ...p }));

export function startRest(sec: number) {
  useFlow.setState({ restUntil: Date.now() + sec * 1000, restTotal: sec });
}
export const stopRest = () => useFlow.setState({ restUntil: null });

/** Marks a set done. Returns an error to show, or null. Celebrates only a real record. */
export function completeSet(wid: string, xid: string, sid: string): string | null {
  const { db } = get();
  const w = db.workouts[wid];
  const x = w?.exercises.find((e) => e.id === xid);
  const s = x?.sets.find((e) => e.id === sid);
  if (!w || !x || !s) return 'That set no longer exists.';
  const saved = w.status === 'done';
  if (s.done) {
    // A saved session keeps the set's time, so fixing a mistake does not make it recent.
    updateSet(wid, xid, sid, { done: false, doneAt: saved ? s.doneAt : undefined, missed: undefined });
    stopRest();
    return null;
  }
  const bad = validSet(s, derive(db).ex[x.exerciseId]?.bar === false);
  if (bad) return bad;
  const prevDone = w.exercises.flatMap((e) => e.sets).reduce((m, e) => Math.max(m, e.doneAt ?? 0), 0);
  updateSet(wid, xid, sid, saved ? { done: true, doneAt: s.doneAt ?? w.endedAt ?? w.startedAt } : { done: true, doneAt: Date.now(), rest: prevDone ? Math.min(3600, Math.round((Date.now() - prevDone) / 1000)) : s.rest });
  sound('set');
  haptic('medium');
  if (w.status === 'active') {
    const mates = x.superset ? w.exercises.filter((e) => e.superset === x.superset) : [x];
    const lastInSuperset = mates[mates.length - 1].id === x.id;
    if (db.prefs.me.autoRest && s.kind !== 'warmup' && lastInSuperset) startRest(x.restSec ?? plannedRest(db, w, x, s) ?? db.prefs.me.restSec);
  }
  celebrateSet(sid);
  return null;
}
/** The rest the program plans for this kind of set; the measured rest is stored on the set instead. */
function plannedRest(db: Db, w: Workout, x: WorkoutExercise, s: SetEntry): number | undefined {
  const day = w.programId ? db.programs[w.programId]?.days.find((d) => d.id === w.dayId) : undefined;
  const sets = day?.exercises.find((e) => e.exerciseId === x.exerciseId)?.sets;
  return sets?.find((q) => q.kind === s.kind)?.rest ?? sets?.find((q) => q.kind !== 'warmup')?.rest;
}
function celebrateSet(sid: string) {
  const { db } = get();
  const d = derive(db);
  const all = computeRecords(Object.values(db.workouts), Object.values(db.competitions), db.profile.me, d.ex, d.cfg);
  const events = recordsForSet(all, sid);
  const top = events.find((e) => e.kind === 'weight' && e.lift) ?? events.find((e) => e.kind === 'rep' && e.lift) ?? events.find((e) => e.kind !== 'total');
  if (!top) return;
  const name = d.ex[top.exerciseId ?? '']?.name ?? top.lift ?? 'Lift';
  const xp = giveXp('pr', sid, `${name}: ${top.kg} kg × ${top.reps}`);
  notice('pr', `New record: ${name}`, `${top.kg} kg × ${top.reps}, up from ${top.previous} kg`, '/records', `pr-${sid}`);
  // Accessory records are noted without taking over the screen.
  if (top.lift) celebrate({ id: makeId(), record: top, also: events.filter((e) => e !== top), total: all.total, xp });
}

export function finishWorkout(wid: string): { ok: boolean; error?: string } {
  const w = get().db.workouts[wid];
  if (!w) return { ok: false, error: 'That session no longer exists.' };
  const exercises = w.exercises.map((x) => ({ ...x, sets: x.sets.filter((s) => s.done) })).filter((x) => x.sets.length);
  if (!exercises.length) return { ok: false, error: 'Complete at least one set, or discard the session.' };
  get().put('workouts', { ...w, exercises, status: 'done', endedAt: Date.now(), date: ymd(w.startedAt) });
  stopRest();
  giveXp('workout', wid, w.programId ? 'Planned workout completed' : 'Workout completed');
  finishedProgram(w.programId);
  checkProgress();
  return { ok: true };
}
function finishedProgram(id?: string) {
  const p = id ? get().db.programs[id] : undefined;
  if (p?.active && p.startDate && currentWeek(p) === null && ymd(Date.now()) > p.startDate) {
    get().put('programs', { ...p, active: false, endedDate: ymd(Date.now()) });
    if (Object.values(get().db.workouts).filter((w) => w.status === 'done' && inRun(p, w)).length >= p.days.length * 2) giveXp('cycle', p.id, `${p.name} completed`);
  }
}
export function logDone() {
  checkProgress();
}
export { ACHIEVEMENTS };
