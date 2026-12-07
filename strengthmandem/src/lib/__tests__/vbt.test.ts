import { describe, expect, it } from 'vitest';

import { compareGroups, linearRegression, tCritical } from '../stats';
import { compareWithBaseline, gravityPower, loadVelocityProfile, meanVelocity, repAtThreshold, timingRelativeError, velocityLoss } from '../vbt';

describe('velocity loss', () => {
  it('matches the specification example (0.55 → 0.38 = 30.9%)', () => expect(velocityLoss([0.55, 0.5, 0.45, 0.38])).toBeCloseTo(30.9, 1));
  it('uses the fastest rep by default', () => expect(velocityLoss([0.5, 0.6, 0.45])).toBeCloseTo(25, 6));
  it('first-rep mode', () => expect(velocityLoss([0.5, 0.6, 0.45], 'first')).toBeCloseTo(10, 6));
  it('needs two reps', () => expect(velocityLoss([0.5])).toBeNull());
  it('finds the rep at a threshold', () => {
    expect(repAtThreshold([0.6, 0.58, 0.52, 0.47], 20)).toBe(3);
    expect(repAtThreshold([0.6, 0.58], 20)).toBeNull();
  });
});

describe('velocity, power, timing', () => {
  it('mean velocity', () => expect(meanVelocity(0.6, 1.2)).toBe(0.5));
  it('rejects zero duration', () => expect(meanVelocity(0.6, 0)).toBeNull());
  it('timing error at 30 fps over 1 s ≈ 3.3%', () => expect(timingRelativeError(1, 30)).toBeCloseTo(0.0333, 3));
  it('gravity power = m·g·v', () => expect(gravityPower(100, 0.5)).toBeCloseTo(490.5, 6));
});

describe('load-velocity profile', () => {
  const pts = [60, 80, 100, 120, 140].map((load) => ({ load, velocity: 1.3 - 0.0065 * load }));
  it('fits a perfect line and finds the MVT load', () => {
    const p = loadVelocityProfile(pts, 0.3)!;
    expect(p.regression.slope).toBeCloseTo(-0.0065, 6);
    expect(p.regression.r2).toBeCloseTo(1, 6);
    expect(p.estimated1RM).toBeCloseTo(153.85, 1);
    expect(p.predict(100)).toBeCloseTo(0.65, 6);
  });
  it('refuses with fewer than three distinct loads', () => expect(loadVelocityProfile(pts.slice(0, 2), 0.3)).toBeNull());
  it('refuses a narrow load spread', () => expect(loadVelocityProfile([100, 102, 104].map((l) => ({ load: l, velocity: 0.5 - (l - 100) * 0.01 })), 0.3)).toBeNull());
  it('refuses a positive slope', () => expect(loadVelocityProfile([60, 100, 140].map((l) => ({ load: l, velocity: 0.2 + l * 0.001 })), 0.3)).toBeNull());
  it('baseline comparison uses similar loads only', () => {
    const r = compareWithBaseline({ load: 100, velocity: 0.55 }, [{ load: 100, velocity: 0.5 }, { load: 103, velocity: 0.5 }, { load: 140, velocity: 0.3 }])!;
    expect(r.n).toBe(2);
    expect(r.differencePercent).toBeCloseTo(10, 6);
  });
});

describe('statistics', () => {
  it('regression needs distinct x', () => expect(linearRegression([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull());
  it('t critical values', () => {
    expect(tCritical(10)).toBe(2.228);
    expect(tCritical(100)).toBe(1.96);
  });
  it('group comparison: difference, CI and effect size', () => {
    const r = compareGroups([10, 11, 12, 13], [12, 13, 14, 15]);
    expect(r.difference).toBe(2);
    expect(r.ci![0]).toBeLessThan(2);
    expect(r.ci![1]).toBeGreaterThan(2);
    expect(r.hedgesG).toBeGreaterThan(1);
  });
});
