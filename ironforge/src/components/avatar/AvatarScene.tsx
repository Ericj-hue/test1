'use dom';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

import { DATA, META } from './data';

export interface AvatarProps {
  look: { body: string; skin: string; outfit: string; outfitColor: string; shoes: string; belt: string; wraps: string; knees: string; hair: string; hairColor: string; accessory: string; pose: string };
  colors: { skin: string; outfit: string; belt: string; wraps: string; knees: string; hair: string; rim: string };
  spin?: boolean;
  quality?: 'high' | 'low';
  dom?: import('expo/dom').DOMProps;
}

let buf: ArrayBuffer | null = null;
function bytes(): ArrayBuffer {
  if (!buf) {
    const s = atob(DATA);
    const a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    buf = a.buffer;
  }
  return buf;
}
const u16 = ([o, n]: number[]) => new Uint16Array(bytes(), o, n);
const u8 = ([o, n]: number[]) => new Uint8Array(bytes(), o, n);
const f32 = ([o, n]: number[]) => new Float32Array(bytes(), o, n);

interface Posed { pos: Float32Array; normal: Float32Array; f: Record<string, Float32Array>; eye: Uint8Array; tri: Uint16Array; m: (bone: number) => Float32Array; b: any; bar: number[] | null }
const cache = new Map<string, Posed>();
function posed(bodyId: string, poseId: string): Posed {
  const key = `${bodyId}/${poseId}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = META.bodies[bodyId] ?? META.bodies.athlete;
  const p = Math.max(0, META.poses.indexOf(poseId));
  const nv = META.nv as number;
  const q = u16(b.pos);
  const si = u8(META.si);
  const sw = u8(META.sw);
  const mats = f32(b.mats).subarray(p * META.bones * 12, (p + 1) * META.bones * 12);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = b.lo[0] + (q[i * 3] / 65535) * (b.hi[0] - b.lo[0]);
    const y = b.lo[1] + (q[i * 3 + 1] / 65535) * (b.hi[1] - b.lo[1]);
    const z = b.lo[2] + (q[i * 3 + 2] / 65535) * (b.hi[2] - b.lo[2]);
    let X = 0, Y = 0, Z = 0, t = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw[i * 4 + k];
      if (!w) continue;
      const o = si[i * 4 + k] * 12;
      X += w * (mats[o] * x + mats[o + 1] * y + mats[o + 2] * z + mats[o + 3]);
      Y += w * (mats[o + 4] * x + mats[o + 5] * y + mats[o + 6] * z + mats[o + 7]);
      Z += w * (mats[o + 8] * x + mats[o + 9] * y + mats[o + 10] * z + mats[o + 11]);
      t += w;
    }
    pos[i * 3] = X / t / 10;
    pos[i * 3 + 1] = Y / t / 10;
    pos[i * 3 + 2] = Z / t / 10;
  }
  const tri = u16(META.tri);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(tri, 1));
  g.computeVertexNormals();
  const normal = g.getAttribute('normal').array as Float32Array;
  const f: Record<string, Float32Array> = {};
  for (const [k, v] of Object.entries(b.f as Record<string, number[]>)) {
    const a = u16(v);
    const out = new Float32Array(nv);
    for (let i = 0; i < nv; i++) out[i] = v[2] + (a[i] / 65535) * v[3];
    f[k] = out;
  }
  const r: Posed = { pos, normal, f, eye: u8(META.eye), tri, m: (bone) => mats.subarray(bone * 12, bone * 12 + 12) as Float32Array, b, bar: b.bars[p] };
  cache.set(key, r);
  return r;
}

const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Positive inside the garment. The same shapes as the rendered artwork. */
function mask(kind: string, p: Posed): Float32Array {
  const { yn, xn, uA, arm, hy, hz } = p.f;
  const n = yn.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const y = yn[i], x = Math.abs(xn[i]), off = arm[i] > 0.5 ? 9 : 0;
    let v = -1;
    if (kind === 'shorts') v = Math.min(y - 2.5, 3.72 - y) - off;
    else if (kind === 'leggings') v = Math.min(y - 1.12, 3.78 - y) - off;
    else if (kind === 'singlet') v = Math.min(y - 2.52, 4.66 + 0.9 * ss(0.2, 0.42, x) - y, 0.78 + Math.max(0, 4.5 - y) * 1.6 - x) - (x > 0.9 ? off : 0);
    else if (kind === 'tank') v = Math.min(y - 3.2, 4.6 + 0.9 * ss(0.2, 0.42, x) - y, 0.76 + Math.max(0, 4.5 - y) * 1.6 - x) - (x > 0.9 ? off : 0);
    else if (kind === 'top') v = Math.min(y - 4.15, 4.75 + 0.7 * ss(0.2, 0.45, x) - y, 0.8 + Math.max(0, 4.5 - y) * 1.6 - x) - off;
    else if (kind === 'tee') v = arm[i] > 0.5 ? 0.52 - uA[i] : Math.min(y - 3.15, 4.97 + 2.5 * ss(0.26, 0.5, x) - y);
    else if (kind === 'belt') v = Math.min(y - 3.55, 3.95 - y) - off;
    else if (kind === 'knees') v = Math.min(y - 1.7, 2.3 - y) - off;
    else if (kind === 'wraps') v = Math.min(uA[i] - 1.78, 2.06 - uA[i]) - (arm[i] <= 0.5 ? 9 : 0);
    else if (kind === 'socks') v = Math.min(1.42 - y, y - 0.8) - off;
    else if (kind === 'hair') {
      const z = hz[i];
      const K = [[-0.5, -0.42], [-0.15, -0.2], [0.05, 0.12], [0.3, 0.24], [0.45, 0.3]];
      let line = z <= K[0][0] ? K[0][1] : K[4][1];
      for (let k = 0; k < 4; k++) if (z >= K[k][0] && z <= K[k + 1][0]) line = K[k][1] + ((z - K[k][0]) / (K[k + 1][0] - K[k][0])) * (K[k + 1][1] - K[k][1]);
      v = y > 5.2 ? hy[i] - line : -1;
    }
    if (p.eye[i]) v = -9;
    out[i] = v;
  }
  return out;
}

function shell(p: Posed, kind: string, thick: number, color: string, o: { rough?: number; metal?: number; smooth?: number } = {}): THREE.Mesh {
  const m = mask(kind, p);
  const idx: number[] = [];
  for (let t = 0; t < p.tri.length; t += 3) if (m[p.tri[t]] > 0 || m[p.tri[t + 1]] > 0 || m[p.tri[t + 2]] > 0) idx.push(p.tri[t], p.tri[t + 1], p.tri[t + 2]);
  let pos = new Float32Array(p.pos.length);
  for (let i = 0; i < pos.length; i++) pos[i] = p.pos[i] + p.normal[i] * thick;
  // Loose cloth: relax the surface so it does not show every muscle.
  for (let s = 0; s < (o.smooth ?? 0); s++) {
    const acc = new Float32Array(pos.length);
    const cnt = new Uint16Array(pos.length / 3);
    for (let t = 0; t < idx.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e], b = idx[t + ((e + 1) % 3)];
        for (let k = 0; k < 3; k++) { acc[a * 3 + k] += pos[b * 3 + k]; acc[b * 3 + k] += pos[a * 3 + k]; }
        cnt[a]++; cnt[b]++;
      }
    const n = new Float32Array(pos);
    for (let i = 0; i < cnt.length; i++) if (cnt[i]) for (let k = 0; k < 3; k++) n[i * 3 + k] = pos[i * 3 + k] * 0.5 + (acc[i * 3 + k] / cnt[i]) * 0.5;
    pos = n;
  }
  if (o.smooth) for (let i = 0; i < pos.length; i++) pos[i] += p.normal[i] * 0.005;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('gm', new THREE.BufferAttribute(m, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = `attribute float gm; varying float vGm;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGm = gm;')}`;
    s.fragmentShader = `varying float vGm;\n${s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vGm < 0.0) discard;')}`;
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true;
  return mesh;
}

