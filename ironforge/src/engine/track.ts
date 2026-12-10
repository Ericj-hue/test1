/** Follows a patch (the end of the bar) from frame to frame, and turns the path into rough bar measurements. */

export interface Frame { w: number; h: number; /** Greyscale, row by row, 0–255. */ g: Uint8Array | Uint8ClampedArray | Float32Array }
export interface Patch { r: number; v: Float32Array }

export function takePatch(f: Frame, x: number, y: number, r: number): Patch {
  const n = 2 * r + 1;
  const v = new Float32Array(n * n);
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      const X = Math.max(0, Math.min(f.w - 1, Math.round(x) + i));
      const Y = Math.max(0, Math.min(f.h - 1, Math.round(y) + j));
      v[(j + r) * n + i + r] = f.g[Y * f.w + X];
    }
  return { r, v };
}

/** Normalised cross-correlation, from -1 to 1, so lighting changes matter less. */
export function similarity(a: Float32Array, b: Float32Array): number {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length;
  mb /= b.length;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i] - ma, q = b[i] - mb;
    ab += p * q;
    aa += p * p;
    bb += q * q;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

export interface Hit { x: number; y: number; score: number }
export function follow(f: Frame, p: Patch, at: { x: number; y: number }, reach: number): Hit {
  let best: Hit = { x: at.x, y: at.y, score: -1 };
  const tryAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
    const score = similarity(p.v, takePatch(f, x, y, p.r).v);
    if (score > best.score) best = { x, y, score };
  };
  for (let dy = -reach; dy <= reach; dy += 2) for (let dx = -reach; dx <= reach; dx += 2) tryAt(Math.round(at.x) + dx, Math.round(at.y) + dy);
  const c = { ...best };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tryAt(c.x + dx, c.y + dy);
  return best;
}
/** Slowly adapts the patch, so turning plates and changing light do not lose it. */
export function blend(p: Patch, q: Patch, k = 0.08): Patch {
  const v = new Float32Array(p.v.length);
  for (let i = 0; i < v.length; i++) v[i] = p.v[i] * (1 - k) + q.v[i] * k;
  return { r: p.r, v };
}

export interface BarStats { romCm: number; driftCm: number; reps: { start: number; end: number; seconds: number; speed: number; romCm: number }[] }
/**
 * points: [seconds, x, y] with x and y as fractions of the frame height (y grows downwards).
 * plateFrac: the plate's diameter as a fraction of the frame height; a full-size plate is 450 mm.
 */
export function barStats(points: [number, number, number][], plateFrac: number): BarStats | null {
  if (points.length < 5 || plateFrac <= 0) return null;
  const cm = 45 / plateFrac;
  // A short moving average removes jitter before finding turning points.
  const s = points.map((p, i) => {
    const w = points.slice(Math.max(0, i - 1), i + 2);
    return [p[0], w.reduce((a, q) => a + q[1], 0) / w.length, w.reduce((a, q) => a + q[2], 0) / w.length] as [number, number, number];
  });
  const ys = s.map((p) => p[2]);
  const xs = s.map((p) => p[1]);
  const rom = Math.max(...ys) - Math.min(...ys);
  const reps: BarStats['reps'] = [];
  let low = s[0];
  let high = s[0];
  for (const p of s) {
    if (high === low ? p[2] >= low[2] : p[2] > high[2] + rom * 0.3) {
      // Going down again: the last climb is finished.
      if (low[2] - high[2] > rom * 0.5 && high[0] > low[0]) push();
      low = p;
      high = p;
    } else if (p[2] < high[2]) high = p;
  }
  if (low[2] - high[2] > rom * 0.5 && high[0] > low[0]) push();
  function push() {
    const seconds = high[0] - low[0];
    const d = (low[2] - high[2]) * cm;
    reps.push({ start: low[0], end: high[0], seconds, speed: d / 100 / seconds, romCm: d });
  }
  return { romCm: rom * cm, driftCm: (Math.max(...xs) - Math.min(...xs)) * cm, reps };
}

/** Whether a patch has enough detail to be followed: a plain wall or floor has not. */
export function hasDetail(p: Patch): boolean {
  const m = p.v.reduce((a, b) => a + b, 0) / p.v.length;
  return Math.sqrt(p.v.reduce((a, b) => a + (b - m) ** 2, 0) / p.v.length) > 14;
}
