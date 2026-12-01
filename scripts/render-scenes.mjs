/**
 * Renders the photorealistic balls, table and backgrounds with a small path
 * tracer (no graphics packages, runs on all CPU cores).
 *
 *   node scripts/render-scenes.mjs            everything (several minutes)
 *   node scripts/render-scenes.mjs table 0.2  one picture, at 20% quality
 *
 * One unit is a ball's radius (26.25 mm), so the table is 136 x 67.7.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';

const file = fileURLToPath(import.meta.url);
const outDir = path.resolve(path.dirname(file), '../assets/render');

const L = 136;
const W = 67.7;
const H = W / 2;
const srgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

const BALLS = {
  red: '#B8101C', yellow: '#F0B800', green: '#04713A', brown: '#70340F',
  blue: '#0D49B8', pink: '#EE7FA6', black: '#0B0B0D', cue: '#F1EBD8',
};
const ballMat = (name) => ({ color: srgb(BALLS[name]), coat: 1, rough: 0.004 });

// Regulation spots, measured along the table from the baulk cushion.
const SPOTS = {
  yellow: [28.1, 11.1], green: [28.1, -11.1], brown: [28.1, 0],
  blue: [68, 0], pink: [102, 0], black: [123.7, 0],
};
export function rackPositions() {
  const reds = [];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) reds.push([104.1 + row * 1.74, (i - row / 2) * 2.02]);
  }
  return reds;
}
const POCKETS = [[-1, -H - 1], [-1, H + 1], [L + 1, -H - 1], [L + 1, H + 1], [L / 2, -H - 2], [L / 2, H + 2]];

// --- Scene pieces -------------------------------------------------------------

const CLOTH = { color: srgb('#0A6A40'), cloth: true };
const WOOD = { color: srgb('#4A1D0C'), coat: 0.3, rough: 0.32, wood: true };
const CUSHION = { color: srgb('#075732'), cloth: true };
const GOLD = { color: [1.0, 0.71, 0.29], metal: true, rough: 0.12 };
const SLATE = { color: [0.012, 0.013, 0.014], coat: 1, rough: 0.07 };

function tableBoxes() {
  const boxes = [];
  const box = (x0, y0, z0, x1, y1, z1, mat) => boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], mat });
  for (const s of [-1, 1]) {
    const c0 = s < 0 ? -H - 2 : H;
    box(0, -1, c0, L, 1.35, c0 + 2, CUSHION);
    const w0 = s < 0 ? -H - 7 : H + 2;
    box(-7, -4, w0, L + 7, 1.6, w0 + 5, WOOD);
  }
  box(-2, -1, -H - 2, 0, 1.35, H + 2, CUSHION);
  box(L, -1, -H - 2, L + 2, 1.35, H + 2, CUSHION);
  box(-7, -4, -H - 7, -2, 1.6, H + 7, WOOD);
  box(L + 2, -4, -H - 7, L + 7, 1.6, H + 7, WOOD);
  return boxes;
}

const fullSet = () => [
  ...Object.entries(SPOTS).map(([name, [x, z]]) => ({ c: [x, 1, z], r: 1, mat: ballMat(name) })),
  ...rackPositions().map(([x, z]) => ({ c: [x, 1, z], r: 1, mat: ballMat('red') })),
];
const lamps = (power, tint = [1, 0.93, 0.8], y = 46) =>
  [22, 68, 114].map((x) => ({ x0: x - 17, x1: x + 17, z0: -9, z1: 9, y, e: tint.map((t) => t * power) }));
function bokeh(count, seed, palette) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: count }, () => ({
    c: [300 + rnd() * 160, 8 + rnd() * 120, (rnd() - 0.5) * 330], r: 1.2 + rnd() * 1.4,
    mat: { emit: palette[Math.floor(rnd() * palette.length)].map((v) => v * (1.1 + rnd() * 2.6)) },
  }));
}
const WARM = [[1, 0.62, 0.22], [1, 0.8, 0.45], [0.3, 0.9, 0.5]];

const SCENES = {
  // Empty table from the broadcast position. The app places the balls on it.
  table: {
    w: 1280, h: 480, spp: 300, table: true, spheres: [], lights: lamps(6.6),
    cam: { eye: [68, 150, 150], at: [68, 0, 4], fov: 47, aperture: 0, focus: 130 }, env: 0.02,
  },
  // Down the table over the pack, lights of the club behind.
  club: {
    w: 720, h: 1280, spp: 420, table: true, spheres: [{ c: [84, 1, 2.6], r: 1, mat: ballMat('cue') }, ...fullSet(), ...bokeh(46, 77, WARM)], lights: lamps(6),
    cam: { eye: [72, 9.5, 10], at: [108, 7.4, -0.6], fov: 50, aperture: 0.3, focus: 33 }, env: 0.015,
  },
  // Wide shot of the whole table in a dark arena.
  arena: {
    w: 720, h: 1280, spp: 360, table: true, spheres: [...fullSet(), { c: [20, 1, -4], r: 1, mat: ballMat('cue') }, ...bokeh(70, 991, WARM)], lights: lamps(6.4),
    cam: { eye: [-52, 62, 0], at: [86, 10, 0], fov: 60, aperture: 0.15, focus: 130 }, env: 0.012,
  },
  // Colours in a row, macro.
  macro: {
    w: 720, h: 1280, spp: 420, table: true,
    spheres: [['black', 100, -0.2], ['pink', 102.6, 2.7], ['blue', 103.4, -3.1], ['red', 106, 0.4], ['red', 107.2, 4.4], ['yellow', 108, -5.2], ['red', 110, -1.8], ['green', 112, 3.4], ['brown', 114, -4.6], ['red', 114.6, 0.6]]
      .map(([n, x, z]) => ({ c: [x, 1, z], r: 1, mat: ballMat(n) })).concat(bokeh(34, 313, WARM)),
    lights: lamps(6), cam: { eye: [89.5, 5.2, 0.4], at: [104, 3.7, 0.1], fov: 44, aperture: 0.16, focus: 11.4 }, env: 0.015,
  },
  // Black and gold: balls on polished stone.
  noir: {
    w: 720, h: 1280, spp: 420, floor: SLATE,
    spheres: [{ c: [0, 1, 0], r: 1, mat: ballMat('black') }, { c: [2.6, 1, -2.1], r: 1, mat: GOLD }, { c: [3.6, 1, 2.2], r: 1, mat: ballMat('red') }, { c: [6.4, 1, 0.1], r: 1, mat: ballMat('black') }, { c: [7.4, 1, -4], r: 1, mat: GOLD }, { c: [9.4, 1, 3.6], r: 1, mat: ballMat('cue') }, ...bokeh(30, 4242, [[1, 0.62, 0.2], [1, 0.75, 0.35]])],
    lights: [{ x0: -6, x1: 4, z0: -8, z1: -4, y: 9, e: [16, 10.5, 4.5] }, { x0: 4, x1: 12, z0: 3, z1: 8, y: 11, e: [9, 7.5, 5.5] }],
    cam: { eye: [-9.5, 3.4, 0.6], at: [3.2, 1.9, 0], fov: 42, aperture: 0.12, focus: 9.9 }, env: 0.008,
  },
};

// --- Path tracer --------------------------------------------------------------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
}

function buildScene(s) {
  const boxes = s.table ? tableBoxes() : [];
  const balls = s.spheres;

  function hitScene(o, d, maxT) {
    let t = maxT, n = null, mat = null, light = null;
    for (const b of balls) {
      const oc = sub(o, b.c), bq = dot(oc, d), cq = dot(oc, oc) - b.r * b.r, disc = bq * bq - cq;
      if (disc <= 0) continue;
      const r = Math.sqrt(disc);
      let tt = -bq - r;
      if (tt < 1e-3) tt = -bq + r;
      if (tt > 1e-3 && tt < t) { t = tt; mat = b.mat; const p = [o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt]; n = [(p[0] - b.c[0]) / b.r, (p[1] - b.c[1]) / b.r, (p[2] - b.c[2]) / b.r]; light = null; }
    }
    if (d[1] < -1e-6) {
      const tt = -o[1] / d[1];
      if (tt > 1e-3 && tt < t) {
        const x = o[0] + d[0] * tt, z = o[2] + d[2] * tt;
        if (s.floor) { t = tt; n = [0, 1, 0]; mat = s.floor; light = null; }
        else if (s.table && x > -2 && x < L + 2 && z > -H - 2 && z < H + 2) { t = tt; n = [0, 1, 0]; mat = CLOTH; light = null; }
      }
    }
    for (const b of boxes) {
      let t0 = 1e-3, t1 = t, axis = -1, sign = 0;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        const inv = 1 / (d[a] || 1e-12);
        let a0 = (b.min[a] - o[a]) * inv, a1 = (b.max[a] - o[a]) * inv;
        if (a0 > a1) { const q = a0; a0 = a1; a1 = q; }
        if (a0 > t0) { t0 = a0; axis = a; sign = d[a] > 0 ? -1 : 1; }
        if (a1 < t1) t1 = a1;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && axis >= 0) { t = t0; n = [0, 0, 0]; n[axis] = sign; mat = b.mat; light = null; }
    }
    for (const q of s.lights) {
      if (d[1] < 1e-6) continue; // lamps are only seen from below
      const tt = (q.y - o[1]) / d[1];
      if (tt > 1e-3 && tt < t) {
        const x = o[0] + d[0] * tt, z = o[2] + d[2] * tt;
        if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) { t = tt; n = [0, -1, 0]; light = q; mat = null; }
      }
    }
    if (t === maxT) return null;
    const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    // Pockets are painted on: black leather with a brass rim.
    if (s.table && mat && !mat.emit && p[1] > -0.5 && p[1] < 1.7 && (mat.cloth || mat.wood)) {
      for (const [px, pz] of POCKETS) {
        const r = Math.hypot(p[0] - px, p[2] - pz);
        if (r < 3.1) { mat = { color: [0.002, 0.002, 0.002] }; break; }
        if (r < 3.7 && mat.wood && n[1] > 0.5) { mat = GOLD; break; }
      }
    }
    return { t, p, n, mat, light };
  }

  function albedo(hit) {
    const { mat, p } = hit;
    if (mat.cloth) {
      const f = 0.9 + 0.12 * noise(p[0] * 9, p[2] * 22) + 0.08 * noise(p[0] * 0.15, p[2] * 0.15);
      const c = mat.color.map((v) => v * f);
      // The baulk line and the D.
      if (hit.n[1] > 0.9 && p[1] < 0.1) {
        const dx = p[0] - 28.1;
        const arc = Math.abs(Math.hypot(dx, p[2]) - 11.1) < 0.16 && dx < 0;
        if ((Math.abs(dx) < 0.16 && Math.abs(p[2]) < H) || arc) return c.map((v) => v * 0.4 + 0.45);
      }
      return c;
    }
    if (mat.wood) {
      const g = noise(p[0] * 0.5 + noise(p[2], p[0]) * 2, p[2] * 4) * 0.6 + 0.65;
      return mat.color.map((v) => v * g);
    }
    return mat.color;
  }

  function hemisphere(n, rnd) {
    const u = rnd() * 2 * Math.PI, v = rnd(), r = Math.sqrt(v);
    const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
    const t = norm(cross(a, n)), b = cross(n, t);
    const x = Math.cos(u) * r, y = Math.sin(u) * r, z = Math.sqrt(1 - v);
    return [t[0] * x + b[0] * y + n[0] * z, t[1] * x + b[1] * y + n[1] * z, t[2] * x + b[2] * y + n[2] * z];
  }

  function radiance(o, d, rnd) {
    let L0 = 0, L1 = 0, L2 = 0, k0 = 1, k1 = 1, k2 = 1, specular = true;
    for (let depth = 0; depth < 7; depth++) {
      const hit = hitScene(o, d, 1e6);
      if (!hit) {
        const up = Math.max(0, d[1]);
        const e = s.env * (0.35 + up);
        L0 += k0 * e * 0.9; L1 += k1 * e; L2 += k2 * e * 0.95;
        break;
      }
      if (hit.light) {
        if (specular) { const c = d[1] > 0 ? hit.light.e : [0, 0, 0]; const m = depth === 0 ? 0.4 : 1; L0 += k0 * Math.min(40, c[0]) * m; L1 += k1 * Math.min(40, c[1]) * m; L2 += k2 * Math.min(40, c[2]) * m; }
        break;
      }
      const m = hit.mat;
      if (m.emit) { if (specular) { L0 += k0 * m.emit[0]; L1 += k1 * m.emit[1]; L2 += k2 * m.emit[2]; } break; }
      let n = hit.n;
      if (dot(n, d) > 0) n = [-n[0], -n[1], -n[2]];
      const c = albedo(hit);
      const cos = -dot(n, d);
      const fresnel = m.coat ? (0.045 + 0.955 * (1 - cos) ** 5) * m.coat : 0;
      o = [hit.p[0] + n[0] * 1e-3, hit.p[1] + n[1] * 1e-3, hit.p[2] + n[2] * 1e-3];
      if (m.metal || (fresnel > 0 && rnd() < fresnel)) {
        let r = [d[0] + 2 * cos * n[0], d[1] + 2 * cos * n[1], d[2] + 2 * cos * n[2]];
        if (m.rough) { const j = hemisphere(r, rnd); r = norm([r[0] + j[0] * m.rough, r[1] + j[1] * m.rough, r[2] + j[2] * m.rough]); }
        if (dot(r, n) <= 0) break;
        if (m.metal) { k0 *= c[0]; k1 *= c[1]; k2 *= c[2]; }
        d = r; specular = true;
        continue;
      }
      k0 *= c[0]; k1 *= c[1]; k2 *= c[2];
      // Direct light from one lamp picked at random.
      const q = s.lights[Math.floor(rnd() * s.lights.length)];
      const lp = [q.x0 + rnd() * (q.x1 - q.x0), q.y, q.z0 + rnd() * (q.z1 - q.z0)];
      const ld = sub(lp, o), dist = Math.hypot(ld[0], ld[1], ld[2]);
      const dir = [ld[0] / dist, ld[1] / dist, ld[2] / dist];
      const nl = dot(n, dir);
      if (nl > 0 && dir[1] > 0) {
        const block = hitScene(o, dir, dist - 0.01);
        if (!block || block.mat?.emit) {
          const area = (q.x1 - q.x0) * (q.z1 - q.z0);
          const g = (nl * dir[1] * area * s.lights.length) / (dist * dist * Math.PI);
          L0 += k0 * q.e[0] * g; L1 += k1 * q.e[1] * g; L2 += k2 * q.e[2] * g;
        }
      }
      if (depth > 2) { const pr = Math.max(k0, k1, k2); if (rnd() > pr) break; k0 /= pr; k1 /= pr; k2 /= pr; }
      d = hemisphere(n, rnd); specular = false;
    }
    return [L0, L1, L2];
  }
  return { radiance };
}

const aces = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))) ** (1 / 2.2);

function cameraBasis(cam) {
  const f = norm(sub(cam.at, cam.eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  return { f, r, u, scale: Math.tan((cam.fov * Math.PI) / 360) };
}

function renderRows(s, quality, y0, y1) {
  const { radiance } = buildScene(s);
  const { f, r, u, scale } = cameraBasis(s.cam);
  const spp = Math.max(4, Math.round(s.spp * quality));
  // `fov` covers the longer side of the picture.
  const half = Math.max(s.w, s.h) / 2;
  const out = new Float32Array((y1 - y0) * s.w * 3);
  for (let y = y0; y < y1; y++) {
    const rnd = makeRandom(y * 7919 + 13);
    for (let x = 0; x < s.w; x++) {
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < spp; i++) {
        const sx = ((x + rnd() - s.w / 2) / half) * scale, sy = (-(y + rnd() - s.h / 2) / half) * scale;
        let d = norm([f[0] + r[0] * sx + u[0] * sy, f[1] + r[1] * sx + u[1] * sy, f[2] + r[2] * sx + u[2] * sy]);
        let o = s.cam.eye;
        if (s.cam.aperture) {
          const ft = s.cam.focus / dot(d, f), an = rnd() * 2 * Math.PI, ra = Math.sqrt(rnd()) * s.cam.aperture;
          const p = [o[0] + d[0] * ft, o[1] + d[1] * ft, o[2] + d[2] * ft], lx = Math.cos(an) * ra, ly = Math.sin(an) * ra;
          o = [o[0] + r[0] * lx + u[0] * ly, o[1] + r[1] * lx + u[1] * ly, o[2] + r[2] * lx + u[2] * ly];
          d = norm(sub(p, o));
        }
        const L = radiance(o, d, rnd);
        a += Math.min(L[0], 14); b += Math.min(L[1], 14); c += Math.min(L[2], 14);
      }
      const k = ((y - y0) * s.w + x) * 3;
      out[k] = a / spp; out[k + 1] = b / spp; out[k + 2] = c / spp;
    }
  }
  return out;
}

/** A single ball, seen slightly from above, with a transparent background. */
function ballScene(name) {
  return {
    w: 220, h: 220, spp: 500, floor: CLOTH, spheres: [{ c: [0, 1, 0], r: 1, mat: ballMat(name) }], ballOnly: true,
    lights: [{ x0: -7, x1: 1, z0: -9, z1: -3, y: 11, e: [9, 8.6, 8] }, { x0: 3, x1: 9, z0: 1, z1: 7, y: 12, e: [3.4, 3.2, 3] }],
    cam: { eye: [0, 15.5, 22], at: [0, 1, 0], fov: 4.45, aperture: 0, focus: 1 }, env: 0.16,
  };
}

