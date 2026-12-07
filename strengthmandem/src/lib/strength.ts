/**
 * Strength calculations. Every formula here is documented with its source and
 * its known limits; the UI labels results as estimates where they are estimates.
 */

export type OneRmFormula = 'epley' | 'brzycki' | 'lombardi';
export type Sex = 'male' | 'female';

export const FORMULAS: Record<OneRmFormula, { name: string; expression: string; note: string }> = {
  epley: {
    name: 'Epley',
    expression: '1RM = w × (1 + r / 30)',
    note: 'Most used for 2–10 reps. Tends to over-estimate at high reps.',
  },
  brzycki: {
    name: 'Brzycki',
    expression: '1RM = w × 36 / (37 − r)',
    note: 'Reliable up to about 10 reps; undefined at 37 reps and unstable well before.',
  },
  lombardi: {
    name: 'Lombardi',
    expression: '1RM = w × r^0.10',
    note: 'Gives lower estimates than Epley at moderate reps.',
  },
};

/** Above this many reps the estimate is not shown: no formula is reliable there. */
export const MAX_RELIABLE_REPS = 12;

/** Estimated one-repetition maximum. A single rep returns the weight itself. */
export function estimate1RM(weight: number, reps: number, formula: OneRmFormula = 'epley'): number {
  if (!(weight > 0) || !(reps >= 1)) return 0;
  if (reps === 1) return weight;
  switch (formula) {
    case 'epley':
      return weight * (1 + reps / 30);
    case 'brzycki':
      if (reps >= 37) return NaN;
      return (weight * 36) / (37 - reps);
    case 'lombardi':
      return weight * Math.pow(reps, 0.1);
  }
}

/** Reliability of a 1RM estimate from a given rep count. */
export function estimateReliability(reps: number): 'actual' | 'good' | 'fair' | 'poor' {
  if (reps <= 1) return 'actual';
  if (reps <= 5) return 'good';
  if (reps <= 10) return 'fair';
  return 'poor';
}

/** Weight that should allow `reps` reps given a 1RM (inverse of the formula). */
export function weightForReps(oneRm: number, reps: number, formula: OneRmFormula = 'epley'): number {
  if (!(oneRm > 0) || !(reps >= 1)) return 0;
  if (reps === 1) return oneRm;
  switch (formula) {
    case 'epley':
      return oneRm / (1 + reps / 30);
    case 'brzycki':
      return (oneRm * (37 - reps)) / 36;
    case 'lombardi':
      return oneRm / Math.pow(reps, 0.1);
  }
}

/* ---------------------------------------------------------------- RPE / RIR */

/**
 * RTS-style RPE chart: percentage of 1RM for reps at an RPE. The chart is one
 * sequence where each rep and each half point of RPE moves one step.
 * Reference values; individual athletes vary considerably.
 */
const RPE_SEQUENCE = [
  100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1, 79.9, 78.6, 77.4, 76.2, 75.1, 73.9,
  72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0,
];
export const RPE_VALUES = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5] as const;
export const RPE_MAX_REPS = 10;

export function rpePercent(reps: number, rpe: number): number | null {
  if (reps < 1 || reps > RPE_MAX_REPS || rpe < 6.5 || rpe > 10) return null;
  const index = Math.round((reps - 1) * 2 + (10 - rpe) * 2);
  return RPE_SEQUENCE[index] ?? null;
}

/** Reps in reserve implied by an RPE (RPE 10 = 0 RIR). */
export function rpeToRir(rpe: number): number {
  return Math.max(0, 10 - rpe);
}

/** 1RM estimate from a set with RPE, using the RPE chart. */
export function estimate1RMFromRpe(weight: number, reps: number, rpe: number): number | null {
  const pct = rpePercent(reps, rpe);
  return pct ? (weight * 100) / pct : null;
}

/* ------------------------------------------------------- relative strength */

const DOTS_COEFF: Record<Sex, number[]> = {
  male: [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093],
  female: [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706],
};
const DOTS_BW_RANGE: Record<Sex, [number, number]> = { male: [40, 210], female: [40, 150] };

/** DOTS score (2019). Bodyweight is clamped to the formula's valid range. */
export function dots(totalKg: number, bodyweightKg: number, sex: Sex): number {
  const [lo, hi] = DOTS_BW_RANGE[sex];
  const x = Math.min(hi, Math.max(lo, bodyweightKg));
  const [a, b, c, d, e] = DOTS_COEFF[sex];
  const denom = a + b * x + c * x ** 2 + d * x ** 3 + e * x ** 4;
  return (totalKg * 500) / denom;
}

const WILKS_COEFF: Record<Sex, number[]> = {
  male: [-216.0475144, 16.2606339, -0.002388645, -0.00113732, 7.01863e-6, -1.291e-8],
  female: [594.31747775582, -27.23842536447, 0.82112226871, -0.00930733913, 4.731582e-5, -9.054e-8],
};
const WILKS_BW_RANGE: Record<Sex, [number, number]> = { male: [40, 201.9], female: [26.51, 154.53] };

/** Original Wilks score (1994 coefficients). */
export function wilks(totalKg: number, bodyweightKg: number, sex: Sex): number {
  const [lo, hi] = WILKS_BW_RANGE[sex];
  const x = Math.min(hi, Math.max(lo, bodyweightKg));
  const [a, b, c, d, e, f] = WILKS_COEFF[sex];
  const denom = a + b * x + c * x ** 2 + d * x ** 3 + e * x ** 4 + f * x ** 5;
  return (totalKg * 500) / denom;
}

