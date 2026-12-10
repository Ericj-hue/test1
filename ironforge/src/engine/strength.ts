/** Estimated maxes and bodyweight-adjusted scores. Coefficients checked against OpenPowerlifting's published source, December 2026. */
import type { Equipment, Prefs, Sex } from './types';
import { r1, r3 } from './util';

export type FormulaName = Prefs['formula'];
export interface FormulaConfig { formula: FormulaName; customFormula: string; useRir: boolean }
type Fn = (w: number, r: number) => number;
export const FORMULAS: Record<Exclude<FormulaName, 'custom'>, { label: string; text: string; fn: Fn }> = {
  epley: { label: 'Epley', text: 'w × (1 + r ÷ 30)', fn: (w, r) => w * (1 + r / 30) },
  brzycki: { label: 'Brzycki', text: 'w × 36 ÷ (37 − r)', fn: (w, r) => (w * 36) / (37 - r) },
  lombardi: { label: 'Lombardi', text: 'w × r ^ 0.10', fn: (w, r) => w * r ** 0.1 },
};

/** A tiny calculator for the user's own formula: numbers, w, r, + - * / ^ and brackets. Never runs code. */
export function compileFormula(text: string): Fn | null {
  const src = text.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '').toLowerCase();
  if (!src || src.length > 80 || !/^[0-9.wr+\-*/^()]+$/.test(src)) return null;
  let i = 0;
  function atom(): Fn {
    const c = src[i];
    if (c === '(') {
      i++;
      const e = expr();
      if (src[i] !== ')') throw new Error('bracket');
      i++;
      return e;
    }
    if (c === '-') {
      i++;
      const e = pow();
      return (w, r) => -e(w, r);
    }
    if (c === 'w' || c === 'r') {
      i++;
      return c === 'w' ? (w) => w : (_, r) => r;
    }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i));
    if (!m) throw new Error('number');
    i += m[0].length;
    const v = Number(m[0]);
    return () => v;
  }
  function pow(): Fn {
    const a = atom();
    if (src[i] !== '^') return a;
    i++;
    const b = pow();
    return (w, r) => a(w, r) ** b(w, r);
  }
  function term(): Fn {
    let a = pow();
    while (src[i] === '*' || src[i] === '/') {
      const mul = src[i++] === '*';
      const l = a;
      const b = pow();
      a = mul ? (w, r) => l(w, r) * b(w, r) : (w, r) => l(w, r) / b(w, r);
    }
    return a;
  }
  function expr(): Fn {
    let a = term();
    while (src[i] === '+' || src[i] === '-') {
      const add = src[i++] === '+';
      const l = a;
      const b = term();
      a = add ? (w, r) => l(w, r) + b(w, r) : (w, r) => l(w, r) - b(w, r);
    }
    return a;
  }
  try {
    const f = expr();
    if (i !== src.length) return null;
    const t = f(100, 5);
    return Number.isFinite(t) && t > 0 && t < 400 ? f : null;
  } catch {
    return null;
  }
}

const compiled = new Map<string, Fn | null>();
export function formulaFn(cfg: FormulaConfig): Fn {
  if (cfg.formula !== 'custom') return FORMULAS[cfg.formula].fn;
  if (!compiled.has(cfg.customFormula)) compiled.set(cfg.customFormula, compileFormula(cfg.customFormula));
  return compiled.get(cfg.customFormula) ?? FORMULAS.epley.fn;
}

export type Reliability = 'tested' | 'high' | 'moderate' | 'low';
export const MAX_E1RM_REPS = 12;
export function reliability(reps: number): Reliability | null {
  return reps < 1 ? null : reps === 1 ? 'tested' : reps <= 5 ? 'high' : reps <= 8 ? 'moderate' : reps <= MAX_E1RM_REPS ? 'low' : null;
}
export const RELIABILITY_TEXT: Record<Reliability, string> = {
  tested: 'A single, not an estimate.',
  high: 'Estimated from 2–5 reps: usually within a few per cent.',
  moderate: 'Estimated from 6–8 reps: a rough guide.',
  low: 'Estimated from 9–12 reps: low reliability.',
};

