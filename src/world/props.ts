// Static props: scattered rocks, the rabbit rock, the opening ridge, the base ruins, the puzzle-4 wall rock,
// and the list of round colliders Bolt (and the camera) are pushed out of.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash3, mulberry32, noise2, rad, smooth } from '../core/math';
import { getModel, getNode } from '../core/models';
import { V, col } from '../core/three-helpers';
import { PAINT } from '../config/tuning';
import { addBroadNormals } from './broad';
import { emptyUnseen, limitCasters, type Thin } from './casters';
import { tier } from '../render/quality';
import { keyDir, markShadowsDirty, scene } from '../render/renderer';
import { shrinkTexture, shrinkTextures } from '../render/shrink';
import { MOUND, RABBIT_BANKS, RABBIT_COLLIDERS, WALL_BANKS, WALL_COLLIDERS, bankAt, bankMatrix, type Bank } from './banks';
import { clutter, seat } from './clutter';
import { BASES, EP2, RABBIT, RIDGE_C, ROCKF, VIEW, WALL_C, addG, type GP } from './layout';
import { heightAt, shadowAmt } from './terrain';
import { beforeRender, groundAt, inView, plain } from './terrain/mesh';
import { valleyRocks } from './valley-rocks';
import { WALK_EDGE, beforeSouth, onSouth, reach, southOpen } from './terrain/region';
import { dusty, rockMaterial, soilMaterial } from './terrain/mesh-material';

/** A round obstacle. With h, Bolt can jump over it once he is more than h above its ground. */
export interface Collider {
  x: number;
  z: number;
  r: number;
  h?: number;
}
/** Every collider in the world. Order only matters among overlapping ones (the rabbit's ears and mound, the ridge stones), which keep the prototype's order. */
export const COLLIDERS: Collider[] = [];

/* ---------- rocks ---------- */
const rockSrc = getModel('rocks');
shrinkTextures(rockSrc, 512);
const rockMat = rockMaterial(getNode<THREE.Mesh>(rockSrc, 'Rock_0').material as THREE.MeshStandardMaterial, { instanced: true, detail: 0.9 });
rockMat.shadowSide = THREE.FrontSide;

/** An instanced set whose matrices and per-rock data (rockMaterial's aRock) are rewritten as the view moves. */
class RockSet {
  readonly mesh: THREE.InstancedMesh;
  private readonly rock: THREE.InstancedBufferAttribute;
  n = 0;
  /** How many from the front cast; -1: all. */
  cast = -1;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number, shadows: boolean, name: string) {
    const g = geo.clone();
    this.rock = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.rock.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aRock', this.rock);
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    let all = 0;
    this.mesh.onBeforeShadow = () => {
      all = this.mesh.count;
      if (this.cast >= 0) this.mesh.count = this.cast;
    };
    this.mesh.onAfterShadow = () => (this.mesh.count = all);
    scene.add(this.mesh);
  }
  /** Copy instance i of a store to the end of this set, f times its size and `up` metres higher. */
  push(m: Float32Array, d: Float32Array, i: number, f = 1, up = 0): void {
    if (this.n >= this.max) return;
    const a = this.mesh.instanceMatrix.array as Float32Array, b = this.rock.array as Float32Array, k = this.n++;
    for (let j = 0; j < 16; j++) a[k * 16 + j] = j < 12 ? m[i * 16 + j] * f : m[i * 16 + j];
    a[k * 16 + 13] += up;
    for (let j = 0; j < 4; j++) b[k * 4 + j] = d[i * 4 + j];
    b[k * 4] += up;
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of [this.mesh.instanceMatrix, this.rock]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    this.n = 0;
  }
}
/** Soil banked against rocks and ruins (banks.ts); placed before the first frame. */
const heaps = { mats: [] as number[], x: [] as number[], z: [] as number[] };
const ht = new THREE.Quaternion(), UP = V(0, 1, 0);
function heap(b: Bank): void {
  heaps.mats.push(...bankMatrix(b).elements);
  heaps.x.push(b.x);
  heaps.z.push(b.z);
}
/**
 * How far the ground as drawn at this moment lies above `own`, the height a thing at x, z was placed at. From some 40 m
 * on the plain's cells are 2 m and more wide and cut off every crest: without this, stones there hang in the sky.
 */