// --- Output -------------------------------------------------------------------

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) { c ^= byte; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(w, h, rgba) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

async function renderParallel(s, quality, spec) {
  const total = new Float32Array(s.w * s.h * 3);
  const band = 8;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, cpus().length - 2) }, () => new Promise((resolve, reject) => {
      const worker = new Worker(file, { workerData: { spec, quality } });
      const give = () => {
        if (next >= s.h) { void worker.terminate(); resolve(); return; }
        const y0 = next; next += band;
        worker.postMessage([y0, Math.min(s.h, y0 + band)]);
      };
      worker.on('message', ([y0, rows]) => { total.set(rows, y0 * s.w * 3); give(); });
      worker.on('error', reject);
      give();
    })),
  );
  return total;
}

function finish(s, data, exposure) {
  const rgba = Buffer.alloc(s.w * s.h * 4);
  // Remove stray bright specks: no pixel may be far brighter than all of its neighbours.
  const src = data.slice();
  for (let y = 1; y < s.h - 1; y++) for (let x = 1; x < s.w - 1; x++) for (let c = 0; c < 3; c++) {
    const v = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) v.push(src[((y + j) * s.w + x + i) * 3 + c]);
    v.sort((a, b) => a - b);
    const k = (y * s.w + x) * 3 + c;
    data[k] = Math.min(data[k], v[6] * 1.15 + 0.01);
  }
  const half = s.w / 2;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const i = y * s.w + x;
      // A gentle glow: bright neighbours bleed, like a real lens.
      const vx = (x / s.w - 0.5) * 1.1, vy = (y / s.h - 0.5) * 1.1;
      const vignette = s.ballOnly ? 1 : 1 - 0.55 * Math.min(1, vx * vx + vy * vy) ** 1.2;
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(aces(data[i * 3 + c] * exposure * vignette) * 255);
      let alpha = 1;
      if (s.ballOnly) {
        const r = Math.hypot(x + 0.5 - half, y + 0.5 - half);
        alpha = Math.min(1, Math.max(0, half - 1 - r));
      }
      rgba[i * 4 + 3] = Math.round(alpha * 255);
    }
  }
  return rgba;
}

