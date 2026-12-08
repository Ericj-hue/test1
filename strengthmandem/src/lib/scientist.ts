/**
 * AI Strength Scientist: analytical answers built only from the athlete's saved
 * data. This engine runs on the device and is deterministic. It recognises the
 * question types below; anything else gets a clear "not supported yet".
 * A language-model integration would sit behind a server-side function so no
 * API key is ever in the app; it is not configured.
 */
import { FAMILY_LABEL, getExercise, regionVariations, exerciseName } from '@/data/exercises';

import { e1rmHistory, loadReview, sortByDate, trend, velocityPoints, weeklyVolume, workingSets } from './analytics';
import { formatDate } from './dates';
import { cv, mean } from './stats';
import { round } from './strength';
import type { LiftFamily, Settings, TrainingSession, VideoAnalysis } from './types';
import { loadVelocityProfile } from './vbt';
import { repMetrics, setSummary } from './video';

export interface ScientistContext {
  sessions: TrainingSession[];
  analyses: VideoAnalysis[];
  settings: Pick<Settings, 'formula' | 'mvt'>;
  now?: Date;
}

export interface ScientistAnswer {
  question: string;
  sufficient: boolean;
  observation: string;
  measurements: string[];
  explanation: string;
  confidence: string;
  experiment: string;
  monitor: string;
}

export const EXAMPLE_QUESTIONS = [
  'Why did my deadlift velocity decrease?',
  'Compare my latest squat with my previous best.',
  'What is happening at the sticking point in my bench?',
  'How has my squat depth changed?',
  'Which exercise variation should I experiment with?',
  'Is my current training volume increasing?',
  'Compare my strength progression over 12 weeks.',
  'Explain the relationship between my load and velocity.',
  'Which movements show the most consistent performance?',
];

function detectFamily(q: string): LiftFamily | null {
  if (/squat/.test(q)) return 'squat';
  if (/bench|press/.test(q)) return 'bench';
  if (/dead|pull/.test(q)) return 'deadlift';
  return null;
}

function insufficient(question: string, what: string, needed: string): ScientistAnswer {
  return {
    question,
    sufficient: false,
    observation: `I can't answer this from your data yet: ${what}`,
    measurements: [],
    explanation: 'Answers are built only from measurements you have saved, so nothing is estimated or invented here.',
    confidence: 'None: insufficient data.',
    experiment: needed,
    monitor: 'Ask again once the data above is saved.',
  };
}

export function ask(question: string, ctx: ScientistContext): ScientistAnswer {
  const q = question.toLowerCase();
  const family = detectFamily(q);
  const now = ctx.now ?? new Date();

  if (/sticking|stuck|slow point|weak point|variation|which exercise/.test(q)) return stickingPoint(question, family, ctx);
  if (/load.*velocity|velocity.*load|profile|relationship/.test(q)) return loadVelocity(question, family ?? 'squat', ctx);
  if (/velocity|speed|slower|faster/.test(q)) return velocityChange(question, family ?? 'deadlift', ctx);
  if (/depth|range of motion|rom/.test(q)) return depth(question, family ?? 'squat', ctx);
  if (/volume|tonnage|workload/.test(q)) return volumeTrend(question, ctx);
  if (/consistent|consistency/.test(q)) return consistency(question, ctx);
  if (/progress|12 weeks|twelve|strength.*over/.test(q)) return progression(question, family, ctx, now);
  if (/compare|best|pr\b|personal record/.test(q)) return latestVsBest(question, family ?? 'squat', ctx);
  if (/fatigue|tired|load review|recover/.test(q)) return loadAnswer(question, ctx, now);
  return {
    question,
    sufficient: false,
    observation: 'I don\'t have an analysis for this type of question yet.',
    measurements: [],
    explanation: 'I can analyse velocity, load-velocity profiles, sticking regions, range of motion, training volume, progression, consistency and training load.',
    confidence: 'Not applicable.',
    experiment: 'Try one of the example questions.',
    monitor: '—',
  };
}