function lift(x: number, z: number, own: number): number {
  const f = plain!, r = reach(x, z);
  if ((x - f.fx) ** 2 + (z - f.fz) ** 2 < 64 || r > 140 || f.levelAt(x, z) < 0) return 0;
  const d = f.surface(x, z) - own;
  return r < WALK_EDGE ? d : Math.min(0, d); // further out the rim may lie on top of the plain
}
/**
 * Does the shadow of a stone of size s at x, z lie at its foot? The land casts none, so on a crater's rim a stone's shadow
 * would skip the shaded slope below it and fall on the sunlit floor beyond, a dark smudge without a cause.
 */
function shadowHolds(x: number, z: number, s: number): boolean {
  const flat = Math.hypot(keyDir.x, keyDir.z);
  if (keyDir.y < 0.02 || flat < 0.1) return true;
  const f = plain!, ux = -keyDir.x / flat, uz = -keyDir.z / flat, fall = keyDir.y / flat, top = f.surface(x, z) + s;
  for (let d = 0.8; d < 14; d *= 1.5) if (f.levelAt(x + ux * d, z + uz * d) >= 0 && top - fall * d - f.surface(x + ux * d, z + uz * d) > s * 1.5 + 0.12) return false;
  return true;
}
/** Every stone of the plain but the gravel: where it lies and its half-size (0: left out). */
export let stones: readonly { x: number; z: number; s: number }[] = [];
const rockGeo = (name: string): THREE.BufferGeometry => getNode<THREE.Mesh>(rockSrc, name).geometry;

