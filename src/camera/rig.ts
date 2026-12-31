// The camera: third person (default), first person (F / 視点), the opening's pull-out from Bolt's eyes,
// scripted cutscene shots, tweens of the camera state, the test-fire shake and the speed FOV kick.
import { CAMERA } from '../config/tuning';
import type * as THREE from 'three';
import { RM } from '../core/env';
import { angLerp, lerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { swoosh } from '../audio/sfx';
import { aimSunAt, camera } from '../render/renderer';
import { heightAt } from '../world/terrain';
import { COLLIDERS, type Collider } from '../world/props';
import { sky } from '../world/sky';
import { ignite } from '../world/rocket';
import { B } from '../actors/bolt';
import { IN, steering } from '../input/controls';
import { ghost } from '../ui/cards';
import { G, OP, SETTINGS, playNow, reduced } from '../game/state';
import { place } from '../game/place';
import { cam } from './state';

export { cam };

/**
 * 「画面を回す速さ」: scale this frame's automatic camera turn (auto-follow, arrow keys) by the setting. yaw0 is
 * cam.yaw before the controller ran. At the default speed (1) nothing changes. Drag-look is scaled in input.ts.
 */
export function applyTurnSpeed(yaw0: number): void {
  const k = SETTINGS.camSpeed;
  if (k === 1) return;
  cam.yaw = yaw0 + (cam.yaw - yaw0) * k;
}

/**
 * How near the camera may come to the middle of a big collider, when it stands (dx, dz), d metres, from it. The rocket
 * (the one at the origin) has a skirt wider than its collider; when it stands between Bolt and the camera, the camera
 * keeps further back, so that the ship is seen and not one hull panel.
 */
function clearOf(c: Collider, dx: number, dz: number, d: number): number {
  if (c.x || c.z) return c.r + CAMERA.colliderPad;
  const behind = -(dx * B.pos.x + dz * B.pos.z) / (d * (Math.hypot(B.pos.x, B.pos.z) || 1));
  return lerp(CAMERA.rocketClear, CAMERA.rocketClearFar, smooth(0, 0.8, behind));
}

const tmpV = V(0, 0, 0), tmpV2 = V(0, 0, 0);

/** Leave Bolt's eyes: rise over his head and pull back to the third-person spot over `ms`. */
export function pullOut(ms: number): void {
  high = null;
  OP.pull = { t0: performance.now(), dur: RM ? 400 : ms, p0: cam.fpPitch, u: 0 };
  swoosh(RM ? 0.4 : ms / 1000);
}

/** Where the view stops on its way out of his eyes, high over the plain; null: right behind him. */
let high: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
/** Leave Bolt's eyes for a scripted shot high up, over his head: it stands there as OP.cineCam until releaseCine(). Reduced motion: a cut. */
export function craneOut(ms: number, pos: THREE.Vector3, look: THREE.Vector3): void {
  if (reduced()) {
    cam.fp = false;
    cineShot(pos, look, 0);
    return;
  }
  pullOut(ms);
  high = { pos, look };
}
/** A lens over the usual one: the view closes in to `fov` degrees over `ms`; null: back again. A cut with reduced motion. */
const lens = { on: false, back: false, from: 0, to: 0, t0: 0, dur: 0 };
export function zoomCam(fov: number | null, ms: number): void {
  if (fov === null && !lens.on) return;
  Object.assign(lens, { on: true, back: fov === null, from: camera.fov, to: fov ?? CAMERA.fov, t0: playNow(), dur: reduced() ? 0 : ms });
}

/** Ease part of the camera state (yaw, pitch, dist, fpPitch) to new values over `dur` ms. yields: the player's own look round ends it. */
export function tweenCam(to: Partial<Record<'yaw' | 'pitch' | 'dist' | 'fpPitch', number>>, dur: number, from?: Partial<Record<'yaw' | 'pitch' | 'dist' | 'fpPitch', number>>, yields = false): void {
  const f: Record<string, number> = {};
  for (const k in to) f[k] = from && (from as Record<string, number>)[k] != null ? (from as Record<string, number>)[k] : (cam as unknown as Record<string, number>)[k];
  OP.tween = { from: f, to: to as Record<string, number>, t0: performance.now(), dur, yields };
}

/**
 * A scripted shot reached in a true ease of `dur` ms (0 = a cut; reduced motion always cuts), round the rocket and not
 * through it: angle, distance and height each go their own way. Ends when OP.cineCam is cleared.
 */
export function cineShot(pos: THREE.Vector3, look: THREE.Vector3, dur: number): NonNullable<typeof OP.cineCam> {
  if (reduced()) dur = 0;
  const from = camera.position.clone(), d = camera.getWorldDirection(V(0, 0, 0)).multiplyScalar(from.distanceTo(look));
  OP.cineCam = { pos, look, move: { t0: performance.now(), dur, from, fromLook: from.clone().add(d) } };
  return OP.cineCam;
}

/**
 * Leave a scripted shot for the camera behind Bolt in a true ease of `dur` ms, round him and never through him (0, or
 * reduced motion: a cut). Turn `cam` to where it shall look first. level: from high up, the gaze goes evenly to where it ends,
 * and not down to Bolt on the way: what stands far off stays in the picture.
 */
export function releaseCine(dur: number, level = false): void {
  OP.cineCam = null;
  if (reduced() || dur <= 0 || cam.fp) {
    OP.snap = true;
    return;
  }
  const d = camera.getWorldDirection(V(0, 0, 0));
  OP.release = { t0: performance.now(), dur, from: camera.position.clone(), yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y), level };
}
const turn = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
/** The way back of releaseCine(): from where the shot stood to `want`, looking from there more and more at `at`. */
function stepRelease(w: NonNullable<typeof OP.release>, want: THREE.Vector3, at: THREE.Vector3): void {
  const u = Math.min(1, (performance.now() - w.t0) / w.dur), k = u * u * (3 - 2 * u);
  if (u >= 1) OP.release = null;
  const ax = w.from.x - at.x, az = w.from.z - at.z, bx = want.x - at.x, bz = want.z - at.z;
  const a = turn(Math.atan2(ax, az), Math.atan2(bx, bz), k), r = lerp(Math.hypot(ax, az), Math.hypot(bx, bz), k), p = camera.position;
  p.set(at.x + Math.sin(a) * r, lerp(w.from.y, want.y, k), at.z + Math.cos(a) * r);
  clear(p);
  tmpV.copy(at).sub(p).normalize();
  const yaw = turn(w.yaw, Math.atan2(tmpV.x, tmpV.z), k), pitch = lerp(w.pitch, w.level ? Math.atan2(at.y - want.y, Math.hypot(bx, bz)) : Math.asin(tmpV.y), k);
  camera.lookAt(p.x + Math.sin(yaw) * Math.cos(pitch), p.y + Math.sin(pitch), p.z + Math.cos(yaw) * Math.cos(pitch));
}
/** Out of the big things that stand about, and off the ground. */
function clear(p: THREE.Vector3): void {
  for (const c of place.now ? place.now.colliders : COLLIDERS) {
    if (c.r < 1.5) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-3, m = clearOf(c, dx, dz, d);
    if (d < m) {
      p.x = c.x + (dx / d) * m;
      p.z = c.z + (dz / d) * m;
    }
  }
  p.y = Math.max(p.y, heightAt(p.x, p.z) + CAMERA.groundClear);
}

