/** XP, ranks, missions and achievements. Rewards consistency, planning and recovery; never extra or risky lifting. */
import type { Competition, Db, Lift, Prefs, XpEntry, XpKind } from './types';
import { LIFTS } from './types';
import { meetResult, type Records } from './records';
import { overview } from './analytics';
import { addDays, groupBy, weekOf, ymd } from './util';

export const DEFAULT_XP: Record<XpKind, number> = { workout: 100, bodyweight: 20, recovery: 20, pr: 250, week: 200, cycle: 500, streak: 150, mission: 30, challenge: 120, achievement: 100, review: 15 };
export const XP_LABEL: Record<XpKind, string> = { workout: 'Planned workout completed', bodyweight: 'Bodyweight logged', recovery: 'Recovery check-in', pr: 'New personal record', week: 'Weekly training target', cycle: 'Training cycle completed', streak: 'Consistency milestone', mission: 'Daily mission', challenge: 'Weekly challenge', achievement: 'Achievement unlocked', review: 'Weekly review' };
/** The most XP of each kind that can be earned in a day, so overtraining never pays. */
export const DAILY_CAP: Partial<Record<XpKind, number>> = { workout: 1, bodyweight: 1, recovery: 1, pr: 3, review: 1 };

export interface Rank { level: number; name: string; xp: number; color: string; text: string; badge: string }
export const RANKS: Rank[] = [
  { level: 1, name: 'Beginner', xp: 0, color: '#8B929C', text: 'Every legacy starts with an empty bar.', badge: 'rank-1' },
  { level: 2, name: 'Iron Rookie', xp: 500, color: '#B0754A', text: 'The first plates are on.', badge: 'rank-2' },
  { level: 3, name: 'Iron Warrior', xp: 1500, color: '#D08B57', text: 'Training is now a habit.', badge: 'rank-3' },
  { level: 4, name: 'Steel Elite', xp: 4000, color: '#C0C5CC', text: 'Hardened by months of consistent work.', badge: 'rank-4' },
  { level: 5, name: 'Strength Hunter', xp: 8000, color: '#E4E8EE', text: 'You plan, measure and adapt.', badge: 'rank-5' },
  { level: 6, name: 'Power Beast', xp: 15000, color: '#FF7A1A', text: 'A serious body of work.', badge: 'rank-6' },
  { level: 7, name: 'Titan', xp: 26000, color: '#F5B13D', text: 'Years of disciplined training.', badge: 'rank-7' },
  { level: 8, name: 'Legend', xp: 42000, color: '#FFD76A', text: 'Your strength. Your legacy.', badge: 'rank-8' },
];
export function rankFor(xp: number): { rank: Rank; next?: Rank; progress: number } {
  const i = RANKS.reduce((a, r, k) => (xp >= r.xp ? k : a), 0);
  const rank = RANKS[i];
  const next = RANKS[i + 1];
  return { rank, next, progress: next ? (xp - rank.xp) / (next.xp - rank.xp) : 1 };
}
export const totalXp = (xp: XpEntry[]) => xp.reduce((a, x) => a + x.amount, 0);

/** The entry to add, or null if it was already given or today's limit is reached. `ref` makes it once-only. */
export function award(existing: Record<string, XpEntry>, prefs: Pick<Prefs, 'xp'>, kind: XpKind, ref: string, reason?: string, now = Date.now()): XpEntry | null {
  const id = `${kind}:${ref}`;
  const amount = prefs.xp[kind] ?? DEFAULT_XP[kind];
  if (existing[id] || amount <= 0) return null;
  const cap = DAILY_CAP[kind];
  if (cap && Object.values(existing).filter((x) => x.kind === kind && ymd(x.date) === ymd(now)).length >= cap) return null;
  return { id, modifiedAt: now, date: now, amount, kind, reason: reason ?? XP_LABEL[kind] };
}

// --- Missions -----------------------------------------------------------------------