export type GlEvent = 'classic-powerlifting' | 'equipped-powerlifting' | 'classic-bench' | 'equipped-bench';
const GL_COEFF: Record<GlEvent, Record<Sex, [number, number, number]>> = {
  'classic-powerlifting': { male: [1199.72839, 1025.18162, 0.00921], female: [610.32796, 1045.59282, 0.03048] },
  'equipped-powerlifting': { male: [1236.25115, 1449.21864, 0.01644], female: [758.63878, 949.31382, 0.02435] },
  'classic-bench': { male: [320.98041, 281.40258, 0.01008], female: [142.40398, 442.52671, 0.04724] },
  'equipped-bench': { male: [381.22073, 733.79378, 0.02398], female: [221.82209, 357.00377, 0.02937] },
};

/** IPF GL points (2020): result × 100 / (A − B·e^(−C·bodyweight)). */
export function ipfGl(resultKg: number, bodyweightKg: number, sex: Sex, event: GlEvent = 'classic-powerlifting'): number {
  if (bodyweightKg < 35) return 0;
  const [A, B, C] = GL_COEFF[event][sex];
  return (resultKg * 100) / (A - B * Math.exp(-C * bodyweightKg));
}

/* ------------------------------------------------------------------ plates */

export interface PlateSpec {
  weight: number;
  /** Plates available in total (both sides together). */
  count: number;
}

export const DEFAULT_PLATES_KG: PlateSpec[] = [
  { weight: 25, count: 8 },
  { weight: 20, count: 4 },
  { weight: 15, count: 2 },
  { weight: 10, count: 2 },
  { weight: 5, count: 2 },
  { weight: 2.5, count: 2 },
  { weight: 1.25, count: 2 },
  { weight: 0.5, count: 2 },
  { weight: 0.25, count: 2 },
];
export const DEFAULT_PLATES_LB: PlateSpec[] = [
  { weight: 45, count: 8 },
  { weight: 35, count: 2 },
  { weight: 25, count: 2 },
  { weight: 10, count: 2 },
  { weight: 5, count: 2 },
  { weight: 2.5, count: 2 },
];

export interface PlateResult {
  perSide: number[];
  /** The weight actually loaded, which can be less than the target. */
  loaded: number;
  /** Target minus loaded. */
  remainder: number;
}

/** Plates per side for a target, largest first, limited by the plates available. */
export function plateLoadout(target: number, barWeight: number, plates: PlateSpec[], collars = 0): PlateResult {
  const perSide: number[] = [];
  let side = (target - barWeight - collars) / 2;
  if (side < 0) return { perSide, loaded: barWeight + collars, remainder: target - barWeight - collars };
  const sorted = [...plates].sort((a, b) => b.weight - a.weight);
  for (const plate of sorted) {
    let pairs = Math.floor(plate.count / 2);
    while (pairs > 0 && side >= plate.weight - 1e-9) {
      perSide.push(plate.weight);
      side -= plate.weight;
      pairs--;
    }
  }
  const loaded = barWeight + collars + 2 * perSide.reduce((s, w) => s + w, 0);
  return { perSide, loaded: round(loaded, 3), remainder: round(target - loaded, 3) };
}

/* ------------------------------------------------------- warm-up & helpers */

export function roundTo(value: number, increment: number): number {
  if (increment <= 0) return value;
  return Math.round(value / increment) * increment;
}

export function round(value: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export interface WarmupSet {
  weight: number;
  reps: number;
  percent: number;
}

/** A conventional ramp to a working weight; weights round to the loadable increment. */
export function warmupSets(working: number, barWeight: number, increment: number): WarmupSet[] {
  const steps: [number, number][] = [
    [0.4, 5],
    [0.6, 3],
    [0.75, 2],
    [0.85, 1],
    [0.92, 1],
  ];
  const sets: WarmupSet[] = [{ weight: barWeight, reps: 10, percent: round((barWeight / working) * 100, 0) }];
  for (const [pct, reps] of steps) {
    const weight = Math.max(barWeight, roundTo(working * pct, increment));
    if (weight <= sets[sets.length - 1].weight || weight >= working) continue;
    sets.push({ weight, reps, percent: Math.round(pct * 100) });
  }
  return sets;
}

/** Training max: a fixed share of the 1RM used to set working weights. */
export function trainingMax(oneRm: number, percent = 90): number {
  return (oneRm * percent) / 100;
}

export function percentTable(oneRm: number, increment: number, from = 50, to = 100, step = 5) {
  const rows: { percent: number; weight: number }[] = [];
  for (let p = to; p >= from; p -= step) rows.push({ percent: p, weight: roundTo((oneRm * p) / 100, increment) });
  return rows;
}

export interface SetLike {
  weight: number;
  reps: number;
}

/** Tonnage: Σ weight × reps. */
export function tonnage(sets: SetLike[]): number {
  return sets.reduce((sum, s) => sum + (s.weight > 0 && s.reps > 0 ? s.weight * s.reps : 0), 0);
}

/** Volume as hard sets and total reps. */
export function volume(sets: SetLike[]): { sets: number; reps: number; tonnage: number } {
  const valid = sets.filter((s) => s.reps > 0);
  return { sets: valid.length, reps: valid.reduce((s, x) => s + x.reps, 0), tonnage: tonnage(valid) };
}

/* ------------------------------------------------------------------- units */

export const KG_PER_LB = 0.45359237;
export const toKg = (value: number, unit: 'kg' | 'lb') => (unit === 'kg' ? value : value * KG_PER_LB);
export const fromKg = (kg: number, unit: 'kg' | 'lb') => (unit === 'kg' ? kg : kg / KG_PER_LB);
