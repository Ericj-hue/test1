import { clock, fmt, fmtBig, isHard, maxBy, type Exercise, type SetEntry, type Unit, type Workout } from '@/engine';

export const sessionSets = (w: Workout) => w.exercises.flatMap((x) => x.sets.filter(isHard));
export const sessionVolume = (w: Workout) => sessionSets(w).reduce((a, s) => a + s.kg * s.reps, 0);
export const sessionTime = (w: Workout) => (w.endedAt && w.endedAt - w.startedAt < 6 * 3600000 ? clock((w.endedAt - w.startedAt) / 1000) : '–');
export function sessionLine(w: Workout, ex: Record<string, Exercise>, u: Unit): string {
  const top = w.exercises.slice(0, 2).map((x) => {
    const s = maxBy(x.sets.filter(isHard), (q) => q.kg);
    return s ? `${ex[x.exerciseId]?.name ?? 'Exercise'} ${fmt(s.kg, u, false)} × ${s.reps}` : null;
  }).filter(Boolean);
  return `${top.join(', ')}${w.exercises.length > 2 ? ` and ${w.exercises.length - 2} more` : ''}`;
}
export const setText = (s: SetEntry, u: Unit) => `${fmt(s.kg, u, false)} × ${s.reps}${s.rpe ? ` @${s.rpe}` : s.rir !== undefined ? ` (${s.rir} left)` : ''}${s.missed ? ' missed' : ''}`;
export const volumeText = (w: Workout, u: Unit) => `${fmtBig(sessionVolume(w), u)} ${u}`;
