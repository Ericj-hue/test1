/**
 * Measurements from a lifting video, based on marks the athlete places on
 * frames (rep boundaries, bar positions, calibration, joint points).
 * All values are 2D estimates from a single camera.
 */
import { mean, sd } from './stats';
import type { AngleMeasure, RepMarks, TrackPoint, VideoAnalysis } from './types';
import { gravityPower, timingRelativeError } from './vbt';

export interface RepMetrics {
  index: number;
  duration: number;
  eccentric: number;
  concentric: number;
  romM: number | null;
  romSource: 'entered' | 'tracked' | null;
  meanVelocity: number | null;
  peakVelocity: number | null;
  /** ± relative timing error from frame rate. */
  velocityError: number | null;
  power: number | null;
  confidence: Confidence;
}

export type Confidence = { level: 'high' | 'medium' | 'low' | 'none'; reasons: string[] };

export function validRep(r: RepMarks): boolean {
  return r.start < r.bottom && r.bottom < r.end;
}

/** Bar points inside a time window, sorted. */
export function pointsBetween(path: TrackPoint[], from: number, to: number): TrackPoint[] {
  return path.filter((p) => p.t >= from - 1e-6 && p.t <= to + 1e-6).sort((a, b) => a.t - b.t);
}

/** Metres per normalised unit, from the calibration reference. */
export function metersPerUnit(a: VideoAnalysis): number | null {
  const c = a.calibration;
  if (!c || !(c.length > 0) || !(c.meters > 0)) return null;
  return c.meters / c.length;
}

/** Vertical travel (m) of the bar during the concentric phase, from tracked points. */
export function trackedRom(a: VideoAnalysis, rep: RepMarks): number | null {
  const scale = metersPerUnit(a);
  const pts = pointsBetween(a.barPath, rep.bottom, rep.end);
  if (!scale || pts.length < 2) return null;
  const ys = pts.map((p) => p.y);
  return (Math.max(...ys) - Math.min(...ys)) * scale;
}

/** Fastest segment velocity between consecutive tracked points (m/s). */
export function trackedPeakVelocity(a: VideoAnalysis, rep: RepMarks): number | null {
  const scale = metersPerUnit(a);
  const pts = pointsBetween(a.barPath, rep.bottom, rep.end);
  if (!scale || pts.length < 3) return null;
  let peak = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = pts[i].t - pts[i - 1].t;
    if (dt <= 0) continue;
    peak = Math.max(peak, (Math.abs(pts[i].y - pts[i - 1].y) * scale) / dt);
  }
  return peak || null;
}

export function repMetrics(a: VideoAnalysis): RepMetrics[] {
  return a.reps.filter(validRep).map((rep, index) => {
    const eccentric = rep.bottom - rep.start;
    const concentric = rep.end - rep.bottom;
    const tracked = trackedRom(a, rep);
    const romM = rep.romM ?? tracked;
    const romSource = rep.romM != null ? (rep.romSource ?? 'entered') : tracked != null ? 'tracked' : null;
    const meanVelocity = romM && concentric > 0 ? romM / concentric : null;
    const velocityError = meanVelocity ? timingRelativeError(concentric, a.fps) : null;
    const reasons: string[] = [];
    if (!romM) reasons.push('No bar displacement: enter the range of motion or calibrate and track the bar.');
    if (a.fps < 50) reasons.push(`${a.fps} fps limits timing precision to about ±${Math.round(1000 / a.fps)} ms.`);
    if (a.angle !== 'side') reasons.push('Vertical travel is most accurate from a side view, level with the bar.');
    if (romSource === 'tracked' && pointsBetween(a.barPath, rep.bottom, rep.end).length < 5) reasons.push('Fewer than five tracked points in this rep.');
    if (velocityError && velocityError > 0.1) reasons.push('Short concentric relative to the frame interval.');
    const level: Confidence['level'] = !meanVelocity ? 'none' : reasons.length === 0 ? 'high' : reasons.length === 1 ? 'medium' : 'low';
    return {
      index,
      duration: rep.end - rep.start,
      eccentric,
      concentric,
      romM: romM ?? null,
      romSource,
      meanVelocity,
      peakVelocity: trackedPeakVelocity(a, rep),
      velocityError,
      power: a.weightKg && meanVelocity ? gravityPower(a.weightKg, meanVelocity) : null,
      confidence: { level, reasons },
    };
  });
}

export interface BarPathSummary {
  horizontalM: number | null;
  verticalM: number | null;
  travelM: number | null;
  /** Horizontal drift range in normalised units when there is no calibration. */
  horizontalUnits: number;
  points: number;
  calibrated: boolean;
}

export function barPathSummary(a: VideoAnalysis, from?: number, to?: number): BarPathSummary {
  const pts = from != null && to != null ? pointsBetween(a.barPath, from, to) : [...a.barPath].sort((x, y) => x.t - y.t);
  const scale = metersPerUnit(a);
  if (pts.length < 2) return { horizontalM: null, verticalM: null, travelM: null, horizontalUnits: 0, points: pts.length, calibrated: !!scale };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let travel = 0;
  for (let i = 1; i < pts.length; i++) travel += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const h = Math.max(...xs) - Math.min(...xs);
  const v = Math.max(...ys) - Math.min(...ys);
  return {
    horizontalM: scale ? h * scale : null,
    verticalM: scale ? v * scale : null,
    travelM: scale ? travel * scale : null,
    horizontalUnits: h,
    points: pts.length,
    calibrated: !!scale,
  };
}

/** Interior angle at the vertex b (degrees) between a–b–c. */
export function jointAngle(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (mag === 0) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

/** Angle of a segment from vertical (degrees), e.g. trunk inclination from hip to shoulder. */
export function segmentFromVertical(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return NaN;
  return (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
}

export function angleFromPoints(points: { x: number; y: number }[]): number {
  if (points.length === 3) return jointAngle(points[0], points[1], points[2]);
  if (points.length === 2) return segmentFromVertical(points[0], points[1]);
  return NaN;
}

export interface SetSummary {
  reps: number;
  meanVelocities: number[];
  velocityLoss: number | null;
  durationCv: number | null;
  firstVsLast: { concentricChange: number; velocityChange: number | null } | null;
}

export function setSummary(metrics: RepMetrics[]): SetSummary {
  const v = metrics.map((m) => m.meanVelocity).filter((x): x is number => x != null);
  const conc = metrics.map((m) => m.concentric);
  const loss = v.length >= 2 ? ((Math.max(...v) - v[v.length - 1]) / Math.max(...v)) * 100 : null;
  return {
    reps: metrics.length,
    meanVelocities: v,
    velocityLoss: loss,
    durationCv: conc.length >= 3 ? (sd(conc) / mean(conc)) * 100 : null,
    firstVsLast:
      metrics.length >= 2
        ? {
            concentricChange: ((conc[conc.length - 1] - conc[0]) / conc[0]) * 100,
            velocityChange:
              metrics[0].meanVelocity && metrics[metrics.length - 1].meanVelocity
                ? ((metrics[metrics.length - 1].meanVelocity! - metrics[0].meanVelocity) / metrics[0].meanVelocity) * 100
                : null,
          }
        : null,
  };
}

export function anglesByLabel(angles: AngleMeasure[]): Record<string, AngleMeasure[]> {
  const out: Record<string, AngleMeasure[]> = {};
  for (const a of angles) (out[a.label] ??= []).push(a);
  return out;
}
