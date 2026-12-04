import { describe, expect, it } from 'vitest';

import { barStats, blend, follow, hasDetail, takePatch, type Frame } from '../track';

/** A noisy frame with a ringed plate at (x, y). */
function frame(x: number, y: number, light = 1): Frame {
  const w = 160, h = 200;
  const g = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const d = Math.hypot(i - x, j - y);
      const plate = d < 14 ? (d < 4 ? 220 : d > 11 ? 190 : 40) : 90 + ((i * 7 + j * 13) % 23);
      g[j * w + i] = plate * light;
    }
  return { w, h, g };
}

describe('bar tracking', () => {
  it('follows a moving plate through a lighting change', () => {
    let at = { x: 80, y: 150 };
    let p = takePatch(frame(80, 150), 80, 150, 12);
    for (let k = 1; k <= 20; k++) {
      const x = 80 + Math.sin(k / 5) * 4, y = 150 - k * 5;
      const f = frame(x, y, 1 - k * 0.015);
      const hit = follow(f, p, at, 12);
      expect(hit.score).toBeGreaterThan(0.7);
      expect(Math.hypot(hit.x - x, hit.y - y)).toBeLessThan(2.5);
      p = blend(p, takePatch(f, hit.x, hit.y, 12));
      at = hit;
    }
  });
  it('refuses a featureless point', () => {
    expect(hasDetail(takePatch(frame(80, 150), 80, 150, 12))).toBe(true);
    expect(hasDetail(takePatch(frame(80, 150), 30, 40, 12))).toBe(false);
  });
  it('measures range, speed and repetitions', () => {
    const pts: [number, number, number][] = [];
    // Two reps: up 0.4 of the frame in 1 s, down in 1 s. Plate 0.3 of the frame, so 0.4 is 60 cm.
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 15; i++) pts.push([r * 2 + i / 15, 0.5, 0.8 - (0.4 * i) / 15]);
      for (let i = 0; i < 15; i++) pts.push([r * 2 + 1 + i / 15, 0.5, 0.4 + (0.4 * i) / 15]);
    }
    const s = barStats(pts, 0.3)!;
    expect(s.romCm).toBeGreaterThan(54);
    expect(s.romCm).toBeLessThan(62);
    expect(s.reps).toHaveLength(2);
    expect(s.reps[0].speed).toBeGreaterThan(0.5);
    expect(s.reps[0].speed).toBeLessThan(0.7);
    expect(s.driftCm).toBeLessThan(1);
    expect(barStats(pts.slice(0, 3), 0.3)).toBeNull();
  });
});
