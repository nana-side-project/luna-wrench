// Moving Bolt: stick/keys relative to the camera, arrow-key turning, the jump (with a short buffer),
// lunar gravity, collisions, the comms boundary, landing dust and stumbles, and the third-person
// camera's auto-follow so the stick alone is enough.
import { CAMERA, MOVE } from '../config/tuning';
import { angLerp } from '../core/math';
import { landSound } from '../audio/follow';
import { cue } from '../audio/sfx';
import { emit, dust } from '../fx/particles';
import { heightAt } from '../world/terrain';
import { COLLIDERS } from '../world/props';
import { cam } from '../camera/state';
import { carriesInArms } from '../game/carry';
import { place } from '../game/place';
import { G, OP, S } from '../game/state';
import { IN, joy, keys, standStill } from '../input/controls';
import { rocketName } from '../game/names';
import { hideHint, toast, toastState } from '../ui/hud';
import { D } from '../ui/dom';
import { B } from './bolt';

/** walk: a scene has him go this way (m/s) whatever the stick says, null: he is free; k: how fast he is with the stick, 1 as always. */
export const pace = { walk: null as { vx: number; vz: number } | null, k: 1 };
export function moveBolt(dt: number): void {
  if (B.mend) return; // story/mending.ts has him
  if (pace.walk) {
    B.vel.set(pace.walk.vx, 0, pace.walk.vz);
    B.pos.x += pace.walk.vx * dt;
    B.pos.z += pace.walk.vz * dt;
    B.pos.y = heightAt(B.pos.x, B.pos.z);
    B.moveAmt = Math.min(1, Math.hypot(pace.walk.vx, pace.walk.vz) / MOVE.run);
    B.slide = IN.jumpQueued = false;
    IN.jumpBuf = 0;
    return;
  }
  if (place.now?.hand?.(dt)) {
    B.moveAmt = Math.min(1, Math.hypot(B.vel.x, B.vel.z) / MOVE.run);
    B.pos.y = heightAt(B.pos.x, B.pos.z);
    B.slide = IN.jumpQueued = false;
    IN.jumpBuf = 0;
    return;
  }
  let ix = 0, iy = 0;
  const holdKind = G.holdKind;
  const ctl = S.phase === 'play' || (S.phase === 'op' && OP.canMove);
  const free = ctl && !holdKind && !S.waiting && !standStill.some((f) => f());
  if (free) {
    if (keys.has('w') || keys.has('arrowup')) iy += 1;
    if (keys.has('s') || keys.has('arrowdown')) iy -= 1;
    if (keys.has('a')) ix -= 1;
    if (keys.has('d')) ix += 1;
    ix += joy.x;
    iy += joy.y;
    // arrows turn, so one hand can move and look
    const tr = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0);
    if (tr && !OP.lock) {
      cam.yaw += tr * MOVE.arrowTurn * dt;
      IN.camManualT = performance.now();
    }
  }
  const il = Math.hypot(ix, iy);
  if (il > 1) {
    ix /= il;
    iy /= il;
  }
  const fw = { x: -Math.sin(cam.yaw), z: -Math.cos(cam.yaw) }, rt = { x: Math.cos(cam.yaw), z: -Math.sin(cam.yaw) };
  const mx = fw.x * iy + rt.x * ix, mz = fw.z * iy + rt.z * ix, spd = carriesInArms() ? MOVE.run * MOVE.carryFactor : MOVE.run;
  const a = B.ground ? MOVE.accelGround : MOVE.accelAir, where = place.now, down = where?.carry?.(B.pos.x, B.pos.z, B.ground, mx, mz) ?? null, k = (where?.load?.() ?? 1) * pace.k;
  const way = where?.steer?.(ix, iy, dt) ?? null;
  if (way) {
    B.vel.x = way.vx;
    B.vel.z = way.vz;
  } else if (down) {
    B.vel.x += (down.vx - B.vel.x) * Math.min(1, 3 * dt);
    B.vel.z += (down.vz - B.vel.z) * Math.min(1, 3 * dt);
  } else {
    B.vel.x += (mx * spd * k - B.vel.x) * Math.min(1, a * dt);
    B.vel.z += (mz * spd * k - B.vel.z) * Math.min(1, a * dt);
  }
  B.pos.x += B.vel.x * dt;
  B.pos.z += B.vel.z * dt;
  for (const c of where ? where.colliders : COLLIDERS) {
    if (c.h != null && B.pos.y - heightAt(c.x, c.z) > c.h) continue;
    const dx = B.pos.x - c.x, dz = B.pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + MOVE.bodyRadius;
    if (d < m && d > 1e-4) {
      B.pos.x = c.x + (dx / d) * m;
      B.pos.z = c.z + (dz / d) * m;
    }
  }
  const dR = Math.hypot(B.pos.x, B.pos.z), R = MOVE.commsRadius;
  if (where) {
    const p = where.keep(B.pos.x, B.pos.z);
    B.pos.x = p.x;
    B.pos.z = p.z;
  } else if (dR > R) {
    B.pos.x *= R / dR;
    B.pos.z *= R / dR;
    if (ctl && (!toastState.timer || D.toast.hidden)) toast(`これ以上離れると、${rocketName()}との通信が届かない`, '', MOVE.commsToastMs);
  }
  const sp = Math.hypot(B.vel.x, B.vel.z);
  B.moveAmt = Math.min(1, sp / MOVE.run);
  // third person: the camera drifts round behind where Bolt is heading, so the stick alone is enough.
  // Not when he walks back toward it, and not for a moment after the player has moved the camera.
  if (!where?.eye && !cam.fp && ctl && !OP.lock && !OP.tween && !OP.pull && sp > CAMERA.followMinSpeed && performance.now() - IN.camManualT > CAMERA.manualPauseMs) {
    const d = (((Math.atan2(-B.vel.x, -B.vel.z) - cam.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    // swings round briskly, capped so a held sideways input still makes a wide circle
    if (Math.abs(d) < CAMERA.followMaxAngle) cam.yaw += Math.sign(d) * Math.min(Math.abs(d) * CAMERA.follow, CAMERA.followCap) * B.moveAmt * dt;
    cam.pitch += ((where?.pitch ?? CAMERA.pitchRest) - cam.pitch) * Math.min(1, CAMERA.pitchReturn * B.moveAmt * dt);
  }
  if (way) {
    if (way.face !== null) B.face = angLerp(B.face, way.face, Math.min(1, MOVE.turn * dt));
  } else if (down) B.face = angLerp(B.face, Math.atan2(B.vel.x, B.vel.z), Math.min(1, 5 * dt));
  else if (il > 0.1) B.face = angLerp(B.face, Math.atan2(mx, mz), Math.min(1, MOVE.turn * dt));
  B.slide = !!down && B.ground;
  const gh = heightAt(B.pos.x, B.pos.z);
  const wantJump = (keys.has(' ') || IN.jumpQueued || IN.jumpBuf > 0) && free && !B.slide;
  IN.jumpQueued = false;
  IN.jumpBuf = Math.max(0, IN.jumpBuf - dt);
  if (B.ground) {
    B.pos.y = gh;
    if (wantJump) {
      B.vy = carriesInArms() ? MOVE.jumpCarry : MOVE.jump;
      B.ground = false;
      IN.jumpBuf = 0;
      B.air = 0;
      if (OP.watchJump) {
        OP.jumped = true;
        hideHint();
      }
      cue('jump', { level: carriesInArms() ? 0.7 : 1 });
      for (let i = 0; i < 14; i++) {
        const an = Math.random() * 6.28, v = 0.4 + Math.random() * 1;
        emit(dust, B.pos.x, gh + 0.05, B.pos.z, Math.cos(an) * v, 0.3 + Math.random() * 0.8, Math.sin(an) * v, 1.6 + Math.random(), 0.78, 0.74, 0.68);
      }
    }
  } else {
    B.vy -= (B.vy > 0 ? MOVE.gravityRise : MOVE.gravityFall) * dt; // floaty rise, quicker fall
    B.pos.y += B.vy * dt;
    B.air += dt;
    if (B.pos.y <= gh) {
      const impact = -B.vy;
      B.pos.y = gh;
      B.ground = true;
      B.vy = 0;
      landSound(impact);
      if (B.air > MOVE.stumbleAir && !carriesInArms() && !where?.carry) {
        B.stumble = 1;
        cue('stumble', { at: 0.12 });
      }
      for (let i = 0; i < Math.min(40, 8 + impact * 10); i++) {
        const an = Math.random() * 6.28, v = 0.5 + Math.random() * impact * 0.6;
        emit(dust, B.pos.x, gh + 0.05, B.pos.z, Math.cos(an) * v, 0.3 + Math.random() * impact * 0.4, Math.sin(an) * v, 1.8 + Math.random() * 1.2, 0.78, 0.74, 0.68);
      }
    }
  }
  if (B.ground && sp > 0.8) {
    B.dustT -= dt;
    if (B.dustT <= 0) {
      B.dustT = B.slide ? MOVE.dustStep * 0.3 : MOVE.dustStep;
      const bx = B.pos.x - Math.sin(B.face) * 0.35, bz = B.pos.z - Math.cos(B.face) * 0.35;
      emit(dust, bx + (Math.random() - 0.5) * 0.6, gh + 0.05, bz + (Math.random() - 0.5) * 0.6, -B.vel.x * 0.12 + (Math.random() - 0.5) * 0.4, 0.35 + Math.random() * 0.7, -B.vel.z * 0.12 + (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), 0.78, 0.74, 0.68);
    }
  }
}
