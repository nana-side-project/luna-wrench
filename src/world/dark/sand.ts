// A ball of sand thrown in the dark: it flies in a low bow, and bursts where it was meant for. If a beam passes there, the way of the
// light stands gold in the dust for some seconds (dark.burst in set.ts).
import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { glowSprite } from '../../core/three-helpers';
import { dust, emit } from '../../fx/particles';
import { heightAt } from '../terrain';
import { darkMaterial } from './ground';
import type { P3 } from './plan';
import { dark, darkSet } from './set';
import { BEAMS, U } from './shade';

/** s in the air: a + b * m; m it reaches; half of what it looks for a beam in (rad); s the gold stands. */
export const BALL = { flight: [0.45, 0.075], reach: 11, wide: 0.9, gold: 7.5, high: 1.5 } as const;

/** The nearest place of a beam before him that it can reach, from (x, z) along `face`; null: there is none. */
export function beamBefore(x: number, z: number, face: number): (P3 & { beam: number }) | null {
  let best: (P3 & { beam: number }) | null = null, least = Infinity;
  for (let i = 0; i < BEAMS; i++) {
    const f = U.uFrom.value[i]!, w = U.uWay.value[i]!;
    if (f.w < 0.5) continue; // the sun's own; what his lamp throws off a glass is none
    for (let t = 1.5; t < w.w - 0.5; t += 0.5) {
      const px = f.x + w.x * t, py = f.y + w.y * t, pz = f.z + w.z * t, d = Math.hypot(px - x, pz - z);
      if (d < 2 || d > BALL.reach || py > heightAt(px, pz) + 5) continue;
      const a = Math.atan2(px - x, pz - z) - face, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), k = off * 6 + d * 0.35;
      if (off < BALL.wide && k < least) (least = k), (best = { x: px, y: py, z: pz, beam: i });
    }
  }
  return best;
}

const ball = { mesh: null as THREE.Mesh | null, on: false, t: 0, secs: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), beam: -1, trail: 0, done: (_beam: number): void => {} };
let glint: THREE.Sprite | null = null;
export const flying = (): boolean => ball.on;
export function toss(from: THREE.Vector3, face: number, done: (beam: number) => void): void {
  const at = beamBefore(from.x, from.z, face), l = 7.5;
  if (at) ball.to.set(at.x, at.y, at.z);
  else ball.to.set(from.x + Math.sin(face) * l, heightAt(from.x + Math.sin(face) * l, from.z + Math.cos(face) * l) + 0.1, from.z + Math.cos(face) * l);
  if (!ball.mesh) {
    ball.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), darkMaterial('rock'));
    glint = glowSprite('#ffd9a0', 0.5, 0.35);
    ball.mesh.add(glint);
    darkSet().scene.add(ball.mesh);
  }
  Object.assign(ball, { on: true, t: 0, trail: 0, secs: BALL.flight[0] + BALL.flight[1] * from.distanceTo(ball.to), beam: at ? at.beam : -1, done });
  ball.from.copy(from);
}
const r = mulberry32(4);
/** What of the sand leaves his hand beside the ball: a fan of dust before him, that stands bright in his own lamp (or in the sun of the rim) and sinks. So every throw is seen, whether a beam is near or not. */
export function fan(from: THREE.Vector3, face: number, lamp: number): void {
  const k = 0.25 + 1.15 * lamp;
  for (let i = 0; i < FAN.grains; i++) {
    const a = face + (r() + r() - 1) * FAN.wide, v = FAN.fast * (0.25 + 0.75 * r()), b = k * (0.6 + 0.6 * r());
    emit(dust, from.x, from.y - 0.15, from.z, Math.sin(a) * v, 0.1 + 1.7 * r(), Math.cos(a) * v, 1.3 + 0.9 * r(), 4.6 * b, 3.3 * b, 1.25 * b);
  }
}
const FAN = { grains: 90, wide: 1, fast: 5.5 } as const;
export function stepSand(rdt: number): void {
  const m = ball.mesh;
  if (!m) return;
  m.visible = ball.on;
  if (!ball.on) return;
  ball.t += rdt;
  const k = Math.min(1, ball.t / ball.secs);
  m.position.lerpVectors(ball.from, ball.to, k);
  m.position.y += BALL.high * 4 * k * (1 - k);
  m.rotation.set(ball.t * 5, ball.t * 3, 0);
  if ((ball.trail += rdt) > 0.04) {
    ball.trail = 0;
    emit(dust, m.position.x, m.position.y, m.position.z, (r() - 0.5) * 0.2, 0.05, (r() - 0.5) * 0.2, 1.2, 0.6, 0.55, 0.5);
  }
  if (k < 1) return;
  ball.on = m.visible = false;
  // in the beam it is gold, beyond it what is left of his lamp lies on it
  const lit: [number, number, number] = ball.beam < 0 ? [1.6, 1.25, 0.9] : [5, 3.4, 1.6];
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, v = 0.4 + 1.5 * r(), up = ball.beam < 0 ? 0.6 + r() : (r() - 0.35) * 1.3;
    emit(dust, ball.to.x, ball.to.y, ball.to.z, Math.cos(a) * v, up, Math.sin(a) * v, 2 + 2.4 * r(), ...lit);
  }
  if (ball.beam >= 0) dark.burst = BALL.gold;
  ball.done(ball.beam);
}
/** Nothing of it is left (a scene begins, the visit starts anew). */
export function noSand(): void {
  ball.on = false;
  if (ball.mesh) ball.mesh.visible = false;
}
