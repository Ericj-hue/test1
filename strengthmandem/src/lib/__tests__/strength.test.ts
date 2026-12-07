import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLATES_KG,
  dots,
  estimate1RM,
  estimate1RMFromRpe,
  fromKg,
  ipfGl,
  percentTable,
  plateLoadout,
  rpePercent,
  rpeToRir,
  toKg,
  tonnage,
  trainingMax,
  volume,
  warmupSets,
  weightForReps,
  wilks,
} from '../strength';

describe('1RM formulas', () => {
  it('returns the weight for a single', () => {
    for (const f of ['epley', 'brzycki', 'lombardi'] as const) expect(estimate1RM(200, 1, f)).toBe(200);
  });
  it('Epley: 100 × 5 = 116.7', () => expect(estimate1RM(100, 5, 'epley')).toBeCloseTo(116.667, 2));
  it('Brzycki: 100 × 5 = 112.5', () => expect(estimate1RM(100, 5, 'brzycki')).toBeCloseTo(112.5, 2));
  it('Lombardi: 100 × 5 = 117.5', () => expect(estimate1RM(100, 5, 'lombardi')).toBeCloseTo(117.46, 1));
  it('Brzycki is undefined at 37 reps', () => expect(estimate1RM(50, 37, 'brzycki')).toBeNaN());
  it('rejects invalid input', () => {
    expect(estimate1RM(0, 5)).toBe(0);
    expect(estimate1RM(100, 0)).toBe(0);
  });
  it('weightForReps is the inverse', () => {
    for (const f of ['epley', 'brzycki', 'lombardi'] as const)
      expect(weightForReps(estimate1RM(140, 6, f), 6, f)).toBeCloseTo(140, 6);
  });
});

describe('RPE', () => {
  it('1 rep at RPE 10 is 100%', () => expect(rpePercent(1, 10)).toBe(100));
  it('3 reps at RPE 8 is 86.3%', () => expect(rpePercent(3, 8)).toBe(86.3));
  it('5 reps at RPE 9 matches 4 reps at RPE 8 shift pattern', () => expect(rpePercent(5, 9)).toBe(rpePercent(4, 8)));
  it('out of range returns null', () => {
    expect(rpePercent(11, 8)).toBeNull();
    expect(rpePercent(3, 5)).toBeNull();
  });
  it('estimates 1RM from RPE', () => expect(estimate1RMFromRpe(172.6, 3, 8)).toBeCloseTo(200, 0));
  it('RIR from RPE', () => {
    expect(rpeToRir(8)).toBe(2);
    expect(rpeToRir(10)).toBe(0);
  });
});

describe('relative strength', () => {
  it('DOTS: 700 kg at 100 kg male ≈ 430.9', () => expect(dots(700, 100, 'male')).toBeCloseTo(430.9, 0));
  it('DOTS clamps bodyweight', () => expect(dots(500, 250, 'male')).toBeCloseTo(dots(500, 210, 'male'), 6));
  it('DOTS female 400 kg at 60 kg is plausible', () => {
    const s = dots(400, 60, 'female');
    expect(s).toBeGreaterThan(420);
    expect(s).toBeLessThan(470);
  });
  it('Wilks: coefficient at 100 kg male ≈ 0.6083', () => expect(wilks(1, 100, 'male') * 1).toBeCloseTo(0.6083, 3));
  it('IPF GL classic: 700 kg at 100 kg male ≈ 88.4', () => expect(ipfGl(700, 100, 'male')).toBeCloseTo(88.4, 0));
  it('IPF GL bench differs from full power', () => expect(ipfGl(200, 100, 'male', 'classic-bench')).not.toBeCloseTo(ipfGl(200, 100, 'male'), 0));
});

describe('plates', () => {
  it('loads 140 kg on a 20 kg bar', () => {
    const r = plateLoadout(140, 20, DEFAULT_PLATES_KG);
    expect(r.perSide).toEqual([25, 25, 10]);
    expect(r.loaded).toBe(140);
    expect(r.remainder).toBe(0);
  });
  it('reports the remainder when the target cannot be loaded exactly', () => {
    const r = plateLoadout(101.2, 20, DEFAULT_PLATES_KG);
    expect(r.perSide).toEqual([25, 15, 0.5]);
    expect(r.loaded).toBe(101);
    expect(r.remainder).toBe(0.2);
  });
  it('respects plate counts', () => {
    const r = plateLoadout(220, 20, [{ weight: 25, count: 2 }, { weight: 20, count: 4 }]);
    expect(r.perSide).toEqual([25, 20, 20]);
    expect(r.loaded).toBe(150);
  });
  it('handles targets below the bar', () => expect(plateLoadout(10, 20, DEFAULT_PLATES_KG).perSide).toEqual([]));
  it('includes collars', () => expect(plateLoadout(65, 20, DEFAULT_PLATES_KG, 5).perSide).toEqual([20]));
});

describe('warm-up, percentages, volume', () => {
  it('warm-up ramps upward below the working weight', () => {
    const sets = warmupSets(200, 20, 2.5);
    expect(sets[0]).toMatchObject({ weight: 20, reps: 10 });
    for (let i = 1; i < sets.length; i++) expect(sets[i].weight).toBeGreaterThan(sets[i - 1].weight);
    expect(sets[sets.length - 1].weight).toBeLessThan(200);
    expect(sets.map((s) => s.weight)).toEqual([20, 80, 120, 150, 170, 185]);
  });
  it('training max', () => expect(trainingMax(200)).toBe(180));
  it('percent table rounds to increment', () => expect(percentTable(203, 2.5, 90, 100, 5)).toEqual([{ percent: 100, weight: 202.5 }, { percent: 95, weight: 192.5 }, { percent: 90, weight: 182.5 }]));
  it('tonnage and volume', () => {
    const sets = [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }, { weight: 0, reps: 10 }];
    expect(tonnage(sets)).toBe(1000);
    expect(volume(sets)).toEqual({ sets: 3, reps: 20, tonnage: 1000 });
  });
  it('unit conversion round-trips', () => {
    expect(toKg(225, 'lb')).toBeCloseTo(102.06, 2);
    expect(fromKg(toKg(315, 'lb'), 'lb')).toBeCloseTo(315, 9);
  });
});
