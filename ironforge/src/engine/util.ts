import type { Unit } from './types';

/** Weights are kept to the gram, so adding plates never drifts. */
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r1 = (n: number) => Math.round(n * 10) / 10;

export const LB = 0.45359237;
export const toKg = (v: number, unit: Unit) => r3(unit === 'kg' ? v : v * LB);
export const fromKg = (kg: number, unit: Unit) => (unit === 'kg' ? r2(kg) : r1(kg / LB));
/** Rounds to the nearest loadable step, working in grams. */
export function roundTo(kg: number, step: number): number {
  const s = Math.round(step * 1000);
  if (s <= 0) return r3(kg);
  return (Math.round(Math.round(kg * 1000) / s) * s) / 1000;
}
export function fmt(kg: number | undefined | null, unit: Unit, withUnit = true): string {
  if (kg === undefined || kg === null || !Number.isFinite(kg)) return '–';
  const s = String(fromKg(kg, unit));
  return withUnit ? `${s} ${unit}` : s;
}
export function fmtBig(kg: number, unit: Unit): string {
  const v = fromKg(kg, unit);
  return v >= 100000 ? `${Math.round(v / 1000)}k` : v >= 10000 ? `${r1(v / 1000)}k` : Math.round(v).toLocaleString('en');
}

export const DAY = 86400000;
export const pad = (n: number) => String(n).padStart(2, '0');
export function ymd(d: Date | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
/** Local noon of a yyyy-mm-dd date, safe from daylight-saving shifts. */
export function fromYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}
export const validYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(fromYmd(s)) === s;
export function addDays(s: string, n: number): string {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export const daysBetween = (a: string, b: string) => Math.round((fromYmd(b).getTime() - fromYmd(a).getTime()) / DAY);
const asDate = (d: Date | number | string) => (typeof d === 'string' ? fromYmd(d) : new Date(d));
export const weekdayOf = (d: Date | number | string) => (asDate(d).getDay() + 6) % 7;
/** Monday of the week. */
export function weekOf(d: Date | number | string): string {
  const x = asDate(d);
  x.setHours(12);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return ymd(x);
}
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function niceDate(d: Date | number | string, year = false): string {
  const x = asDate(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]}${year ? ` ${x.getFullYear()}` : ''}`;
}
export function ago(d: Date | number | string, now = Date.now()): string {
  const n = daysBetween(typeof d === 'string' ? d : ymd(d), ymd(now));
  if (n === 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n === -1) return 'tomorrow';
  if (n < 0) return `in ${-n} days`;
  return n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : niceDate(d, true);
}
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

let counter = 0;
/** Unique id, sortable by time. Made on the device so logging works offline. */
export function makeId(): string {
  counter = (counter + 1) % 1296;
  const rand = Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0');
  return `${Date.now().toString(36)}${counter.toString(36).padStart(2, '0')}${rand}`;
}

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);
export const maxBy = <T>(a: T[], f: (x: T) => number): T | undefined => a.reduce<T | undefined>((b, x) => (b === undefined || f(x) > f(b) ? x : b), undefined);
export function groupBy<T>(a: T[], f: (x: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const x of a) (out[f(x)] ??= []).push(x);
  return out;
}

export interface Fit { slope: number; intercept: number; r2: number; se: number; n: number; sxx: number; mx: number }
/** Least-squares line. */
export function fit(pts: [number, number][]): Fit | null {
  const n = pts.length;
  if (n < 2) return null;
  const mx = mean(pts.map((p) => p[0]));
  const my = mean(pts.map((p) => p[1]));
  const sxx = sum(pts.map((p) => (p[0] - mx) ** 2));
  if (sxx === 0) return null;
  const slope = sum(pts.map((p) => (p[0] - mx) * (p[1] - my))) / sxx;
  const intercept = my - slope * mx;
  const sse = sum(pts.map((p) => (p[1] - intercept - slope * p[0]) ** 2));
  const sst = sum(pts.map((p) => (p[1] - my) ** 2));
  return { slope, intercept, r2: sst === 0 ? 1 : 1 - sse / sst, se: n > 2 ? Math.sqrt(sse / (n - 2)) : 0, n, sxx, mx };
}
export function pearson(pts: [number, number][]): number | null {
  if (pts.length < 3) return null;
  const mx = mean(pts.map((p) => p[0]));
  const my = mean(pts.map((p) => p[1]));
  const a = sum(pts.map((p) => (p[0] - mx) * (p[1] - my)));
  const b = Math.sqrt(sum(pts.map((p) => (p[0] - mx) ** 2)) * sum(pts.map((p) => (p[1] - my) ** 2)));
  return b === 0 ? null : a / b;
}

/** The current time, for event handlers. */
export const nowMs = () => Date.now();
