// The gear, as simple generated geometry: the comb Bolt pulls, the basket with its ten lamps, what he wears for each other line,
// the bench with its tokens, and the things that lie on the plain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { col } from '../core/three-helpers';

type RGB = string;
const c = new THREE.Color();
function paint(g: THREE.BufferGeometry, hex: RGB): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  c.copy(col(hex)).multiplyScalar(0.8);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
/** A box with softened long edges (an 8-sided bar), w along x. */
function bar(w: number, h: number, d: number, hex: RGB, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const k = Math.min(h, d) * 0.28, s = new THREE.Shape();
  s.moveTo(-d / 2 + k, -h / 2).lineTo(d / 2 - k, -h / 2).lineTo(d / 2, -h / 2 + k).lineTo(d / 2, h / 2 - k).lineTo(d / 2 - k, h / 2).lineTo(-d / 2 + k, h / 2).lineTo(-d / 2, h / 2 - k).lineTo(-d / 2, -h / 2 + k);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  return paint(g.translate(x, y, z), hex);
}
const box = (w: number, h: number, d: number, hex: RGB, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
const rod = (r: number, l: number, hex: RGB, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry => paint(new THREE.CylinderGeometry(r, r * 0.8, l, 7).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);

const ORANGE = '#d9682a', CREAM = '#cfc4b0', DARK = '#2b2a2c', STEEL = '#77787a', AMBER = '#ffb35c', BLACK = '#141315';
export const gearMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 });
const merge = (g: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(g.map((q) => (q.deleteAttribute('uv'), q)));
const ring = (R: number, r: number, hex: RGB, x: number, y: number, z: number, rx = Math.PI / 2, rz = 0): THREE.BufferGeometry => paint(new THREE.TorusGeometry(R, r, 5, 12).rotateX(rx).rotateZ(rz).translate(x, y, z), hex);
/** A spring: a few turns of wire as rings, along y. */
const spring = (R: number, y0: number, y1: number, turns: number, hex: RGB, x = 0, z = 0): THREE.BufferGeometry[] => Array.from({ length: turns }, (_, i) => ring(R, 0.011, hex, x, y0 + ((y1 - y0) * (i + 0.5)) / turns, z, Math.PI / 2 + 0.18));
/** A plate torn off something, w x h, thick along z; `seed` makes its edge. */
function torn(w: number, h: number, t: number, hex: RGB, seed: number, back = hex): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = 13, r = (i: number): number => { const q = Math.sin(i * 91.7 + seed * 13.1) * 43758.5; return q - Math.floor(q); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(d)) ** 0.86, u = 0.5 * k * (0.84 + 0.2 * r(i));
    if (i) s.lineTo(c * u * w, d * u * h);
    else s.moveTo(c * u * w, d * u * h);
  }
  s.closePath();
  const g = paint(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2), hex);
  if (back !== hex) {
    const nz = g.getAttribute('normal'), cl = g.getAttribute('color'), b = col(back);
    for (let i = 0; i < nz.count; i++) if (nz.getZ(i) < 0.5) cl.setXYZ(i, b.r, b.g, b.b);
  }
  return g;
}