/** How much higher the camera (at p, looking at Bolt's chest) must stand to see him over what rises between them. */
function overRim(p: THREE.Vector3, chest: THREE.Vector3): number {
  let up = 0;
  for (let i = 1; i <= 6; i++) {
    const t = i / 7, y = heightAt(lerp(chest.x, p.x, t), lerp(chest.z, p.z, t)) + CAMERA.overRim;
    up = Math.max(up, chest.y + (y - chest.y) / t - p.y);
  }
  return up;
}
/** up: m it stands higher now; near: share of its distance (in a deep crater it comes closer instead of climbing on). */
const rim = { up: 0, near: 1 };
/** Keep him in sight over the rises of the ground. */
function clearRim(want: THREE.Vector3, chest: THREE.Vector3, dt: number): void {
  const k = OP.snap ? 1 : Math.min(1, CAMERA.overRimEase * dt), at = V(0, 0, 0);
  let near = 1, up = overRim(want, chest);
  while (up > CAMERA.overRimMax && near > 0.5) {
    near -= 0.125;
    at.lerpVectors(chest, want, near);
    at.y = Math.max(at.y, heightAt(at.x, at.z) + CAMERA.groundClear);
    up = overRim(at, chest);
  }
  rim.near = lerp(rim.near, near, k);
  rim.up = lerp(rim.up, Math.min(CAMERA.overRimMax, up), k);
  if (rim.near < 0.999) want.lerpVectors(chest, want, rim.near);
  want.y = Math.max(want.y, heightAt(want.x, want.z) + CAMERA.groundClear) + rim.up;
}

