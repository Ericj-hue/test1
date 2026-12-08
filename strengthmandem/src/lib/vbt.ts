/**
 * Velocity-based training. Velocities come either from a VBT device the athlete
 * entered by hand, or from video timing / manual bar tracking. Both are
 * estimates; the source is stored with every value and shown with it.
 */
import { linearRegression, predictionHalfWidth, type Regression } from './stats';

export const GRAVITY = 9.81;

/** Default minimum velocity threshold (m/s) per lift: literature averages, editable in settings. */
export const DEFAULT_MVT: Record<string, number> = { squat: 0.3, bench: 0.17, deadlift: 0.15 };

export type VelocityLossMode = 'fastest' | 'first';

/**
 * Velocity loss in percent within a set: from the fastest (or first) rep to
 * the last rep. Returns null with fewer than two reps.
 */
export function velocityLoss(velocities: number[], mode: VelocityLossMode = 'fastest'): number | null {
  const v = velocities.filter((x) => x > 0);
  if (v.length < 2) return null;
  const reference = mode === 'fastest' ? Math.max(...v) : v[0];
  return ((reference - v[v.length - 1]) / reference) * 100;
}

/** Index of the first rep at which the loss threshold is reached, or null. */
export function repAtThreshold(velocities: number[], thresholdPercent: number): number | null {
  let best = 0;
  for (let i = 0; i < velocities.length; i++) {
    best = Math.max(best, velocities[i]);
    if (best > 0 && ((best - velocities[i]) / best) * 100 >= thresholdPercent) return i;
  }
  return null;
}

/** Mean velocity (m/s) from displacement (m) and duration (s). */
export function meanVelocity(displacementM: number, durationS: number): number | null {
  if (!(displacementM > 0) || !(durationS > 0)) return null;
  return displacementM / durationS;
}

/**
 * Uncertainty of a timed velocity. Each boundary is placed on a video frame,
 * so each is off by up to half a frame; the duration is off by up to one frame.
 * Returns the relative error (0.1 = ±10%).
 */
export function timingRelativeError(durationS: number, fps: number): number | null {
  if (!(durationS > 0) || !(fps > 0)) return null;
  return 1 / fps / durationS;
}

/**
 * Mean concentric power against gravity only: P = m·g·v. It leaves out the
 * work done accelerating the bar, so it under-states peak power; the UI says so.
 */
export function gravityPower(massKg: number, meanVelocityMs: number): number | null {
  if (!(massKg > 0) || !(meanVelocityMs > 0)) return null;
  return massKg * GRAVITY * meanVelocityMs;
}

export interface LoadVelocityPoint {
  load: number;
  velocity: number;
  date?: string;
}

export interface LoadVelocityProfile {
  regression: Regression;
  /** Load at which the line reaches the minimum velocity threshold. */
  estimated1RM: number | null;
  /** 95% prediction band on the load estimate, if computable. */
  estimated1RMRange: [number, number] | null;
  /** Velocity predicted at a load. */
  predict: (load: number) => number;
  /** Load predicted for a target velocity. */
  loadAt: (velocity: number) => number | null;
  quality: 'good' | 'fair' | 'poor';
  issues: string[];
}

/**
 * Requirements before a load-velocity line is shown:
 * at least 3 sets at 3 distinct loads, a load spread of at least 20% of the
 * heaviest load, and a negative slope (heavier is slower).
 */
export function loadVelocityProfile(points: LoadVelocityPoint[], mvt: number): LoadVelocityProfile | null {
  const valid = points.filter((p) => p.load > 0 && p.velocity > 0);
  const distinct = new Set(valid.map((p) => Math.round(p.load * 2) / 2));
  if (valid.length < 3 || distinct.size < 3) return null;
  const loads = valid.map((p) => p.load);
  const maxLoad = Math.max(...loads);
  const spread = maxLoad - Math.min(...loads);
  if (spread < 0.2 * maxLoad) return null;
  const regression = linearRegression(valid.map((p) => ({ x: p.load, y: p.velocity })));
  if (!regression || regression.slope >= 0) return null;

  const predict = (load: number) => regression.intercept + regression.slope * load;
  const loadAt = (velocity: number) => (velocity - regression.intercept) / regression.slope;
  const est = loadAt(mvt);
  const estimated1RM = est > maxLoad * 0.8 && est < maxLoad * 2 ? est : null;

  let estimated1RMRange: [number, number] | null = null;
  if (estimated1RM !== null) {
    const half = predictionHalfWidth(regression, estimated1RM);
    if (Number.isFinite(half)) {
      const dLoad = Math.abs(half / regression.slope);
      estimated1RMRange = [estimated1RM - dLoad, estimated1RM + dLoad];
    }
  }

  const issues: string[] = [];
  if (regression.r2 < 0.8) issues.push(`Weak fit (R² ${regression.r2.toFixed(2)}): velocities vary a lot at similar loads.`);
  if (valid.length < 6) issues.push(`Only ${valid.length} sets; more sets across loads make the line steadier.`);
  if (estimated1RM === null) issues.push('The line does not reach the minimum velocity threshold within a plausible range.');
  if (estimated1RM !== null && estimated1RM > maxLoad * 1.25)
    issues.push('The 1RM is extrapolated far beyond the heaviest recorded load.');
  const quality = regression.r2 >= 0.9 && valid.length >= 6 ? 'good' : regression.r2 >= 0.8 ? 'fair' : 'poor';

  return { regression, estimated1RM, estimated1RMRange, predict, loadAt, quality, issues };
}

/**
 * Compare today's velocity at a load with the athlete's baseline at similar
 * loads (±tolerance %). Returns null when there is no baseline.
 */
export function compareWithBaseline(
  today: LoadVelocityPoint,
  history: LoadVelocityPoint[],
  tolerancePercent = 5,
): { baseline: number; n: number; differencePercent: number } | null {
  const similar = history.filter((p) => Math.abs(p.load - today.load) <= (today.load * tolerancePercent) / 100);
  if (similar.length < 2) return null;
  const baseline = similar.reduce((s, p) => s + p.velocity, 0) / similar.length;
  return { baseline, n: similar.length, differencePercent: ((today.velocity - baseline) / baseline) * 100 };
}