function velocityChange(question: string, family: LiftFamily, ctx: ScientistContext): ScientistAnswer {
  const name = FAMILY_LABEL[family].toLowerCase();
  const sessions = sortByDate(ctx.sessions).filter((s) => workingSets(s, { family }).some((x) => x.repVelocities?.length));
  if (sessions.length < 3) return insufficient(question, `fewer than three ${name} sessions have velocity data.`, `Record velocity for your ${name} sets (VBT device or video timing) in at least three sessions.`);
  const latest = sessions[sessions.length - 1];
  const prev = sessions.slice(-5, -1);
  const latestSets = workingSets(latest, { family }).filter((s) => s.repVelocities?.length);
  const rows: string[] = [];
  const diffs: number[] = [];
  for (const set of latestSets) {
    const base = prev.flatMap((p) => workingSets(p, { family })).filter((s) => s.repVelocities?.length && Math.abs(s.weight - set.weight) <= set.weight * 0.05);
    if (!base.length) continue;
    const b = mean(base.map((s) => mean(s.repVelocities!)));
    const t = mean(set.repVelocities!);
    diffs.push(((t - b) / b) * 100);
    rows.push(`${set.weight} kg: ${t.toFixed(2)} m/s today vs ${b.toFixed(2)} m/s baseline (${base.length} sets).`);
  }
  if (!diffs.length) return insufficient(question, `your latest ${name} session has no loads within 5% of your previous sessions.`, 'Repeat a load you have used before so velocities can be compared like for like.');
  const d = mean(diffs);
  const relevant = loadReview(ctx.sessions, ctx.now);
  const latestRpe = latest.sessionRpe;
  return {
    question,
    sufficient: true,
    observation: `In your latest ${name} session (${formatDate(latest.date)}), velocity at matched loads was ${Math.abs(d).toFixed(1)}% ${d >= 0 ? 'higher' : 'lower'} than in your previous ${prev.length} sessions.`,
    measurements: [...rows, ...(relevant ? [`Training load ratio (7 vs 28 days): ${relevant.ratio.toFixed(2)} (${relevant.level}).`] : []), ...(latestRpe ? [`Session RPE: ${latestRpe}.`] : [])],
    explanation:
      Math.abs(d) < 5
        ? 'A change under about 5% is within normal day-to-day variation of velocity estimates.'
        : d < 0
          ? 'Lower velocity at the same load often accompanies accumulated training load, poor sleep or a different technique or measurement setup. Your data can show which of these coincided, but not which one caused it.'
          : 'Higher velocity at the same load is consistent with improved readiness or strength at that load.',
    confidence: `${diffs.length} matched set(s). ${latestSets[0]?.velocitySource === 'device' ? 'Device-measured' : 'Video-estimated'} velocity; camera position and tracking affect video values.`,
    experiment: 'Over the next two weeks, warm up to the same load each session and record its velocity with the same setup to build a clean daily baseline.',
    monitor: 'Whether velocity at that warm-up load returns to baseline, and how it relates to your recovery check-ins.',
  };
}