/* ---------- the comb ---------- */
const TOOTH = [0, 0.22, 0.3, 0.37, 0.42];
/** Height of the coil the rod is hooked into. */
export const combTop = (width: number, teeth: number): number => (width === 1 && teeth === 1 ? 0.2 : TOOTH[teeth]! + 0.14);
/** The comb by the levels of its width (1..5), teeth (1..4) and side magnets (0..4): bar along x, pulled towards +z, soil at y = 0. bar: vertices of the bar alone, all that casts from the widest one. */
export function combGeometry(width: number, teeth: number, pull: number): { g: THREE.BufferGeometry; bar: number } {
  const w = [0.8, 0.8, 1.3, 2.1, 3.4, 5.4][width]!, g: THREE.BufferGeometry[] = [], plate = width <= 1, tl = TOOTH[teeth]!, y = plate && teeth === 1 ? 0.09 : tl + 0.03;
  let first: THREE.BufferGeometry[];
  if (plate) {
    first = [bar(0.8, 0.07, 0.26, DARK, 0, y), bar(0.84, 0.05, 0.07, ORANGE, 0, y + 0.05, 0.12)];
    g.push(box(0.1, 0.1, 0.28, CREAM, -0.36, y + 0.03, 0), box(0.1, 0.1, 0.28, CREAM, 0.36, y + 0.03, 0));
    for (const x of [-0.17, 0.17]) g.push(rod(0.07, 0.07, STEEL, x, y + 0.06, -0.01));
  } else {
    first = [bar(w * 0.98, 0.09, 0.11, ORANGE, 0, y)];
    g.push(bar(w * 0.98, 0.05, 0.07, DARK, 0, y - 0.075, -0.01));
    for (const s of [-1, 1]) g.push(box(0.07, 0.15, 0.17, CREAM, s * w * 0.49, y, 0));
  }
  if (!plate || teeth > 1) {
    const n = Math.round(w / 0.21);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * 0.21;
      g.push(rod(teeth > 2 ? 0.025 : 0.021, tl, teeth > 1 ? CREAM : STEEL, x, y - 0.05 - tl / 2, -0.05, 0.35));
      if (teeth > 2) g.push(rod(0.031, 0.08, AMBER, x, y - 0.05, -0.02, 0.35));
      if (teeth > 3) g.push(rod(0.033, 0.12, BLACK, x, y + 0.02 - tl, -0.05 - tl * 0.16, 0.35));
    }
  }
  if (width >= 4) {
    // a wing in three pieces, with stays from a small mast
    const f = w * 0.3;
    for (const s of [-1, 1]) {
      const l = w * 0.4, a = Math.atan2(0.3, l);
      g.push(box(0.12, 0.15, 0.17, STEEL, s * f * 0.55, y, 0), rod(0.017, Math.hypot(l, 0.3), DARK, (s * l) / 2, y + 0.19, 0.03, 0, s * (Math.PI / 2 - a)));
      if (width === 5) g.push(box(0.12, 0.15, 0.17, STEEL, s * w * 0.34, y, 0), rod(0.05, 0.16, DARK, s * w * 0.485, y + 0.15, 0), paint(new THREE.IcosahedronGeometry(0.06, 1).translate(s * w * 0.485, y + 0.25, 0), '#ffd9a0'));
    }
    g.push(rod(0.03, 0.36, STEEL, 0, y + 0.2, 0.03));
  }
  // magnets at both ends
  if (pull) {
    const R = 0.07 + 0.022 * pull;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + 0.05 + R * 0.6);
      g.push(paint(new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.14 + 0.05 * pull, 8).rotateZ(Math.PI / 2).translate(x, y - 0.02, 0), BLACK));
      for (let i = 0; i < 1 + pull; i++) g.push(paint(new THREE.TorusGeometry(R, 0.016, 4, 10).rotateY(Math.PI / 2).translate(x + (i - pull / 2) * 0.045, y - 0.02, 0), '#c07a3c'));
    }
  }
  // the coil in the middle, where the rod is hooked in
  const top = combTop(width, teeth) - 0.04;
  g.push(rod(0.1, 0.12, DARK, 0, top, 0.02), rod(0.105, 0.035, AMBER, 0, top + 0.01, 0.02));
  const b = merge(first);
  return { g: merge([b, ...g]), bar: b.getAttribute('position').count };
}
/** The rod between Bolt's back and the comb: one metre along +z, stretched to fit. */
export const rodGeometry = (): THREE.BufferGeometry => merge([rod(0.022, 1, STEEL, -0.055, 0, 0.5, Math.PI / 2), rod(0.022, 1, STEEL, 0.055, 0, 0.5, Math.PI / 2), box(0.17, 0.05, 0.05, ORANGE, 0, 0, 0.12), box(0.17, 0.05, 0.05, ORANGE, 0, 0, 0.55)]);

