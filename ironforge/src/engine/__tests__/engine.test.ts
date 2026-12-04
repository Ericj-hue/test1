import { describe, expect, it } from 'vitest';

import * as E from '..';

const cfg = { formula: 'epley' as const, customFormula: '', useRir: false };
const set = (kg: number, reps: number, o: Partial<E.SetEntry> = {}): E.SetEntry => ({ id: E.makeId(), kind: 'working', kg, reps, done: true, ...o });
const wo = (day: number, exerciseId: string, sets: E.SetEntry[], base = new Date('2026-01-05T18:00').getTime()): E.Workout => ({ id: E.makeId(), modifiedAt: 1, name: 'W', startedAt: base + day * E.DAY, endedAt: base + day * E.DAY + 1, status: 'done', exercises: [{ id: E.makeId(), exerciseId, sets }] });
const rec = (w: E.Workout[], c: E.Competition[] = [], history: E.Profile['history'] = {}) => E.computeRecords(w, c, { ...E.defaultProfile(), history }, E.LIB_BY_ID, cfg);

describe('estimated max', () => {
  it('matches the published formulas', () => {
    expect(E.e1rm(100, 5, cfg)).toBeCloseTo(116.7, 1);
    expect(E.e1rm(100, 5, { ...cfg, formula: 'brzycki' })).toBeCloseTo(112.5, 1);
    expect(E.e1rm(100, 5, { ...cfg, formula: 'lombardi' })).toBeCloseTo(117.5, 1);
  });
  it('treats a single as tested and refuses high-rep sets', () => {
    expect(E.e1rm(180, 1, cfg)).toBe(180);
    expect(E.e1rm(60, 13, cfg)).toBeNull();
    expect(E.e1rm(100, 2.5, cfg)).toBeNull();
    expect(E.e1rm(0, 5, cfg)).toBeNull();
    expect([1, 3, 8, 12, 15].map(E.reliability)).toEqual(['tested', 'high', 'moderate', 'low', null]);
  });
  it('can count reps in reserve', () => {
    expect(E.e1rm(100, 3, { ...cfg, useRir: true }, { rpe: 8 })).toBeCloseTo(116.7, 1);
  });
  it('runs a custom formula without executing code', () => {
    expect(E.e1rm(100, 4, { ...cfg, formula: 'custom', customFormula: 'w*(1+r/40)' })).toBe(110);
    expect(E.compileFormula('w*r^(1/10)')!(100, 1)).toBe(100);
    for (const bad of ['alert(1)', 'w*(1+r', '', 'w;r', '1/0', 'w*r*1000']) expect(E.compileFormula(bad)).toBeNull();
  });
  it('inverts to a working weight', () => {
    expect(E.loadFor(200, 5, 8, cfg) * (1 + 7 / 30)).toBeCloseTo(200, 3);
  });
});

describe('scores', () => {
  it('matches OpenPowerlifting test values', () => {
    expect(E.wilks('male', 100, 1000)).toBeCloseTo(608.58907, 4);
    expect(E.wilks('female', 60, 500)).toBeCloseTo(557.4434, 3);
    expect(E.wilks('female', 100, 1)).toBeCloseTo(0.8325833167, 9);
    expect(E.wilks2('male', 100, 1)).toBeCloseTo(0.7294, 4);
    expect(E.wilks2('female', 60, 1)).toBeCloseTo(1.319, 4);
    expect(E.ipfGl('male', 92.04, 1035, 'single')).toBeCloseTo(112.85, 2);
    expect(E.ipfGl('female', 70.5, 122.5, 'raw', 'bench')).toBeCloseTo(96.78, 2);
  });
  it('computes DOTS and refuses missing data', () => {
    const b = 75;
    expect(E.dots('male', b, 500)).toBeCloseTo((500 / (-307.75076 + 24.0900756 * b - 0.1918759221 * b ** 2 + 0.0007391293 * b ** 3 - 0.000001093 * b ** 4)) * 500, 6);
    expect(E.dots('male', 0, 500)).toBe(0);
    expect(E.ipfGl('male', 30, 500)).toBe(0);
    expect(E.relative(200, 80)).toBe(2.5);
  });
});