function loadVelocity(question: string, family: LiftFamily, ctx: ScientistContext): ScientistAnswer {
  const pts = velocityPoints(ctx.sessions, { family });
  const profile = loadVelocityProfile(pts, ctx.settings.mvt[family]);
  const name = FAMILY_LABEL[family].toLowerCase();
  if (!profile) return insufficient(question, `there are not enough ${name} sets with velocity across different loads (${pts.length} so far).`, 'Record the fastest rep velocity of sets at 3+ different loads spanning at least 20% of your heaviest load.');
  const r = profile.regression;
  return {
    question,
    sufficient: true,
    observation: `For your ${name}, velocity falls by about ${Math.abs(r.slope * 10).toFixed(3)} m/s for every 10 kg added.`,
    measurements: [
      `Line: v = ${r.intercept.toFixed(3)} ${r.slope < 0 ? '−' : '+'} ${Math.abs(r.slope).toFixed(4)} × load (n = ${r.n}, R² = ${r.r2.toFixed(2)}).`,
      profile.estimated1RM ? `Load at your minimum velocity threshold (${ctx.settings.mvt[family]} m/s): ${round(profile.estimated1RM)} kg${profile.estimated1RMRange ? ` (95% range ${round(profile.estimated1RMRange[0])}–${round(profile.estimated1RMRange[1])})` : ''}.` : 'The line does not reach your minimum velocity threshold in a plausible range.',
    ],
    explanation: 'Heavier loads move slower; the line describes that relationship for you specifically. Its slope and position shift as you get stronger or as fatigue changes.',
    confidence: `${profile.quality} fit. ${profile.issues.join(' ')}`.trim(),
    experiment: 'Record the fastest rep of each warm-up set at fixed percentages every session for three weeks.',
    monitor: 'Whether velocity at the same loads rises (the line shifting up) over the three weeks.',
  };
}

