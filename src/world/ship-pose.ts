// How the ship lies or stands in each stage of her repair: takes the numbers of ship-stance.ts to her bones, the mesh behind
// her skin, the dust, the soil under her feet and the colliders. The healings (story/ship-heal.ts) move her with pose().
import * as THREE from 'three';
import { DUST, POSE, type ShipStage } from '../config/ship';
import { markShadowsDirty } from '../render/renderer';
import { COLLIDERS, type Collider } from './props';
import { lowFootAt, rocket, ship } from './rocket';
import { ALL, shipDust } from './ship-dust';
import { bendNeck, movePiece, showPieces } from './ship-mend';
import { stepPlates } from './ship-plates';
import { hurtAt, pol, stance, type Hurt, type Joint } from './ship-stance';

/** What is wrong with her now. Read it; change it with pose(). */
export const hurt: Hurt = { lean: 0, terminal: 0, nose: 0, loose: 0, fin110: 0, finL: 0, upright: 0 };

/** The wings on the ground: he walks round the one that stands (away: far outside the world). */
const AWAY = 1e5, wings: Collider[] = POSE.torn.map((t) => ({ x: AWAY, z: AWAY, r: t.r })), v = new THREE.Vector3();
COLLIDERS.push(...wings.filter((w) => w.r > 0));

/** Moves her: only what is named changes. */
export function pose(to: Partial<Hurt>): void {
  Object.assign(hurt, to);
  const s = stance(hurt), { bones } = ship;
  s.inner.decompose(rocket.inner.position, rocket.inner.quaternion, rocket.inner.scale);
  for (const [name, m] of Object.entries(s.joints) as [Joint, THREE.Matrix4][]) m.decompose(bones[name].position, bones[name].quaternion, bones[name].scale);
  rocket.outer.updateMatrixWorld(true);
  bendNeck(hurt.nose > 0 ? s.joints.nose : null);
  showPieces({ rod: s.longer > 0 });
  if (s.longer > 0) movePiece('rod', null);
  const foot = rocket.outer.localToWorld(v.copy(s.foot));
  lowFootAt(foot.x, foot.z, 0.5 + 0.1 * hurt.lean);
  wings.forEach((w, i) => {
    const t = POSE.torn[i]!, at = rocket.outer.localToWorld(pol(t.at[0], t.at[1], 0)), lies = (i ? hurt.finL : hurt.fin110) > 0.5;
    w.x = lies ? at.x : AWAY;
    w.z = lies ? at.z : AWAY;
  });
  markShadowsDirty();
}

/** Dust over her paint, 0..1; line: above this height on the ship it has fallen already. */
export function setDust(k: number, line = ALL): void {
  shipDust.k.value = k;
  shipDust.line.value = line;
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
  pose(to);
}

/** Once a frame (main.ts): plates on their way, sparks in the tear, dust that falls. */
export function stepShip(rdt: number): void {
  stepPlates(rdt);
}
