// The ground: height field, permanent-shadow amount, surface colour, and the terrain mesh.
// heightAt / shadowAmt / albedo are pure (no DOM, no scene) so logic and tests can use them freely.
// heightAt = the prototype's ground (baseH + chapter-1 craters, rilles, ruins, rabbit mound), unchanged, looked up
// through a 32 m grid of the chapter-1 shapes near the point, then the authored area features (src/areas/*) from a
// 32 m spatial hash (docs/ARCHITECTURE.md "World, terrain, comms and light data").
import * as THREE from 'three';
import { fbm2, lerp, mulberry32, noise2, smooth } from '../core/math';
import { r128Diffuse } from '../core/r128-shading';
import { AREAS } from '../areas';
import { BASES, CRATERS, RABBIT, RILLES, SHADOWZ, type Crater, type Rille, type ShadowZone } from './layout';
import { compileFeature } from './macro';
import { CELL, SpatialHash } from './terrain/hash';
import type { Feature } from './terrain/features';

function baseH(x: number, z: number): number {
  let h = (fbm2(x * 0.018 + 11, z * 0.018, 4) - 0.5) * 3.0 + (fbm2(x * 0.09 + 3, z * 0.09, 3) - 0.5) * 0.5;
  const d = Math.hypot(x, z), m = smooth(135, 205, d);
  h += m * m * fbm2(x * 0.011 + 7, z * 0.011, 4) * 28;
  return h * (0.25 + 0.75 * smooth(6, 22, d));
}

/** Distance from (x, z) to a rille's centre line. */
export function rilleDist(r: Rille, x: number, z: number): number {
  let best = 1e9;
  const P = r.pts;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], bx = b.x - a.x, bz = b.z - a.z, l2 = bx * bx + bz * bz;
    let t = ((x - a.x) * bx + (z - a.z) * bz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (a.x + bx * t), dz = z - (a.z + bz * t), d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const BASE_H = BASES.map((b) => baseH(b.x, b.z));

/* ---------- chapter-1 shapes per 32 m cell (same order, same arithmetic: bit-identical to heightCh1Ref) ---------- */
interface Ch1Cell {
  bases: number[];
  craters: Crater[];
  zones: ShadowZone[];
  rilles: Rille[];
  rabbit: boolean;
}
const C1_MIN = -256, C1_N = 16; // cells cover x, z in [-256, 256): every chapter-1 shape lies within 230 m
const C1_EMPTY: Ch1Cell = { bases: [], craters: [], zones: [], rilles: [], rabbit: false };
const C1: Ch1Cell[] = [];
{
  // a shape with bounding circle (x, z, r) touches cell (i, j) if the circle reaches the cell's square
  const touches = (i: number, j: number, x: number, z: number, r: number): boolean => {
    const x0 = C1_MIN + i * CELL, z0 = C1_MIN + j * CELL;
    const dx = x < x0 ? x0 - x : x > x0 + CELL ? x - x0 - CELL : 0, dz = z < z0 ? z0 - z : z > z0 + CELL ? z - z0 - CELL : 0;
    return dx * dx + dz * dz <= r * r + 1e-6;
  };
  for (let i = 0; i < C1_N; i++)
    for (let j = 0; j < C1_N; j++) {
      const c: Ch1Cell = { bases: [], craters: [], zones: [], rilles: [], rabbit: false };
      BASES.forEach((b, k) => touches(i, j, b.x, b.z, 13) && c.bases.push(k));
      for (const k of CRATERS) if (touches(i, j, k.x, k.z, 2 * k.r)) c.craters.push(k);
      for (const s of SHADOWZ) if (!s.crater && touches(i, j, s.x, s.z, s.r)) c.zones.push(s);
      for (const r of RILLES) if (touches(i, j, r.x, r.z, 31)) c.rilles.push(r);
      c.rabbit = touches(i, j, RABBIT.x, RABBIT.z, 16);
      C1[i * C1_N + j] = c;
    }
}
function ch1Cell(x: number, z: number): Ch1Cell {
  const i = Math.floor((x - C1_MIN) / CELL), j = Math.floor((z - C1_MIN) / CELL);
  return i >= 0 && j >= 0 && i < C1_N && j < C1_N ? C1[i * C1_N + j] : C1_EMPTY;
}

/** The prototype's ground height at (x, z), evaluated only with the chapter-1 shapes near the point. */
export function heightCh1(x: number, z: number): number {
  const cell = ch1Cell(x, z);
  let h = baseH(x, z);
  for (const i of cell.bases) {
    const b = BASES[i], d = Math.hypot(x - b.x, z - b.z);
    if (d < 13) h = lerp(h, BASE_H[i], smooth(13, 6, d));
  }
  for (const c of cell.craters) {
    const dx = x - c.x, dz = z - c.z, dd = dx * dx + dz * dz;
    if (dd > 4 * c.r * c.r) continue;
    const t = Math.sqrt(dd) / c.r, bowl = t < 1 ? t * t - 1 : 0, rim = Math.exp(-Math.pow((t - 1) / 0.3, 2));
    h += c.dep * (bowl + rim * 0.35);
  }
  for (const s of cell.zones) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r) h -= 0.9 * (1 - smooth(0, s.r, d));
  }
  for (const r of cell.rilles) {
    if (Math.hypot(x - r.x, z - r.z) > 31) continue;
    const tAx = Math.abs((x - r.x) * r.ax.x + (z - r.z) * r.ax.z);
    const d = rilleDist(r, x, z);
    if (d < 4.5) {
      const q = d / 3.4;
      h -= 2.1 * Math.max(0, 1 - q * q) * smooth(26, 19, tAx);
    }
  }
  if (cell.rabbit) {
    const d = Math.hypot(x - RABBIT.x, z - RABBIT.z);
    if (d < 16) h += 2.4 * Math.exp(-Math.pow(d / 8, 2));
  }
  return h;
}