function stickingPoint(question: string, family: LiftFamily | null, ctx: ScientistContext): ScientistAnswer {
  const tagged = ctx.analyses.filter((a) => a.stickingRegion && (!family || getExercise(a.exerciseId)?.family === family));
  if (!tagged.length) return insufficient(question, `no analysed video${family ? ` of your ${FAMILY_LABEL[family].toLowerCase()}` : ''} has a slow region marked.`, 'In a video analysis, watch your hardest rep and mark where the bar slowed most (Analyze → video → Sticking region).');
  const counts = new Map<string, number>();
  for (const a of tagged) counts.set(a.stickingRegion!, (counts.get(a.stickingRegion!) ?? 0) + 1);
  const [region, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const fam = family ?? getExercise(tagged[0].exerciseId)?.family ?? 'squat';
  const vars = regionVariations(fam, region);
  return {
    question,
    sufficient: true,
    observation: `In ${n} of ${tagged.length} analysed ${FAMILY_LABEL[fam].toLowerCase()} video(s), you marked the slowest region as "${region}".`,
    measurements: tagged.slice(-3).map((a) => `${formatDate(a.createdAt)}: ${exerciseName(a.exerciseId)}, ${a.weightKg ?? '?'} kg — ${a.stickingRegion}.`),
    explanation: `This is an observed pattern (where the bar slowed), not a diagnosis of a weak muscle. Several causes can produce the same slow region: position, technique, bar path or muscular strength in that range.`,
    confidence: n >= 3 ? 'Moderate: the pattern repeats across videos.' : 'Low: based on fewer than three videos.',
    experiment: vars.length ? `Run a 4–6 week experiment adding ${vars.map((v) => `${exerciseName(v.id)} (${v.why})`).join(' or ')}.` : 'Film more heavy sets from the side to confirm where the slowdown happens.',
    monitor: `Velocity in the ${region.toLowerCase()} region and your top-set ${FAMILY_LABEL[fam].toLowerCase()} performance at the same load.`,
  };
}

function depth(question: string, family: LiftFamily, ctx: ScientistContext): ScientistAnswer {
  const vids = ctx.analyses
    .filter((a) => getExercise(a.exerciseId)?.family === family)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((a) => ({ a, roms: repMetrics(a).map((m) => m.romM).filter((x): x is number => x != null) }))
    .filter((x) => x.roms.length);
  if (vids.length < 2) return insufficient(question, `fewer than two ${FAMILY_LABEL[family].toLowerCase()} videos have a measured range of motion.`, 'Calibrate and track the bar (or enter ROM per rep) in at least two videos filmed from the same side position.');
  const rows = vids.map((v) => `${formatDate(v.a.createdAt)}: mean ${(mean(v.roms) * 100).toFixed(1)} cm, variation ${v.roms.length >= 2 ? cv(v.roms).toFixed(1) + '%' : 'n/a'}.`);
  const first = mean(vids[0].roms);
  const last = mean(vids[vids.length - 1].roms);
  return {
    question,
    sufficient: true,
    observation: `Bar travel has ${last >= first ? 'increased' : 'decreased'} from ${(first * 100).toFixed(1)} cm to ${(last * 100).toFixed(1)} cm between your first and latest analysed video.`,
    measurements: rows,
    explanation: 'Bar vertical travel is a proxy for depth: it changes with depth but also with bar position and stance.',
    confidence: 'Depends on calibration accuracy and filming from the same distance and height each time.',
    experiment: 'Film every heavy set from the same tripod position for four weeks.',
    monitor: 'The rep-to-rep variation of bar travel within each set.',
  };
}

function volumeTrend(question: string, ctx: ScientistContext): ScientistAnswer {
  const weeks = weeklyVolume(ctx.sessions).slice(-8);
  if (weeks.length < 3) return insufficient(question, 'fewer than three weeks of logged training.', 'Keep logging sessions for three or more weeks.');
  const t = trend(weeks.map((w) => ({ date: w.week, value: w.tonnage })));
  return {
    question,
    sufficient: true,
    observation: t ? `Weekly tonnage is ${t.perWeek > 0 ? 'increasing' : 'decreasing'} by about ${Math.abs(t.percentPerWeek).toFixed(1)}% per week over the last ${weeks.length} weeks.` : 'Weekly tonnage has no clear trend.',
    measurements: weeks.map((w) => `Week of ${formatDate(w.week)}: ${Math.round(w.tonnage)} kg, ${w.sets} sets, ${w.reps} reps.`),
    explanation: 'Tonnage rises with sets, reps and load; it does not account for effort or exercise difficulty.',
    confidence: t ? `Linear fit R² ${t.r2.toFixed(2)}.` : 'Low: weekly values vary without a pattern.',
    experiment: 'Track hard sets per muscle group alongside tonnage for a truer picture of volume.',
    monitor: 'Whether performance improves as volume changes.',
  };
}

function progression(question: string, family: LiftFamily | null, ctx: ScientistContext, now: Date): ScientistAnswer {
  const fams: LiftFamily[] = family ? [family] : ['squat', 'bench', 'deadlift'];
  const rows: string[] = [];
  for (const f of fams) {
    const hist = e1rmHistory(ctx.sessions, { family: f }, ctx.settings.formula).filter((p) => (now.getTime() - new Date(p.date).getTime()) / 86_400_000 <= 84);
    if (hist.length < 2) continue;
    const change = hist[hist.length - 1].e1rm - hist[0].e1rm;
    rows.push(`${FAMILY_LABEL[f]}: ${round(hist[0].e1rm)} → ${round(hist[hist.length - 1].e1rm)} kg (${change >= 0 ? '+' : ''}${round(change)} kg, ${hist.length} sessions).`);
  }
  if (!rows.length) return insufficient(question, 'fewer than two sessions per main lift in the last 12 weeks.', 'Log your competition lifts over several weeks.');
  return {
    question,
    sufficient: true,
    observation: 'Change in estimated 1RM over the last 12 weeks (first vs latest session estimate):',
    measurements: rows,
    explanation: `Estimates use the ${ctx.settings.formula} formula on your best set each session. Single sessions vary, so the trend line in Performance is more reliable than two endpoints.`,
    confidence: 'Moderate; estimated rather than tested maxima.',
    experiment: 'Test a true single (or a heavy triple) at the end of the block to calibrate the estimates.',
    monitor: 'Agreement between estimated and tested maxima.',
  };
}

function latestVsBest(question: string, family: LiftFamily, ctx: ScientistContext): ScientistAnswer {
  const hist = e1rmHistory(ctx.sessions, { family }, ctx.settings.formula);
  if (hist.length < 2) return insufficient(question, `fewer than two ${FAMILY_LABEL[family].toLowerCase()} sessions.`, 'Log more sessions with this lift.');
  const latest = hist[hist.length - 1];
  const best = hist.slice(0, -1).reduce((a, b) => (b.e1rm > a.e1rm ? b : a));
  const diff = ((latest.e1rm - best.e1rm) / best.e1rm) * 100;
  return {
    question,
    sufficient: true,
    observation: `Your latest ${FAMILY_LABEL[family].toLowerCase()} estimate is ${Math.abs(diff).toFixed(1)}% ${diff >= 0 ? 'above' : 'below'} your previous best.`,
    measurements: [
      `Latest (${formatDate(latest.date)}): ${latest.weight} kg × ${latest.reps} → ${round(latest.e1rm)} kg.`,
      `Previous best (${formatDate(best.date)}): ${best.weight} kg × ${best.reps} → ${round(best.e1rm)} kg.`,
    ],
    explanation: 'Sets with different rep counts are compared via a formula, which adds uncertainty, especially above 5 reps.',
    confidence: latest.reps <= 5 && best.reps <= 5 ? 'Moderate.' : 'Low: at least one set is above 5 reps.',
    experiment: 'Compare like with like: repeat the same load and reps as your best set.',
    monitor: 'Reps or velocity at that load.',
  };
}

function consistency(question: string, ctx: ScientistContext): ScientistAnswer {
  const rows: { name: string; cv: number; n: number }[] = [];
  const ids = new Set(ctx.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  for (const id of ids) {
    const hist = e1rmHistory(ctx.sessions, { exerciseId: id }, ctx.settings.formula).slice(-8);
    if (hist.length >= 4) rows.push({ name: exerciseName(id), cv: cv(hist.map((h) => h.e1rm)), n: hist.length });
  }
  const vids = ctx.analyses.map((a) => ({ a, s: setSummary(repMetrics(a)) })).filter((x) => x.s.durationCv != null);
  if (!rows.length && !vids.length) return insufficient(question, 'no exercise has four or more sessions, and no video has three or more marked reps.', 'Log at least four sessions of an exercise.');
  rows.sort((a, b) => a.cv - b.cv);
  return {
    question,
    sufficient: true,
    observation: rows.length ? `${rows[0].name} shows the most consistent session-to-session performance.` : 'Rep timing consistency from your videos:',
    measurements: [
      ...rows.map((r) => `${r.name}: estimated 1RM varies ${r.cv.toFixed(1)}% across ${r.n} sessions.`),
      ...vids.slice(-3).map((v) => `${exerciseName(v.a.exerciseId)} video ${formatDate(v.a.createdAt)}: concentric time varies ${v.s.durationCv!.toFixed(0)}% within the set.`),
    ],
    explanation: 'Lower variation can mean stable performance, but rising strength also adds variation, so read this alongside the trend.',
    confidence: 'Moderate.',
    experiment: 'Keep loads and rep schemes fixed for one lift for four weeks to separate noise from progress.',
    monitor: 'Variation of top-set estimates.',
  };
}

function loadAnswer(question: string, ctx: ScientistContext, now: Date): ScientistAnswer {
  const l = loadReview(ctx.sessions, now);
  if (!l) return insufficient(question, 'less than three weeks of training history.', 'Keep logging sessions (with session RPE and duration if possible).');
  return {
    question,
    sufficient: true,
    observation: `Your last 7 days of training load are ${(l.ratio * 100).toFixed(0)}% of your 4-week weekly average (${l.level}).`,
    measurements: [`Acute (7 days): ${Math.round(l.acute)}`, `Chronic (weekly average over 28 days): ${Math.round(l.chronic)}`, `Measure: ${l.measure}.`, ...l.reasons],
    explanation: 'This compares recent load with your usual load. It is not a measurement of physiological fatigue and not a medical assessment.',
    confidence: l.measure === 'tonnage' ? 'Low to moderate: tonnage ignores effort. Adding session RPE and duration improves it.' : 'Moderate.',
    experiment: 'If the ratio stays high and performance drops, try a lighter week and compare velocity at fixed loads before and after.',
    monitor: 'Velocity at a standard warm-up load and your readiness check-ins.',
  };
}
