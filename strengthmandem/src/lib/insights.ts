/**
 * "Today's performance insight": observations that only appear when the saved
 * data are sufficient. Each insight lists its basis so the athlete can check it.
 */
import { FAMILY_LABEL, getExercise } from '@/data/exercises';

import { e1rmHistory, loadReview, sortByDate, trend, workingSets } from './analytics';
import { mean } from './stats';
import type { OneRmFormula } from './strength';
import type { LiftFamily, TrainingSession, VideoAnalysis } from './types';
import { repMetrics, setSummary } from './video';

export interface Insight {
  id: string;
  kind: 'velocity' | 'performance' | 'trend' | 'consistency' | 'load';
  text: string;
  basis: string;
  tone: 'positive' | 'neutral' | 'attention';
}

const FAMILIES: LiftFamily[] = ['squat', 'bench', 'deadlift'];

export function generateInsights(sessions: TrainingSession[], analyses: VideoAnalysis[], formula: OneRmFormula, now = new Date()): Insight[] {
  const out: Insight[] = [];
  const sorted = sortByDate(sessions);

  for (const family of FAMILIES) {
    const filter = { family };
    const withLift = sorted.filter((s) => workingSets(s, filter).length);
    const name = FAMILY_LABEL[family].toLowerCase();

    // 1. Velocity at similar loads: latest session vs the previous four.
    if (withLift.length >= 3) {
      const latest = withLift[withLift.length - 1];
      const previous = withLift.slice(-5, -1);
      const today = workingSets(latest, filter).filter((s) => s.repVelocities?.length);
      const diffs: number[] = [];
      for (const set of today) {
        const base = previous.flatMap((p) => workingSets(p, filter)).filter((s) => s.repVelocities?.length && Math.abs(s.weight - set.weight) <= set.weight * 0.05);
        if (base.length < 2) continue;
        const baseline = mean(base.map((s) => mean(s.repVelocities!)));
        diffs.push(((mean(set.repVelocities!) - baseline) / baseline) * 100);
      }
      if (diffs.length) {
        const d = mean(diffs);
        if (Math.abs(d) >= 5)
          out.push({
            id: `vel-${family}`,
            kind: 'velocity',
            text: `Your average ${name} concentric velocity was ${Math.abs(d).toFixed(0)}% ${d > 0 ? 'higher' : 'lower'} than your previous ${previous.length} sessions at similar loads.`,
            basis: `${diffs.length} set(s) compared within ±5% load. Velocity estimates vary by a few percent between sessions, so small changes are normal.`,
            tone: d > 0 ? 'positive' : 'attention',
          });
      }
    }

    // 2. More reps at the same load.
    if (withLift.length >= 2) {
      const latest = withLift[withLift.length - 1];
      for (const set of workingSets(latest, filter).sort((a, b) => b.weight - a.weight).slice(0, 1)) {
        const before = withLift.slice(0, -1).flatMap((s) => workingSets(s, filter)).filter((s) => s.weight === set.weight);
        if (!before.length) continue;
        const bestReps = Math.max(...before.map((s) => s.reps));
        if (set.reps > bestReps)
          out.push({
            id: `reps-${family}`,
            kind: 'performance',
            text: `Your ${name} improved at the same recorded load: ${set.reps} reps at ${set.weight} kg, against a previous best of ${bestReps}.`,
            basis: `${before.length} earlier set(s) at ${set.weight} kg.`,
            tone: 'positive',
          });
      }
    }

    // 3. e1RM trend.
    const hist = e1rmHistory(sessions, filter, formula).filter((p) => (now.getTime() - new Date(p.date).getTime()) / 86_400_000 <= 84);
    const t = trend(hist.map((p) => ({ date: p.date, value: p.e1rm })));
    if (t && t.r2 >= 0.5 && Math.abs(t.percentPerWeek) >= 0.3)
      out.push({
        id: `trend-${family}`,
        kind: 'trend',
        text: `Your estimated ${name} 1RM is ${t.perWeek > 0 ? 'rising' : 'falling'} by about ${Math.abs(t.perWeek).toFixed(1)} kg per week.`,
        basis: `Linear fit of ${t.n} sessions over ${Math.round(t.spanDays)} days (R² ${t.r2.toFixed(2)}).`,
        tone: t.perWeek > 0 ? 'positive' : 'attention',
      });

    // 4. Rep timing consistency from video analyses.
    const vids = analyses
      .filter((a) => getExercise(a.exerciseId)?.family === family)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((a) => setSummary(repMetrics(a)).durationCv)
      .filter((x): x is number => x != null);
    if (vids.length >= 3) {
      const last = vids[vids.length - 1];
      const prev = mean(vids.slice(-3, -1));
      if (last < prev * 0.75)
        out.push({
          id: `cons-${family}`,
          kind: 'consistency',
          text: `Your ${name} rep timing has become more consistent: concentric duration varied ${last.toFixed(0)}% within the latest set against ${prev.toFixed(0)}% before.`,
          basis: 'Coefficient of variation of concentric time from your rep marks in the last three analysed videos.',
          tone: 'positive',
        });
    }
  }

  const load = loadReview(sessions, now);
  if (load && (load.level === 'elevated' || load.level === 'high'))
    out.push({
      id: 'load',
      kind: 'load',
      text: `Training load this week is well above your recent average (ratio ${load.ratio.toFixed(2)}). It may be worth reviewing the plan for the coming days.`,
      basis: `Acute:chronic comparison of ${load.measure}. This describes load, not fatigue itself.`,
      tone: 'attention',
    });

  return out;
}
