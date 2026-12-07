/** Training experiments: compare two conditions across tagged sessions. */
import { workingSets } from './analytics';
import { compareGroups, describeEffect, mean, type GroupComparison } from './stats';
import { estimate1RM, MAX_RELIABLE_REPS, type OneRmFormula } from './strength';
import type { Experiment, TrainingSession } from './types';

export const METRIC_LABEL: Record<Experiment['metric'], { label: string; unit: string; higherIsBetter: boolean }> = {
  e1rm: { label: 'Estimated 1RM', unit: 'kg', higherIsBetter: true },
  'mean-velocity': { label: 'Best mean velocity', unit: 'm/s', higherIsBetter: true },
  rpe: { label: 'Average RPE', unit: '', higherIsBetter: false },
  tonnage: { label: 'Tonnage', unit: 'kg', higherIsBetter: true },
};

/** One value of the experiment's metric for one session, or null if it cannot be computed. */
export function sessionMetric(session: TrainingSession, exp: Experiment, formula: OneRmFormula): number | null {
  const sets = workingSets(session, { exerciseId: exp.exerciseId });
  if (!sets.length) return null;
  switch (exp.metric) {
    case 'e1rm': {
      const est = sets.filter((s) => s.reps <= MAX_RELIABLE_REPS).map((s) => estimate1RM(s.weight, s.reps, formula));
      return est.length ? Math.max(...est) : null;
    }
    case 'mean-velocity': {
      const v = sets.flatMap((s) => (s.repVelocities?.length ? [Math.max(...s.repVelocities)] : []));
      return v.length ? mean(v) : null;
    }
    case 'rpe': {
      const r = sets.map((s) => s.rpe).filter((x): x is number => x != null);
      return r.length ? mean(r) : null;
    }
    case 'tonnage':
      return sets.reduce((t, s) => t + s.weight * s.reps, 0);
  }
}

export interface ExperimentReport {
  a: number[];
  b: number[];
  comparison: GroupComparison;
  effect: string;
  summary: string;
  limitations: string[];
  sufficient: boolean;
}

export function experimentReport(exp: Experiment, sessions: TrainingSession[], formula: OneRmFormula): ExperimentReport {
  const tagged = sessions.filter((s) => s.experimentId === exp.id);
  const values = (c: 'A' | 'B') =>
    tagged.filter((s) => s.experimentCondition === c).map((s) => sessionMetric(s, exp, formula)).filter((x): x is number => x != null);
  const a = values('A');
  const b = values('B');
  const comparison = compareGroups(a, b);
  const meta = METRIC_LABEL[exp.metric];
  const limitations: string[] = [];
  if (a.length < 4 || b.length < 4) limitations.push(`Few observations (${a.length} vs ${b.length}); at least 4 per condition is a sensible minimum, more is better.`);
  if (Math.abs(a.length - b.length) >= 3) limitations.push('Uneven number of sessions per condition.');
  const dates = tagged.map((s) => new Date(s.date).getTime()).sort();
  if (dates.length >= 2 && (dates[dates.length - 1] - dates[0]) / 86_400_000 < 21) limitations.push('Short duration: under 3 weeks, so adaptation differences cannot show yet.');
  limitations.push('Sessions were not randomised or blinded: fatigue, sleep, day-to-day readiness and learning effects can explain differences.');
  limitations.push('This is an observational comparison within one athlete. It does not prove that one condition causes a better result.');
  if (exp.metric === 'mean-velocity') limitations.push('Velocity depends on load; compare sessions at similar loads.');
  const sufficient = a.length >= 2 && b.length >= 2;
  let summary = 'Not enough data yet: log at least two sessions for each condition.';
  if (sufficient) {
    const better = meta.higherIsBetter ? comparison.difference > 0 : comparison.difference < 0;
    const ciCrossesZero = comparison.ci ? comparison.ci[0] <= 0 && comparison.ci[1] >= 0 : true;
    summary = `${exp.conditionB} averaged ${fmt(comparison.b.mean)} vs ${fmt(comparison.a.mean)} ${meta.unit} for ${exp.conditionA} (difference ${comparison.difference >= 0 ? '+' : ''}${fmt(comparison.difference)}). ` +
      (ciCrossesZero
        ? 'The 95% interval includes zero, so the data do not show a clear difference.'
        : `The interval excludes zero; ${better ? exp.conditionB : exp.conditionA} looks better on this metric in these sessions.`);
  }
  return { a, b, comparison, effect: describeEffect(comparison.hedgesG), summary, limitations, sufficient };
}

const fmt = (x: number) => (Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));