{
  // the approved scatter: the same random draws in the same order, so every rock keeps its place, size and turn
  const rng = mulberry32(77);
  const list: { x: number; z: number; s: number }[] = [];
  ROCKF.forEach((f) => {
    for (let i = 0; i < 44; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 8;
      list.push({ x: f.x + Math.cos(a) * d, z: f.z + Math.sin(a) * d, s: 0.15 + Math.pow(rng(), 2) * 0.95 });
    }
  });
  let n = 0;
  while (n < 520) {
    const a = rng() * Math.PI * 2, d = 7 + Math.pow(rng(), 0.8) * 170, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.hypot(VIEW.x - x, VIEW.z - z) < 5 || Math.hypot(RABBIT.x - x, RABBIT.z - z) < 7) continue;
    list.push({ x, z, s: 0.08 + Math.pow(rng(), 5) * 0.9 });
    n++;
  }
  const placed = list.length, extra = clutter(list), SHAPES = 3, total = placed + extra.length, mats = new Float32Array(total * 16), data = new Float32Array(total * 4), own = new Float32Array(total);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1), ps = V(0, 0, 0);
  list.forEach((r, i) => {
    sc.set(r.s * (0.8 + rng() * 0.5), r.s * (0.6 + rng() * 0.4), r.s * (0.8 + rng() * 0.5));
    const lies = seat(groundAt, r.x, r.z), gy = lies ?? 0;
    own[i] = groundAt(r.x, r.z);
    ps.set(r.x, gy - r.s * 0.22, r.z);
    e.set(rng() * 6, rng() * 6, rng() * 6);
    q.setFromEuler(e);
    m.compose(ps, q, sc).toArray(mats, i * 16);
    const v = 0.75 + rng() * 0.4;
    data.set([gy, r.s, 0.62 + v * 0.36, shadowAmt(r.x, r.z)], i * 4);
    if (lies === null) r.s = 0; // on a cliff out of reach: left out, after the draws it takes from rng
    // soil heaped at the foot of the larger ones
    if (r.s > 0.3 && Math.hypot(r.x, r.z) < 150) heap({ x: r.x, z: r.z, w: r.s * 1.75, h: r.s * 0.17, l: r.s * (1.5 + (i % 5) * 0.12), yaw: i });
  });
  // the small company between them, sunk by a third
  extra.forEach((r, j) => {
    const i = placed + j, h = (k: number): number => hash3(j, k, 77), gy = heightAt(r.x, r.z);
    sc.set(r.s * (0.85 + h(0) * 0.35), r.s * (0.6 + h(1) * 0.3), r.s * (0.85 + h(2) * 0.35));
    e.set(h(3) * 0.9 - 0.45, h(4) * 6.3, h(5) * 0.9 - 0.45);
    m.compose(ps.set(r.x, gy + r.s * 0.12, r.z), q.setFromEuler(e), sc).toArray(mats, i * 16);
    own[i] = gy;
    data.set([gy, r.s, 0.9 + 0.16 * h(6), shadowAmt(r.x, r.z)], i * 4);
    list.push(r);
  });
  stones = list;
  // when the south opens or closes, the few that lie out there come to lie on the ground as it is drawn now
  const size = list.map((r) => r.s);
  onSouth(() =>
    list.forEach((r, i) => {
      if (Math.hypot(r.x, r.z) < WALK_EDGE - 1 || !size[i]) return;
      const y = seat(groundAt, r.x, r.z), up = (y ?? own[i]) - data[i * 4], steep = southOpen() && Math.hypot(groundAt(r.x + 0.5, r.z) - groundAt(r.x - 0.5, r.z), groundAt(r.x, r.z + 0.5) - groundAt(r.x, r.z - 0.5)) > 0.6;
      r.s = y === null || steep ? 0 : size[i]!;
      own[i] = groundAt(r.x, r.z);
      mats[i * 16 + 13] += up;
      data[i * 4] += up;
    }),
  );
  // full: near ones; far: simplified; quiet: simplified, out of the sun's shadow box or too small to matter in it
  const full: RockSet[] = [], far: RockSet[] = [], quiet: RockSet[] = [];
  for (let k = 0; k < SHAPES; k++) {
    full.push(new RockSet(rockGeo(`Rock_${k}`), rockMat, 90, true, 'Rocks_Full'));
    far.push(new RockSet(rockGeo(`Rock_${k}_far`), rockMat, 150, true, 'Rocks_Far'));
    quiet.push(new RockSet(rockGeo(`Rock_${k}_far`), rockMat, 600, false, 'Rocks_Quiet'));
  }
  // and the smallest of the company as gravel stones, a third of the triangles
  far.push(new RockSet(rockGeo('Rock_3'), rockMat, 420, true, 'Pebbles_Far'));
  quiet.push(new RockSet(rockGeo('Rock_3'), rockMat, 1300, false, 'Pebbles_Quiet'));

  // whether each stone may cast (shadowHolds), asked once per direction of the key light
  const castFor = new Int16Array(total), castOk = new Uint8Array(total), sunAt = V(0, 0, 0), aside = new Int32Array(90);
  let sunNo = 0;
  const TINY = tier.name === 'phone' ? 0.013 : 0; // a stone that looks no larger than this (its size by its distance: some 4 pixels) is as good as a pebble
  // refilled when the camera has moved or turned a little, or the light has; what is behind it stays only while it can cast a shadow into view
  let lx = 1e9, lz = 1e9, ldx = 0, ldz = 0;
  beforeRender((cam, fx, fz) => {
    const E = cam.matrixWorld.elements, dx = -E[8], dz = -E[10];
    const sunMoved = sunAt.dot(keyDir) < 0.9993; // 2 degrees
    if (!sunMoved && (E[12] - lx) ** 2 + (E[14] - lz) ** 2 < 1 && dx * ldx + dz * ldz > 0.995 * Math.sqrt((dx * dx + dz * dz) * (ldx * ldx + ldz * ldz))) return;
    if (sunMoved) {
      sunAt.copy(keyDir);
      sunNo = (sunNo % 32000) + 1;
    }
    lx = E[12];
    lz = E[14];
    ldx = dx;
    ldz = dz;
    let still = 0;
    for (let i = 0; i < total; i++) {
      const { x, z, s } = list[i];
      if (!s) continue;
      const big = i < placed, d2 = (x - lx) ** 2 + (z - lz) ** 2, reach = big ? 60 + s * 260 : 14 + s * 320 * tier.density;
      if (d2 > reach * reach) continue;
      const f2 = (x - fx) ** 2 + (z - fz) ** 2, seen = inView(x, z, 3 + s);
      let castIn = big ? s > 0.1 && f2 < 30 * 30 : s > 0.09 && f2 < 15 * 15 && (seen || f2 < 25);
      if (!castIn && !seen) continue;
      const near = big ? 5 + s * 16 : s > 0.1 ? 1.5 + s * 8 : 0, k = i % SHAPES, up = lift(x, z, own[i]);
      if (castIn) {
        if (castFor[i] !== sunNo) {
          castFor[i] = sunNo;
          castOk[i] = shadowHolds(x, z, s) ? 1 : 0;
        }
        castIn = !!castOk[i];
      }
      if (d2 < near * near) {
        if (castIn) full[k].push(mats, data, i, 1, up);
        else if (still < aside.length) aside[still++] = i;
      }
      else (castIn ? far : quiet)[(big || s > 0.13) && s * s > TINY * TINY * d2 ? k : SHAPES].push(mats, data, i, 1, up);
    }
    for (const r of full) r.cast = r.n;
    for (let j = 0; j < still; j++) full[aside[j] % SHAPES].push(mats, data, aside[j], 1, lift(list[aside[j]].x, list[aside[j]].z, own[aside[j]]));
    for (const r of full) r.flush();
    for (const r of far) r.flush();
    for (const r of quiet) r.flush();
  });
}