/* ---------- the basket ---------- */
/** Size per level: width, height, depth. */
export const BASKET = [[0.5, 0.22, 0.22], [0.6, 0.4, 0.28], [0.68, 0.56, 0.35], [0.76, 0.7, 0.41], [0.8, 0.86, 0.44]] as const;
/** Radius of the ten lamps on its back, two rows of five. */
export const lampSize = (level: number): number => Math.min(0.065, (BASKET[level]![0] * 0.9) / 10);
/** An open bin: mouth up, its back (-z) towards the camera that follows Bolt. */
export function basketGeometry(level: number): THREE.BufferGeometry {
  const [w, h, d] = BASKET[level]!, t = 0.03, g: THREE.BufferGeometry[] = [];
  g.push(box(w, h, t, CREAM, 0, h / 2, -d / 2), box(w, h, t, CREAM, 0, h / 2, d / 2), box(t, h, d, CREAM, -w / 2, h / 2, 0), box(t, h, d, CREAM, w / 2, h / 2, 0), box(w, t, d, DARK, 0, t / 2, 0));
  g.push(bar(w + 0.07, 0.05, 0.06, ORANGE, 0, h, -d / 2), bar(w + 0.07, 0.05, 0.06, ORANGE, 0, h, d / 2), box(0.06, 0.05, d, ORANGE, -w / 2, h, 0), box(0.06, 0.05, d, ORANGE, w / 2, h, 0));
  // the dark strip the lamps sit on
  g.push(box(w * 0.94, lampSize(level) * 4.9, 0.02, DARK, 0, lampY(level), -d / 2 - 0.02));
  if (level > 1) g.push(box(w + 0.02, 0.05, 0.02, ORANGE, 0, h * 0.12, -d / 2 - 0.015));
  if (level > 2) g.push(box(w + 0.02, 0.05, 0.02, ORANGE, 0, h * 0.21, -d / 2 - 0.015));
  if (level > 3) g.push(bar(w + 0.06, 0.05, d + 0.05, ORANGE, 0, h * 0.36), box(0.05, h, 0.05, STEEL, -w / 2, h / 2, -d / 2), box(0.05, h, 0.05, STEEL, w / 2, h / 2, -d / 2));
  return merge(g);
}
/** Height of the lamps' middle on it. */
export const lampY = (level: number): number => (level === 0 ? 0.13 : BASKET[level]![1] * 0.62);
/** The lid of the largest one, hinged at its front edge (z = 0). */
export const lidGeometry = (): THREE.BufferGeometry => { const [w, , d] = BASKET[4]; return merge([box(w + 0.05, 0.03, d + 0.04, CREAM, 0, 0, -d / 2), box(w * 0.5, 0.035, 0.07, ORANGE, 0, 0.012, -d)]); };
/** The arm that throws by itself, by level 1..3: a post at the basket's side, coils, a cup. Turns about x at its foot. */
export function armGeometry(level: number): THREE.BufferGeometry {
  const g = [rod(0.024, 0.5, STEEL, 0, 0.25, 0), box(0.09, 0.09, 0.09, ORANGE, 0, 0, 0), paint(new THREE.CylinderGeometry(0.12, 0.07, 0.09, 8, 1, false).translate(0, 0.53, 0), DARK), ring(0.12, 0.014, AMBER, 0, 0.575, 0)];
  g.push(...spring(0.05, 0.05, 0.05 + 0.1 * level, level * 2, '#c07a3c'));
  return merge(g);
}

/* ---------- what he wears ---------- */
/** On the right forearm (elbow at the origin, wrist at y = -0.31): by purchases 1..4. */
export function throwGeometry(n: number): THREE.BufferGeometry {
  const g = [ring(0.098, 0.022, STEEL, 0, -0.26, 0)];
  if (n > 1) g.push(...spring(0.1, -0.22, -0.06, 4, '#c07a3c'));
  if (n > 2) g.push(paint(new THREE.CylinderGeometry(0.1, 0.09, 0.12, 10, 1, true).translate(0, -0.33, 0), CREAM), ring(0.1, 0.014, ORANGE, 0, -0.38, 0));
  if (n > 3) g.push(paint(new THREE.IcosahedronGeometry(0.075, 1).translate(0.0, -0.02, -0.06), AMBER), ring(0.1, 0.018, AMBER, 0, -0.29, 0), box(0.05, 0.2, 0.03, ORANGE, 0, -0.17, -0.11));
  return merge(g);
}
/** On a shin (knee at the origin, ankle at y = -0.25): by purchases 1..3. */
export function shinGeometry(n: number): THREE.BufferGeometry {
  const g = [bar(0.15, 0.2, 0.035, ORANGE, 0, -0.12, 0.1), bar(0.1, 0.05, 0.045, CREAM, 0, -0.05, 0.11)];
  if (n > 1) g.push(...spring(0.045, -0.24, -0.04, 5, '#c07a3c', 0, -0.13), rod(0.012, 0.24, STEEL, 0, -0.14, -0.13));
  return merge(g);
}
/** The wide shoes of the last level (ankle at the origin). */
export const shoeGeometry = (): THREE.BufferGeometry => merge([bar(0.36, 0.045, 0.5, DARK, 0, -0.118, 0.035), bar(0.37, 0.03, 0.09, ORANGE, 0, -0.095, 0.25), bar(0.37, 0.03, 0.09, ORANGE, 0, -0.095, -0.19)]);
/** Thin rings round the antenna, one per purchase. */
export const aimGeometry = (n: number): THREE.BufferGeometry => merge(Array.from({ length: n }, (_, i) => ring(0.1 - 0.02 * i, 0.009, i === n - 1 ? AMBER : STEEL, 0, 0.12 + 0.08 * i, 0)));