describe('units and rounding', () => {
  it('round-trips pounds and never drifts', () => {
    expect(E.fromKg(E.toKg(225, 'lb'), 'lb')).toBe(225);
    expect(E.roundTo(101.3, 2.5)).toBe(102.5);
    expect(E.roundTo(0.1 + 0.2, 0.1)).toBe(0.3);
    expect(E.fmt(102.5, 'kg')).toBe('102.5 kg');
    expect(E.fmt(undefined, 'kg')).toBe('–');
  });
  it('handles weeks and dates', () => {
    expect(E.weekOf('2026-12-06')).toBe('2026-11-30');
    expect(E.addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(E.validYmd('2026-02-30')).toBe(false);
  });
});

describe('plates', () => {
  const gym = E.BUILT_IN_RACKS[0];
  const side = (kg: number) => E.loadBar(kg, gym).plates.map((p) => `${p.count}x${p.kg}`).join(' ');
  it('loads common weights', () => {
    expect(side(100)).toBe('1x25 1x15');
    expect(side(182.5)).toBe('3x25 1x5 1x1.25');
    expect(E.loadBar(20, gym)).toMatchObject({ plates: [], achieved: 20, missing: 0 });
  });
  it('counts collars and reports what cannot be loaded', () => {
    expect(E.loadBar(100, E.BUILT_IN_RACKS[1])).toMatchObject({ perSide: 37.5, achieved: 100 });
    expect(E.loadBar(101, gym)).toMatchObject({ achieved: 100, missing: 1 });
    expect(E.loadBar(10, gym).achieved).toBe(20);
  });
  it('finds combinations a greedy loader misses', () => {
    const odd = { barKg: 20, collarKg: 0, plates: [{ kg: 25, pairs: 1 }, { kg: 20, pairs: 2 }, { kg: 15, pairs: 0 }] };
    expect(E.loadBar(100, odd)).toMatchObject({ achieved: 100, plates: [{ kg: 20, count: 2 }] });
  });
  it('loads pounds', () => {
    const l = E.loadBar(E.toKg(225, 'lb'), E.BUILT_IN_RACKS[3]);
    expect(l.plates).toHaveLength(1);
    expect(l.plates[0].count).toBe(2);
    expect(l.missing).toBe(0);
  });
});

describe('records', () => {
  it('needs something to beat: the first entry is a baseline', () => {
    expect(rec([wo(0, 'squat-low', [set(100, 5)])]).events).toHaveLength(0);
  });
  it('detects weight and rep records once, and not ordinary sets', () => {
    const r = rec([wo(0, 'squat-low', [set(100, 5)]), wo(2, 'squat-low', [set(100, 5), set(105, 3), set(102.5, 5)]), wo(4, 'squat-low', [set(105, 3), set(90, 5)])]);
    expect(r.events.map((e) => [e.kind, e.kg, e.reps, e.previous])).toEqual([['weight', 105, 3, 100], ['rep', 102.5, 5, 100]]);
  });
  it('ignores warm-ups, missed, unfinished and high-rep sets', () => {
    const r = rec([wo(0, 'bench-comp', [set(80, 5), set(50, 15)]), wo(1, 'bench-comp', [set(100, 1, { missed: true }), set(101, 1, { done: false }), set(78, 1, { kind: 'warmup' }), set(60, 15)])]);
    expect(r.events).toHaveLength(0);
    expect(r.best.bench?.kg).toBe(80);
  });
  it('tracks a total record and keeps variations separate', () => {
    const w = [wo(0, 'squat-low', [set(150, 1)]), wo(1, 'bench-comp', [set(100, 1)]), wo(2, 'dead-conv', [set(200, 1)])];
    expect(rec(w).total).toBe(450);
    const r = rec([...w, wo(3, 'squat-front', [set(160, 1)]), wo(4, 'squat-high', [set(155, 1)])]);
    expect(r.total).toBe(455);
    expect(r.events.map((e) => [e.kind, e.kg])).toEqual([['weight', 155], ['total', 455]]);
  });
  it('uses reported bests as the mark to beat', () => {
    const h = { squat: { kg: 180 }, bench: { kg: 120 }, deadlift: { kg: 220 } };
    expect(rec([wo(0, 'squat-low', [set(175, 1)])], [], h).events).toHaveLength(0);
    expect(rec([wo(0, 'squat-low', [set(182.5, 1)])], [], h).events.map((e) => e.kind)).toEqual(['weight', 'total']);
  });
  it('is corrected when an old set is edited or deleted', () => {
    const w = [wo(0, 'squat-low', [set(100, 1)]), wo(1, 'squat-low', [set(300, 1)]), wo(2, 'squat-low', [set(110, 1)])];
    expect(rec(w).best.squat?.kg).toBe(300);
    expect(rec([w[0], w[2]]).events.map((e) => e.kg)).toEqual([110]);
  });
  it('separates tested singles from estimates', () => {
    const r = rec([wo(0, 'squat-low', [set(150, 1), set(140, 5)])]);
    expect(r.tested.squat?.kg).toBe(150);
    expect(r.e1.squat?.kg).toBeGreaterThan(160);
  });
});

describe('competition', () => {
  const meet = (o: Partial<E.Competition> = {}): E.Competition => ({
    id: 'c', modifiedAt: 1, name: 'M', date: '2026-03-01', federation: 'ipf', weightClass: '93', equipment: 'raw', status: 'done',
    attempts: {
      squat: [{ kg: 180, result: 'good' }, { kg: 190, result: 'good' }, { kg: 200, result: 'miss' }],
      bench: [{ kg: 120, result: 'miss' }, { kg: 120, result: 'good' }, { kg: 125, result: 'good' }],
      deadlift: [{ kg: 220, result: 'good' }, { kg: 230, result: 'good' }, { kg: 240, result: 'good' }],
    },
    ...o,
  });
  it('takes the best good lift of each and totals them', () => {
    expect(E.meetResult(meet())).toMatchObject({ best: { squat: 190, bench: 125, deadlift: 240 }, total: 555, good: 7, taken: 9, bombed: [] });
  });
  it('gives no total after three misses', () => {
    const c = meet();
    c.attempts.bench = [1, 2, 3].map(() => ({ kg: 120, result: 'miss' as const }));
    expect(E.meetResult(c)).toMatchObject({ total: null, bombed: ['bench'] });
  });
  it('feeds the records', () => {
    expect(rec([wo(0, 'squat-low', [set(185, 1)])], [meet()]).best.squat).toMatchObject({ kg: 190, source: 'meet' });
  });
  it('knows the 2026 classes and their edges', () => {
    const f = E.FEDERATIONS[0];
    expect([83, 83.01, 120, 130].map((b) => E.weightClass(f, 'male', b))).toEqual(['83', '93', '120', '120+']);
    expect([76, 84.5].map((b) => E.weightClass(f, 'female', b))).toEqual(['76', '84+']);
    expect(E.toLimit('120+', 130)).toBeNull();
  });
  it('suggests rising attempts and finds rule problems', () => {
    for (const g of [60, 92.5, 200, 301]) {
      const [a, b, c] = E.suggestAttempts(g);
      expect(a < b && b < c).toBe(true);
    }
    expect(E.attemptProblems([{ kg: 100, result: 'good' }, { kg: 97.5 }, {}]).some((p) => p.level === 'error')).toBe(true);
    expect(E.attemptProblems([{ kg: 100, result: 'good' }, { kg: 100 }, {}]).some((p) => p.level === 'error')).toBe(true);
    expect(E.attemptProblems([{ kg: 100, result: 'miss' }, { kg: 100 }, {}])).toHaveLength(0);
    const s = E.splitTarget(525, { squat: 180, bench: 120, deadlift: 210 })!;
    expect(s.squat! + s.bench! + s.deadlift!).toBe(525);
  });
});

describe('analytics', () => {
  const now = new Date('2026-03-01T12:00').getTime();
  const weekly = (n: number, f: (i: number) => number) => E.loggedSets(Array.from({ length: n }, (_, i) => wo(i * 7, 'squat-low', [set(f(i), 3)], now - (n - 1) * 7 * E.DAY)), cfg);
  it('leaves warm-ups out of volume', () => {
    const s = E.loggedSets([wo(0, 'squat-low', [set(60, 5, { kind: 'warmup' }), set(100, 5), set(100, 5)])], cfg);
    expect(E.volumeSeries(s, 'week')[0].y).toBe(1000);
  });
  it('will not call a trend or plateau without enough data', () => {
    expect(E.trend(weekly(3, (i) => 100 + i * 5), 8, now).verdict).toBe('unknown');
    expect(E.trend(weekly(7, (i) => 100 + i * 2.5), 8, now).verdict).toBe('rising');
    expect(E.trend(weekly(7, (i) => 120 - i * 2.5), 8, now).verdict).toBe('falling');
    expect(E.trend(weekly(7, () => 100), 8, now).verdict).toBe('steady');
    expect(E.plateau(weekly(9, () => 100), 'squat', 5, now)).toMatchObject({ weeks: 8 });
    expect(E.plateau(weekly(9, (i) => 100 + i * 2.5), 'squat', 5, now)).toBeNull();
  });
  it('does not read a deload as a loss or the return as a gain', () => {
    const t = E.trend(weekly(8, (i) => (i === 1 || i === 2 ? 70 : 100)), 8, now);
    expect(t.verdict).toBe('steady');
    expect(E.trend(weekly(8, (i) => (i === 3 ? 70 : 100 + i * 2.5)), 8, now).perWeek).toBeLessThan(4);
  });
  it('forecasts with a widening band', () => {
    const f = E.forecast(weekly(9, (i) => 100 + i * 2.5 + (i % 2)), 8, now)!;
    expect(f.points[8].hi - f.points[8].lo).toBeGreaterThan(f.points[0].hi - f.points[0].lo);
    expect(E.forecast(weekly(3, () => 100), 8, now)).toBeNull();
  });
  it('averages bodyweight by week and month', () => {
    const t = new Date('2026-03-29T12:00').getTime();
    const l = Array.from({ length: 28 }, (_, i) => ({ id: String(i), modifiedAt: 1, date: E.addDays('2026-03-29', -i), kg: 90 - i * 0.1 }));
    const b = E.bwStats(l, t);
    expect(b.weekAvg).toBeCloseTo(89.7, 5);
    expect(b.ratePerWeek).toBeCloseTo(0.7, 5);
    expect(E.bwStats([], t).weekAvg).toBeNull();
  });
  it('scores readiness only from enough answers, and flags pain', () => {
    const r = (o: Partial<E.Recovery>): E.Recovery => ({ id: 'r', modifiedAt: 1, date: '2026-03-01', soreness: {}, ...o });
    expect(E.readiness(r({ sleepH: 8 }))).toBeNull();
    expect(E.readiness(r({ sleepH: 8, energy: 5, fatigue: 1 }))).toBe(100);
    expect(E.painWarning([r({ pain: 7 })], now)?.level).toBe('stop');
    expect(E.painWarning([r({ symptoms: ['Numbness or tingling'] })], now)?.level).toBe('stop');
    expect(E.painWarning([r({ pain: 1 })], now)).toBeNull();
  });
  it('keeps a streak through rest days and one easy week', () => {
    const t = new Date('2026-03-08T12:00').getTime();
    const ws: E.Workout[] = [];
    for (let w = 0; w < 6; w++) for (let k = 0; k < (w === 2 ? 1 : 3); k++) ws.push(wo(0, 'squat-low', [set(100, 5)], t - (w * 7 + k + 1) * E.DAY));
    expect(E.overview(ws, 3, t).streakWeeks).toBe(5);
  });
});

describe('programs', () => {
  const p = E.fromTemplate(E.TEMPLATES[1], { squat: 180, bench: 120, deadlift: 200 }, 2.5);
  const squat = E.LIB_BY_ID['squat-low'];
  it('works out weights from the training max, block and rounding', () => {
    const s: E.PlannedSet = { id: 's', kind: 'working', count: 4, reps: 5, load: 'pct', value: 80, rest: 180 };
    expect(E.plannedLoad(p, squat, s, { week: 0, weekInBlock: 0 }, cfg).kg).toBe(145);
    const info = E.weekInfo(p, 1);
    expect(info.block?.kind).toBe('volume');
    expect(E.effectivePct(80, info)).toBe(78);
    expect(E.plannedLoad(p, squat, s, info, cfg).kg).toBe(140);
    expect(E.plannedLoad({ ...p, trainingMax: {} }, squat, s, info, cfg).kg).toBeNull();
    expect(E.suggestedTm({ squat: 200 })).toEqual({ squat: 180 });
  });
  it('cuts the sets in a deload', () => {
    const w = E.startDay(p, p.days[0], 4, E.LIB_BY_ID, cfg, () => null);
    expect(E.weekInfo(p, 4).block?.kind).toBe('deload');
    expect(w.exercises[0].sets.length).toBeLessThan(4);
    expect(w.plan![0].sets).toBe(w.exercises[0].sets.length);
  });
  it('schedules by weekday and knows when it is over', () => {
    const q = { ...p, startDate: '2026-01-05' };
    expect(E.schedule(q, [], '2026-01-05', 7).map((s) => s.date)).toEqual(['2026-01-05', '2026-01-06', '2026-01-08', '2026-01-10']);
    expect(E.currentWeek(q, '2026-01-04')).toBeNull();
    expect(E.currentWeek(q, '2028-01-01')).toBeNull();
  });
  it('every template is valid and copies are independent', () => {
    for (const t of E.TEMPLATES) expect(E.checkProgram(E.fromTemplate(t, { squat: 1, bench: 1, deadlift: 1 }, 2.5), E.LIB_BY_ID), t.name).toEqual([]);
    expect(E.duplicateProgram(p).days[0].id).not.toBe(p.days[0].id);
    expect(E.checkProgram({ ...p, name: '', days: [] }, E.LIB_BY_ID)).toHaveLength(2);
  });
});

describe('progress', () => {
  const prefs = E.defaultPrefs();
  it('awards once, within daily limits', () => {
    const now = new Date('2026-03-01T12:00').getTime();
    const a = E.award({}, prefs, 'workout', 'w1', undefined, now)!;
    expect(a.amount).toBe(100);
    expect(E.award({ [a.id]: a }, prefs, 'workout', 'w1', undefined, now)).toBeNull();
    expect(E.award({ [a.id]: a }, prefs, 'workout', 'w2', undefined, now)).toBeNull();
    expect(E.award({ [a.id]: a }, prefs, 'workout', 'w2', undefined, now + E.DAY)).not.toBeNull();
  });
  it('ranks by XP', () => {
    expect(E.rankFor(0).rank.name).toBe('Beginner');
    expect(E.rankFor(500).rank.name).toBe('Iron Rookie');
    expect(E.rankFor(1000).progress).toBe(0.5);
    expect(E.rankFor(1e9)).toMatchObject({ rank: { name: 'Legend' }, progress: 1 });
  });
  it('unlocks achievements only when met', () => {
    const db = E.emptyDb();
    const ids = E.earned(E.achievementCtx(db, rec([wo(0, 'squat-low', [set(100, 1)])]), 3, 0));
    expect(ids).toContain('squat-100');
    expect(ids).not.toContain('squat-150');
    expect(E.earned(E.achievementCtx(db, rec([]), 3, 0))).toEqual([]);
  });
});

describe('coach', () => {
  const now = new Date('2026-12-02T12:00').getTime();
  const db = E.sampleDb(now);
  const d = E.coachData(db, now);
  it('answers every suggested question from the data', () => {
    for (const q of E.SUGGESTED) expect(E.answer(d, q).text.length, q).toBeGreaterThan(40);
    expect(E.answer(d, 'what weight for 5 reps on squat').text).toMatch(/kg for 5 reps/);
    expect(E.answer(d, 'when will I deadlift 230 kg').text).toMatch(/week|trend|year/);
  });
  it('invents nothing for a new user', () => {
    const e = E.emptyDb();
    e.prefs.me = E.defaultPrefs();
    const n = E.coachData(e, now);
    for (const q of E.SUGGESTED) expect(E.answer(n, q).text, q).toMatch(/not have enough/);
    expect(E.insights(n).map((i) => i.id)).toEqual(['start']);
    expect(E.report(n, 'week').empty).toBe(true);
  });
  it('refuses to diagnose or to suggest a max', () => {
    expect(E.answer(d, 'my knee hurts, what is it?').text).toMatch(/doctor/);
    expect(E.answer(d, 'what weight should I use for a 1 rep max squat').text).toMatch(/do not recommend/);
  });
  it('eases suggestions when pain is reported', () => {
    const a = E.suggestWeight(d, 'squat-low', 5)!;
    const hurt = { ...db, recovery: { x: { id: 'x', modifiedAt: 1, date: E.ymd(now), soreness: {}, pain: 5 } } };
    expect(E.suggestWeight(E.coachData(hurt, now), 'squat-low', 5)!.kg).toBeLessThan(a.kg);
  });
  it('sends no personal identifiers to the cloud coach', () => {
    const s = JSON.stringify(E.cloudContext(d));
    expect(s).not.toContain('Alex');
    expect(s.length).toBeLessThan(60000);
  });
  it('marks every sample record', () => {
    for (const c of E.COLLECTIONS) for (const x of Object.values(db[c])) expect(x.sample, c).toBe(true);
  });
});