function bodyMesh(p: Posed, skin: string): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
  g.setIndex(new THREE.BufferAttribute(p.tri, 1));
  const col = new Float32Array(p.pos.length);
  const s = new THREE.Color(skin);
  const eye = new THREE.Color('#CFC8C0');
  const iris = new THREE.Color('#20140D');
  const { hy, hz } = p.f;
  for (let i = 0; i < p.eye.length; i++) {
    const c = p.eye[i] ? (hz[i] > 0.437 ? iris : eye) : s;
    // Lips and nose a touch warmer.
    const warm = !p.eye[i] && hz[i] > 0.36 && hy[i] < 0.02 && hy[i] > -0.3 ? 0.06 : 0;
    col[i * 3] = c.r * (1 + warm); col[i * 3 + 1] = c.g * (1 - warm); col[i * 3 + 2] = c.b * (1 - warm);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.48, clearcoat: 0.14, clearcoatRoughness: 0.5, sheen: 0.25, sheenColor: new THREE.Color('#ff8a50') }));
  mesh.castShadow = true;
  return mesh;
}

function shoe(p: Posed, left: boolean, color: string, sole: string, heel: number, low: boolean): THREE.Group {
  const g = new THREE.Group();
  const { yn, xn, arm } = p.f;
  const a: THREE.Vector3[] = [], b: THREE.Vector3[] = [];
  let y0 = 9;
  for (let i = 0; i < yn.length; i++) {
    if (p.eye[i] || arm[i] > 0.5 || yn[i] > 1.12 || xn[i] > 0 !== left) continue;
    const v = new THREE.Vector3(p.pos[i * 3] + p.normal[i * 3] * 0.007, p.pos[i * 3 + 1] + p.normal[i * 3 + 1] * 0.004, p.pos[i * 3 + 2] + p.normal[i * 3 + 2] * 0.007);
    y0 = Math.min(y0, v.y);
    if (yn[i] < 0.75) a.push(v);
    if (yn[i] >= 0.6 && (!low || yn[i] < 0.8)) b.push(v);
  }
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  if (a.length > 4) g.add(new THREE.Mesh(new ConvexGeometry(a), m));
  if (b.length > 4 && !low) g.add(new THREE.Mesh(new ConvexGeometry(b), m));
  const foot = a.flatMap((v) => [new THREE.Vector3(v.x, y0 - 0.004, v.z), new THREE.Vector3(v.x, y0 + 0.012 + (v.z < 0.02 ? heel : 0), v.z)]);
  if (foot.length > 4) g.add(new THREE.Mesh(new ConvexGeometry(foot), new THREE.MeshStandardMaterial({ color: sole, roughness: 0.8 })));
  return g;
}

