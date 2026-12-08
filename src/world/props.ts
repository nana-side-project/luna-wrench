// Static props: scattered rocks, the rabbit rock, the opening ridge, the base ruins, the puzzle-4 wall rock,
// and the list of round colliders Bolt (and the camera) are pushed out of.
import * as THREE from 'three';
import { lerp, mulberry32, noise3, rad } from '../core/math';
import { r128Diffuse } from '../core/r128-shading';
import { V, col, jitterGeo } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { BASES, EP2, RABBIT, RIDGE_C, ROCKF, VIEW, WALL_C, addG, type GP } from './layout';
import { heightAt, shadowAmt } from './terrain';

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
{
  const g = jitterGeo(3), rng = mulberry32(77);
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
  const rocks = new THREE.InstancedMesh(g, r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#77736c'), roughness: 1, flatShading: true })), list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1), ps = V(0, 0, 0), c = new THREE.Color();
  list.forEach((r, i) => {
    sc.set(r.s * (0.8 + rng() * 0.5), r.s * (0.6 + rng() * 0.4), r.s * (0.8 + rng() * 0.5));
    ps.set(r.x, heightAt(r.x, r.z) - r.s * 0.22, r.z);
    e.set(rng() * 6, rng() * 6, rng() * 6);
    q.setFromEuler(e);
    m.compose(ps, q, sc);
    rocks.setMatrixAt(i, m);
    const v = 0.75 + rng() * 0.4, sd = shadowAmt(r.x, r.z);
    c.setRGB(lerp(v, 0.35, sd), lerp(v * 0.98, 0.4, sd), lerp(v * 0.95, 0.55, sd)); // linear tint, as in r128
    rocks.setColorAt(i, c);
  });
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);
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
  const mat = r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#8d8981'), roughness: 0.95, flatShading: true }));
  const ear = (seed: number, side: number, hgt: number): THREE.Mesh => {
    const g = new THREE.CylinderGeometry(0.5, 1.75, hgt, 10, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (y + hgt / 2) / hgt, n = noise3(x * 0.9 + seed, y * 0.32, z * 0.9 + seed);
      p.setXYZ(i, x * (0.82 + n * 0.4) + side * t * t * 1.9, y, z * (0.5 + n * 0.22));
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(side * 3.7, hgt / 2 - 0.6, 0);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  RABBIT_GROUP.add(ear(3, -1, 14.5), ear(9, 1, 13.2));
  const mound = new THREE.Mesh(jitterGeo(21), mat);
  mound.scale.set(7.5, 2.2, 4.8);
  mound.position.y = 0.2;
  mound.castShadow = mound.receiveShadow = true;
  RABBIT_GROUP.add(mound);
  RABBIT_GROUP.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const w = V(s * 3.7, 0, 0).applyMatrix4(RABBIT_GROUP.matrixWorld);
    COLLIDERS.push({ x: w.x, z: w.z, r: 2.0 });
  }
  COLLIDERS.push({ x: RABBIT.x, z: RABBIT.z, r: 3.4, h: 2.2 });
  EAR_TOP.set(-5.6, 13.9, 0).applyMatrix4(RABBIT_GROUP.matrixWorld);
}

/* ---------- knee-high ridge across the opening walk: the first jump ---------- */
for (let k = -2; k <= 2; k++) {
  const x = RIDGE_C.x + EP2.x * k * 2.2, z = RIDGE_C.z + EP2.z * k * 2.2, r = 1.2 + (k % 2 ? 0.15 : 0);
  const m = new THREE.Mesh(jitterGeo(40 + k), r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#8a867f'), roughness: 0.95, flatShading: true })));
  m.scale.set(r, 0.8, r);
  m.position.set(x, heightAt(x, z) + 0.3, z);
  m.rotation.y = k;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  COLLIDERS.push({ x, z, r: r * 0.95, h: 1.0 });
}

/* ---------- base ruins ---------- */
function buildBase(p: GP, seed: number): void {
  const g = new THREE.Group(), y = heightAt(p.x, p.z), rng = mulberry32(seed);
  g.position.set(p.x, y, p.z);
  g.rotation.y = rng() * Math.PI;
  const hull = new THREE.MeshStandardMaterial({ color: col('#cfcac0'), roughness: 0.6, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: col('#3b3f48'), roughness: 0.7, metalness: 0.4 });
  const band = new THREE.MeshStandardMaterial({ color: col('#d0682a'), roughness: 0.6 });
  const m1 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 6, 22), hull);
  m1.rotation.z = Math.PI / 2;
  m1.position.set(0, 1.5, 0);
  g.add(m1);
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(1.63, 1.63, 0.35, 22), band);
  b1.rotation.z = Math.PI / 2;
  b1.position.set(1.4, 1.5, 0);
  g.add(b1);
  const m2mat = hull.clone();
  m2mat.side = THREE.DoubleSide;
  const m2 = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 4, 22, 1, true), m2mat);
  m2.rotation.set(0.25, 0, Math.PI / 2 - 0.2);
  m2.position.set(-1.5, 1.0, 4.2);
  g.add(m2);
  const domeMat = hull.clone();
  domeMat.side = THREE.DoubleSide;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 12, 0, Math.PI * 1.55, 0, Math.PI / 2), domeMat);
  dome.position.set(4.5, 0, -3.2);
  g.add(dome);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6, 8), dark);
  mast.position.set(-4, 2.8, -2.5);
  mast.rotation.z = 0.32;
  g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 8, 0, Math.PI * 2, 0, 0.9), dark);
  dish.position.set(-5, 5.6, -2.5);
  dish.rotation.z = 1.1;
  g.add(dish);
  for (let i = 0; i < 3; i++) {
    const pnl = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 1.2), new THREE.MeshStandardMaterial({ color: col('#1d3460'), metalness: 0.6, roughness: 0.3 }));
    pnl.position.set(-2 + i * 2.4, 0.25 + i * 0.1, -4.8);
    pnl.rotation.set(0.3 * rng(), rng(), 0.4 * (rng() - 0.5));
    g.add(pnl);
  }
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(g);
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
BASES.forEach((b, i) => buildBase(b, 31 + i * 17));

