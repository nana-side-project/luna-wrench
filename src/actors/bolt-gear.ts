// What Bolt wears for each level of his tools: the hitch at the foot of his pack that pulls the rake, the coils beside it
// that draw the grains along, and the ring and spring on his throwing arm. The basket is his tray, grown (bolt-load.ts).
// A piece shows when it is on him, which at the workbench is a moment after it was paid for (fx/bench-work.ts); its
// effect counts from the paying on (game/iron.ts, `kit`). Two draw calls, no light, and no shadow of its own on a phone.
import * as THREE from 'three';
import { TOOL_IDS, type ToolId } from '../config/tools';
import { HUE, bar, box, hardwareMat, merge, paint, ring, rod, spring } from '../core/hardware';
import { getNode } from '../core/models';
import { rake } from '../game/raking';
import { onTools, tools } from '../game/tools';
import { tier } from '../render/quality';
import { B, bolt } from './bolt';
import { basketSeat, basketSpot, setBasket } from './bolt-load';
import { HITCH, fitRake } from './bolt-rake';

const { orange, cream, dark, steel, copper, black } = HUE;

/* ---------- the pieces ---------- */
/** Width 1..5: an eye on a bracket; a bar on two springs; stays to his hips; a second bar; a winch. */
function hitch(n: number): THREE.BufferGeometry[] {
  if (!n) return [];
  const { y, z } = HITCH, w = [0, 0.32, 0.5, 0.6, 0.68, 0.74][n]!;
  const g = [bar(w, 0.085, 0.08, orange, 0, y + 0.07, z + 0.06), box(0.05, 0.095, 0.09, dark, w / 2 - 0.02, y + 0.07, z + 0.06), box(0.05, 0.095, 0.09, dark, -w / 2 + 0.02, y + 0.07, z + 0.06), box(0.12, 0.17, 0.05, dark, 0, y + 0.12, z + 0.12), ring(0.05, 0.016, steel, 0, y, z, Math.PI / 2, 0, 10), box(0.05, 0.07, 0.05, steel, 0, y + 0.045, z + 0.03)];
  if (n > 1) for (const s of [-1, 1]) g.push(...spring(0.04, 0.011, y + 0.1, y + 0.26, 4, copper, s * (w / 2 - 0.05), z + 0.08), rod(0.016, 0.2, steel, s * (w / 2 - 0.05), y + 0.18, z + 0.08, 0, 0, 5, 1));
  if (n > 2) for (const s of [-1, 1]) g.push(rod(0.02, 0.46, steel, s * (w / 2 + 0.06), y + 0.13, z + 0.27, 1.15, 0, 5, 1), box(0.06, 0.15, 0.17, cream, s * (w / 2 + 0.07), y + 0.22, z + 0.46), box(0.066, 0.035, 0.175, orange, s * (w / 2 + 0.07), y + 0.29, z + 0.46));
  if (n > 3) g.push(bar(w + 0.1, 0.05, 0.05, dark, 0, y + 0.01, z + 0.1));
  if (n > 4) g.push(rod(0.07, 0.24, copper, 0, y + 0.13, z - 0.02, 0, Math.PI / 2, 10, 1), rod(0.085, 0.03, steel, -0.13, y + 0.13, z - 0.02, 0, Math.PI / 2, 10, 1), rod(0.085, 0.03, steel, 0.13, y + 0.13, z - 0.02, 0, Math.PI / 2, 10, 1));
  return g;
}
/** Pull 1..4: a pair of coils under his pack, a turn more and larger with every level. */
export function coils(n: number): THREE.BufferGeometry[] {
  if (!n) return [];
  const R = 0.06 + 0.011 * n, l = 0.09 + 0.03 * n, y = HITCH.y + 0.16, g: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.33;
    g.push(rod(R * 0.62, l + 0.05, black, x, y, HITCH.z + 0.16 - l / 2, Math.PI / 2, 0, 8, 1), box(0.1, 0.1, 0.05, orange, x, y + 0.04, HITCH.z + 0.19));
    for (let i = 0; i < 2 + n; i++) g.push(paint(new THREE.TorusGeometry(R, 0.017, 4, 10).translate(x, y, HITCH.z + 0.13 - (l * (i + 0.5)) / (2 + n)), copper));
  }
  return g;
}
/** Throwing 1..4, on the right forearm (its elbow at the origin, the wrist at y = -0.31): a broad cuff, a spring, a cup, a brace. */
export function sling(n: number): THREE.BufferGeometry[] {
  if (!n) return [];
  const cuff = paint(new THREE.CylinderGeometry(0.135, 0.125, 0.13, 12, 1, true).translate(0, -0.22, 0), orange);
  const g = [cuff, ring(0.135, 0.02, cream, 0, -0.155, 0), ring(0.125, 0.02, cream, 0, -0.285, 0), box(0.08, 0.09, 0.05, dark, 0, -0.22, -0.14)];
  if (n > 1) g.push(...spring(0.102, 0.013, -0.225, -0.06, 4, copper));
  if (n > 2) g.push(paint(new THREE.CylinderGeometry(0.1, 0.115, 0.1, 10, 1, true).translate(0, -0.325, 0), cream), ring(0.115, 0.014, orange, 0, -0.375, 0));
  if (n > 3) g.push(ring(0.104, 0.018, HUE.amber, 0, -0.045, 0), box(0.05, 0.2, 0.03, orange, 0, -0.15, -0.118));
  return g;
}