/* ---------- gravel round Bolt: the same stones in the same places every time, one 2 m cell at a time ---------- */
{
  const CELL = 2, SIDE = tier.density > 0.9 ? 16 : 12, PER = Math.round(14 * (0.4 + 0.6 * tier.density)), TINY = tier.name === 'phone' ? 0.0022 : 0, /* smaller than a pixel: not drawn */ REACH = (SIDE / 2 - 1) * CELL, count = SIDE * SIDE * PER;
  const set = new RockSet(rockGeo('Rock_3'), rockMat, count, false, 'Gravel');
  const base = new Float32Array(count * 16), data = new Float32Array(count * 4), size = new Float32Array(count), gx = new Float32Array(count), gz = new Float32Array(count), here = new Int32Array(SIDE * SIDE * 2).fill(1 << 30);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1), ps = V(0, 0, 0);
  const keepOut = (x: number, z: number): boolean => Math.hypot(x - RABBIT.x, z - RABBIT.z) < 3 || Math.hypot(x, z) < 1.2;
  const fill = (cx: number, cz: number, slot: number): void => {
    // stones gather in patches; most of the ground stays smooth dust
    let patch = smooth(0.46, 0.72, noise2(cx * 0.37 + 40, cz * 0.37) * 0.6 + noise2(cx * 0.11, cz * 0.11 + 9) * 0.4);
    for (const f of ROCKF) patch = Math.max(patch, smooth(11, 6, Math.hypot(cx * CELL + 1 - f.x, cz * CELL + 1 - f.z)));
    for (let j = 0; j < PER; j++) {
      const i = slot * PER + j, r = (k: number): number => hash3(cx, cz, j * 8 + k), big = r(5);
      const x = (cx + r(0)) * CELL, z = (cz + r(1)) * CELL, s = r(2) > 0.12 + patch * 0.88 || keepOut(x, z) ? 0 : 0.018 + 0.075 * big * big * big + 0.02 * patch;
      size[i] = s;
      if (!s) continue;
      const y = heightAt(x, z);
      e.set(r(3) * 6, r(4) * 6, r(6) * 6);
      m.compose(ps.set(x, y + s * 0.05, z), q.setFromEuler(e), sc.set(s, s * (0.7 + 0.3 * r(7)), s)).toArray(base, i * 16);
      gx[i] = x;
      gz[i] = z;
      data[i * 4] = y;
      data[i * 4 + 1] = Math.max(s, 0.001);
      data[i * 4 + 2] = 0.9 + 0.14 * r(4);
      data[i * 4 + 3] = shadowAmt(x, z);
    }
  };
  let lx = 1e9, lz = 1e9, ldx = 0, ldz = 0;
  beforeRender((cam, fx, fz) => {
    const E = cam.matrixWorld.elements, dx = -E[8], dz = -E[10];
    if ((fx - lx) ** 2 + (fz - lz) ** 2 < 0.09 && dx * ldx + dz * ldz > 0.998 * Math.sqrt((dx * dx + dz * dz) * (ldx * ldx + ldz * ldz))) return;
    lx = fx;
    lz = fz;
    ldx = dx;
    ldz = dz;
    const cx = Math.floor(fx / CELL) - SIDE / 2 + 1, cz = Math.floor(fz / CELL) - SIDE / 2 + 1;
    for (let a = 0; a < SIDE; a++)
      for (let b = 0; b < SIDE; b++) {
        const i = cx + a, k = cz + b, slot = (((k % SIDE) + SIDE) % SIDE) * SIDE + (((i % SIDE) + SIDE) % SIDE);
        if (here[slot * 2] !== i || here[slot * 2 + 1] !== k) {
          here[slot * 2] = i;
          here[slot * 2 + 1] = k;
          fill(i, k, slot);
        }
        if (!inView((i + 0.5) * CELL, (k + 0.5) * CELL, 1.6)) continue;
        for (let j = slot * PER, e = j + PER; j < e; j++) {
          if (!size[j]) continue;
          // stones shrink away towards the edge of the patch, the finest ones first, so none pops up
          if (TINY && size[j] ** 2 < TINY * TINY * ((gx[j] - E[12]) ** 2 + (gz[j] - E[14]) ** 2)) continue;
          const f = Math.min(1, (REACH * Math.min(1, 0.45 + size[j] * 9) - Math.max(Math.abs(gx[j] - fx), Math.abs(gz[j] - fz))) / 3);
          if (f > 0) set.push(base, data, j, f);
        }
      }
    set.flush();
  });
}