/** Null when there are too many reps for an estimate to mean anything. */
export function e1rm(kg: number, reps: number, cfg: FormulaConfig, effort?: { rpe?: number; rir?: number }): number | null {
  if (!(kg > 0) || !Number.isInteger(reps) || reps < 1 || reps > MAX_E1RM_REPS) return null;
  let r = reps;
  if (cfg.useRir) {
    const rir = effort?.rir ?? (effort?.rpe !== undefined ? 10 - effort.rpe : 0);
    if (rir > 0 && rir <= 4) r += rir;
  }
  if (r === 1) return r3(kg);
  const v = formulaFn(cfg)(kg, r);
  return Number.isFinite(v) && v > 0 ? Math.max(kg, r1(v)) : null;
}
/** Weight for a rep target at an RPE, inverting the chosen formula. */
export function loadFor(max: number, reps: number, rpe: number, cfg: FormulaConfig): number {
  const r = reps + Math.max(0, 10 - rpe);
  if (r <= 1) return max;
  const f = formulaFn(cfg);
  let lo = 0;
  let hi = max;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid, r) > max) hi = mid;
    else lo = mid;
  }
  return lo;
}

// --- Scores ----------------------------------------------------------------------

export const SCORE_VERSIONS = {
  dots: 'DOTS (BVDK, 2019)',
  wilks: 'Wilks (original coefficients)',
  wilks2: 'Wilks-2 (March 2020)',
  gl: 'IPF GL (since 1 May 2020)',
} as const;
export type ScoreName = keyof typeof SCORE_VERSIONS;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Coefficients from the constant term upwards. */
const poly = (c: number[], x: number) => c.reduceRight((a, k) => a * x + k, 0);
const ok = (bw: number, total: number) => bw > 0 && total > 0;

export function dots(sex: Sex, bw: number, total: number): number {
  if (!ok(bw, total)) return 0;
  return sex === 'male'
    ? (500 / poly([-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093], clamp(bw, 40, 210))) * total
    : (500 / poly([-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706], clamp(bw, 40, 150))) * total;
}
export function wilks(sex: Sex, bw: number, total: number): number {
  if (!ok(bw, total)) return 0;
  return sex === 'male'
    ? (500 / poly([-216.0475144, 16.2606339, -0.002388645, -0.00113732, 7.01863e-6, -1.291e-8], clamp(bw, 40, 201.9))) * total
    : (500 / poly([594.31747775582, -27.23842536447, 0.82112226871, -0.00930733913, 0.00004731582, -0.00000009054], clamp(bw, 26.51, 154.53))) * total;
}
export function wilks2(sex: Sex, bw: number, total: number): number {
  if (!ok(bw, total)) return 0;
  return sex === 'male'
    ? (600 / poly([47.4617885411949, 8.47206137941125, 0.073694103462609, -0.00139583381094385, 0.00000707665973070743, -0.0000000120804336482315], clamp(bw, 40, 200.95))) * total
    : (600 / poly([-125.425539779509, 13.7121941940668, -0.0330725063103405, -0.0010504000506583, 0.00000938773881462799, -0.000000023334613884954], clamp(bw, 40, 150.95))) * total;
}
const GL: Record<string, [number, number, number]> = {
  'sbd-male-raw': [1199.72839, 1025.18162, 0.00921],
  'sbd-male-single': [1236.25115, 1449.21864, 0.01644],
  'sbd-female-raw': [610.32796, 1045.59282, 0.03048],
  'sbd-female-single': [758.63878, 949.31382, 0.02435],
  'bench-male-raw': [320.98041, 281.40258, 0.01008],
  'bench-male-single': [381.22073, 733.79378, 0.02398],
  'bench-female-raw': [142.40398, 442.52671, 0.04724],
  'bench-female-single': [221.82209, 357.00377, 0.02937],
};
/** The IPF defines classic and single-ply only; wraps and multi-ply reuse the nearest. Not defined under 35 kg. */
export function ipfGl(sex: Sex, bw: number, total: number, equipment: Equipment = 'raw', event: 'sbd' | 'bench' = 'sbd'): number {
  if (!ok(bw, total) || bw < 35) return 0;
  const [a, b, c] = GL[`${event}-${sex}-${equipment === 'raw' || equipment === 'wraps' ? 'raw' : 'single'}`];
  return total * Math.max(0, 100 / (a - b * Math.exp(-c * bw)));
}
export function score(name: ScoreName, sex: Sex, bw: number, total: number, equipment: Equipment = 'raw'): number {
  return name === 'dots' ? dots(sex, bw, total) : name === 'wilks' ? wilks(sex, bw, total) : name === 'wilks2' ? wilks2(sex, bw, total) : ipfGl(sex, bw, total, equipment);
}
export const relative = (kg: number, bw: number) => (bw > 0 ? kg / bw : 0);
