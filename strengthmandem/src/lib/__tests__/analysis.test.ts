import { describe, expect, it } from 'vitest';

import { currentE1RM, e1rmHistory, forecast, loadReview, readiness, trend, velocityPoints, weeklyVolume } from '../analytics';
import { experimentReport } from '../experiments';
import { generateInsights } from '../insights';
import { ask } from '../scientist';
import type { Experiment, RecoveryEntry, TrainingSession, VideoAnalysis } from '../types';
import { angleFromPoints, barPathSummary, jointAngle, repMetrics, segmentFromVertical, setSummary } from '../video';

const NOW = new Date('2026-12-07T12:00:00');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function session(n: number, weight: number, reps: number, extra: Partial<TrainingSession> = {}, velocities?: number[]): TrainingSession {
  return {
    id: `s${n}-${weight}`,
    date: daysAgo(n),
    title: 'Squat day',
    exercises: [{ id: 'e', exerciseId: 'low-bar-squat', sets: [{ id: 'x', weight, reps, repVelocities: velocities, velocitySource: velocities ? 'device' : undefined }] }],
    ...extra,
  };
}

describe('analytics', () => {
  const sessions = [56, 49, 42, 35, 28, 21, 14, 7, 0].map((d, i) => session(d, 140 + i * 2.5, 5, { sessionRpe: 8, durationMin: 60 }));
  it('e1RM history picks the best set per session, in date order', () => {
    const h = e1rmHistory(sessions, { family: 'squat' }, 'epley');
    expect(h).toHaveLength(9);
    expect(h[0].e1rm).toBeCloseTo(163.33, 2);
  });
  it('ignores sets above 12 reps and warm-ups', () => {
    const s: TrainingSession = { id: 'w', date: daysAgo(1), title: '', exercises: [{ id: 'e', exerciseId: 'low-bar-squat', sets: [{ id: 'a', weight: 60, reps: 20 }, { id: 'b', weight: 200, reps: 1, warmup: true }] }] };
    expect(e1rmHistory([s], { family: 'squat' }, 'epley')).toHaveLength(0);
  });
  it('family filter excludes variations', () => {
    const s = { ...session(1, 100, 3), exercises: [{ id: 'e', exerciseId: 'pause-squat', sets: [{ id: 'a', weight: 100, reps: 3 }] }] };
    expect(e1rmHistory([s], { family: 'squat' }, 'epley')).toHaveLength(0);
    expect(e1rmHistory([s], { exerciseId: 'pause-squat' }, 'epley')).toHaveLength(1);
  });
  it('current e1RM is the best of the last six weeks', () => {
    const h = e1rmHistory(sessions, { family: 'squat' }, 'epley');
    expect(currentE1RM(h, NOW)!.weight).toBe(160);
  });
  it('trend in kg per week', () => {
    const t = trend(e1rmHistory(sessions, { family: 'squat' }, 'epley').map((p) => ({ date: p.date, value: p.e1rm })))!;
    expect(t.perWeek).toBeCloseTo(2.5 * (1 + 5 / 30), 1);
    expect(t.r2).toBeCloseTo(1, 3);
  });
  it('forecast needs enough data and orders scenarios', () => {
    const h = e1rmHistory(sessions, { family: 'squat' }, 'epley');
    expect(forecast(h.slice(-3), NOW)).toBeNull();
    const f = forecast(h, NOW)!;
    expect(f.scenarios).toHaveLength(3);
    for (const s of f.scenarios) {
      expect(s.conservative).toBeLessThanOrEqual(s.expected);
      expect(s.optimistic).toBeGreaterThanOrEqual(s.expected);
    }
    expect(f.scenarios[2].expected).toBeGreaterThan(f.scenarios[0].expected);
  });
  it('weekly volume sums tonnage', () => {
    const w = weeklyVolume(sessions);
    expect(w.reduce((t, x) => t + x.tonnage, 0)).toBe(sessions.reduce((t, s) => t + s.exercises[0].sets[0].weight * 5, 0));
  });
  it('load review uses session RPE × duration and flags a spike', () => {
    const spike = [...sessions, session(1, 150, 5, { sessionRpe: 9, durationMin: 90 }), session(2, 150, 5, { sessionRpe: 9, durationMin: 90 })];
    const r = loadReview(spike, NOW)!;
    expect(r.measure).toBe('session RPE × minutes');
    expect(r.ratio).toBeGreaterThan(1.3);
  });
  it('load review needs three weeks', () => expect(loadReview(sessions.slice(-2), NOW)).toBeNull());
  it('readiness needs a baseline', () => {
    const entries: RecoveryEntry[] = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, date: `2026-11-${String(20 + i).padStart(2, '0')}`, sleepH: 7 + (i % 2) * 0.5, energy: 3 + (i % 2), soreness: 2 + (i % 2) }));
    const today: RecoveryEntry = { id: 't', date: '2026-12-07', sleepH: 8.5, energy: 5, soreness: 1 };
    const r = readiness(entries, today)!;
    expect(r.score).toBeGreaterThan(60);
    expect(readiness(entries.slice(0, 3), today)).toBeNull();
  });
});