/* ---------- landmarks: remodelled from the approved shapes, all from one atlas (art/blender/game_landmarks.py) ---------- */
const markSrc = getModel('landmarks');
shrinkTextures(markSrc, 1024);
const markOwn = getNode<THREE.Mesh>(markSrc, 'Rabbit').material as THREE.MeshStandardMaterial;
shrinkTexture(markOwn.map!, 512); // only broad tones: the shapes are in the normal map, the grain in the shared tiles
const markMat = rockMaterial(markOwn, { instanced: false, detail: 1.6 });
// the shaded side of the wall rock is seen from the rocket at dawn: the edges of its blocks must not glint one by one
const wallMat = rockMaterial(markMat, { instanced: false, detail: 1.6, broad: true });
wallMat.normalScale.setScalar(0.45);
markMat.shadowSide = wallMat.shadowSide = THREE.DoubleSide; // thin slabs leak light along their edges when only their back faces cast
/**
 * The great rocks and the ruins cast into the wide box of a low sun from 75 m away, also behind his back: they are left out of the shadow map
 * while neither they nor any of their shadow can be in the picture (asked with a few metres to spare).
 */
const distant: { m: THREE.Mesh; c: THREE.Vector3; r: number }[] = [];
beforeRender(() => {
  const flat = Math.hypot(keyDir.x, keyDir.z) || 1, hx = keyDir.x / flat, hz = keyDir.z / flat, slow = flat / Math.max(0.05, keyDir.y);
  for (const o of distant) {
    if (!o.r) {
      o.m.geometry.computeBoundingSphere();
      const b = o.m.geometry.boundingSphere!;
      o.r = b.radius * o.m.matrixWorld.getMaxScaleOnAxis();
      o.c.copy(b.center).applyMatrix4(o.m.matrixWorld);
    }
    const long = Math.min(160, (2 * o.r + 6) * slow);
    let on = false;
    for (let t = 0; !on && t < long + o.r; t += o.r) on = inView(o.c.x - hx * Math.min(t, long), o.c.z - hz * Math.min(t, long), o.r * 1.5 + 5);
    if (on === o.m.castShadow) continue;
    o.m.castShadow = on;
    markShadowsDirty();
  }
});
function landmark(name: string, mat = markMat): THREE.Mesh {
  const m = new THREE.Mesh(getNode<THREE.Mesh>(markSrc, name).geometry, mat);
  m.name = name;
  m.castShadow = m.receiveShadow = true;
  emptyUnseen(m);
  distant.push({ m, c: V(0, 0, 0), r: 0 });
  return m;
}
/* ---------- the rabbit rock: two ear-like spires, seen side by side only from the photo's hollow ---------- */
export const RABBIT_GROUP = new THREE.Group();
/** World position of the tip of the left (taller) ear: its shadow tip is puzzle 3's answer. */
export const EAR_TOP = new THREE.Vector3();
{
  const gy = heightAt(RABBIT.x, RABBIT.z);
  RABBIT_GROUP.position.set(RABBIT.x, gy, RABBIT.z);
  RABBIT_GROUP.rotation.y = -rad(15);
  scene.add(RABBIT_GROUP);
  RABBIT_GROUP.add(landmark('Rabbit'));
  RABBIT_BANKS.forEach(heap);
  RABBIT_GROUP.updateMatrixWorld(true);
  for (const { x, ...c } of RABBIT_COLLIDERS) {
    const w = V(x, 0, 0).applyMatrix4(RABBIT_GROUP.matrixWorld);
    COLLIDERS.push({ x: w.x, z: w.z, ...c });
  }
  EAR_TOP.set(-5.6, 13.9, 0).applyMatrix4(RABBIT_GROUP.matrixWorld);
}

