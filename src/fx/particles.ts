// Point particles: moon dust (soft, normal blending) and sparks (additive, cooling from white to red).
import * as THREE from 'three';
import { FX } from '../config/tuning';
import { dotTex } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';

interface Particle {
  l: number; // life left (s)
  m: number; // full life
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
}
export interface Pool {
  n: number;
  pos: Float32Array;
  c: Float32Array;
  g: THREE.BufferGeometry;
  pts: THREE.Points;
  data: Particle[];
  cur: number;
}

export function pointPool(n: number, size: number, blend: THREE.Blending, opacity?: number): Pool {
  const pos = new Float32Array(n * 3).fill(-9999), c = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dotTex, vertexColors: true, transparent: true, opacity: opacity || 1, depthWrite: false, blending: blend }));
  pts.frustumCulled = false;
  scene.add(pts);
  return { n, pos, c, g, pts, data: Array.from({ length: n }, () => ({ l: 0, m: 1, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0 })), cur: 0 };
}

export const dust = pointPool(FX.dust.count, FX.dust.size, THREE.NormalBlending, FX.dust.opacity);
export const sparks = pointPool(FX.sparks.count, FX.sparks.size, THREE.AdditiveBlending, 1);

/** Launch one particle (colour in linear RGB; sparks use values above 1 for a hot core). */
export function emit(pool: Pool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number): void {
  const i = pool.cur;
  pool.cur = (pool.cur + 1) % pool.n;
  const d = pool.data[i];
  d.l = d.m = life;
  d.vx = vx;
  d.vy = vy;
  d.vz = vz;
  pool.pos[i * 3] = x;
  pool.pos[i * 3 + 1] = y;
  pool.pos[i * 3 + 2] = z;
  pool.c[i * 3] = r;
  pool.c[i * 3 + 1] = g;
  pool.c[i * 3 + 2] = b;
  d.r = r;
  d.g = g;
  d.b = b;
}

/** Move particles under lunar gravity; they bounce once on the ground. With fade, colour cools as they die. */
export function stepPool(pool: Pool, dt: number, fade: boolean): void {
  for (let i = 0; i < pool.n; i++) {
    const d = pool.data[i];
    if (d.l <= 0) continue;
    d.l -= dt;
    if (d.l <= 0) {
      pool.pos[i * 3 + 1] = -9999;
      continue;
    }
    d.vy -= FX.gravity * dt;
    pool.pos[i * 3] += d.vx * dt;
    pool.pos[i * 3 + 1] += d.vy * dt;
    pool.pos[i * 3 + 2] += d.vz * dt;
    const gh = heightAt(pool.pos[i * 3], pool.pos[i * 3 + 2]) + 0.02;
    if (pool.pos[i * 3 + 1] < gh) {
      pool.pos[i * 3 + 1] = gh;
      d.vy *= -0.25;
      d.vx *= 0.5;
      d.vz *= 0.5;
    }
    if (fade) {
      const L = d.l / d.m;
      pool.c[i * 3] = d.r * L + 0.2 * L;
      pool.c[i * 3 + 1] = d.g * L * L;
      pool.c[i * 3 + 2] = d.b * L * L * L;
    }
  }
  pool.g.attributes.position.needsUpdate = true;
  if (fade) pool.g.attributes.color.needsUpdate = true;
}
