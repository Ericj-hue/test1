/**
 * The coach's reasoning. Everything it says is computed from the log, with the numbers behind it attached.
 * It says when there is too little data, never promises a result, never diagnoses.
 */
import { avgRpe, bwStats, byLift, e1Series, forecast, inRange, liftShare, muscleSets, overview, painWarning, periodStats, plateau, readiness, tonnage, trend, type Overview } from './analytics';
import { suggestAttempts, toLimit, countdown } from './competition';
import { exerciseMap } from './exercises';
import { currentWeek, plannedLoad, schedule, scaledCount, weekInfo } from './programs';
import { computeRecords, isHard, loggedSets, type LoggedSet, type Records } from './records';
import { dots, loadFor, type FormulaConfig } from './strength';
import type { Db, Exercise, Lift, Prefs, Profile, Unit } from './types';
import { LIFT_NAME, LIFTS } from './types';
import { addDays, ago, DAY, fmt, fmtBig, mean, niceDate, r1, roundTo, weekOf, ymd } from './util';

export interface Insight { id: string; tone: 'good' | 'info' | 'warn' | 'stop'; title: string; text: string; evidence: string[]; lift?: Lift; link?: string }
export interface CoachData {
  db: Db; profile?: Profile; prefs: Prefs; cfg: FormulaConfig; unit: Unit; ex: Record<string, Exercise>; sets: LoggedSet[]; records: Records; over: Overview; now: number;
}
export function coachData(db: Db, now = Date.now()): CoachData {
  const prefs = db.prefs.me;
  const cfg: FormulaConfig = prefs;
  const ex = exerciseMap(db.exercises);
  const done = Object.values(db.workouts).filter((w) => w.status === 'done');
  return {
    db, profile: db.profile.me, prefs, cfg, unit: prefs.unit, ex, now,
    sets: loggedSets(done, cfg),
    records: computeRecords(done, Object.values(db.competitions), db.profile.me, ex, cfg),
    over: overview(done, prefs.weeklyTarget, now),
  };
}
const pct = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n)}%`;
const since = (d: CoachData, days: number) => d.sets.filter((s) => s.at > d.now - days * DAY);

/** Average weekly tonnage of the four weeks before this one. */
export function baseline(d: CoachData, lift: Lift | 'all' = 'all'): { week: number; base: number | null; weeks: number } {
  const wk = weekOf(d.now);
  const g = d.sets.filter(byLift(d.ex, lift)).filter((s) => isHard(s.set));
  const at = (k: string) => tonnage(g.filter((s) => weekOf(s.date) === k));
  const past = [1, 2, 3, 4].map((i) => at(addDays(wk, -7 * i))).filter((v) => v > 0);
  return { week: at(wk), base: past.length >= 2 ? mean(past) : null, weeks: past.length };
}

export function insights(d: CoachData): Insight[] {
  const out: Insight[] = [];
  const pain = painWarning(Object.values(d.db.recovery), d.now);
  if (pain) out.push({ id: 'pain', tone: pain.level === 'stop' ? 'stop' : 'warn', title: pain.level === 'stop' ? 'Please get this checked' : 'Go carefully', text: pain.text, evidence: ['From your recovery check-ins. This is not a diagnosis.'], link: '/recovery' });
  if (d.sets.length < 6) {
    out.push({ id: 'start', tone: 'info', title: 'I need a little more training to read', text: 'Log a few sessions and I can describe your progress, workload and fatigue. Until then I have nothing to base advice on.', evidence: [`${d.over.lastWorkout ? Object.keys(d.db.workouts).length : 0} sessions logged`], link: '/train' });
    return out;
  }
  for (const l of LIFTS) {
    const s = d.sets.filter(byLift(d.ex, l, true));
    const t = trend(s, 6, d.now);
    const p = plateau(s, l, 5, d.now);
    const name = LIFT_NAME[l];
    if (t.verdict === 'rising') out.push({ id: `up-${l}`, lift: l, tone: 'good', title: `${name} is moving`, text: `Your ${name.toLowerCase()} estimated max has improved over the last six weeks, by about ${fmt(r1(Math.abs(t.perWeek)), d.unit)} a week.`, evidence: [`${fmt(t.first, d.unit)} → ${fmt(t.last, d.unit)} across ${t.n} sessions`, 'Estimates, not tested maxes'], link: `/lift/${l}` });
    if (t.verdict === 'falling') out.push({ id: `down-${l}`, lift: l, tone: 'warn', title: `${name} has dipped`, text: `Your ${name.toLowerCase()} estimated max is down about ${Math.abs(Math.round(t.pct))}% over six weeks. A heavy block, poor sleep or lower effort on top sets can all do this.`, evidence: [`${fmt(t.first, d.unit)} → ${fmt(t.last, d.unit)} across ${t.n} sessions`], link: `/lift/${l}` });
    if (p) {
      const why = p.volumeChange !== null && p.volumeChange > 10 ? ` despite ${pct(p.volumeChange)} volume in the last four weeks` : '';
      out.push({ id: `flat-${l}`, lift: l, tone: 'info', title: `${name} has levelled off`, text: `No new best estimate for ${p.weeks} weeks${why}. ${p.rpeChange !== null && p.rpeChange > 0.4 ? 'Effort has crept up too, so a lighter week may help more than extra work.' : 'Changing the rep range, a close variation or the weekly frequency are sensible next steps.'}`, evidence: [`Best estimate ${fmt(p.best, d.unit)} on ${niceDate(p.since)}`, ...(p.rpeChange !== null ? [`Average RPE change ${p.rpeChange > 0 ? '+' : ''}${r1(p.rpeChange)}`] : [])], link: `/lift/${l}` });
    }
    const b = baseline(d, l);
    if (b.base && b.week > b.base * 1.35) out.push({ id: `vol-${l}`, lift: l, tone: 'warn', title: `${name} volume has jumped`, text: `Your ${name.toLowerCase()} volume this week is ${pct((b.week / b.base - 1) * 100)} compared with your recent baseline. Watch how you recover before adding more.`, evidence: [`This week ${fmtBig(b.week, d.unit)} ${d.unit}`, `${b.weeks}-week average ${fmtBig(b.base, d.unit)} ${d.unit}`], link: '/stats' });
  }
  const a = avgRpe(since(d, 14));
  const b = avgRpe(d.sets.filter((s) => s.at > d.now - 42 * DAY && s.at <= d.now - 14 * DAY));
  if (a !== null && b !== null && a - b >= 0.5) out.push({ id: 'rpe', tone: 'warn', title: 'Sessions are feeling harder', text: 'Your average RPE has increased across recent sessions. Consider reviewing your workload and recovery.', evidence: [`Last 2 weeks: RPE ${r1(a)}`, `4 weeks before: RPE ${r1(b)}`], link: '/stats' });
  const rec = Object.values(d.db.recovery).filter((r) => r.date > ymd(d.now - 7 * DAY)).map(readiness).filter((x): x is number => x !== null);
  if (rec.length >= 3 && mean(rec) < 45) out.push({ id: 'ready', tone: 'warn', title: 'Readiness is low', text: 'Your check-ins point to low readiness this week. Reducing load or sets for a session or two is reasonable.', evidence: [`Average ${Math.round(mean(rec))}/100 from ${rec.length} check-ins`], link: '/recovery' });
  if (d.over.consistency !== null && d.over.weeksSeen >= 4 && d.over.consistency >= 0.75) out.push({ id: 'cons', tone: 'good', title: 'Consistency is carrying you', text: `You met your weekly target in ${d.over.weeksMet} of the last ${d.over.weeksSeen} weeks.`, evidence: [`Target ${d.prefs.weeklyTarget} sessions a week`], link: '/stats' });
  if (d.over.lastWorkout && d.now - d.over.lastWorkout.startedAt > 14 * DAY) out.push({ id: 'gap', tone: 'info', title: 'Welcome back when you are ready', text: 'It has been a while since your last session. Start the first week back around 85–90% of your previous working weights.', evidence: [`Last session ${ago(d.over.lastWorkout.startedAt, d.now)}`], link: '/train' });
  const meet = nextMeet(d);
  if (meet && meet.days <= 70) out.push({ id: 'meet', tone: 'info', title: `${meet.c.name}: ${meet.days} days`, text: meet.days <= 10 ? 'Time to rest up. Keep the bar moving but leave heavy work behind you.' : meet.days <= 28 ? 'This is the window for your last heavy singles, then a taper.' : 'There is still time to build. Keep competition lifts as the centre of each week.', evidence: [`Competition on ${niceDate(meet.c.date, true)}`], link: `/competition/${meet.c.id}` });
  const order = { stop: 0, warn: 1, good: 2, info: 3 };
  return out.sort((x, y) => order[x.tone] - order[y.tone]);
}
function nextMeet(d: CoachData) {
  const c = Object.values(d.db.competitions).filter((x) => x.status === 'planned' && x.date >= ymd(d.now)).sort((x, y) => x.date.localeCompare(y.date))[0];
  return c ? { c, days: countdown(c, ymd(d.now)) } : null;
}

// --- Reports -------------------------------------------------------------------------

export interface Report { title: string; from: string; to: string; summary: string[]; lifts: { lift: Lift; e1?: number; prev?: number }[]; stats: { label: string; value: string; prev: string }[]; records: Records['events']; advice: string[]; empty: boolean }
export function report(d: CoachData, kind: 'week' | 'month', offset = 0): Report {
  let from: string;
  let to: string;
  let pf: string;
  let pt: string;
  if (kind === 'week') {
    from = addDays(weekOf(d.now), -7 * offset);
    to = addDays(from, 6);
    pf = addDays(from, -7);
    pt = addDays(from, -1);
  } else {
    const n = new Date(d.now);
    const a = new Date(n.getFullYear(), n.getMonth() - offset, 1, 12);
    from = ymd(a);
    to = ymd(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12));
    pf = ymd(new Date(a.getFullYear(), a.getMonth() - 1, 1, 12));
    pt = addDays(from, -1);
  }
  const cur = periodStats(d.sets, d.ex, { from, to });
  const prev = periodStats(d.sets, d.ex, { from: pf, to: pt });
  const records = d.records.events.filter((e) => inRange(e.date, { from, to }));
  const rec = Object.values(d.db.recovery).filter((r) => inRange(r.date, { from, to }));
  const ready = rec.map(readiness).filter((x): x is number => x !== null);
  const bw = Object.values(d.db.bodyweight).filter((b) => inRange(b.date, { from, to }));
  const per = kind === 'week' ? 'week' : 'month';
  const summary: string[] = [];
  if (!cur.sessions) summary.push(`No sessions logged this ${per}.`);
  else {
    summary.push(`${cur.sessions} session${cur.sessions === 1 ? '' : 's'}, ${cur.sets} working sets and ${fmtBig(cur.kg, d.unit)} ${d.unit} moved.`);
    if (prev.kg > 0) summary.push(`Volume was ${pct((cur.kg / prev.kg - 1) * 100)} against the ${per} before.`);
    if (cur.rpe !== null && prev.rpe !== null && Math.abs(cur.rpe - prev.rpe) >= 0.3) summary.push(`Average effort ${cur.rpe > prev.rpe ? 'rose' : 'fell'} from RPE ${r1(prev.rpe)} to ${r1(cur.rpe)}.`);
    if (records.length) summary.push(`${records.length} personal record${records.length === 1 ? '' : 's'}.`);
    if (ready.length) summary.push(`Average readiness ${Math.round(mean(ready))}/100 from ${ready.length} check-ins.`);
  }
  const advice: string[] = [];
  if (cur.sessions) {
    if (prev.kg > 0 && cur.kg > prev.kg * 1.3) advice.push('Volume rose quickly. Hold it here next week before adding more.');
    if (cur.rpe !== null && cur.rpe >= 9) advice.push('Most sets were close to the limit. Leaving one or two reps in reserve usually makes progress easier to sustain.');
    if (ready.length >= 2 && mean(ready) < 45) advice.push('Readiness was low. An easier week is reasonable.');
    if (!rec.length) advice.push('There were no recovery check-ins, so I cannot compare training with recovery.');
    if (!advice.length) advice.push('Nothing in the numbers suggests a change. Keep going as planned.');
  }
  return {
    title: kind === 'week' ? `Week of ${niceDate(from)}` : new Date(`${from}T12:00`).toLocaleDateString('en', { month: 'long', year: 'numeric' }),
    from, to, summary, advice, records, empty: !cur.sessions,
    lifts: LIFTS.map((lift) => ({ lift, e1: cur.e1[lift], prev: prev.e1[lift] })),
    stats: [
      { label: 'Sessions', value: String(cur.sessions), prev: String(prev.sessions) },
      { label: 'Working sets', value: String(cur.sets), prev: String(prev.sets) },
      { label: `Volume (${d.unit})`, value: fmtBig(cur.kg, d.unit), prev: fmtBig(prev.kg, d.unit) },
      { label: 'Average RPE', value: cur.rpe === null ? '–' : String(r1(cur.rpe)), prev: prev.rpe === null ? '–' : String(r1(prev.rpe)) },
      { label: 'Average bodyweight', value: bw.length ? fmt(r1(mean(bw.map((b) => b.kg))), d.unit) : '–', prev: '' },
    ],
  };
}

// --- Recommendations ------------------------------------------------------------------

export interface Suggestion { kg: number; why: string; caution?: string }
/** A working weight for a rep target, from the best recent estimate and eased by today's readiness. Never a max attempt. */
export function suggestWeight(d: CoachData, exerciseId: string, reps: number, rpe = 8): Suggestion | null {
  const mine = d.sets.filter((s) => s.exerciseId === exerciseId && s.e1 && s.at > d.now - 70 * DAY).slice(-12);
  if (mine.length < 2) return null;
  const max = [...mine].sort((a, b) => b.e1! - a.e1!).slice(0, 3);
  const e = mean(max.map((s) => s.e1!));
  const today = Object.values(d.db.recovery).find((r) => r.date === ymd(d.now));
  const ready = readiness(today);
  const pain = painWarning(Object.values(d.db.recovery), d.now);
  const ease = pain ? 0.85 : ready !== null && ready < 40 ? 0.94 : ready !== null && ready < 55 ? 0.97 : 1;
  const kg = roundTo(loadFor(e, Math.max(1, reps), Math.min(rpe, 9), d.cfg) * ease, d.unit === 'kg' ? 2.5 : 2.268);
  return {
    kg,
    why: `Based on an estimated max of ${fmt(r1(e), d.unit)} from your last ${mine.length} logged sets, for ${reps} reps at RPE ${Math.min(rpe, 9)}.`,
    caution: pain ? pain.text : ease < 1 ? `Eased ${Math.round((1 - ease) * 100)}% because today's readiness is ${ready}/100.` : undefined,
  };
}