/* ---------- knee-high ridge across the opening walk: the first jump (one mesh: one draw call) ---------- */
const ridge: THREE.BufferGeometry[] = [];
for (let k = -2; k <= 2; k++) {
  const x = RIDGE_C.x + EP2.x * k * 2.2, z = RIDGE_C.z + EP2.z * k * 2.2, r = 1.2 + (k % 2 ? 0.15 : 0);
  ridge.push(landmark(`Ridge_${k + 2}`).geometry.clone().translate(x, heightAt(x, z), z));
  heap({ x, z, w: r * 1.25, h: 0.2, l: r * 1.15, yaw: k });
  COLLIDERS.push({ x, z, r: r * 0.95, h: 1.0 });
}
{
  const m = landmark('Ridge_0');
  m.name = 'Ridge';
  m.geometry = mergeGeometries(ridge);
  scene.add(m);
}

/* ---------- base ruins ---------- */
const PHONE = tier.name === 'phone';
const CASTERS = { Base_Mesh: PHONE ? 3000 : 6000, Dish_Mesh: 2000, Debris_Mesh: 1200, Toolbox_Mesh: 2500, ToolMat_Mesh: 2000, BatteryCase_Mesh: 700 };
/** What is drawn of them from so many metres away. */
const THIN: Record<string, readonly Thin[]> = { Base_Mesh: [[8000, 28]], Dish_Mesh: PHONE ? [[3000, 24], [1400, 50]] : [[3000, 24]], Debris_Mesh: PHONE ? [[1500, 24], [700, 50]] : [[1500, 24]], Toolbox_Mesh: [[3500, PHONE ? 9 : 11]], ToolMat_Mesh: [[2500, PHONE ? 9 : 11]], BatteryCase_Mesh: [[1200, 13]] };
function buildBase(p: GP, seed: number): void {
  const g = new THREE.Group(), y = heightAt(p.x, p.z), rng = mulberry32(seed);
  g.position.set(p.x, y, p.z);
  g.rotation.y = rng() * Math.PI;
  const m = getNode<THREE.Mesh>(getModel('base'), 'Base_Mesh').clone();
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  // an antenna and crates from the pilot's set, inside the colliders below
  for (const [name, x, z, yaw, s] of [['Dish', -0.5, -2.45, 2.6, 0.72], ['Debris', 4.6, -3.3, 0.7, 0.75]] as const) {
    const o = getNode(getModel('props'), name).clone();
    o.position.set(x, heightAt(p.x + x * Math.cos(g.rotation.y) + z * Math.sin(g.rotation.y), p.z - x * Math.sin(g.rotation.y) + z * Math.cos(g.rotation.y)) - y - 0.05, z);
    o.rotation.y = yaw;
    o.scale.setScalar(s);
    o.traverse((c) => (c.castShadow = c.receiveShadow = (c as THREE.Mesh).isMesh));
    g.add(o);
  }
  // drifts along the modules and round the dome
  for (const [x, z, w, h, l, turn] of [[-1.6, 1.5, 2.2, 0.5, 0.9, 0], [1.6, 1.6, 1.9, 0.4, 0.8, 0.1], [0.2, -1.6, 2.6, 0.55, 0.9, 0], [-1.6, 5.5, 2.4, 0.6, 1, 0.1], [-0.6, 3.0, 2, 0.4, 0.8, 0], [6.6, -2.2, 1, 0.5, 2, 0.2], [4.6, -5.4, 2.2, 0.5, 1, 0]] as const) heap(bankAt(p, x, z, w, h, l, g.rotation.y, turn));
  limitCasters(g, CASTERS, THIN);
  emptyUnseen(g);
  scene.add(g);
  g.traverse((o) => (o as THREE.Mesh).castShadow && distant.push({ m: o as THREE.Mesh, c: V(0, 0, 0), r: 0 }));
  g.updateMatrixWorld(true);
  (
    [
      [0, 0, 3],
      [-1.5, 4.2, 1.8],
      [4.5, -3.2, 2.6],
    ] as const
  ).forEach(([lx, lz, r]) => {
    const w = V(lx, 0, lz).applyMatrix4(g.matrixWorld);
    COLLIDERS.push({ x: w.x, z: w.z, r });
  });
}
{
  const src = getModel('base'), mat = getNode<THREE.Mesh>(src, 'Base_Mesh').material as THREE.MeshStandardMaterial;
  shrinkTextures(src, 1024, 512);
  dusty(mat, 0.85);
  mat.color.setScalar(PAINT);
  mat.shadowSide = THREE.FrontSide;
}
BASES.forEach((b, i) => buildBase(b, 31 + i * 17));