function barbell(at: number[], accent: string): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#B8BCC2', metalness: 1, roughness: 0.28 });
  const iron = new THREE.MeshStandardMaterial({ color: '#22242A', metalness: 0.5, roughness: 0.55 });
  const col = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.1, roughness: 0.5 });
  const cyl = (r: number, len: number, x: number, m: THREE.Material, seg = 48) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
    c.rotation.z = Math.PI / 2;
    c.position.x = x;
    c.castShadow = true;
    g.add(c);
  };
  cyl(0.0145, 1.31, 0, steel, 16);
  for (const s of [-1, 1]) {
    cyl(0.04, 0.03, s * 0.67, steel);
    cyl(0.025, 0.42, s * 0.88, steel, 20);
    cyl(0.225, 0.03, s * 0.707, col, 72);
    cyl(0.17, 0.034, s * 0.707, iron, 72);
    cyl(0.225, 0.03, s * 0.74, iron, 72);
    cyl(0.225, 0.03, s * 0.773, iron, 72);
    cyl(0.045, 0.03, s * 0.81, steel);
  }
  g.position.set(at[0] / 10, at[1] / 10, at[2] / 10);
  return g;
}

function accessory(kind: string, p: Posed): THREE.Object3D | null {
  if (kind === 'none') return null;
  const onHead = kind === 'cap' || kind === 'headphones';
  const m = p.m(onHead ? p.b.headBone : p.b.chestBone);
  const M = new THREE.Matrix4().set(m[0], m[1], m[2], m[3] / 10, m[4], m[5], m[6], m[7] / 10, m[8], m[9], m[10], m[11] / 10, 0, 0, 0, 1);
  const g = new THREE.Group();
  const [h0, h1] = p.b.head as number[][];
  const cx = [(h0[0] + h1[0]) / 20, (h0[1] + h1[1]) / 20, (h0[2] + h1[2]) / 20];
  const dark = new THREE.MeshStandardMaterial({ color: '#16171B', roughness: 0.6 });
  const orange = new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: '#E0A93B', metalness: 1, roughness: 0.25 });
  if (kind === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.104, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    dome.scale.set(0.9, 0.95, 1.1);
    dome.position.set(cx[0], cx[1] + 0.035, cx[2] + 0.012);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.083, 0.008, 40, 1, false, -Math.PI / 2, Math.PI), orange);
    brim.scale.set(0.92, 1, 1.15);
    brim.position.set(cx[0], cx[1] + 0.039, cx[2] + 0.085);
    g.add(dome, brim);
  } else if (kind === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 12, 48, Math.PI), dark);
    band.position.set(cx[0], cx[1], cx[2]);
    g.add(band);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 32), s > 0 ? orange : orange);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(cx[0] + s * 0.093, cx[1] - 0.005, cx[2]);
      g.add(cup);
    }
  } else {
    const nk = p.b.neck as number[];
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.105, kind === 'chain' ? 0.007 : 0.005, 10, 64), kind === 'chain' ? gold : orange);
    loop.scale.set(1, 1.25, 1);
    loop.rotation.x = Math.PI / 2 - 0.55;
    loop.position.set(nk[0] / 10, nk[1] / 10 - 0.055, nk[2] / 10 + 0.045);
    g.add(loop);
    if (kind === 'medal') {
      const md = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 48), gold);
      md.rotation.x = Math.PI / 2 - 0.15;
      md.position.set(nk[0] / 10, nk[1] / 10 - 0.16, nk[2] / 10 + 0.17);
      g.add(md);
    }
  }
  g.applyMatrix4(M);
  return g;
}

