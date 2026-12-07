/**
 * The camera used to render assets/render/table.jpg, so that balls can be
 * placed on the picture in perspective. Keep in step with scripts/render-scenes.mjs.
 */
import type { BallId, ColourId } from '@/engine';

export const TABLE_PICTURE = { width: 1280, height: 480 } as const;

type V3 = readonly [number, number, number];
const EYE: V3 = [68, 150, 150];
const AT: V3 = [68, 0, 4];
const SCALE = Math.tan((47 * Math.PI) / 360);

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const F = norm(sub(AT, EYE));
const R = norm(cross(F, [0, 1, 0]));
const U = cross(R, F);

export interface Placed {
  /** Centre of the ball, as a fraction of the picture's width and height. */
  x: number;
  y: number;
  /** Ball diameter as a fraction of the picture's width. */
  size: number;
}

/** Where a ball standing at (x, z) on the cloth appears in the picture. */
export function project(x: number, z: number, y = 1): Placed {
  const v = sub([x, y, z], EYE);
  const depth = dot(v, F);
  const half = TABLE_PICTURE.width / 2;
  const px = half + (dot(v, R) / depth / SCALE) * half;
  const py = TABLE_PICTURE.height / 2 - (dot(v, U) / depth / SCALE) * half;
  return { x: px / TABLE_PICTURE.width, y: py / TABLE_PICTURE.height, size: (2 / depth / SCALE) * 0.5 };
}

export const SPOTS: Record<ColourId, readonly [number, number]> = {
  yellow: [28.1, 11.1],
  green: [28.1, -11.1],
  brown: [28.1, 0],
  blue: [68, 0],
  pink: [102, 0],
  black: [123.7, 0],
};

/**
 * The pack, back row first. 15 reds fill the usual five rows; bigger packs add
 * rows behind (up to 36 are drawn). Reds leave from the front.
 */
export const RED_SPOTS: readonly (readonly [number, number])[] = Array.from({ length: 8 }, (_, row) =>
  Array.from({ length: row + 1 }, (__, i) => [104.1 + row * 1.74, (i - row / 2) * 2.02] as const),
).flat().reverse();

const POCKETS: readonly (readonly [number, number])[] = [
  [-1, -34.85], [-1, 34.85], [137, -34.85], [137, 34.85], [68, -35.85], [68, 35.85],
];

/** The pocket a ball drops into: one of the two nearest, taking turns. */
export function pocketFor(ball: BallId, from: readonly [number, number], turn: number): readonly [number, number] {
  const sorted = [...POCKETS].sort(
    (a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]),
  );
  return sorted[turn % 2];
}