/* ---------- puzzle 4: the wall rock that hides Earth from the shadow behind it ---------- */
{
  const g = new THREE.Group();
  g.position.set(WALL_C.x, heightAt(WALL_C.x, WALL_C.z), WALL_C.z);
  g.rotation.y = -rad(15);
  scene.add(g);
  const wall = landmark('Wall', wallMat);
  addBroadNormals(wall.geometry, 1.5);
  g.add(wall);
  WALL_BANKS.forEach(heap);
  for (let x: number = WALL_COLLIDERS.from; x <= WALL_COLLIDERS.to; x += WALL_COLLIDERS.step) {
    const w = addG(WALL_C, EP2, x);
    COLLIDERS.push({ x: w.x, z: w.z, r: WALL_COLLIDERS.r });
  }
}

/* ---------- Mira's things round the rocket: the pilot's props. Out of the way of walks and shots; nothing to bump into ---------- */
{
  const src = getModel('props');
  shrinkTextures(src, 1024, 512);
  const mat = getNode<THREE.Mesh>(src, 'Toolbox_Mesh').material as THREE.MeshStandardMaterial;
  dusty(mat, 0.6);
  mat.shadowSide = THREE.FrontSide;
  const place = (name: string, x: number, z: number, yaw: number, s = 1, sink = 0.02): THREE.Object3D => {
    const o = getNode(src, name), n = V(heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)).normalize();
    o.position.set(x, heightAt(x, z) - sink, z);
    o.quaternion.setFromUnitVectors(UP, n).multiply(ht.setFromAxisAngle(UP, yaw));
    o.scale.setScalar(s);
    o.traverse((c) => (c.castShadow = c.receiveShadow = (c as THREE.Mesh).isMesh));
    limitCasters(o, CASTERS, THIN);
    emptyUnseen(o);
    scene.add(o);
    o.updateMatrixWorld(true);
    return o;
  };
  // both stand against the rocket, inside its collider (r 2.3); the mat is flat enough to walk over
  const at = (az: number, r: number): [number, number] => [r * Math.sin(rad(az)), r * Math.cos(rad(az))];
  place('Toolbox', ...at(-68, 2.2), rad(-68), 0.8);
  place('ToolMat', ...at(-78, 3.5), rad(-84), 0.75, 0).traverse((o) => (o.castShadow = false));
  const batt = place('BatteryCase', ...at(-98, 2.25), rad(-98), 0.8);
  // the cable from the battery into the engine bay, lying in the dust
  const pts = [getNode(batt, 'Battery_CableL').getWorldPosition(V(0, 0, 0))];
  for (const [az, r, h] of [[-109, 2.3, 0.03], [-112, 2.7, 0.02], [-104, 3.0, 0.02], [-93, 2.75, 0.02], [-90, 2.0, 0.03], [-96, 1.4, 0.04], [-112, 0.9, 0.35]] as const) {
    const [x, z] = at(az, r);
    pts.push(V(x, heightAt(x, z) + h, z));
  }
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.022, 6), new THREE.MeshStandardMaterial({ color: col('#24211f'), roughness: 0.75 }));
  cable.castShadow = !PHONE; // two centimetres thick, and lying on the ground
  cable.receiveShadow = true;
  scene.add(cable);
}

