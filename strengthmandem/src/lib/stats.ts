/** Small, dependency-free statistics used by the analytics, VBT and experiment code. */

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN;
}

/** Sample standard deviation (n − 1). */
export function sd(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Coefficient of variation in percent. */
export function cv(xs: number[]): number {
  return (sd(xs) / mean(xs)) * 100;
}

export interface Regression {
  slope: number;
  intercept: number;
  r2: number;
  n: number;
  /** Residual standard error. */
  se: number;
  xMean: number;
  sxx: number;
}

/** Ordinary least squares y = intercept + slope·x. Needs two distinct x values. */
export function linearRegression(points: { x: number; y: number }[]): Regression | null {
  const n = points.length;
  if (n < 2) return null;
  const xMean = mean(points.map((p) => p.x));
  const yMean = mean(points.map((p) => p.y));
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - xMean) ** 2;
    sxy += (p.x - xMean) * (p.y - yMean);
    syy += (p.y - yMean) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = yMean - slope * xMean;
  const sse = points.reduce((s, p) => s + (p.y - (intercept + slope * p.x)) ** 2, 0);
  const r2 = syy === 0 ? 1 : 1 - sse / syy;
  const se = n > 2 ? Math.sqrt(sse / (n - 2)) : NaN;
  return { slope, intercept, r2, n, se, xMean, sxx };
}

/** Half-width of the prediction interval for a new observation at x. */
export function predictionHalfWidth(reg: Regression, x: number, confidence: 0.8 | 0.95 = 0.95): number {
  if (!Number.isFinite(reg.se) || reg.n < 3) return NaN;
  const t = tCritical(reg.n - 2, confidence);
  return t * reg.se * Math.sqrt(1 + 1 / reg.n + (x - reg.xMean) ** 2 / reg.sxx);
}

const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
const T80 = [3.078, 1.886, 1.638, 1.533, 1.476, 1.44, 1.415, 1.397, 1.383, 1.372, 1.363, 1.356, 1.35, 1.345, 1.341, 1.337, 1.333, 1.33, 1.328, 1.325, 1.323, 1.321, 1.319, 1.318, 1.316, 1.315, 1.314, 1.313, 1.311, 1.31];

/** Two-sided Student t critical value (table up to 30 df, normal beyond). */
export function tCritical(df: number, confidence: 0.8 | 0.95 = 0.95): number {
  const table = confidence === 0.95 ? T95 : T80;
  if (df < 1) return NaN;
  const d = Math.floor(df);
  if (d <= 30) return table[d - 1];
  return confidence === 0.95 ? 1.96 : 1.282;
}

export interface GroupComparison {
  a: { n: number; mean: number; sd: number };
  b: { n: number; mean: number; sd: number };
  difference: number;
  /** 95% confidence interval of b − a (Welch). */
  ci: [number, number] | null;
  /** Hedges' g (bias-corrected standardized difference). */
  hedgesG: number | null;
  df: number | null;
}

/** Compare two groups of observations (b − a) with Welch's interval and Hedges' g. */
export function compareGroups(a: number[], b: number[]): GroupComparison {
  const ga = { n: a.length, mean: mean(a), sd: sd(a) };
  const gb = { n: b.length, mean: mean(b), sd: sd(b) };
  const difference = gb.mean - ga.mean;
  let ci: [number, number] | null = null;
  let hedgesG: number | null = null;
  let df: number | null = null;
  if (ga.n >= 2 && gb.n >= 2) {
    const va = ga.sd ** 2 / ga.n;
    const vb = gb.sd ** 2 / gb.n;
    const se = Math.sqrt(va + vb);
    if (se > 0) {
      df = (va + vb) ** 2 / (va ** 2 / (ga.n - 1) + vb ** 2 / (gb.n - 1));
      const t = tCritical(df);
      ci = [difference - t * se, difference + t * se];
    }
    const pooled = Math.sqrt(((ga.n - 1) * ga.sd ** 2 + (gb.n - 1) * gb.sd ** 2) / (ga.n + gb.n - 2));
    if (pooled > 0) {
      const correction = 1 - 3 / (4 * (ga.n + gb.n) - 9);
      hedgesG = (difference / pooled) * correction;
    }
  }
  return { a: ga, b: gb, difference, ci, hedgesG, df };
}

export function describeEffect(g: number | null): string {
  if (g === null || !Number.isFinite(g)) return 'not computable';
  const m = Math.abs(g);
  if (m < 0.2) return 'trivial';
  if (m < 0.5) return 'small';
  if (m < 0.8) return 'moderate';
  return 'large';
}