/* ---------- the bench: +z towards Bolt, the ship behind it (-z) ---------- */
export const BENCH_TOP = 0.98;
/** The eight pegs, in the order of the lines. */
export const PEGS: readonly (readonly [number, number, number])[] = Array.from({ length: 8 }, (_, i) => [-0.63 + (i % 4) * 0.42, i < 4 ? 1.78 : 1.36, -0.30] as const);
const plank = (w: number, h: number, seed: number): THREE.BufferGeometry => torn(w, h, 0.05, CREAM, seed, '#8b8172');
/** steps: how many vertices each further piece brings the drawing to, so that it can go up piece by piece. */
export function benchGeometry(shelves: number): { g: THREE.BufferGeometry; steps: number[] } {
  const g: THREE.BufferGeometry[] = [];
  g.push(plank(1.95, 0.9, 3).rotateX(-Math.PI / 2).translate(0, BENCH_TOP - 0.03, 0), box(1.5, 0.012, 0.09, ORANGE, 0.05, BENCH_TOP - 0.001, 0.2));
  // two broken landing-leg struts under it, crossed at each end
  for (const s of [-1, 1]) {
    g.push(rod(0.05, 1.12, STEEL, s * 0.68, 0.47, 0, 0.42 * s, 0.05), rod(0.042, 1.1, ORANGE, s * 0.72, 0.47, 0, -0.42 * s, -0.04), rod(0.075, 0.1, DARK, s * 0.7, 0.5, 0, 0, Math.PI / 2));
    g.push(paint(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 10).translate(s * 0.68, 0.03, s * 0.24), DARK));
  }
  // the upright piece of hull with the pegs
  g.push(plank(1.95, 1.12, 8).rotateX(-0.07).translate(0, 1.56, -0.37), box(1.7, 0.05, 0.012, ORANGE, 0, 2.0, -0.365, -0.07), box(0.07, 0.75, 0.07, STEEL, -0.8, 1.25, -0.43), box(0.07, 0.75, 0.07, STEEL, 0.8, 1.25, -0.43));
  for (const [x, y] of PEGS) g.push(rod(0.013, 0.1, STEEL, x, y, -0.31, Math.PI / 2 - 0.15), rod(0.03, 0.012, DARK, x, y, -0.345, Math.PI / 2));
  // vice, toolbox
  g.push(box(0.16, 0.12, 0.22, DARK, 0.66, BENCH_TOP + 0.06, 0.2), box(0.17, 0.1, 0.035, STEEL, 0.66, BENCH_TOP + 0.16, 0.13), box(0.17, 0.1, 0.035, STEEL, 0.66, BENCH_TOP + 0.16, 0.26), rod(0.014, 0.28, STEEL, 0.66, BENCH_TOP + 0.07, 0.38, Math.PI / 2), rod(0.01, 0.16, STEEL, 0.66, BENCH_TOP + 0.07, 0.5, 0, Math.PI / 2));
  g.push(bar(0.5, 0.26, 0.27, ORANGE, 1.28, 0.16, 0.12), bar(0.51, 0.04, 0.28, DARK, 1.28, 0.27, 0.12), rod(0.014, 0.3, STEEL, 1.28, 0.35, 0.12, 0, Math.PI / 2));
  // the pole and its lantern under a black hood
  g.push(rod(0.038, 3.4, STEEL, -1.12, 1.7, -0.28), rod(0.022, 0.5, STEEL, -0.94, 3.24, -0.28, 0, 1.1), ...hood(-0.76, 3.1, -0.28));
  if (shelves > 0) g.push(plank(0.62, 0.3, 21).rotateX(-Math.PI / 2).translate(1.24, 1.32, -0.3), rod(0.02, 0.7, STEEL, 1.02, 1.0, -0.38), rod(0.02, 1.3, STEEL, 1.46, 0.66, -0.38), rod(0.07, 0.16, '#c07a3c', 1.12, 1.42, -0.3), rod(0.05, 0.12, DARK, 1.36, 1.4, -0.28));
  if (shelves > 1) g.push(plank(0.58, 0.28, 24).rotateX(-Math.PI / 2).translate(1.24, 1.72, -0.3), rod(0.02, 1.1, STEEL, 1.46, 1.5, -0.38), rod(0.02, 0.75, STEEL, 1.02, 1.5, -0.38), box(0.2, 0.13, 0.16, CREAM, 1.18, 1.81, -0.3));
  if (shelves > 2) g.push(plank(1.5, 0.3, 27).rotateX(-Math.PI / 2).translate(0, 2.2, -0.38), rod(0.02, 0.5, STEEL, -0.6, 2.05, -0.46), rod(0.02, 0.5, STEEL, 0.6, 2.05, -0.46), rod(0.08, 0.14, DARK, -0.4, 2.29, -0.38), rod(0.06, 0.2, ORANGE, 0.1, 2.31, -0.38), box(0.26, 0.12, 0.18, STEEL, 0.5, 2.28, -0.38));
  let n = 0;
  return { steps: g.map((q) => (n += q.getAttribute('position').count)), g: merge(g) };
}
const hood = (x: number, y: number, z: number): THREE.BufferGeometry[] => [paint(new THREE.CylinderGeometry(0.07, 0.31, 0.24, 12, 1, true).translate(x, y, z), BLACK), paint(new THREE.CylinderGeometry(0.295, 0.06, 0.225, 12, 1, true).scale(1, -1, 1).translate(x, y - 0.012, z), '#4a3524')];
export const FLAMES: readonly (readonly [number, number, number])[] = [[-0.76, 2.98, -0.28], [-0.89, 2.98, -0.24], [-0.63, 2.98, -0.24]];
/** The same pieces as they fell: a loose heap, the pole leaning over it. */
export function pileGeometry(): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [plank(1.95, 0.9, 3).rotateX(-1.25).rotateY(0.3).translate(0.1, 0.32, 0.2), plank(1.95, 1.12, 8).rotateX(-1.0).rotateY(-0.5).translate(-0.3, 0.42, -0.35), rod(0.05, 1.12, STEEL, 0.6, 0.35, 0.1, 1.1, 0.7), rod(0.042, 1.1, ORANGE, -0.4, 0.3, 0.4, 1.3, -0.5), rod(0.05, 1.12, STEEL, 0.2, 0.55, -0.2, 0.5, 1.2), rod(0.042, 1.1, ORANGE, 0.75, 0.2, -0.4, 1.45, 0.2)];
  g.push(bar(0.5, 0.26, 0.27, ORANGE, 1.28, 0.16, 0.12), bar(0.51, 0.04, 0.28, DARK, 1.28, 0.27, 0.12), box(0.16, 0.12, 0.22, DARK, 0.9, 0.1, 0.6, 0.3, 0.2));
  g.push(rod(0.038, 3.4, STEEL, -0.28, 1.32, -0.18, 0.08, -0.72), ...hood(0.93, 2.42, -0.06));
  return merge(g);
}
export const PILE_FLAME = [0.93, 2.3, -0.06] as const;
/** What hangs on the pegs: a small sign of each line he has, a ring for every level. */
/** At its highest the sign is gold. */
export function tokensGeometry(levels: readonly number[], most: readonly number[] = []): THREE.BufferGeometry | null {
  const g: THREE.BufferGeometry[] = [];
  levels.forEach((n, i) => {
    if (!n) return;
    const [x, y, z] = PEGS[i]!, T = tokenOf(i);
    for (const q of T) g.push((n >= most[i]! ? paint(q, '#f0a516') : q).translate(x, y - 0.13, z + 0.03));
    for (let k = 0; k < n; k++) g.push(paint(new THREE.CylinderGeometry(0.036, 0.036, 0.013, 8).rotateX(Math.PI / 2).translate(x, y, z + 0.0 + k * 0.017), k % 2 ? CREAM : AMBER));
  });
  return g.length ? merge(g) : null;
}
/** One of them alone: what takes shape on the bench. */
export const tokenGeometry = (i: number): THREE.BufferGeometry => merge(tokenOf(i));
function tokenOf(i: number): THREE.BufferGeometry[] {
  switch (i) {
    case 0: return [box(0.26, 0.035, 0.03, ORANGE, 0, 0.04, 0), ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) => box(0.014, 0.1, 0.014, STEEL, x, -0.02, 0))];
    case 1: return [box(0.17, 0.14, 0.08, CREAM, 0, 0, 0), box(0.19, 0.025, 0.09, ORANGE, 0, 0.07, 0)];
    case 2: return [paint(new THREE.IcosahedronGeometry(0.055, 1).translate(0.04, 0.02, 0), BLACK), ring(0.07, 0.013, STEEL, -0.04, -0.03, 0, 0)];
    case 3: return [box(0.08, 0.16, 0.03, ORANGE, -0.02, 0.01, 0), box(0.15, 0.03, 0.05, DARK, 0.01, -0.08, 0)];
    case 4: return [-0.05, 0, 0.05].map((x) => rod(0.014, 0.18, CREAM, x, 0, 0));
    case 5: return [paint(new THREE.TorusGeometry(0.065, 0.026, 5, 10, Math.PI).translate(0, 0, 0), ORANGE), box(0.05, 0.05, 0.05, STEEL, -0.065, -0.03, 0), box(0.05, 0.05, 0.05, STEEL, 0.065, -0.03, 0)];
    case 6: return [ring(0.08, 0.01, STEEL, 0, 0, 0, 0), ring(0.045, 0.01, AMBER, 0, 0, 0, 0), box(0.02, 0.02, 0.03, DARK, 0, 0, 0)];
    default: return [box(0.02, 0.17, 0.02, STEEL, 0, 0, 0, 0, -0.5), paint(new THREE.CylinderGeometry(0.05, 0.03, 0.04, 8).translate(0.045, 0.08, 0), DARK), ring(0.03, 0.01, '#c07a3c', -0.035, -0.06, 0, 0)];
  }
}