function build({ look, colors }: AvatarProps): THREE.Group {
  const p = posed(look.body, look.pose);
  const female = p.b.sex === 'female';
  const g = new THREE.Group();
  g.add(bodyMesh(p, colors.skin));
  const oc = colors.outfit;
  if (look.outfit === 'shorts') g.add(shell(p, 'shorts', 0.008, oc, { rough: 0.9 }));
  if (look.outfit === 'compression') g.add(shell(p, 'leggings', 0.004, oc, { rough: 0.6 }));
  if (look.outfit === 'singlet') g.add(shell(p, 'singlet', 0.004, oc, { rough: 0.55 }));
  if (look.outfit === 'tank') g.add(shell(p, 'leggings', 0.004, '#16171B'), shell(p, 'tank', 0.012, oc, { rough: 0.95, smooth: 6 }));
  if (look.outfit === 'tee') g.add(shell(p, 'leggings', 0.004, '#16171B'), shell(p, 'tee', 0.014, oc, { rough: 0.95, smooth: 8 }));
  if (female && (look.outfit === 'shorts' || look.outfit === 'compression')) g.add(shell(p, 'top', 0.006, oc, { rough: 0.7 }));
  if (look.belt !== 'none') g.add(shell(p, 'belt', 0.018, colors.belt, { rough: look.belt === 'gold' ? 0.28 : 0.42, metal: look.belt === 'gold' ? 0.9 : 0.05, smooth: 5 }));
  if (look.wraps !== 'none') g.add(shell(p, 'wraps', 0.005, colors.wraps, { rough: 0.9 }));
  if (look.knees !== 'none') g.add(shell(p, 'knees', look.knees === 'wraps' ? 0.011 : 0.008, colors.knees, { rough: 0.85 }));
  if (look.shoes !== 'none') {
    g.add(shell(p, 'socks', 0.003, '#202227', { rough: 1 }));
    const sc = { flat: ['#1B1C21', '#E8E9EC', 0], heel: ['#D9DCE1', '#8A4A20', 0.016], slipper: ['#26282E', '#F97316', 0] }[look.shoes] as [string, string, number] | undefined;
    if (sc) for (const l of [true, false]) g.add(shoe(p, l, sc[0], sc[1], sc[2], look.shoes === 'slipper'));
  }
  if (look.hair !== 'bald' && look.accessory !== 'cap') g.add(shell(p, 'hair', look.hair === 'short' ? 0.013 : 0.004, colors.hair, { rough: 1 }));
  const acc = accessory(look.accessory, p);
  if (acc) g.add(acc);
  if (p.bar) g.add(barbell(p.bar, colors.rim));
  return g;
}