export interface Mission { id: string; title: string; done: boolean; progress: number; target: number; link: string; optional?: boolean }
export function dailyMissions(db: Db, scheduledToday: boolean, now = Date.now()): Mission[] {
  const d = ymd(now);
  const today = Object.values(db.workouts).filter((w) => ymd(w.startedAt) === d && w.status === 'done');
  const rec = Object.values(db.recovery).find((r) => r.date === d);
  const bool = (id: string, title: string, done: boolean, link: string, optional = false): Mission => ({ id: `${id}:${d}`, title, done, progress: done ? 1 : 0, target: 1, link, optional });
  return [
    scheduledToday ? bool('train', 'Finish your planned session', today.length > 0, '/train') : bool('rest', 'Log how you recovered on your rest day', !!rec, '/recovery'),
    bool('recovery', 'Complete a recovery check-in', !!rec, '/recovery'),
    bool('bw', 'Record your bodyweight', Object.values(db.bodyweight).some((b) => b.date === d), '/bodyweight'),
    bool('review', 'Review your weekly progress', !!db.xp[`review:${d}`], '/reports'),
  ].filter((m, i, a) => a.findIndex((x) => x.title === m.title) === i);
}
export function weeklyChallenges(db: Db, scheduled: number, target: number, now = Date.now()): Mission[] {
  const k = weekOf(now);
  const mine = Object.values(db.workouts).filter((w) => w.status === 'done' && weekOf(w.startedAt) === k);
  const cats = new Set(mine.flatMap((w) => w.exercises.filter((x) => x.sets.some((s) => s.done)).map((x) => x.exerciseId.split('-')[0])));
  const lifts = ['squat', 'bench', 'dead'].filter((c) => cats.has(c)).length;
  const rec = Object.values(db.recovery).filter((r) => weekOf(r.date) === k).length;
  const bw = Object.values(db.bodyweight).filter((b) => weekOf(b.date) === k).length;
  const m = (id: string, title: string, progress: number, t: number, link: string): Mission => ({ id: `${id}:${k}`, title, progress: Math.min(progress, t), target: t, done: progress >= t, link });
  return [
    m('sessions', 'Complete your scheduled workouts', mine.length, Math.max(1, scheduled || target), '/train'),
    m('lifts', 'Train squat, bench and deadlift', lifts, 3, '/train'),
    m('checkins', 'Keep up recovery check-ins', rec, 4, '/recovery'),
    m('weigh', 'Weigh in on three days', bw, 3, '/bodyweight'),
  ];
}

// --- Achievements --------------------------------------------------------------------

export interface Achievement { id: string; title: string; text: string; badge: string; group: 'Records' | 'Squat' | 'Bench' | 'Deadlift' | 'Total' | 'Training' | 'Competition'; value: (c: Ctx) => number; target: number; unlocks?: string }
export interface Ctx { db: Db; records: Records; streak: number; done: number; meets: Competition[]; podiums: number; golds: number; weeks: number }

