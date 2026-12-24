// The camera: third person (default), first person (F / 視点), the opening's pull-out from Bolt's eyes,
// scripted cutscene shots, tweens of the camera state, the test-fire shake and the speed FOV kick.
import { CAMERA } from '../config/tuning';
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
import { ghost } from '../ui/cards';
import { G, OP, SETTINGS } from '../game/state';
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
  OP.pull = { t0: performance.now(), dur: RM ? 400 : ms, p0: cam.fpPitch, u: 0 };
  swoosh(RM ? 0.4 : ms / 1000);
}

/** Ease part of the camera state (yaw, pitch, dist, fpPitch) to new values over `dur` ms. */
export function tweenCam(to: Partial<Record<'yaw' | 'pitch' | 'dist' | 'fpPitch', number>>, dur: number, from?: Partial<Record<'yaw' | 'pitch' | 'dist' | 'fpPitch', number>>): void {
  const f: Record<string, number> = {};
  for (const k in to) f[k] = from && (from as Record<string, number>)[k] != null ? (from as Record<string, number>)[k] : (cam as unknown as Record<string, number>)[k];
  OP.tween = { from: f, to: to as Record<string, number>, t0: performance.now(), dur };
}

export function updateCamera(dt: number): void {
  const target = tmpV2.set(B.pos.x, B.pos.y + CAMERA.targetHeight, B.pos.z);
  if (OP.tween) {
    const w = OP.tween, k = Math.min(1, (performance.now() - w.t0) / w.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const c = cam as unknown as Record<string, number>;
    for (const key in w.to) c[key] = w.from[key] + (w.to[key] - w.from[key]) * e;
    if (k >= 1) OP.tween = null;
  }
  // speed FOV kick (not while the memory ghost is over the view)
  const fovW = CAMERA.fov + (cam.fp ? CAMERA.fovKickFp : CAMERA.fovKickTp) * smooth(0.45, 1, B.moveAmt) * (1 - Math.min(1, ghost.op * 5));
  if (Math.abs(camera.fov - fovW) > 0.02) {
    camera.fov += (fovW - camera.fov) * Math.min(1, CAMERA.fovLerp * dt);
    camera.updateProjectionMatrix();
  }
  if (OP.cineCam) {
    camera.position.lerp(OP.cineCam.pos, Math.min(1, CAMERA.cineLerp * dt));
    camera.lookAt(OP.cineCam.look);
  } else if (OP.pull) {
    // a curve from Bolt's eye, up over his head (so he is out of frame when he appears), back to the third-person spot
    const w = OP.pull, k = Math.min(1, (performance.now() - w.t0) / w.dur), u = k * k * k * (k * (k * 6 - 15) + 10);
    w.u = u;
    const eye = V(B.pos.x, B.pos.y + lerp(CAMERA.eyeHeight, 0.55, B.lie), B.pos.z);
    const off = V(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
    const tp = target.clone().add(off), tgh = heightAt(tp.x, tp.z) + CAMERA.groundClear;
    if (tp.y < tgh) tp.y = tgh;
    const c1 = eye.clone().add(V(0, 2.8, 0)), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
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
    camera.lookAt(far.lerp(V(target.x, target.y + CAMERA.lookAbove, target.z), smooth(0.12, 1, u)));
    if (k >= 1) {
      OP.pull = null;
      cam.fp = false;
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
  } else {
    const pt = cam.pitch + CAMERA.waitPitch * G.waitK;
    const off = V(Math.sin(cam.yaw) * Math.cos(pt), Math.sin(pt), Math.cos(cam.yaw) * Math.cos(pt)).multiplyScalar(cam.dist + CAMERA.waitPull * G.waitK);
    const want = target.clone().add(off);
    for (const c of COLLIDERS) {
      if (c.r < 1.5) continue;
      const dx = want.x - c.x, dz = want.z - c.z, d = Math.hypot(dx, dz) || 1e-3, m = clearOf(c, dx, dz, d);
      if (d < m) {
        want.x = c.x + (dx / d) * m;
        want.z = c.z + (dz / d) * m;
      }
    }
    const gh = heightAt(want.x, want.z) + CAMERA.groundClear;
    if (want.y < gh) want.y = gh;
    camera.position.lerp(want, OP.snap ? 1 : Math.min(1, CAMERA.lerp * dt));
    OP.snap = false;
    camera.lookAt(target.x, target.y + CAMERA.lookAbove, target.z);
  }
  if (ignite.shake > 0) camera.position.add(tmpV.set((Math.random() - 0.5) * ignite.shake, (Math.random() - 0.5) * ignite.shake, (Math.random() - 0.5) * ignite.shake));
  sky.position.copy(camera.position);
  aimSunAt(B.pos.x, B.pos.y, B.pos.z);
}
