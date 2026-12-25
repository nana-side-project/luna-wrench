// What Bolt wears: the basket with its ten lamps, the spring arm, and a piece for each of his other tools. Each mesh shows a
// level; the numbers behind it are in state.ts and count from the moment of paying.
import * as THREE from 'three';
import { getNode } from '../core/models';
import { V as V3 } from '../core/three-helpers';
import { B, bolt } from '../actors/bolt';
import { G } from '../game/state';
import { tier } from '../render/quality';
import { emit, sparks } from '../fx/particles';
import { bitMat, type Goal } from './bits';
import { L, V, cap, full } from './state';
import { BASKET, aimGeometry, armGeometry, basketGeometry, gearMat, lampSize, lampY, lidGeometry, shinGeometry, shoeGeometry, throwGeometry } from './tools';
import { KEYS, type LineKey } from './table';

/** Levels as they are seen (a piece still on the bench is not yet on him). */
export const seen = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<LineKey, number>;
const node = (n: string): THREE.Object3D => getNode(bolt.group, 'Bolt_' + n);
export const bodyNode = node('Body');
const basketG = new THREE.Group(), basketGeo = [0, 1, 2, 3, 4].map(basketGeometry), basketMesh = new THREE.Mesh(basketGeo[0]!, gearMat);
basketMesh.castShadow = tier.name !== 'phone'; // on the phone it lies in Bolt's own shadow
basketMesh.receiveShadow = true;
const heap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), bitMat);
const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 4), new THREE.MeshBasicMaterial(), 10);
export const lampPop = new Float32Array(10);
const lid = new THREE.Mesh(lidGeometry(), gearMat), arm = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), gearMat), wrist = arm.clone(), rings = arm.clone();
basketG.add(basketMesh, heap, lamps, lid, arm);
bodyNode.add(basketG);
node('ForearmR').add(wrist);
node('Antenna').add(rings);
const pair = (g: THREE.BufferGeometry): THREE.InstancedMesh => {
  const m = new THREE.InstancedMesh(g, gearMat, 2);
  m.receiveShadow = true;
  bolt.group.add(m);
  return m;
};
const shins = pair(new THREE.BufferGeometry()), shoes = pair(shoeGeometry());
for (const m of [basketMesh, heap, lamps, lid, arm, wrist, rings, shins, shoes]) m.frustumCulled = false;