/* ---------- the heaps, drawn in one go ---------- */
{
  const mound = new THREE.BufferGeometry();
  mound.setAttribute('position', new THREE.Float32BufferAttribute(MOUND.pos, 3));
  mound.setIndex(MOUND.idx);
  const mounds = new THREE.InstancedMesh(mound, soilMaterial('mound'), heaps.x.length), out = mounds.instanceMatrix.array as Float32Array;
  mounds.name = 'Mounds';
  mounds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mounds.receiveShadow = true;
  mounds.frustumCulled = false;
  scene.add(mounds);
  let lx = 1e9, lz = 1e9, ldx = 0, ldz = 0;
  beforeRender((cam) => {
    const E = cam.matrixWorld.elements, dx = -E[8], dz = -E[10];
    if ((E[12] - lx) ** 2 + (E[14] - lz) ** 2 < 1 && dx * ldx + dz * ldz > 0.995 * Math.sqrt((dx * dx + dz * dz) * (ldx * ldx + ldz * ldz))) return;
    lx = E[12];
    lz = E[14];
    ldx = dx;
    ldz = dz;
    let k = 0;
    for (let i = 0; i < heaps.x.length; i++) {
      const w = heaps.mats[i * 16] ** 2 + heaps.mats[i * 16 + 1] ** 2 + heaps.mats[i * 16 + 2] ** 2, reach = 40 + 30 * Math.sqrt(w);
      if ((heaps.x[i] - lx) ** 2 + (heaps.z[i] - lz) ** 2 > reach * reach || !inView(heaps.x[i], heaps.z[i], 4)) continue;
      for (let j = 0; j < 16; j++) out[k * 16 + j] = heaps.mats[i * 16 + j];
      out[k * 16 + 13] += lift(heaps.x[i], heaps.z[i], heaps.mats[i * 16 + 13] + 0.02);
      k++;
    }
    mounds.count = k;
    mounds.visible = k > 0;
    mounds.instanceMatrix.clearUpdateRanges();
    mounds.instanceMatrix.addUpdateRange(0, k * 16);
    mounds.instanceMatrix.needsUpdate = true;
  });
}

/* ---------- the stones of the valley: three calls, once the south is open and one is near enough to tell a stone ---------- */
{
  const sets: THREE.InstancedMesh[] = [], NEAR = { x: -14, z: 158, r: 105 } as const;
  beforeSouth(() => {
    const all = valleyRocks(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let k = 0; k < 3; k++) {
      const mine = all.filter((_, i) => i % 3 === k), g = rockGeo(`Rock_${k}`).clone(), data = new Float32Array(mine.length * 4), set = new THREE.InstancedMesh(g, rockMat, mine.length), high = [0.85, 0.75, 0.48][k]!;
      mine.forEach((r, i) => {
        m.compose(V(r.x, r.y + r.h * 0.62, r.z), q.setFromEuler(e.set(...r.turn)), V(r.w / 0.85, r.h / high, r.w / 0.85));
        set.setMatrixAt(i, m);
        data.set([r.y, Math.max(r.w, r.h), 0.95 + 0.1 * hash3(i, k, 9), 0], i * 4);
      });
      g.setAttribute('aRock', new THREE.InstancedBufferAttribute(data, 4));
      const big = mine.filter((r) => r.kind !== 'rubble').length;
      set.name = 'Rocks_Valley';
      set.castShadow = set.receiveShadow = true;
      set.matrixAutoUpdate = false;
      set.frustumCulled = false;
      set.onBeforeShadow = () => (set.count = big);
      set.onAfterShadow = () => (set.count = mine.length);
      scene.add(set);
      set.visible = false;
      sets.push(set);
    }
  });
  beforeRender((cam) => {
    if (!sets.length) return;
    const E = cam.matrixWorld.elements, near = southOpen() && (E[12] - NEAR.x) ** 2 + (E[14] - NEAR.z) ** 2 < NEAR.r ** 2;
    for (const s of sets) s.visible = near;
  });
}