describe('video measurements', () => {
  const analysis: VideoAnalysis = {
    id: 'v', createdAt: daysAgo(0), uri: 'file://x', fps: 60, exerciseId: 'low-bar-squat', angle: 'side', weightKg: 150,
    reps: [{ id: 'r1', start: 0, bottom: 1, end: 2 }, { id: 'r2', start: 3, bottom: 4, end: 5.2, romM: 0.5 }],
    barPath: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((t) => ({ t, x: 0.5, y: t <= 1 ? 0.3 + t * 0.6 : 0.9 - (t - 1) * 0.6 })),
    calibration: { length: 0.45, meters: 0.45, label: 'Plate' },
    angles: [], observations: [],
  };
  it('computes durations, tracked ROM and velocity', () => {
    const m = repMetrics(analysis);
    expect(m[0].eccentric).toBe(1);
    expect(m[0].concentric).toBe(1);
    expect(m[0].romM).toBeCloseTo(0.6, 6);
    expect(m[0].romSource).toBe('tracked');
    expect(m[0].meanVelocity).toBeCloseTo(0.6, 6);
    expect(m[0].peakVelocity).toBeCloseTo(0.6, 6);
    expect(m[0].power).toBeCloseTo(150 * 9.81 * 0.6, 3);
    expect(m[0].confidence.level).toBe('high');
  });
  it('uses entered ROM over tracking', () => {
    const m = repMetrics(analysis)[1];
    expect(m.romSource).toBe('entered');
    expect(m.meanVelocity).toBeCloseTo(0.5 / 1.2, 6);
  });
  it('without calibration there is no velocity and confidence says why', () => {
    const m = repMetrics({ ...analysis, calibration: undefined })[0];
    expect(m.meanVelocity).toBeNull();
    expect(m.confidence.level).toBe('none');
    expect(m.confidence.reasons[0]).toMatch(/No bar displacement/);
  });
  it('drops invalid rep marks', () => expect(repMetrics({ ...analysis, reps: [{ id: 'bad', start: 2, bottom: 1, end: 3 }] })).toHaveLength(0));
  it('bar path summary', () => {
    const s = barPathSummary(analysis);
    expect(s.horizontalM).toBe(0);
    expect(s.verticalM).toBeCloseTo(0.6, 6);
    expect(s.travelM).toBeCloseTo(1.2, 6);
  });
  it('set summary velocity loss', () => expect(setSummary(repMetrics(analysis)).velocityLoss).toBeCloseTo(((0.6 - 0.5 / 1.2) / 0.6) * 100, 6));
  it('angles', () => {
    expect(jointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90, 6);
    expect(segmentFromVertical({ x: 0, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(45, 6);
    expect(angleFromPoints([{ x: 0, y: 0 }])).toBeNaN();
  });
});

describe('experiments', () => {
  const exp: Experiment = { id: 'x1', createdAt: daysAgo(40), question: 'Paused vs touch-and-go', exerciseId: 'competition-bench', conditionA: 'Touch-and-go', conditionB: 'Paused', metric: 'e1rm', controlled: 'Same time of day', status: 'running' };
  const make = (d: number, c: 'A' | 'B', w: number): TrainingSession => ({ id: `${d}`, date: daysAgo(d), title: '', experimentId: 'x1', experimentCondition: c, exercises: [{ id: 'e', exerciseId: 'competition-bench', sets: [{ id: 's', weight: w, reps: 3 }] }] });
  it('reports insufficient data honestly', () => {
    const r = experimentReport(exp, [make(3, 'A', 100)], 'epley');
    expect(r.sufficient).toBe(false);
    expect(r.limitations.join(' ')).toMatch(/does not prove/);
  });
  it('compares conditions', () => {
    const s = [make(30, 'A', 100), make(26, 'A', 101), make(22, 'A', 100), make(18, 'A', 102), make(28, 'B', 104), make(24, 'B', 105), make(20, 'B', 106), make(16, 'B', 105)];
    const r = experimentReport(exp, s, 'epley');
    expect(r.sufficient).toBe(true);
    expect(r.comparison.difference).toBeGreaterThan(0);
    expect(r.summary).toMatch(/Paused/);
  });
});

describe('insights and AI scientist', () => {
  const v = (d: number, vel: number) => session(d, 150, 3, {}, [vel, vel - 0.02, vel - 0.04]);
  const sessions = [v(20, 0.5), v(15, 0.5), v(10, 0.51), v(5, 0.5), v(0, 0.58)];
  it('creates a velocity insight only with a baseline', () => {
    const ins = generateInsights(sessions, [], 'epley', NOW);
    expect(ins.find((i) => i.id === 'vel-squat')?.text).toMatch(/higher/);
    expect(generateInsights(sessions.slice(-2), [], 'epley', NOW).find((i) => i.id === 'vel-squat')).toBeUndefined();
  });
  it('produces no insights from no data', () => expect(generateInsights([], [], 'epley', NOW)).toEqual([]));
  const ctx = { sessions, analyses: [], settings: { formula: 'epley' as const, mvt: { squat: 0.3, bench: 0.17, deadlift: 0.15 } }, now: NOW };
  it('answers a velocity question from real data', () => {
    const a = ask('Why did my squat velocity change?', ctx);
    expect(a.sufficient).toBe(true);
    expect(a.measurements.join(' ')).toMatch(/150 kg/);
  });
  it('declines without data rather than inventing', () => {
    const a = ask('Why did my deadlift velocity decrease?', ctx);
    expect(a.sufficient).toBe(false);
    expect(a.observation).toMatch(/can't answer/);
  });
  it('sticking point requires marked videos', () => expect(ask('What is happening at the sticking point in my bench?', ctx).sufficient).toBe(false));
  it('velocity points use the fastest rep', () => expect(velocityPoints(sessions, { family: 'squat' })[4].velocity).toBe(0.58));
});