let breathe = 0, kick = 0, armT = 9, tip = 0;
const pop = Object.fromEntries(KEYS.map((k) => [k, 1])) as Record<LineKey, number>;
const fits = (m: THREE.Mesh, n: number, make: (n: number) => THREE.BufferGeometry): void => {
  m.visible = n > 0;
  if (!n) return;
  m.geometry.dispose();
  m.geometry = make(n);
};
/** Put on the level a line has now. `snap`: with a jump and sparks. */
export function wear(k: LineKey, snap: boolean): void {
  const n = (seen[k] = L.lv[k]);
  if (k === 'basket') basketMesh.geometry = basketGeo[n]!;
  if (k === 'auto') fits(arm, n, armGeometry);
  if (k === 'aim') fits(rings, n, aimGeometry);
  if (k === 'throw') {
    fits(wrist, n, throwGeometry);
    bolt.anim.longArm = [0, 0, 0.03, 0.09, 0.16][n]!;
  }
  if (k === 'legs') {
    fits(shins, n, shinGeometry);
    shoes.visible = n > 2;
    G.legs = V('legs');
  }
  lid.visible = seen.basket === 4;
  if (!snap) return;
  pop[k] = 0;
  spot(k, tmp);
  for (let i = 0; i < 16; i++) emit(sparks, tmp.x, tmp.y, tmp.z, (Math.random() - 0.5) * 2.2, 0.4 + Math.random() * 1.5, (Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 0.6, 1.3, 0.8, 0.35);
}
export const wearAll = (): void => KEYS.forEach((k) => wear(k, false));
const tmp = V3(0, 0, 0), m4 = new THREE.Matrix4(), sc = V3(1, 1, 1);
/** Where on him a line's piece sits (world). */
export function spot(k: LineKey, o: THREE.Vector3): THREE.Vector3 {
  const n = k === 'basket' || k === 'auto' ? basketG : k === 'throw' ? wrist : k === 'aim' ? rings : k === 'legs' ? node('ShinR') : bodyNode;
  n.getWorldPosition(o);
  if (k === 'width' || k === 'teeth' || k === 'pull') o.set(B.pos.x - Math.sin(B.face) * 1.0, B.pos.y + 0.25, B.pos.z - Math.cos(B.face) * 1.0);
  return o;
}
export const toBasket: Goal = (o) => basketG.getWorldPosition(o).setY(o.y + BASKET[seen.basket]![1] * 0.9);
/** The cup of the spring arm (world), and the arm throws. */
export function swing(o: THREE.Vector3): THREE.Vector3 {
  armT = 0;
  return arm.localToWorld(o.set(0, 0.75, 0));
}
/** How far he has tipped it over (0..1). */
export const tipped = (): number => tip;
/** A load leaves the basket: it jumps. */
export const kickBasket = (): void => void (kick = 1);
export const breatheOut = (): void => void (breathe = 1.6);
const LAMP_ON = new THREE.Color(3.1, 1.45, 0.42), LAMP_OFF = new THREE.Color(0.05, 0.04, 0.035), lc = new THREE.Color();
for (let i = 0; i < 10; i++) lamps.setColorAt(i, LAMP_OFF);
const jump = (k: LineKey): number => (pop[k] < 1 ? 1 + 0.12 * (1 - pop[k]) : 1);
export function updateGear(dt: number): void {
  for (const k of KEYS) if (pop[k] < 1) pop[k] = Math.min(1, pop[k] + dt / 0.12);
  const lv = seen.basket, [w, h, dp] = BASKET[lv]!, C = cap(), lit = Math.min(10, (L.bag / C) * 10);
  breathe = Math.max(0, breathe - dt);
  kick = Math.max(0, kick - dt * 3.2);
  armT += dt;
  basketG.position.set(0, 0.02 + 0.2 * Math.sin(kick * Math.PI) * kick, -0.6 - dp / 2);
  // while he hands in it leans over his shoulder, and shakes a little so that it runs
  tip += ((G.holdKind === 'give' ? 1 : 0) - tip) * Math.min(1, dt * 11);
  basketG.position.y += 0.34 * tip;
  basketG.rotation.x = 0.5 * Math.sin(kick * Math.PI) * kick + tip * (0.6 + 0.05 * Math.sin(L.t * 34));
  basketG.scale.setScalar(jump('basket'));
  lid.position.set(0, h + 0.03, dp / 2);
  lid.rotation.x = 0.12 + 1.5 * Math.max(Math.sin(kick * Math.PI), tip);
  arm.position.set(-w / 2 - 0.1, h * 0.35 + 0.05, 0);
  // drawn back at rest, over in a tenth of a second, back in a second
  arm.rotation.x = armT < 0.1 ? -0.55 + (armT / 0.1) * 1.75 : 1.2 - 1.75 * Math.min(1, (armT - 0.1) / 0.8);
  arm.scale.setScalar(jump('auto'));
  wrist.scale.setScalar(jump('throw'));
  rings.scale.setScalar(jump('aim'));
  heap.visible = L.bag > 0.5 && (lv < 4 || kick > 0 || tip > 0.1); // under the lid nobody sees them
  heap.position.y = 0.04 + (h - 0.05) * Math.min(1, L.bag / C);
  heap.scale.set(w * 0.96, 0.16 * Math.min(1, L.bag / (C * 0.3)) + 0.01, dp * 0.94);
  const s = lampSize(lv), beat = full() ? 0.8 + 0.35 * Math.sin(L.t * 3.2) + breathe * 0.5 : 1;
  for (let i = 0; i < 10; i++) {
    lampPop[i] = Math.max(0, lampPop[i]! - dt * 3);
    const on = Math.max(0, Math.min(1, lit - i)), all = on >= 1 ? 1 : on * 0.12, r = s * 0.86 * (1 + 0.5 * lampPop[i]!);
    lamps.setMatrixAt(i, m4.makeScale(r, r, r * 0.5).setPosition(((i % 5) - 2) * -2 * s, lampY(lv) + (i < 5 ? -1.1 : 1.1) * s, -dp / 2 - 0.035)); // seen from behind: the lower row first, from left to right
    lamps.setColorAt(i, lc.copy(LAMP_OFF).lerp(LAMP_ON, all).multiplyScalar(beat * (1 + 1.2 * lampPop[i]!)));
  }
  lamps.instanceMatrix.needsUpdate = lamps.instanceColor!.needsUpdate = true;
  const J = bolt.anim.joints;
  if (shins.visible) {
    shins.setMatrixAt(0, m4.compose(J.ShinL.p, J.ShinL.q, sc.setScalar(jump('legs'))));
    shins.setMatrixAt(1, m4.compose(J.ShinR.p, J.ShinR.q, sc));
    shins.instanceMatrix.needsUpdate = true;
  }
  if (shoes.visible) {
    shoes.setMatrixAt(0, m4.compose(J.FootL.p, J.FootL.q, sc.setScalar(jump('legs'))));
    shoes.setMatrixAt(1, m4.compose(J.FootR.p, J.FootR.q, sc));
    shoes.instanceMatrix.needsUpdate = true;
  }
}
/** Nothing hangs on him while he lies there or is not drawn. */
export const resetGear = (): void => {
  kick = breathe = tip = 0;
  armT = 9;
  lampPop.fill(0);
  wearAll();
};