/* ---------- on him ---------- */
const mat = hardwareMat(), root = getNode(bolt.group, 'Bolt_Body'), fore = getNode(bolt.group, 'Bolt_ForearmR');
const piece = (name: string, at: THREE.Object3D): THREE.Mesh<THREE.BufferGeometry, THREE.Material> => {
  const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), mat);
  m.name = name;
  m.castShadow = tier.name !== 'phone'; // there it lies in his own shadow
  m.receiveShadow = true;
  m.frustumCulled = m.visible = false;
  at.add(m);
  return m;
};
const low = piece('GearBack', root), arm = piece('GearArm', fore);
/** Levels as they are seen on him. */
export const worn = Object.fromEntries(TOOL_IDS.map((k) => [k, 0])) as Record<ToolId, number>;
/** 1 -> 0: a piece has just snapped on, it still springs. */
const pop = { low: 0, arm: 0 };
function make(m: typeof low, g: THREE.BufferGeometry[]): void {
  m.geometry.dispose();
  m.geometry = g.length ? merge(g) : new THREE.BufferGeometry();
  m.userData.any = g.length > 0;
}
/** The hitch, the coils and the rake behind him as worn. */
function wearBehind(snap: boolean, unfold = snap): void {
  make(low, [...hitch(worn.width), ...coils(worn.pull)]);
  fitRake(worn.width, worn.pull, worn.teeth, unfold);
  if (snap) pop.low = 1;
}
/** Put on the level he has now. snap: it jumps on; whole: ... and is open already (the scene at the workbench has brought it to its place). */
export function wear(id: ToolId, snap: boolean, whole = false): void {
  worn[id] = tools.lv[id];
  if (id === 'basket') setBasket(worn.basket, snap, whole);
  else if (id === 'width' || id === 'pull' || id === 'teeth') wearBehind(snap, snap && !whole);
  else if (id === 'throw') {
    make(arm, sling(worn.throw));
    if (snap) pop.arm = 1;
  }
}
export function wearAll(): void {
  Object.assign(worn, tools.lv);
  setBasket(worn.basket, false);
  wearBehind(false);
  make(arm, sling(worn.throw));
}
/** Where on him the piece of a tool sits (world). */
export function wornAt(id: ToolId, o: THREE.Vector3): THREE.Vector3 {
  if (id === 'basket') return basketSpot(o);
  if (id === 'throw') return fore.localToWorld(o.set(0, -0.2, 0));
  return root.localToWorld(o.set(HITCH.x, HITCH.y + 0.1, HITCH.z));
}
/** ... and how the piece itself lies there: where its own origin is (fx/bench-film.ts brings it there). */
export function seatOf(id: ToolId, p: THREE.Vector3, q: THREE.Quaternion): void {
  if (id === 'basket') return basketSeat(p, q);
  const on = id === 'throw' ? fore : root;
  on.localToWorld(p.set(0, 0, 0));
  on.getWorldQuaternion(q);
}
/** Once a frame. shown: false in scenes that know no gear. */
export function stepGear(dt: number, shown: boolean): void {
  pop.low = Math.max(0, pop.low - dt / 0.22);
  pop.arm = Math.max(0, pop.arm - dt / 0.22);
  low.visible = shown && !!low.userData.any;
  arm.visible = shown && !!arm.userData.any;
  low.position.set(HITCH.x, HITCH.y, HITCH.z).multiplyScalar(-0.14 * pop.low); // it springs about the hitch
  low.scale.setScalar(1 + 0.14 * pop.low);
  arm.scale.setScalar(1 + 0.2 * pop.arm);
  // what they do to his gait (bolt-anim.ts)
  B.pack = shown ? worn.basket / 4 : 0;
  B.haul = shown && rake.down && worn.width ? 0.5 + 0.1 * worn.width : 0;
}
onTools('set', wearAll);