export interface Answer { text: string; evidence: string[] }
export const SUGGESTED = ['How is my training going?', 'Why has my bench stalled?', 'What should I lift today?', 'Am I doing too much?', 'What weight for 5 reps on squat?', 'Where is my weak point?', 'Plan my meet attempts', 'Compare this month with last month', 'Do I need a deload?'];

function liftIn(q: string): Lift | null {
  return /\bsquat/.test(q) ? 'squat' : /\bbench/.test(q) ? 'bench' : /\b(dead ?lift|pull)/.test(q) ? 'deadlift' : null;
}
const list = (a: string[]) => a.map((x) => `• ${x}`).join('\n');

/** Answers a question from the log alone, on the device. */
export function answer(d: CoachData, question: string): Answer {
  const q = question.toLowerCase();
  const lift = liftIn(q);
  const u = d.unit;
  if (/\b(pain|hurt|injur|tweak|torn|tear|numb|tingl|sciatica|herniat|swollen|dizzy)/.test(q)) {
    return { text: 'I cannot assess pain or injuries, and I will not guess. Stop the movement that causes it, keep anything else pain-free and light, and see a doctor or physiotherapist, urgently if there is numbness, weakness, chest pain or dizziness. Log it in your recovery check-in so your training suggestions are eased.', evidence: ['Safety rule: no diagnosis'] };
  }
  if (d.sets.length < 3) {
    return { text: 'I do not have enough logged training to answer that yet. Log two or three sessions with weights, reps and RPE, or enter your bests in your profile, and ask me again.', evidence: [`${d.sets.length} sets logged`] };
  }
  const reps = /(\d+)\s*(?:x\s*)?rep/.exec(q) ?? /for\s+(\d+)\b/.exec(q) ?? /(\d+)\s*s\b/.exec(q);
  if (/(what|how much|which).*(weight|load)|weight for|should i (use|load)/.test(q) && (lift || reps)) {
    if (!lift) return { text: 'Which lift do you mean: squat, bench or deadlift?', evidence: [] };
    const n = Math.min(12, Math.max(1, reps ? Number(reps[1]) : 5));
    const id = Object.values(d.ex).filter((e) => e.category === lift && e.main).map((e) => ({ e, n: d.sets.filter((s) => s.exerciseId === e.id).length })).sort((a, b) => b.n - a.n)[0].e.id;
    if (n === 1 && /max|1rm|pr\b/.test(q)) return { text: 'I do not recommend maximal attempts. If you plan to test, do it fresh, with spotters or safeties, after a lighter week, and choose an opener you could triple.', evidence: ['Safety rule: no max attempts'] };
    const s = suggestWeight(d, id, n);
    if (!s) return { text: `There are fewer than two recent ${LIFT_NAME[lift].toLowerCase()} sets I can estimate from. Log a set of 2–8 reps and I can suggest a weight.`, evidence: [] };
    return { text: `About ${fmt(s.kg, u)} for ${n} reps, leaving roughly two reps in reserve. ${s.caution ?? ''}\n\nTreat it as a starting point: if your warm-ups feel heavy, take less.`.trim(), evidence: [s.why] };
  }
  if (/(what|next).*(today|session|workout|train)|should i (train|lift)/.test(q)) {
    const p = Object.values(d.db.programs).find((x) => x.active);
    const next = schedule(p, Object.values(d.db.workouts), ymd(d.now), 10).find((s) => !s.done);
    const pain = painWarning(Object.values(d.db.recovery), d.now);
    if (p && next) {
      const info = weekInfo(p, next.week);
      const lines = next.day.exercises.map((x) => {
        const s = x.sets.find((y) => y.kind !== 'warmup');
        const l = s ? plannedLoad(p, d.ex[x.exerciseId], s, info, d.cfg) : null;
        return `${d.ex[x.exerciseId]?.name ?? 'Exercise'}: ${s ? `${scaledCount(s, info)} × ${s.reps}${l?.kg ? ` at ${fmt(l.kg, u)}` : ''} (${l?.label})` : 'your choice'}`;
      });
      return { text: `${next.date === ymd(d.now) ? 'Today' : niceDate(next.date)}: ${next.day.name}, week ${next.week + 1}${info.block ? ` (${info.block.name.toLowerCase()})` : ''}.\n\n${list(lines)}${pain ? `\n\n${pain.text}` : ''}`, evidence: [`From your program "${p.name}"`] };
    }
    const ranked = LIFTS.map((l) => ({ l, last: Math.max(0, ...d.sets.filter(byLift(d.ex, l)).map((s) => s.at)) })).sort((a, b) => a.last - b.last)[0];
    return { text: `You have no active program, so I can only go on what is most rested: ${LIFT_NAME[ranked.l].toLowerCase()}${ranked.last ? `, last trained ${ago(ranked.last, d.now)}` : ', which you have not logged yet'}. ${pain ? pain.text : 'A moderate session of 3–4 sets of 5 at RPE 7–8 is a safe default.'}`, evidence: ['Time since each lift was trained'] };
  }
  if (/attempt|opener|meet|competition|platform/.test(q)) {
    const m = nextMeet(d);
    const rows = LIFTS.filter((l) => d.records.best[l]).map((l) => {
      const best = d.records.best[l]!;
      const e = Math.max(0, ...d.sets.filter(byLift(d.ex, l, true)).filter((s) => s.e1 && s.at > d.now - 56 * DAY).map((s) => s.e1!));
      const third = roundTo(Math.max(best.kg, Math.min(e || best.kg, best.kg * 1.03)), 2.5);
      const a = suggestAttempts(third);
      return `${LIFT_NAME[l]}: ${a.map((k) => fmt(k, 'kg', false)).join(' / ')} kg`;
    });
    if (rows.length < 3) return { text: 'I need a logged or reported best for all three lifts before planning attempts.', evidence: [] };
    return { text: `${m ? `${m.days} days to ${m.c.name}.` : 'You have no competition planned.'} A conservative plan from your current bests:\n\n${list(rows)}\n\nOpen with something you could triple on a bad day. Change the second and third from how the previous attempt moved.`, evidence: LIFTS.map((l) => `${LIFT_NAME[l]} best ${fmt(d.records.best[l]!.kg, u)} (${d.records.best[l]!.source === 'reported' ? 'reported by you' : d.records.best[l]!.source})`) };
  }
  if (/deload|too much|overtrain|fatigue|tired|recover|rest day/.test(q)) {
    const a = avgRpe(since(d, 14));
    const b = avgRpe(d.sets.filter((s) => s.at > d.now - 42 * DAY && s.at <= d.now - 14 * DAY));
    const v = baseline(d);
    const rec = Object.values(d.db.recovery).filter((r) => r.date > ymd(d.now - 10 * DAY)).map(readiness).filter((x): x is number => x !== null);
    const signs: string[] = [];
    if (a !== null && b !== null && a - b >= 0.5) signs.push(`effort is up from RPE ${r1(b)} to ${r1(a)}`);
    if (v.base && v.week > v.base * 1.3) signs.push(`this week's volume is ${pct((v.week / v.base - 1) * 100)} on baseline`);
    if (rec.length >= 3 && mean(rec) < 50) signs.push(`readiness averages ${Math.round(mean(rec))}/100`);
    const falling = LIFTS.filter((l) => trend(d.sets.filter(byLift(d.ex, l, true)), 5, d.now).verdict === 'falling');
    if (falling.length) signs.push(`${falling.map((l) => LIFT_NAME[l].toLowerCase()).join(' and ')} estimates are falling`);
    const ev = [`RPE, last 2 weeks: ${a === null ? 'not logged' : r1(a)}`, `Volume this week: ${fmtBig(v.week, u)} ${u}`, `Check-ins in 10 days: ${rec.length}`];
    if (signs.length >= 2) return { text: `Several signs point the same way: ${signs.join('; ')}. A lighter week, about half the sets and 10–15% less weight, is reasonable.`, evidence: ev };
    if (signs.length === 1) return { text: `One sign of fatigue: ${signs[0]}. I would not change the plan on that alone. Keep checking in and see if it continues.`, evidence: ev };
    return { text: `Nothing in your log points to excess fatigue.${rec.length < 3 ? ' I have few recovery check-ins though, so I am less sure: three or four a week would help.' : ''}`, evidence: ev };
  }
  if (/weak|imbalance|balance|lagging|weakest/.test(q)) {
    const best = d.records.best;
    if (LIFTS.some((l) => !best[l])) return { text: 'I need a best for all three lifts to compare them.', evidence: [] };
    const t = LIFTS.map((l) => ({ l, t: trend(d.sets.filter(byLift(d.ex, l, true)), 12, d.now), share: (best[l]!.kg / d.records.total) * 100 }));
    const slow = t.filter((x) => x.t.verdict !== 'unknown').sort((a, b) => a.t.pct - b.t.pct)[0];
    const mus = muscleSets(since(d, 28), d.ex);
    const least = mus.filter((m) => ['upperBack', 'hamstrings', 'triceps', 'core'].includes(m.muscle)).sort((a, b) => a.sets - b.sets)[0];
    return { text: `Your total splits ${t.map((x) => `${Math.round(x.share)}% ${x.l}`).join(', ')}. Leverages vary a lot between lifters, so that split alone does not make any lift weak.\n\n${slow ? `Progress is the better clue: over 12 weeks your ${LIFT_NAME[slow.l].toLowerCase()} has moved least (${pct(slow.t.pct)}).` : 'There is not yet enough steady data to compare progress.'}${least ? `\n\nOf the supporting muscles, ${least.muscle.replace(/([A-Z])/g, ' $1').toLowerCase()} had the fewest sets in four weeks (${least.sets}).` : ''}`, evidence: t.map((x) => `${LIFT_NAME[x.l]}: ${x.t.verdict === 'unknown' ? 'not enough data' : `${pct(x.t.pct)} over 12 weeks`}`) };
  }
  if (/compare|versus| vs |last month|last week|this month/.test(q)) {
    const r = report(d, /week/.test(q) ? 'week' : 'month');
    return { text: `${r.title}. ${r.summary.join(' ')}\n\n${list(r.lifts.filter((x) => x.e1).map((x) => `${LIFT_NAME[x.lift]} best estimate ${fmt(x.e1, u)}${x.prev ? ` (before: ${fmt(x.prev, u)})` : ''}`))}`, evidence: r.stats.filter((s) => s.prev).map((s) => `${s.label}: ${s.value} (before ${s.prev})`) };
  }
  const target = /(\d{2,4}(?:\.\d)?)\s*(kg|lb)?/.exec(q);
  if (/(when|how long|reach|hit|goal)/.test(q) && target && (lift || /total/.test(q))) {
    const want = Number(target[1]) * (target[2] === 'lb' || (!target[2] && u === 'lb') ? 0.45359237 : 1);
    if (lift) {
      const f = forecast(d.sets.filter(byLift(d.ex, lift, true)), 4, d.now);
      const now = f?.points[0].y;
      if (!f || !now) return { text: 'There is not enough steady data for a trend: I need at least six sessions over four weeks.', evidence: [] };
      if (want <= now) return { text: `Your current estimate is already about ${fmt(r1(now), u)}. Whether you can lift it on the day is something only a planned test shows.`, evidence: [`Trend from ${f.n} sessions`] };
      if (f.perWeek <= 0.05) return { text: `At the moment the trend is flat, so I cannot give a date for ${fmt(want, u)}. Getting the trend moving comes first.`, evidence: [`${fmt(r1(f.perWeek), u)} a week, ${f.n} sessions`] };
      const w = (want - now) / f.perWeek;
      return { text: w > 52 ? `At the current rate it is more than a year away, too far to predict usefully. Set a nearer target, such as ${fmt(roundTo(now + f.perWeek * 10, 2.5), u)}.` : `If the recent trend held, roughly ${Math.round(w * 0.8)} to ${Math.round(w * 1.6)} weeks. Progress usually slows, so treat the later figure as more likely. This is a trend, not a promise.`, evidence: [`Now about ${fmt(r1(now), u)}, ${fmt(r1(f.perWeek), u)} a week, ${f.n} sessions, fit R² ${f.r2.toFixed(2)}`] };
    }
    return { text: `Your total from best lifts is ${fmt(d.records.total, u)}, so ${fmt(want, u)} needs ${fmt(Math.max(0, r1(want - d.records.total)), u)} more. ${LIFTS.map((l) => ({ l, p: trend(d.sets.filter(byLift(d.ex, l, true)), 8, d.now) })).filter((x) => x.p.verdict === 'rising').map((x) => `${LIFT_NAME[x.l]} is rising about ${fmt(r1(x.p.perWeek), u)} a week.`).join(' ') || 'No lift shows a clear upward trend right now.'}`, evidence: ['Best completed lifts'] };
  }
  if (/volume|sets|workload/.test(q)) {
    const v = baseline(d, lift ?? 'all');
    const share = liftShare(since(d, 28), d.ex);
    return { text: `${lift ? LIFT_NAME[lift] : 'Total'} volume this week: ${fmtBig(v.week, u)} ${u}${v.base ? `, against a ${v.weeks}-week average of ${fmtBig(v.base, u)} (${pct((v.week / v.base - 1) * 100)}; the week may not be over)` : '. I need two earlier weeks for a baseline'}.\n\nLast four weeks: ${share.map((s) => `${s.key} ${s.sets} sets`).join(', ')}.`, evidence: ['Warm-ups are left out'] };
  }
  if (/frequen|how often|times a week/.test(q)) {
    const rows = LIFTS.map((l) => `${LIFT_NAME[l]}: ${r1(new Set(since(d, 28).filter(byLift(d.ex, l)).map((s) => s.workout.id)).size / 4)} times a week`);
    return { text: `Over the last four weeks:\n\n${list(rows)}`, evidence: [`${new Set(since(d, 28).map((s) => s.workout.id)).size} sessions in 28 days`] };
  }
  if (/weight class|bodyweight|cut|gain weight/.test(q)) {
    const b = bwStats(Object.values(d.db.bodyweight), d.now);
    if (!b.latest) return { text: 'You have not logged your bodyweight yet.', evidence: [] };
    const lim = d.profile?.weightClass ? toLimit(d.profile.weightClass, b.weekAvg ?? b.latest.kg) : null;
    return { text: `Latest ${fmt(b.latest.kg, u)}${b.weekAvg ? `, 7-day average ${fmt(r1(b.weekAvg), u)}` : ''}${b.ratePerWeek !== null ? `, changing about ${fmt(r1(b.ratePerWeek), u)} a week` : ''}. ${lim !== null ? (lim >= 0 ? `${fmt(r1(lim), u)} under your ${d.profile!.weightClass} kg class limit.` : `${fmt(r1(-lim), u)} over your ${d.profile!.weightClass} kg class limit. For anything more than a small, slow change, talk to a qualified dietitian.`) : ''}`, evidence: [`${b.n} weigh-ins`] };
  }
  if (lift || /stall|plateau|stuck|progress/.test(q)) {
    const ls = lift ? [lift] : LIFTS;
    const parts = ls.map((l) => {
      const s = d.sets.filter(byLift(d.ex, l, true));
      const t = trend(s, 8, d.now);
      const p = plateau(s, l, 5, d.now);
      const best = d.records.best[l];
      const e = e1Series(s.filter((x) => x.at > d.now - 42 * DAY), 'day');
      const top = e.length ? Math.max(...e.map((x) => x.y)) : 0;
      const head = `${LIFT_NAME[l]}: best ${best ? fmt(best.kg, u) : 'none yet'}${top ? `, recent estimate ${fmt(top, u)}` : ''}. `;
      if (p) return `${head}No new best estimate for ${p.weeks} weeks. ${p.volumeChange !== null ? `Volume is ${pct(p.volumeChange)} on the month before. ` : ''}${p.rpeChange !== null && p.rpeChange > 0.4 ? 'RPE has risen at the same weights, which looks more like fatigue than a lack of work: try a lighter week first.' : 'RPE is steady, so more or different work is worth trying: a 3–4 week block of higher reps, a close variation, or one more weekly exposure.'}`;
      return head + (t.verdict === 'unknown' ? `I need at least four sessions over three weeks to judge progress (${t.n} so far).` : t.verdict === 'rising' ? `Rising about ${fmt(r1(t.perWeek), u)} a week.` : t.verdict === 'falling' ? `Down ${Math.abs(Math.round(t.pct))}% over ${t.weeks} weeks. Check sleep, effort on top sets and whether you are deep in a volume block.` : 'Holding steady.');
    });
    return { text: parts.join('\n\n'), evidence: ls.map((l) => `${LIFT_NAME[l]}: ${new Set(d.sets.filter(byLift(d.ex, l, true)).map((s) => s.workout.id)).size} sessions logged`) };
  }
  if (/dots|wilks|score|gl\b|relative/.test(q)) {
    const bw = bwStats(Object.values(d.db.bodyweight), d.now).latest?.kg ?? d.profile?.bodyweightKg;
    if (!bw || !d.profile?.sex || !d.records.total) return { text: 'I need your bodyweight, scoring category and all three bests for that.', evidence: [] };
    return { text: `${fmt(d.records.total, u)} at ${fmt(bw, u)} is ${dots(d.profile.sex, bw, d.records.total).toFixed(1)} DOTS.`, evidence: ['Best completed lifts, which may be from different days'] };
  }
  if (/how|going|summary|analy|report|week|month|overview|help/.test(q)) {
    const ins = insights(d).slice(0, 4);
    const r = report(d, 'week');
    return { text: `${r.summary.join(' ')}${ins.length ? `\n\n${list(ins.map((i) => `${i.title}. ${i.text}`))}` : ''}`, evidence: ins.flatMap((i) => i.evidence).slice(0, 5) };
  }
  return { text: 'I can answer from your log about progress, plateaus, volume, effort, recovery, working weights, weak points, goals, bodyweight and competition attempts. Which of those would help?', evidence: [] };
}

