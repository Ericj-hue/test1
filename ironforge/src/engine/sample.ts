/** A made-up athlete for the demo. Kept in its own storage area and labelled everywhere; never mixed with real data. */
import { emptyAttempts } from './competition';
import { currentWeek, fromTemplate, startDay, TEMPLATES, weekInfo } from './programs';
import { exerciseMap } from './exercises';
import { defaultPrefs, defaultProfile } from './defaults';
import type { Db, Lift } from './types';
import { COLLECTIONS } from './types';
import { addDays, DAY, makeId, r1, roundTo, weekOf, ymd } from './util';

export function emptyDb(): Db {
  return Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as unknown as Db;
}

export function sampleDb(now = Date.now()): Db {
  const db = emptyDb();
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const jit = (n: number) => (rnd() - 0.5) * 2 * n;
  const m = { modifiedAt: now, sample: true };
  db.prefs.me = { ...defaultPrefs(), ...m, id: 'me', weeklyTarget: 4 };
  db.profile.me = { ...defaultProfile(), ...m, id: 'me', name: 'Alex Morgan (sample)', birthYear: new Date(now).getFullYear() - 27, heightCm: 178, bodyweightKg: 88.4, sex: 'male', country: 'GB', experience: 'intermediate', trainingYears: 4, frequency: 4, federation: 'ipf', weightClass: '93', competes: 'yes', equipment: 'raw', goals: ['total', 'compete'], days: [0, 1, 3, 5], coaching: 'technical', history: {}, onboarded: true };

  const weeks = 26;
  const start = addDays(weekOf(now), -7 * weeks);
  const p = { ...fromTemplate(TEMPLATES[1], { squat: 165, bench: 107.5, deadlift: 190 }, 2.5), ...m, active: true, startDate: addDays(weekOf(now), -7 * 8) };
  const old = { ...fromTemplate(TEMPLATES[1], { squat: 152.5, bench: 100, deadlift: 177.5 }, 2.5), ...m, name: 'Iron Four, first run', active: false, startDate: start, endedDate: addDays(start, 7 * 16) };
  p.days.forEach((d, i) => (d.id = `sd${i}`));
  old.days.forEach((d, i) => (d.id = `so${i}`));
  db.programs[p.id] = p;
  db.programs[old.id] = old;
  db.cycles.c1 = { ...m, id: 'c1', name: 'Autumn strength block', kind: 'strength', start, end: addDays(start, 7 * 16), programId: old.id };
  db.cycles.c2 = { ...m, id: 'c2', name: 'Winter build', kind: 'volume', start: p.startDate, end: addDays(p.startDate, 7 * 16), programId: p.id };

  const ex = exerciseMap({});
  const maxAt = (l: Lift, w: number) => ({ squat: 168 + w * 0.82, bench: 112 + Math.min(w, 17) * 0.55, deadlift: 196 + w * 0.95 })[l];
  const cfg = { formula: 'epley' as const, customFormula: '', useRir: false };
  for (let w = 0; w <= weeks; w++) {
    const prog = w < 16 ? old : p;
    prog.days.forEach((day, k) => {
      const date = addDays(start, w * 7 + (day.weekday ?? k));
      if (date >= ymd(now)) return;
      if (rnd() < 0.07 && w < weeks - 1) return;
      const week = currentWeek(prog, date) ?? Math.max(0, Math.min(15, w % 16));
      const t = new Date(`${date}T18:10:00`).getTime();
      const wk = startDay(prog, day, week, ex, cfg, () => null, t);
      const info = weekInfo(prog, week);
      let clock = t;
      for (const x of wk.exercises) {
        const e = ex[x.exerciseId];
        const l = e.category === 'accessory' ? null : (e.category as Lift);
        for (const s of x.sets) {
          clock += (s.rest ?? 120) * 1000 + 40000;
          if (l && !s.kg) s.kg = roundTo(maxAt(l, w) * 0.5, 2.5);
          if (!l) s.kg = roundTo({ 'row-bar': 70, 'row-chest': 55, pullup: 10, 'leg-press': 180, 'leg-curl': 45, 'back-ext': 20, lateral: 10, 'tri-push': 32.5, 'ab-wheel': 1 }[x.exerciseId] ?? 40, 2.5) + Math.floor(w / 6) * 2.5;
          else if (s.target?.pct) {
            const m2 = maxAt(l, w);
            const r = s.reps + 1.5;
            s.kg = roundTo(Math.min(s.kg, (m2 / (1 + r / 30)) * (1 + jit(0.012))), 2.5);
          }
          const max = l && e.main ? maxAt(l, w) : s.kg * 1.4;
          const rir = (max / s.kg - 1) * 30 - s.reps;
          s.rpe = Math.round(Math.min(9.5, Math.max(6, 10 - Math.min(4, rir) + jit(0.4))) * 2) / 2;
          s.done = true;
          s.doneAt = clock;
          if (l === 'squat' || l === 'deadlift') s.gear = ['belt', 'sleeves'];
        }
        if (x.exerciseId === 'bench-comp') x.technique = { style: 'paused', commands: true, grip: 'medium' };
        // A heavy single every few weeks.
        if (l && e.main && info.block?.kind !== 'deload' && w % 5 === 4) x.sets.splice(1, 0, { id: makeId(), kind: 'top', kg: roundTo(maxAt(l, w) * 0.975, 2.5), reps: 1, rpe: 9, done: true, doneAt: clock - 300000, rest: 300, gear: l === 'bench' ? ['wristWraps'] : ['belt', 'sleeves'] });
      }
      const W = { ...wk, ...m, modifiedAt: now, status: 'done' as const, endedAt: clock };
      db.workouts[W.id] = W;
    });
  }
  for (let i = weeks * 7; i >= 0; i--) {
    const date = addDays(ymd(now), -i);
    if (rnd() < 0.6) db.bodyweight[`bw${i}`] = { ...m, id: `bw${i}`, date, kg: r1(86.2 + (1 - i / (weeks * 7)) * 2.2 + jit(0.5)) };
    if (i < 90 && rnd() < 0.7) {
      const s = r1(7.1 + jit(1.1));
      db.recovery[`rc${i}`] = { ...m, id: `rc${i}`, date, sleepH: s, sleepQ: Math.round(3.4 + jit(1.2)), fatigue: Math.round(2.6 + jit(1.3)), stress: Math.round(2.4 + jit(1.2)), energy: Math.round(3.4 + jit(1.2)), motivation: Math.round(3.8 + jit(1)), soreness: { quads: Math.round(rnd() * 3), lowerBack: Math.round(rnd() * 2), chest: Math.round(rnd() * 2) } };
    }
    if (i < 60 && rnd() < 0.6) db.nutrition[`nu${i}`] = { ...m, id: `nu${i}`, date, kcal: Math.round(2900 + jit(250)), protein: Math.round(178 + jit(20)), carbs: Math.round(340 + jit(40)), fat: Math.round(85 + jit(12)), waterL: r1(3 + jit(0.6)) };
  }
  db.competitions.m1 = {
    ...m, id: 'm1', name: 'Northern Open', date: addDays(start, 7 * 15 + 5), federation: 'ipf', weightClass: '93', equipment: 'raw', sex: 'male', location: 'Leeds', weighInKg: 87.6, targetTotal: 490, place: 3, status: 'done', notes: 'Good day. Third deadlift slowed at the knee.',
    attempts: { squat: [{ kg: 165, result: 'good' }, { kg: 172.5, result: 'good' }, { kg: 177.5, result: 'good' }], bench: [{ kg: 107.5, result: 'good' }, { kg: 112.5, result: 'good' }, { kg: 117.5, result: 'miss' }], deadlift: [{ kg: 190, result: 'good' }, { kg: 202.5, result: 'good' }, { kg: 210, result: 'good' }] },
  };
  db.competitions.m2 = { ...m, id: 'm2', name: 'Winter Classic', date: addDays(ymd(now), 47), federation: 'ipf', weightClass: '93', equipment: 'raw', sex: 'male', location: 'Manchester', targetTotal: 525, status: 'planned', attempts: emptyAttempts(), prep: [{ text: 'Enter the meet and note the deadline', done: true }, { text: 'Practise commands on every lift', done: false }] };
  db.goals.g1 = { ...m, id: 'g1', kind: 'total', title: 'Total 525 kg', target: 525, due: addDays(ymd(now), 47) };
  db.goals.g2 = { ...m, id: 'g2', kind: 'lift', lift: 'deadlift', title: 'Deadlift 225 kg', target: 225 };
  let n = 0;
  for (const w of Object.values(db.workouts)) db.xp[`workout:${w.id}`] = { ...m, id: `workout:${w.id}`, date: w.endedAt ?? now, amount: 100, kind: 'workout', reason: 'Planned workout completed' };
  for (let i = 0; i < 18; i++) db.xp[`week:${i}`] = { ...m, id: `week:${i}`, date: now - i * 7 * DAY, amount: 200, kind: 'week', reason: 'Weekly training target' };
  for (const r of Object.values(db.recovery)) if (n++ < 40) db.xp[`recovery:${r.date}`] = { ...m, id: `recovery:${r.date}`, date: new Date(`${r.date}T09:00`).getTime(), amount: 20, kind: 'recovery', reason: 'Recovery check-in' };
  return db;
}