/* ---------- things on the plain ---------- */
const SOIL = '#4a453f', IRON = '#0f0e10';
/** A buried lump: upturned dark soil round a black, angular nugget that stands a third of a metre out of the ground. */
export function lumpGeometry(): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [paint(new THREE.ConeGeometry(0.62, 0.15, 14, 1, true).translate(0, 0.045, 0), IRON)], n = new THREE.IcosahedronGeometry(0.27, 0), p = n.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.28 * Math.sin(p.getX(i) * 17 + p.getY(i) * 11 + p.getZ(i) * 23); p.setXYZ(i, p.getX(i) * k * 0.86, p.getY(i) * k * 1.25, p.getZ(i) * k * 0.8); }
  n.computeVertexNormals();
  g.push(paint(n.rotateZ(0.35).translate(0.02, 0.1, 0), '#1a191c'));
  for (let i = 0; i < 11; i++) { const a = i * 0.571, d = 0.42 + 0.07 * Math.sin(i * 7), s = 0.05 + 0.03 * Math.sin(i * 3.1) ** 2; g.push(paint(new THREE.OctahedronGeometry(s).scale(1.2, 0.8, 1).rotateY(i).translate(Math.cos(a) * d, 0.045, Math.sin(a) * d), i % 3 ? IRON : '#2c2825')); }
  return merge(g).scale(1.3, 1.35, 1.3);
}
/** Over a buried part: a low mound of pale soil and a corner of torn metal. */
export const partMoundGeometry = (): THREE.BufferGeometry => merge([paint(new THREE.SphereGeometry(0.62, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.26, 1), SOIL), torn(0.3, 0.34, 0.03, CREAM, 5).rotateX(-0.6).rotateY(0.5).translate(0.12, 0.18, 0.12), rod(0.03, 0.3, STEEL, -0.18, 0.16, 0.05, 0.5, 0.6), box(0.1, 0.1, 0.1, ORANGE, -0.05, 0.16, 0.24, 0.4, 0.3)]);
/** An upright torn piece of hull, taller than Bolt's shoulder: +z is its pale side. */
export const scrapGeometry = (): THREE.BufferGeometry => merge([torn(0.62, 2.15, 0.05, '#e6dcc9', 31, '#1d1b1c').translate(0, 0.93, 0), box(0.5, 0.06, 0.012, ORANGE, 0.0, 1.45, 0.03), rod(0.025, 0.7, DARK, 0.2, 0.7, -0.05, 0.1, 0.3)]);
/** The lamp on the hull: head towards +z, a black cage before the glass. */
export const lampGeometry = (): THREE.BufferGeometry => merge([paint(new THREE.CylinderGeometry(0.225, 0.15, 0.3, 12, 1, false).rotateX(Math.PI / 2).translate(0, 0, 0), ORANGE), paint(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.17), DARK), ...[0, 1, 2].map((i) => box(0.46, 0.028, 0.02, BLACK, 0, 0, 0.215, 0, (i * Math.PI) / 3)), rod(0.03, 0.5, STEEL, 0, 0, -0.32, Math.PI / 2), box(0.12, 0.12, 0.12, DARK, 0, 0, -0.55)]);
export { merge, rod, box, ring };