/** The shorter way round the rocket from one point to another (radians). */
export const roundRocket = (a: THREE.Vector3, b: THREE.Vector3): number => {
  const d = Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z);
  return Math.atan2(Math.sin(d), Math.cos(d));
};

function stepCine(c: NonNullable<typeof OP.cineCam>, dt: number): void {
  const m = c.move;
  if (!m) {
    camera.position.lerp(c.pos, Math.min(1, CAMERA.cineLerp * dt));
    camera.lookAt(c.look);
    return;
  }
  const u = m.dur > 0 ? Math.min(1, (performance.now() - m.t0) / m.dur) : 1, k = u * u * (3 - 2 * u);
  if (k >= 1) camera.position.copy(c.pos);
  else {
    const a = Math.atan2(m.from.x, m.from.z) + roundRocket(m.from, c.pos) * k, r = lerp(Math.hypot(m.from.x, m.from.z), Math.hypot(c.pos.x, c.pos.z), k);
    camera.position.set(Math.sin(a) * r, lerp(m.from.y, c.pos.y, k), Math.cos(a) * r);
    camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + CAMERA.groundClear);
  }
  camera.lookAt(tmpV.copy(m.fromLook).lerp(c.look, k));
}

export function updateCamera(dt: number): void {
  const target = tmpV2.set(B.pos.x, B.pos.y + CAMERA.targetHeight, B.pos.z);
  if (OP.tween?.yields && (IN.camManualT > OP.tween.t0 || steering())) OP.tween = null;
  if (OP.tween) {
    const w = OP.tween, k = Math.min(1, (performance.now() - w.t0) / w.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const c = cam as unknown as Record<string, number>;
    for (const key in w.to) c[key] = w.from[key] + (w.to[key] - w.from[key]) * e;
    if (k >= 1) OP.tween = null;
  }
  // speed FOV kick (not while the memory ghost is over the view)
  const fovW = CAMERA.fov + (cam.fp ? CAMERA.fovKickFp : CAMERA.fovKickTp) * smooth(0.45, 1, B.moveAmt) * (1 - Math.min(1, ghost.op * 5));
  if (lens.on) {
    const k = lens.dur > 0 ? Math.min(1, (playNow() - lens.t0) / lens.dur) : 1;
    camera.fov = lerp(lens.from, lens.to, smooth(0, 1, k));
    camera.updateProjectionMatrix();
    if (k >= 1 && lens.back) lens.on = false;
  } else if (Math.abs(camera.fov - fovW) > 0.02) {
    camera.fov += (fovW - camera.fov) * Math.min(1, CAMERA.fovLerp * dt);
    camera.updateProjectionMatrix();
  }
  if (OP.cineCam || cam.fp) OP.release = null;
  if (OP.cineCam) {
    stepCine(OP.cineCam, dt);
  } else if (OP.pull) {
    // a curve from Bolt's eye, up over his head (so he is out of frame when he appears), back to the third-person spot
    const w = OP.pull, k = Math.min(1, (performance.now() - w.t0) / w.dur), u = k * k * k * (k * (k * 6 - 15) + 10);
    w.u = u;
    const eye = V(B.pos.x, B.pos.y + lerp(CAMERA.eyeHeight, 0.55, B.lie), B.pos.z);
    const off = V(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
    const tp = high ? high.pos.clone() : target.clone().add(off), tgh = heightAt(tp.x, tp.z) + CAMERA.groundClear;
    if (tp.y < tgh) tp.y = tgh;
    const c1 = eye.clone().add(V(0, high ? 6 : 2.8, 0)), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    camera.position.set(eye.x * a + c1.x * b + tp.x * c, eye.y * a + c1.y * b + tp.y * c, eye.z * a + c1.z * b + tp.z * c);
    for (const q of COLLIDERS) {
      if (q.r < 1.5) continue;
      const dx = camera.position.x - q.x, dz = camera.position.z - q.z, d = Math.hypot(dx, dz) || 1e-3, m = clearOf(q, dx, dz, d);
      if (d < m) {
        camera.position.x = q.x + (dx / d) * m;
        camera.position.z = q.z + (dz / d) * m;
      }
    }
    const far = eye.clone().add(V(-Math.sin(cam.yaw) * Math.cos(w.p0), Math.sin(w.p0), -Math.cos(cam.yaw) * Math.cos(w.p0)).multiplyScalar(40));
    camera.lookAt(far.lerp(high ? high.look : V(target.x, target.y + CAMERA.lookAbove, target.z), smooth(0.12, 1, u)));
    if (k >= 1) {
      OP.pull = null;
      cam.fp = false;
      if (high) OP.cineCam = { pos: high.pos, look: high.look, move: { t0: w.t0, dur: 0, from: high.pos, fromLook: high.look } };
    }
  } else if (cam.fp) {
    const bob = B.ground ? Math.sin(B.walkT * 2) * 0.028 * B.moveAmt : 0, shk = G.holdKind === 'dig' ? 0.025 : 0;
    const eye = V(
      B.pos.x + (Math.random() - 0.5) * shk,
      B.pos.y + lerp(CAMERA.eyeHeight, 0.55, B.lie) - 0.3 * G.waitK + bob + (Math.random() - 0.5) * shk,
      B.pos.z + (Math.random() - 0.5) * shk,
    );
    camera.position.lerp(eye, Math.min(1, CAMERA.fpLerp * dt));
    const d = V(-Math.sin(cam.yaw) * Math.cos(cam.fpPitch), Math.sin(cam.fpPitch), -Math.cos(cam.yaw) * Math.cos(cam.fpPitch));
    camera.lookAt(camera.position.clone().add(d));
    if (B.tilt > 0) camera.rotateZ(Math.sin(B.tilt * 7) * 0.045);
    if (G.holdKind === 'dig') camera.rotateX(-0.05);
    B.face = angLerp(B.face, Math.atan2(d.x, d.z), Math.min(1, (B.moveAmt > 0.2 ? 6 : 10) * dt));
  } else if (place.now?.eye) {
    place.now.eye(camera, dt);
    OP.snap = false;
  } else {
    const pt = cam.pitch + CAMERA.waitPitch * G.waitK;
    const off = V(Math.sin(cam.yaw) * Math.cos(pt), Math.sin(pt), Math.cos(cam.yaw) * Math.cos(pt)).multiplyScalar(cam.dist + CAMERA.waitPull * G.waitK);
    const want = target.clone().add(off);
    place.now?.view(want, target);
    clear(want);
    clearRim(want, target, dt);
    const at = tmpV.set(target.x, target.y + (place.now?.lookAbove ?? CAMERA.lookAbove), target.z);
    place.now?.gaze(at);
    if (OP.snap) OP.release = null;
    if (OP.release) stepRelease(OP.release, want, at.clone());
    else {
      camera.position.lerp(want, OP.snap ? 1 : Math.min(1, CAMERA.lerp * dt));
      camera.lookAt(at);
    }
    OP.snap = false;
  }
  if (ignite.shake > 0 && !reduced()) camera.position.add(tmpV.set((Math.random() - 0.5) * ignite.shake, (Math.random() - 0.5) * ignite.shake, (Math.random() - 0.5) * ignite.shake));
  sky.position.copy(camera.position);
  aimSunAt(B.pos.x, B.pos.y, B.pos.z);
}
