import { describe, expect, it } from 'vitest';

import { coachData } from '@/engine';
import { sampleDb } from '@/engine/sample';
import { DAY } from '@/engine/util';

/** Years of training: the 26-week sample repeated back in time with new ids. */
function bigDb(copies: number) {
  const now = Date.UTC(2026, 11, 1);
  const db = sampleDb(now);
  const base = Object.values(db.workouts);
  for (let k = 1; k < copies; k++) {
    const shift = k * 26 * 7 * DAY;
    for (const w of base) {
      const id = `${w.id}_${k}`;
      db.workouts[id] = {
        ...w,
        id,
        startedAt: w.startedAt - shift,
        endedAt: w.endedAt === undefined ? undefined : w.endedAt - shift,
        date: undefined,
        exercises: w.exercises.map((e) => ({ ...e, id: `${e.id}_${k}`, sets: e.sets.map((s) => ({ ...s, id: `${s.id}_${k}`, doneAt: s.doneAt === undefined ? undefined : s.doneAt - shift })) })),
      };
    }
  }
  return db;
}

describe('large logs', () => {
  it('works out six years of training quickly', () => {
    const db = bigDb(12);
    const n = Object.keys(db.workouts).length;
    const sets = Object.values(db.workouts).reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.length, 0), 0);
    coachData(db);
    const t = performance.now();
    const d = coachData(db);
    const ms = performance.now() - t;
    console.log(`${n} sessions, ${sets} sets: ${ms.toFixed(0)} ms`);
    expect(d.records.events.length).toBeGreaterThan(0);
    // A phone is several times slower than a desktop; this keeps a wide margin.
    expect(ms).toBeLessThan(400);
  });
});