/* ---------- authored area features (32 m spatial hash) ---------- */
const FEATURES: Feature[] = [];
const FHASH = new SpatialHash<Feature>();
/** Add terrain features (applied after every feature already added). Call before any terrain mesh is built. */
export function addFeatures(list: readonly Feature[]): void {
  for (const f of list) {
    FEATURES.push(f);
    for (const b of f.bounds) FHASH.insert(f, b.x, b.z, b.r);
  }
}
addFeatures(AREAS.flatMap((a) => a.features.map(compileFeature)));
/** A registered feature by id (e.g. 'south.crater'), for queries such as rim heights. */
export function getFeature<T extends Feature = Feature>(id: string): T | undefined {
  return FEATURES.find((f) => f.id === id) as T | undefined;
}
/** Feature hash stats (for the debug map and the docs). */
export const featureStats = (): { features: number; cells: number; entries: number } => ({ features: FEATURES.length, cells: FHASH.size, entries: FHASH.entries });

/** Ground height at (x, z): the prototype's ground plus every area feature whose footprint covers the point's cell. */
export function heightAt(x: number, z: number): number {
  let h = heightCh1(x, z);
  const fs = FHASH.query(x, z);
  for (let i = 0; i < fs.length; i++) h = fs[i].apply(x, z, h);
  return h;
}

/** The prototype's heightAt exactly as ported (loops over every chapter-1 shape). Reference for tests. */
export function heightCh1Ref(x: number, z: number): number {
  let h = baseH(x, z);
  BASES.forEach((b, i) => {
    const d = Math.hypot(x - b.x, z - b.z);
    if (d < 13) h = lerp(h, BASE_H[i], smooth(13, 6, d));
  });
  for (let i = 0; i < CRATERS.length; i++) {
    const c = CRATERS[i], dx = x - c.x, dz = z - c.z, dd = dx * dx + dz * dz;
    if (dd > 4 * c.r * c.r) continue;
    const t = Math.sqrt(dd) / c.r, bowl = t < 1 ? t * t - 1 : 0, rim = Math.exp(-Math.pow((t - 1) / 0.3, 2));
    h += c.dep * (bowl + rim * 0.35);
  }
  for (const s of SHADOWZ) {
    if (s.crater) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r) h -= 0.9 * (1 - smooth(0, s.r, d));
  }
  for (const r of RILLES) {
    if (Math.hypot(x - r.x, z - r.z) > 31) continue;
    const tAx = Math.abs((x - r.x) * r.ax.x + (z - r.z) * r.ax.z);
    const d = rilleDist(r, x, z);
    if (d < 4.5) {
      const q = d / 3.4;
      h -= 2.1 * Math.max(0, 1 - q * q) * smooth(26, 19, tAx);
    }
  }
  {
    const d = Math.hypot(x - RABBIT.x, z - RABBIT.z);
    if (d < 16) h += 2.4 * Math.exp(-Math.pow(d / 8, 2));
  }
  return h;
}