/* ---------- puzzle 4: the wall rock that hides Earth from the shadow behind it ---------- */
{
  const g = new THREE.Group();
  g.position.set(WALL_C.x, heightAt(WALL_C.x, WALL_C.z), WALL_C.z);
  g.rotation.y = -rad(15);
  scene.add(g);
  const mat = r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#6e6a63'), roughness: 0.95, flatShading: true }));
  (
    [
      [-6.4, 7.6, 6.8],
      [-0.6, 9.2, 7.4],
      [5.6, 8.1, 6.6],
    ] as const
  ).forEach(([x, h, w], i) => {
    const geo = new THREE.BoxGeometry(w, h, 3.2, 6, 10, 3), q = geo.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const px = q.getX(k), py = q.getY(k), pz = q.getZ(k), n = noise3(px * 0.45 + i * 7, py * 0.3, pz * 0.6), n2 = noise3(px * 1.3, py * 1.1 + i, pz * 1.3);
      q.setXYZ(k, px * (0.78 + n * 0.42) + (n2 - 0.5) * 0.5, py + (py > 0 ? (n - 0.3) * 2.2 : 0), pz * (0.5 + n * 1.0) + (n2 - 0.5) * 0.6);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, h / 2 - 0.8, (i - 1) * 0.6);
    m.rotation.z = (i - 1) * 0.06;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  });
  for (let x = -8.5; x <= 8.6; x += 2.4) {
    const w = addG(WALL_C, EP2, x);
    COLLIDERS.push({ x: w.x, z: w.z, r: 1.9 });
  }
}