const lift = (id: string, l: Lift, kg: number, group: Achievement['group'], badge: string, unlocks?: string): Achievement => ({ id, title: `${kg} kg ${l}`, text: `Lift ${kg} kg in the ${l}.`, badge, group, value: (c) => c.records.best[l]?.kg ?? 0, target: kg, unlocks });
const total = (kg: number, badge: string, unlocks?: string): Achievement => ({ id: `total-${kg}`, title: `${kg} kg total`, text: `Squat, bench and deadlift bests adding up to ${kg} kg.`, badge, group: 'Total', value: (c) => c.records.total, target: kg, unlocks });
const train = (id: string, title: string, text: string, badge: string, value: Achievement['value'], target: number, unlocks?: string): Achievement => ({ id, title, text, badge, group: 'Training', value, target, unlocks });

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-pr', title: 'First record', text: 'Beat one of your own lifts.', badge: 'first-pr', group: 'Records', value: (c) => c.records.events.length, target: 1, unlocks: 'wraps:orange' },
  { id: 'ten-pr', title: 'Ten records', text: 'Set ten personal records.', badge: 'first-pr', group: 'Records', value: (c) => c.records.events.length, target: 10, unlocks: 'outfit:tank' },
  lift('squat-60', 'squat', 60, 'Squat', 'squat-100'), lift('squat-100', 'squat', 100, 'Squat', 'squat-100', 'knees:red'), lift('squat-150', 'squat', 150, 'Squat', 'squat-150', 'knees:wraps'), lift('squat-200', 'squat', 200, 'Squat', 'squat-200', 'scene:squat'),
  lift('bench-60', 'bench', 60, 'Bench', 'bench-60'), lift('bench-100', 'bench', 100, 'Bench', 'bench-100', 'wraps:blue'), lift('bench-140', 'bench', 140, 'Bench', 'bench-140', 'scene:bench'),
  lift('deadlift-100', 'deadlift', 100, 'Deadlift', 'deadlift-150'), lift('deadlift-150', 'deadlift', 150, 'Deadlift', 'deadlift-150', 'shoes:slipper'), lift('deadlift-200', 'deadlift', 200, 'Deadlift', 'deadlift-200', 'scene:deadlift'), lift('deadlift-250', 'deadlift', 250, 'Deadlift', 'deadlift-250', 'belt:gold'),
  total(200, 'total-300'), total(300, 'total-300', 'belt:brown'), total(400, 'total-400', 'pose:flex'), total(500, 'total-500', 'outfit:singlet'), total(600, 'total-600', 'accessory:chain'),
  { id: 'elite', title: 'Elite strength', text: 'Reach 400 DOTS.', badge: 'elite', group: 'Total', value: (c) => (c as Ctx & { dots?: number }).dots ?? 0, target: 400, unlocks: 'scene:hall' },
  train('sessions-1', 'First session', 'Log a complete workout.', 'sessions-10', (c) => c.done, 1),
  train('sessions-10', 'Ten sessions', 'Log ten workouts.', 'sessions-10', (c) => c.done, 10, 'accessory:cap'),
  train('sessions-50', 'Fifty sessions', 'Log fifty workouts.', 'sessions-50', (c) => c.done, 50, 'accessory:headphones'),
  train('sessions-100', 'Hundred sessions', 'Log one hundred workouts.', 'sessions-100', (c) => c.done, 100, 'outfit:tee'),
  train('streak-4', 'Four steady weeks', 'Meet your own weekly target for four weeks. Rest days and an easy week are part of it.', 'streak', (c) => c.streak, 4, 'pose:victory'),
  train('streak-12', 'Twelve steady weeks', 'Meet your weekly target for twelve weeks.', 'streak', (c) => c.streak, 12),
  train('year', 'A year of training', 'Train in 52 different weeks.', 'year', (c) => c.weeks, 52, 'scene:arena'),
  train('recovery-30', 'Recovery minded', 'Complete thirty recovery check-ins.', 'streak', (c) => Object.keys(c.db.recovery).length, 30, 'scene:recovery'),
  { id: 'meet', title: 'On the platform', text: 'Finish a competition.', badge: 'meet', group: 'Competition', value: (c) => c.meets.length, target: 1, unlocks: 'outfit:singlet' },
  { id: 'podium', title: 'Podium', text: 'Finish a competition in the top three.', badge: 'podium', group: 'Competition', value: (c) => c.podiums, target: 1 },
  { id: 'champion', title: 'Champion', text: 'Win a competition.', badge: 'champion', group: 'Competition', value: (c) => c.golds, target: 1, unlocks: 'accessory:medal' },
  { id: 'nine', title: 'Nine for nine', text: 'Make all nine attempts in one competition.', badge: 'champion', group: 'Competition', value: (c) => Math.max(0, ...c.meets.map((m) => meetResult(m).good)), target: 9 },
];
export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/** Demo data never unlocks anything for real: pass `real` to leave it out. */
export function achievementCtx(db: Db, records: Records, weeklyTarget: number, dots: number, now = Date.now()): Ctx & { dots: number } {
  const done = Object.values(db.workouts).filter((w) => w.status === 'done');
  const meets = Object.values(db.competitions).filter((c) => c.status === 'done' && meetResult(c).total);
  return {
    db, records, dots, done: done.length, meets,
    streak: overview(done, weeklyTarget, now).streakWeeks,
    podiums: meets.filter((m) => m.place && m.place <= 3).length,
    golds: meets.filter((m) => m.place === 1).length,
    weeks: Object.keys(groupBy(done, (w) => weekOf(w.startedAt))).length,
  };
}
export const earned = (ctx: Ctx) => ACHIEVEMENTS.filter((a) => a.value(ctx) >= a.target).map((a) => a.id);

/** Weeks, counting back, whose target was met: used for the weekly and streak XP. */
export function weekTargetMet(db: Db, weeklyTarget: number, week: string): boolean {
  return Object.values(db.workouts).filter((w) => w.status === 'done' && weekOf(w.startedAt) === week).length >= weeklyTarget;
}
export const lastWeek = (now = Date.now()) => addDays(weekOf(now), -7);
export const LIFT_LIST = LIFTS;