/** What is sent to the cloud coach, only if the user allows it: summaries, no name, email, photo or notes. */
export function cloudContext(d: CoachData) {
  const p = Object.values(d.db.programs).find((x) => x.active);
  const recent = [...new Map(since(d, 35).map((s) => [s.workout.id, s.workout])).values()].slice(-14);
  return {
    today: ymd(d.now), unit: d.unit, formula: d.prefs.formula,
    athlete: { sex: d.profile?.sex, age: d.profile?.birthYear ? new Date(d.now).getFullYear() - d.profile.birthYear : undefined, experience: d.profile?.experience, goals: d.profile?.goals, weightClass: d.profile?.weightClass, coachingStyle: d.profile?.coaching },
    bests: Object.fromEntries(LIFTS.map((l) => [l, d.records.best[l] ? { kg: d.records.best[l]!.kg, source: d.records.best[l]!.source, date: d.records.best[l]!.date } : null])),
    estimates: Object.fromEntries(LIFTS.map((l) => { const t = trend(d.sets.filter(byLift(d.ex, l, true)), 8, d.now); return [l, { bestEstimateKg: d.records.e1[l]?.kg ?? null, trend8w: t.verdict, kgPerWeek: r1(t.perWeek), sessions: t.n }]; })),
    insights: insights(d).map((i) => ({ title: i.title, text: i.text, evidence: i.evidence })),
    week: report(d, 'week').stats, month: report(d, 'month').stats,
    bodyweight: bwStats(Object.values(d.db.bodyweight), d.now),
    recovery: Object.values(d.db.recovery).filter((r) => r.date > ymd(d.now - 14 * DAY)).map((r) => ({ date: r.date, readiness: readiness(r), sleepH: r.sleepH, fatigue: r.fatigue, pain: r.pain, symptoms: r.symptoms, soreness: r.soreness })),
    program: p ? { name: p.name, week: currentWeek(p, ymd(d.now)), block: currentWeek(p, ymd(d.now)) !== null ? weekInfo(p, currentWeek(p, ymd(d.now))!).block?.name : null, days: p.days.map((x) => x.name) } : null,
    competition: nextMeet(d) ? { days: nextMeet(d)!.days, targetTotal: nextMeet(d)!.c.targetTotal, weightClass: nextMeet(d)!.c.weightClass } : null,
    sessions: recent.map((w) => ({ date: ymd(w.startedAt), name: w.name, lifts: w.exercises.map((x) => ({ exercise: d.ex[x.exerciseId]?.name ?? 'custom', sets: x.sets.filter((s) => s.done && s.kind !== 'warmup').map((s) => `${s.kg}x${s.reps}${s.rpe ? `@${s.rpe}` : ''}${s.missed ? ' missed' : ''}`) })) })),
  };
}
