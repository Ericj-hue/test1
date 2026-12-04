import type { Attempt, Competition, Federation, Lift, Sex } from './types';
import { LIFTS } from './types';
import { roundTo, ymd } from './util';

const ipfM = [53, 59, 66, 74, 83, 93, 105, 120];
const ipfF = [43, 47, 52, 57, 63, 69, 76, 84];
const trad = [52, 56, 60, 67.5, 75, 82.5, 90, 100, 110, 125, 140];
/** IPF classes from the 2026 rulebook. Others are common sets; check your federation and edit them if they differ. */
export const FEDERATIONS: Federation[] = [
  { id: 'ipf', modifiedAt: 0, name: 'IPF and affiliates', classesM: ipfM, classesF: ipfF, scoring: 'gl', note: '2026 rulebook. 53 kg (men) and 43 kg (women) are for sub-juniors and juniors.' },
  { id: 'trad', modifiedAt: 0, name: 'Traditional classes', classesM: trad, classesF: [44, 48, 52, 56, 60, 67.5, 75, 82.5, 90, 100, 110], scoring: 'dots', note: 'Used by many non-IPF federations. Check your own rulebook.' },
  { id: 'wilks', modifiedAt: 0, name: 'Traditional classes, Wilks-2', classesM: trad, classesF: [44, 48, 52, 56, 60, 67.5, 75, 82.5, 90, 100, 110], scoring: 'wilks2', note: 'For federations that rank by Wilks-2.' },
];
export function weightClass(f: Federation, sex: Sex, bw: number): string {
  const list = [...(sex === 'male' ? f.classesM : f.classesF)].sort((a, b) => a - b);
  const c = list.find((x) => bw <= x + 1e-9);
  return c === undefined ? `${list[list.length - 1]}+` : String(c);
}
export function classOptions(f: Federation, sex: Sex): string[] {
  const list = [...(sex === 'male' ? f.classesM : f.classesF)].sort((a, b) => a - b);
  return [...list.map(String), ...(list.length ? [`${list[list.length - 1]}+`] : [])];
}
/** Kilograms to the class limit. Negative means over. Null for the unlimited class. */
export const toLimit = (cls: string, bw: number) => (cls.endsWith('+') || !Number(cls) ? null : Number(cls) - bw);

export const emptyAttempts = (): Competition['attempts'] => ({ squat: [{}, {}, {}], bench: [{}, {}, {}], deadlift: [{}, {}, {}] });

/** Opener, second and third around a realistic day: 91%, 96% and 100% of a goal third attempt. */
export function suggestAttempts(goalThird: number): [number, number, number] {
  const a = roundTo(goalThird * 0.91, 2.5);
  const c = roundTo(goalThird, 2.5);
  let b = roundTo(goalThird * 0.96, 2.5);
  if (b <= a) b = a + 2.5;
  return [a, b, Math.max(c, b + 2.5)];
}
/** Splits a target total between the lifts in proportion to current bests. */
export function splitTarget(total: number, best: Partial<Record<Lift, number>>): Partial<Record<Lift, number>> | null {
  const s = LIFTS.reduce((a, l) => a + (best[l] ?? 0), 0);
  if (!s || LIFTS.some((l) => !best[l])) return null;
  const out: Partial<Record<Lift, number>> = {};
  for (const l of LIFTS) out[l] = roundTo((total * best[l]!) / s, 2.5);
  out.deadlift = roundTo(total - out.squat! - out.bench!, 2.5);
  return out;
}

/** Rule checks: weights in 2.5 kg steps, never going down, repeats only after a miss, order kept. */
export function attemptProblems(a: Attempt[], best?: number): { index: number; level: 'error' | 'warn'; text: string }[] {
  const out: { index: number; level: 'error' | 'warn'; text: string }[] = [];
  a.forEach((x, i) => {
    if (x.kg === undefined) {
      if (x.result) out.push({ index: i, level: 'error', text: 'Enter the weight for this attempt.' });
      return;
    }
    if (x.kg < 25 || x.kg > 600) out.push({ index: i, level: 'error', text: 'Attempts must be between 25 and 600 kg.' });
    else if (Math.round(x.kg * 10) % 25 !== 0) out.push({ index: i, level: 'warn', text: 'Usually in 2.5 kg steps (except record attempts).' });
    const p = a[i - 1];
    if (p?.kg !== undefined) {
      if (x.kg < p.kg) out.push({ index: i, level: 'error', text: 'An attempt cannot be lighter than the one before.' });
      else if (x.kg === p.kg && p.result === 'good') out.push({ index: i, level: 'error', text: 'After a good lift the weight must go up.' });
      else if (x.kg > p.kg && p.result === 'miss') out.push({ index: i, level: 'warn', text: 'You are going up after a miss.' });
      if (x.result && !p.result) out.push({ index: i, level: 'error', text: 'Record the earlier attempt first.' });
    }
    if (i === 0 && best && x.kg > best * 0.95) out.push({ index: 0, level: 'warn', text: 'Opener above 95% of your best. Most lifters open with a weight they can triple.' });
    if (i === 2 && best && x.kg > best * 1.05) out.push({ index: 2, level: 'warn', text: 'More than 5% over your best. Have a fallback ready.' });
  });
  return out;
}
export const countdown = (c: Pick<Competition, 'date'>, today = ymd(Date.now())) => Math.round((new Date(`${c.date}T12:00`).getTime() - new Date(`${today}T12:00`).getTime()) / 86400000);

export const PREP_LIST = ['Enter the meet and note the deadline', 'Check the equipment list for your federation', 'Practise commands on every lift', 'Plan your openers', 'Book travel and somewhere to stay', 'Weigh in at home a week before', 'Pack singlet, belt, shoes, socks and ID'];