export default function AvatarScene(props: AvatarProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ set(p: AvatarProps): void } | null>(null);
  const latest = useRef(props);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    latest.current = props;
    api.current?.set(props);
  }, [props]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: latest.current.quality !== 'low', alpha: true, powerPreference: 'low-power' });
    } catch {
      setTimeout(() => setFailed(true), 0);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, latest.current.quality === 'low' ? 1 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = latest.current.quality !== 'low';
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';
    renderer.domElement.setAttribute('aria-label', 'Your 3D athlete. Drag to rotate.');
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.22;
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    const key = new THREE.SpotLight('#FFE7D2', 34, 12, 0.5, 0.7);
    key.position.set(-1.7, 3.3, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.012;
    const rimA = new THREE.SpotLight('#F97316', 60, 12, 0.7, 0.8);
    rimA.position.set(2.4, 2.4, -2.2);
    const rimB = new THREE.SpotLight('#F97316', 36, 12, 0.7, 0.8);
    rimB.position.set(-2.5, 1.7, -2);
    const aim = new THREE.Object3D();
    aim.position.set(0, 0.95, 0);
    for (const l of [key, rimA, rimB]) l.target = aim;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.15, 72), new THREE.MeshStandardMaterial({ color: '#15161A', roughness: 0.35, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.008, 8, 120), new THREE.MeshBasicMaterial({ color: '#F97316' }));
    ring.rotation.x = -Math.PI / 2;
    const turn = new THREE.Group();
    scene.add(key, rimA, rimB, aim, floor, ring, turn);
    let group: THREE.Group | null = null;
    let angle = 0.35, vel = 0, drag: number | null = null, sig = '';
    const drop = (o: THREE.Object3D) => o.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.geometry.dispose();
        for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
      }
    });
    const set = (p: AvatarProps) => {
      const s = JSON.stringify([p.look, p.colors]);
      if (s === sig) return;
      sig = s;
      if (group) {
        turn.remove(group);
        drop(group);
      }
      group = build(p);
      turn.add(group);
      rimA.color.set(p.colors.rim);
      rimB.color.set(p.colors.rim);
      (ring.material as THREE.MeshBasicMaterial).color.set(p.colors.rim);
      const bx = new THREE.Box3().setFromObject(group);
      const h = bx.max.y;
      cam.userData = { h, wide: !!posed(p.look.body, p.look.pose).bar };
      size();
    };
    const size = () => {
      const w = el.clientWidth || 1, hh = el.clientHeight || 1;
      renderer.setSize(w, hh, false);
      cam.aspect = w / hh;
      const { h = 1.9, wide = false } = cam.userData as { h?: number; wide?: boolean };
      const need = Math.max((h + 0.3) / 2 / Math.tan((cam.fov * Math.PI) / 360), (wide ? 1.1 : 0.72) / Math.tan((cam.fov * Math.PI) / 360) / cam.aspect);
      cam.position.set(0, h * 0.56, need + 0.6);
      cam.lookAt(0, h * 0.48, 0);
      cam.updateProjectionMatrix();
    };
    api.current = { set };
    set(latest.current);
    const ro = new ResizeObserver(size);
    ro.observe(el);
    const down = (e: PointerEvent) => { drag = e.clientX; vel = 0; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (drag === null) return; vel = (e.clientX - drag) * 0.009; angle += vel; drag = e.clientX; };
    const up = () => { drag = null; };
    const keyd = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') vel = -0.06; if (e.key === 'ArrowRight') vel = 0.06; };
    const cv = renderer.domElement;
    cv.tabIndex = 0;
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', keyd);
    let id = 0, last = 0;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      // 30 frames a second is plenty for a slow turn, and saves battery.
      if (t - last < 32 || document.hidden) return;
      last = t;
      if (drag === null) { angle += vel + (latest.current.spin ? 0.004 : 0); vel *= 0.93; }
      turn.rotation.y = angle;
      turn.scale.y = 1 + Math.sin(t / 900) * 0.0016;
      renderer.render(scene, cam);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
      api.current = null;
      if (group) drop(group);
      pm.dispose();
      renderer.dispose();
      cv.remove();
    };
  }, []);
  if (failed) return <div style={{ color: '#A1A1AA', fontFamily: 'sans-serif', padding: 24, textAlign: 'center' }}>3D is not available on this device. Switch to the lighter avatar in Settings.</div>;
  return <div ref={host} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} />;
}
