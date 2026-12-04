import type { Rack } from './types';

export interface Loading { perSide: number; plates: { kg: number; count: number }[]; achieved: number; missing: number }

const inv = (list: number[], many: number) => list.map((kg) => ({ kg, pairs: kg >= many ? 8 : 2 }));
export const BUILT_IN_RACKS: Rack[] = [
  { id: 'gym', name: 'Gym bar, kilo plates', barKg: 20, collarKg: 0, active: true, modifiedAt: 0, plates: inv([25, 20, 15, 10, 5, 2.5, 1.25], 20) },
  { id: 'comp', name: 'Competition (2.5 kg collars)', barKg: 20, collarKg: 2.5, active: false, modifiedAt: 0, plates: inv([25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25], 20) },
  { id: 'women', name: '15 kg bar, kilo plates', barKg: 15, collarKg: 0, active: false, modifiedAt: 0, plates: inv([25, 20, 15, 10, 5, 2.5, 1.25], 20) },
  { id: 'lb', name: '45 lb bar, pound plates', barKg: 20.412, collarKg: 0, active: false, modifiedAt: 0, plates: inv([45, 35, 25, 10, 5, 2.5].map((lb) => Math.round(lb * 453.59237) / 1000), 20) },
];

/**
 * Finds the plates closest to the target without going over, using the fewest plates.
 * Works in whole grams and tries alternatives, so an awkward inventory is still solved.
 */
export function loadBar(target: number, rack: Pick<Rack, 'barKg' | 'collarKg' | 'plates'>): Loading {
  const g = (kg: number) => Math.round(kg * 1000);
  const base = g(rack.barKg) + g(rack.collarKg) * 2;
  const side = Math.floor((g(target) - base) / 2);
  const stock = rack.plates
    .filter((p) => p.kg > 0 && p.pairs > 0)
    .map((p) => ({ kg: p.kg, g: g(p.kg), n: Math.floor(p.pairs) }))
    .sort((a, b) => b.g - a.g);
  let best = { rem: Math.max(0, side), count: 0, use: stock.map(() => 0) };
  let steps = 0;
  const use = stock.map(() => 0);
  function go(i: number, rem: number, count: number) {
    // Two grams of slack per side: pound plates do not convert to whole grams.
    if (rem < best.rem - 2 || (Math.abs(rem - best.rem) <= 2 && count < best.count)) best = { rem, count, use: [...use] };
    if (i >= stock.length || rem <= 2 || ++steps > 60000 || (best.rem <= 2 && count >= best.count)) return;
    for (let k = Math.min(stock[i].n, Math.floor((rem + 2) / stock[i].g)); k >= 0; k--) {
      use[i] = k;
      go(i + 1, rem - k * stock[i].g, count + k);
      use[i] = 0;
    }
  }
  if (side > 0) go(0, side, 0);
  const loaded = best.use.reduce((a, k, i) => a + k * stock[i].g, 0);
  const achieved = base + loaded * 2;
  const missing = g(target) - achieved;
  return {
    perSide: loaded / 1000,
    plates: stock.map((p, i) => ({ kg: p.kg, count: best.use[i] })).filter((p) => p.count > 0),
    achieved: achieved / 1000,
    missing: Math.abs(missing) <= 8 ? 0 : missing / 1000,
  };
}
/** The smallest jump the rack can make. */
export const smallestStep = (rack: Pick<Rack, 'plates'>) => {
  const s = rack.plates.filter((p) => p.pairs > 0).map((p) => p.kg);
  return s.length ? 2 * Math.min(...s) : 2.5;
};

export function warmups(target: number, bar = 20, step = 2.5): { kg: number; reps: number }[] {
  const plan: [number, number][] = target < 60 ? [[0, 8], [0.6, 5], [0.8, 3]] : [[0, 8], [0.4, 5], [0.55, 4], [0.7, 3], [0.82, 2], [0.91, 1]];
  const out: { kg: number; reps: number }[] = [];
  for (const [p, reps] of plan) {
    const kg = p === 0 ? bar : Math.max(bar, Math.round((target * p) / step) * step);
    if (kg < target && !out.some((o) => o.kg === kg)) out.push({ kg, reps });
  }
  return out;
}