/** 0..1: how deep (x, z) is inside a permanent shadow. */
export function shadowAmt(x: number, z: number): number {
  let a = 0;
  for (const s of SHADOWZ) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r) a = Math.max(a, smooth(s.r, s.r * 0.55, d));
  }
  return a;
}

export function inShadow(x: number, z: number): boolean {
  return shadowAmt(x, z) > 0.35;
}

/** Ground colour (linear RGB) at (x, z): grey regolith, darker craters and rilles, blue-black permanent shadow. */
export function albedo(x: number, z: number): [number, number, number] {
  let a = 0.17 + (fbm2(x * 0.06, z * 0.06 + 5, 4) - 0.5) * 0.1 + (noise2(x * 0.8, z * 0.8) - 0.5) * 0.035;
  for (const c of CRATERS) {
    const t = Math.hypot(x - c.x, z - c.z) / c.r;
    if (t < 1) a -= 0.04 * (1 - t);
    else if (t < 1.3) a += 0.015;
  }
  for (const r of RILLES) {
    if (Math.hypot(x - r.x, z - r.z) > 31) continue;
    if (rilleDist(r, x, z) < 3) a -= 0.05;
  }
  a = Math.max(0.06, a);
  const s = shadowAmt(x, z);
  return [lerp(a * 1.03, 0.03, s), lerp(a, 0.04, s), lerp(a * 0.95, 0.075, s)];
}

/* ---------- terrain mesh ---------- */
export const TERRAIN_SIZE = 440;
const SEG = 440;

function bumpTexture(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  const r2 = mulberry32(5);
  for (let i = 0; i < 700; i++) {
    const x = r2() * S, y = r2() * S, r = 1 + Math.pow(r2(), 3) * 10;
    for (let ox = -1; ox <= 1; ox++)
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * S, cy = y + oy * S;
        if (cx < -r || cx > S + r || cy < -r || cy > S + r) continue;
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(40,40,40,.9)');
        gr.addColorStop(0.7, 'rgba(110,110,110,.5)');
        gr.addColorStop(0.85, 'rgba(200,200,200,.6)');
        gr.addColorStop(1, 'rgba(128,128,128,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
      }
  }
  const im = g.getImageData(0, 0, S, S);
  for (let i = 0; i < im.data.length; i += 4) {
    const n = (r2() - 0.5) * 40;
    im.data[i] += n;
    im.data[i + 1] += n;
    im.data[i + 2] += n;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); // a height map, not a colour: no colour space
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(TERRAIN_SIZE / 4, TERRAIN_SIZE / 4);
  t.anisotropy = 8;
  return t;
}

/**
 * three r151+ normalises the screen-space surface derivatives in perturbNormalArb, which makes bump strength
 * independent of distance and far weaker up close. The approved look (r128) used the raw derivatives: the tiny
 * craters stand out sharply near Bolt and fade with distance. This restores the r128 function for the terrain only.
 */
function useR128Bump(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    const chunk = THREE.ShaderChunk.bumpmap_pars_fragment
      .replace('vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );', 'vec3 vSigmaX = dFdx( surf_pos.xyz );')
      .replace('vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );', 'vec3 vSigmaY = dFdy( surf_pos.xyz );');
    shader.fragmentShader = shader.fragmentShader.replace('#include <bumpmap_pars_fragment>', chunk);
  };
  mat.customProgramCacheKey = () => 'r128-bump';
}

/** Build the 440 m terrain mesh (vertex-coloured, bump-mapped) and add it to the scene. */
export function buildTerrain(scene: THREE.Scene): THREE.Mesh {
  const tg = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, SEG, SEG);
  tg.rotateX(-Math.PI / 2);
  const p = tg.attributes.position, cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightAt(x, z));
    const c = albedo(x, z);
    cols[i * 3] = c[0];
    cols[i * 3 + 1] = c[1];
    cols[i * 3 + 2] = c[2];
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  tg.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, bumpMap: bumpTexture(), bumpScale: 0.25 });
  useR128Bump(mat);
  r128Diffuse(mat);
  const terrain = new THREE.Mesh(tg, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);
  return terrain;
}