const resolveScene = (spec) => (spec.startsWith('ball-') ? ballScene(spec.slice(5)) : SCENES[spec]);

if (isMainThread) {
  const require = createRequire(import.meta.url);
  const Jimp = require('jimp-compact');
  mkdirSync(outDir, { recursive: true });
  const only = process.argv[2];
  const quality = Number(process.argv[3] ?? 1);
  const names = [...Object.keys(BALLS).map((b) => `ball-${b}`), ...Object.keys(SCENES)].filter((n) => !only || n.startsWith(only));
  for (const name of names) {
    const start = Date.now();
    const s = resolveScene(name);
    const rgba = finish(s, await renderParallel(s, quality, name), s.ballOnly ? 1.75 : 1.25);
    if (s.ballOnly) writeFileSync(path.join(outDir, `${name}.png`), png(s.w, s.h, rgba));
    else {
      const image = new Jimp({ data: rgba, width: s.w, height: s.h });
      await image.quality(82).writeAsync(path.join(outDir, `${name}.jpg`));
    }
    console.log(`${name}: ${((Date.now() - start) / 1000).toFixed(1)} s`);
  }
  process.exit(0);
} else {
  const s = resolveScene(workerData.spec);
  parentPort.on('message', ([y0, y1]) => {
    parentPort.postMessage([y0, renderRows(s, workerData.quality, y0, y1)]);
  });
}
