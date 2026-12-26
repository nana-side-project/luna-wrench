// How the ship lies or stands in each stage of her repair: takes the numbers of ship-stance.ts to her bones, the mesh behind
// her skin, the dust, the soil under her feet and the colliders. Bolt's mending (story/mending.ts) moves her with pose().
import * as THREE from 'three';
import { DUST, POSE, type ShipStage } from '../config/ship';
import { dust, emit } from '../fx/particles';
import { markShadowsDirty } from '../render/renderer';
import { COLLIDERS, type Collider } from './props';
import { ignite, lowFootAt, rocket, ship } from './rocket';
import { ALL, shipDust } from './ship-dust';
import { bendNeck, movePiece, showPieces, showSteel } from './ship-mend';
import { stepPlates } from './ship-plates';
import { hullR, hurtAt, pol, stance, type Hurt, type Joint } from './ship-stance';

/** What is wrong with her now. Read it; change it with pose(). */
export const hurt: Hurt = { lean: 0, terminal: 0, nose: 0, loose: 0, fin110: 0, finL: 0, ajar110: 0, ajarL: 0, cover: 0, upright: 0 };

/** The wings on the ground: he walks round the one that stands (away: far outside the world). And her low leg while it is thrown out: he cannot walk through it between hull and foot. */
const AWAY = 1e5, wings: Collider[] = POSE.torn.map((t) => ({ x: AWAY, z: AWAY, r: t.r })), shin: Collider = { x: AWAY, z: AWAY, r: 0.4 }, v = new THREE.Vector3();
COLLIDERS.push(shin, ...wings.filter((w) => w.r > 0));

/** Each joint against her frame, as pose() has last set it: for whatever is moved along with one. */
export let joints = {} as Record<Joint, THREE.Matrix4>;
/** Moves her: only what is named changes. */
export function pose(to: Partial<Hurt>): void {
  Object.assign(hurt, to);
  const s = stance(hurt), { bones } = ship;
  joints = s.joints;
  s.inner.decompose(rocket.inner.position, rocket.inner.quaternion, rocket.inner.scale);
  for (const [name, m] of Object.entries(s.joints) as [Joint, THREE.Matrix4][]) m.decompose(bones[name].position, bones[name].quaternion, bones[name].scale);
  rocket.outer.updateMatrixWorld(true);
  bendNeck(hurt.nose > 0 ? s.joints.nose : null);
  showPieces({ rod: s.longer > 0, scar_fin110: hurt.fin110 > 0, scar_finL: hurt.finL > 0, scar_fin222: hurt.loose > 0 });
  if (s.longer > 0) movePiece('rod', null);
  const foot = rocket.outer.localToWorld(v.copy(s.foot));
  lowFootAt(foot.x, foot.z, 0.5 + 0.1 * Math.max(0, hurt.lean));
  const thrown = Math.hypot(foot.x, foot.z) > 3.6 ? 0.72 : AWAY;
  shin.x = foot.x * thrown;
  shin.z = foot.z * thrown;
  wings.forEach((w, i) => {
    const t = POSE.torn[i]!, at = rocket.outer.localToWorld(pol(t.at[0], t.at[1] - 0.5, 0)), lies = (i ? hurt.finL : hurt.fin110) > 0.5;
    w.x = lies ? at.x : AWAY;
    w.z = lies ? at.z : AWAY;
  });
  markShadowsDirty();
}

/** Dust over her paint, 0..1; line: above this height on the ship it has fallen already. */
export function setDust(k: number, line = ALL): void {
  shipDust.k.value = k;
  shipDust.line.value = line;
  falls.on = false;
}
/** What is left of the dust now stays on her until the next test fire shakes it off, from the top to the bottom. */
export function dustWaits(): void {
  falls.on = true;
  falls.t = 0;
}
/** on: what is left of the dust waits for the fire, or falls (t: seconds). */
export const falls = { on: false, t: 0 }, TOP = 12.6;
function stepDust(rdt: number): void {
  if (!falls.on || !(ignite.on || falls.t > 0)) return;
  falls.t += rdt;
  const y = TOP * (1 - falls.t / DUST.fall);
  if (y < -1) return setDust(0);
  shipDust.line.value = y;
  if (y < 1 || y > 11.6) return;
  for (let i = 0; i < 4; i++) {
    const p = rocket.inner.localToWorld(pol(Math.random() * 360, hullR(y) + 0.12, y - Math.random() * 0.6));
    emit(dust, p.x, p.y, p.z, (p.x * 0.3) * Math.random(), -0.4 - Math.random(), (p.z * 0.3) * Math.random(), 1.4 + Math.random(), 0.8, 0.75, 0.67);
  }
}

/**
 * Put her into the pose of `stage`: how she leans, leg, terminal, nose, wings, dust, colliders, contact shadow. It does not
 * show or hide the fitted parts; that is setRepaired() in world/rocket.ts. It works at once and moves nothing by itself.
 * k: how far she has got there from the stage before, 0..1. A healing moves joint by joint instead, with pose().
 * Called by the opening, a reset, a loaded game and the debug hooks.
 */
export function shipPose(stage: ShipStage, k = 1): void {
  const to = hurtAt(stage), from = hurtAt(Math.max(0, stage - 1) as ShipStage);
  for (const j of Object.keys(to) as (keyof Hurt)[]) to[j] = from[j] + (to[j] - from[j]) * k;
  const d0 = DUST.at[Math.max(0, stage - 1)]!, d1 = DUST.at[stage]!;
  setDust(d0 + (d1 - d0) * k);
  showSteel(k < 1 ? stage - 1 : stage);
  pose(to);
}

/** Once a frame (main.ts): plates on their way, sparks in the tear, dust that falls. */
export function stepShip(rdt: number): void {
  stepPlates(rdt);
  stepDust(rdt);
}
