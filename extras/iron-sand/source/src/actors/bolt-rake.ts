// The rake as it is seen: a bar with teeth that runs behind him on a rod hooked into his pack, wider with each level, with
// magnets at its ends once he has the pull. Where it is and whether it works says game/raking.ts; this only shows it.
// Two draw calls and one in the shadow map.
import * as THREE from 'three';
import { RAKE } from '../config/throwing';
import { TOOLS } from '../config/tools';
import { HUE, box, hardwareMat, merge, paint, rod as stick } from '../core/hardware';
import { getNode } from '../core/models';
import { V } from '../core/three-helpers';
import { isFull } from '../game/iron';
import { rake } from '../game/raking';
import { reduced } from '../game/state';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';
import { TOOTH_GAP } from '../world/terrain/comb-map';
import { sinceLanding } from '../world/terrain/iron-map';
import { B, bolt } from './bolt';

/** Where its rod is hooked in, from the joint of his body: at the foot of his pack, behind him (what holds it there: bolt-gear.ts). */
export const HITCH = { x: 0, y: -0.24, z: -0.7 } as const;
const { cream: CREAM, orange: ORANGE, dark: DARK, steel: STEEL, black: BLACK, copper: COPPER, amber: AMBER } = HUE;
/** m: length of the teeth by how deep they reach (1..4). */
const TEETH = [0.22, 0.3, 0.37, 0.42];

/** Its parts at level 1..5 of the width w (m), the teeth's reach 1..4, the pull's level 0..4. The bar along x, pulled towards +z, the soil at y = 0. bar: what casts; each tooth by itself, from his left. */
export function rakeParts(level: number, w: number, deep: number, pull: number): { bar: THREE.BufferGeometry[]; ends: THREE.BufferGeometry[]; teeth: THREE.BufferGeometry[][]; more: THREE.BufferGeometry[]; hook: number } {
  const plate = level === 1 && deep === 1, tooth = plate ? 0.19 : TEETH[deep - 1]!, y = tooth + (plate ? 0.02 : 0.03);
  // the first one is a plate off the wreck
  const first = plate ? [box(w, 0.06, 0.15, DARK, 0, y, 0), box(w + 0.04, 0.045, 0.05, ORANGE, 0, y + 0.045, 0.06)] : [box(w * 0.98, 0.085, 0.1, ORANGE, 0, y, 0)], ends: THREE.BufferGeometry[] = [], g: THREE.BufferGeometry[] = [];
  if (plate) for (const x of [-0.5, 0.5]) ends.push(box(0.08, 0.1, 0.19, CREAM, x * w, y + 0.02, 0));
  else {
    g.push(box(w * 0.98, 0.045, 0.065, DARK, 0, y - 0.065, -0.01));
    for (const s of [-1, 1]) ends.push(box(0.07, 0.15, 0.17, CREAM, s * w * 0.49, y, 0));
  }
  const n = Math.round(w / TOOTH_GAP), teeth: THREE.BufferGeometry[][] = [];
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * TOOTH_GAP, all: THREE.BufferGeometry[] = [], rod = (r: number, l: number, hex: string, up: number, z: number): void => void all.push(paint(new THREE.CylinderGeometry(r, r * 0.75, l, 6).rotateX(0.35).translate(x, up, z), hex));
    rod(plate || deep > 2 ? 0.025 : 0.021, tooth, deep > 1 ? CREAM : STEEL, y - 0.03 - tooth / 2, -0.04);
    if (deep > 2) rod(0.031, 0.08, AMBER, y - 0.05, -0.02);
    if (deep > 3) rod(0.033, 0.12, BLACK, y + 0.02 - tooth, -0.05 - tooth * 0.16);
    teeth.push(all);
  }
  if (level >= 4) {
    // a wing in three pieces, held by stays from a small mast
    const l = w * 0.4, a = Math.atan2(0.3, l);
    g.push(box(0.05, 0.36, 0.05, STEEL, 0, y + 0.2, 0.03));
    for (const s of [-1, 1]) {
      g.push(box(0.12, 0.15, 0.17, STEEL, s * w * 0.17, y, 0));
      g.push(paint(new THREE.CylinderGeometry(0.016, 0.016, Math.hypot(l, 0.3), 5).rotateZ(s * (Math.PI / 2 - a)).translate((s * l) / 2, y + 0.19, 0.03), DARK));
      if (level > 4) g.push(box(0.12, 0.15, 0.17, STEEL, s * w * 0.34, y, 0));
    }
  }
  if (pull) {
    // magnets: a black core in copper rings, one more with each level
    const R = 0.07 + 0.022 * pull;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + 0.05 + R * 0.6);
      g.push(stick(R * 0.6, 0.16 + 0.05 * pull, BLACK, x, y - 0.02, 0, 0, Math.PI / 2, 8, 1));
      for (let i = 0; i <= pull; i++) g.push(paint(new THREE.TorusGeometry(R, 0.017, 4, 10).rotateY(Math.PI / 2).translate(x + (i - pull / 2) * 0.05, y - 0.02, 0), COPPER));
    }
  }
  // the eye in the middle, where the rod is hooked in
  g.push(paint(new THREE.CylinderGeometry(0.09, 0.1, 0.1, 8).translate(0, y + 0.075, 0.02), DARK), paint(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 8).translate(0, y + 0.1, 0.02), AMBER));
  return { bar: first, ends, teeth, more: g, hook: y + 0.13 };
}
export function rakeGeometry(level: number, w: number, deep: number, pull: number): { g: THREE.BufferGeometry; bar: number; hook: number } {
  const p = rakeParts(level, w, deep, pull), b = merge(p.bar);
  return { g: merge([b, ...p.ends, ...p.teeth.flat(), ...p.more]), bar: b.getAttribute('position').count, hook: p.hook };
}

const mat = hardwareMat();
const bar = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(rakeGeometry(1, 0.8, 1, 0).g, mat);
/** One metre along +z, stretched between his pack and the bar. */
const rod = new THREE.Mesh(merge([-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.02, 0.02, 1, 6).rotateX(Math.PI / 2).translate(s * 0.055, 0, 0.5), STEEL)).concat(box(0.16, 0.05, 0.05, ORANGE, 0, 0, 0.12), box(0.16, 0.05, 0.05, ORANGE, 0, 0, 0.55))), mat);
bar.name = 'Rake';
rod.name = 'RakeRod';
bar.castShadow = bar.receiveShadow = rod.receiveShadow = true;
bar.frustumCulled = rod.frustumCulled = false;
bar.visible = rod.visible = false;
bar.rotation.order = 'YXZ';
scene.add(bar, rod);
sinceLanding.push(bar, rod);
/** worn: the level it shows, wide: m; from: share of its width as it unfolds; spring: 0..1 of that; high: it rides high, his back is full. */
const now = { worn: 0, wide: 0, hook: 0.2, from: 1, spring: 1, high: 0, t: 0, solid: Infinity };
bar.onBeforeShadow = () => bar.geometry.setDrawRange(0, now.solid);
bar.onAfterShadow = () => bar.geometry.setDrawRange(0, Infinity);

/** Put on these levels: 1.. of the width (0: he has none), 0.. of the pull and of the teeth. unfold: it springs open from the width it had. */
export function fitRake(lv: number, pull: number, teeth: number, unfold: boolean): void {
  const was = now.worn;
  now.worn = lv;
  if (!lv) return;
  now.wide = TOOLS.width.levels[lv - 1]!.v;
  const { g, bar: solid, hook } = rakeGeometry(lv, now.wide, teeth + 1, pull);
  g.computeBoundingBox();
  const width = (q: THREE.BufferGeometry): number => q.boundingBox!.max.x - q.boundingBox!.min.x;
  if (!bar.geometry.boundingBox) bar.geometry.computeBoundingBox();
  const before = was ? width(bar.geometry) : 0.3;
  bar.geometry.dispose();
  bar.geometry = g;
  Object.assign(now, { hook, solid: lv >= 4 ? solid : Infinity, from: unfold ? Math.min(0.8, before / width(g)) : 1, spring: unfold ? 0 : 1 });
}
/** Over the bar (world): where the grains it lifts go first. */
export const overRake = (o: THREE.Vector3): THREE.Vector3 => o.set(bar.position.x, bar.position.y + 0.2, bar.position.z);

/** Its rod in his hand, between two points of the world, while he shows and hangs it at the workbench (fx/bench-film.ts). */
export const inHand = { on: false, from: V(0, 0, 0), to: V(0, 0, 0) };
function layRod(from: THREE.Vector3, to: THREE.Vector3): void {
  rod.position.copy(from);
  rod.scale.set(1, 1, Math.max(0.05, from.distanceTo(to)));
  rod.lookAt(to);
}
const back = getNode(bolt.group, 'Bolt_Body'), a = V(0, 0, 0), b = V(0, 0, 0);
/** Once a frame, after stepRake(). shown: false in scenes that know no gear. */
export function drawRake(dt: number, shown: boolean): void {
  bar.visible = shown && now.worn > 0 && B.lie < 0.1;
  rod.visible = (bar.visible || inHand.on) && bolt.group.visible;
  if (inHand.on) layRod(inHand.from, inHand.to);
  if (!bar.visible) return;
  now.t += dt;
  now.spring = Math.min(1, now.spring + dt / 0.38);
  now.high += ((isFull() ? 1 : 0) - now.high) * Math.min(1, dt * 5);
  const { x, z, hx, hz } = rake.at, up = rake.up, u = now.spring, h = now.wide * 0.42, y = heightAt(x, z), yl = heightAt(x + hz * h, z - hx * h), yr = heightAt(x - hz * h, z + hx * h);
  const tremble = rake.bar + rake.side > 0 && !reduced() ? 0.006 * Math.sin(now.t * 47) : 0;
  bar.position.set(x, Math.max(y, (yl + yr) / 2) + (0.36 + 0.3 * now.high) * up + tremble, z);
  // lifted, its teeth hang back towards him; it lies along the ground where it works (+x is his left)
  bar.rotation.set((-0.5 - 0.4 * now.high) * up, Math.atan2(hx, hz), Math.atan2(yl - yr, 2 * h) * (1 - 0.5 * up));
  back.localToWorld(b.set(HITCH.x, HITCH.y, HITCH.z));
  // its rod does not stretch: when he leaps, or hangs on the ship, it comes with him and dangles below his pack
  const far = a.set(0, now.hook, 0.02).applyEuler(bar.rotation).add(bar.position).distanceTo(b), most = RAKE.rod[now.worn - 1]! - HITCH.z;
  if (far > most) bar.position.addScaledVector(a.subVectors(b, a), 1 - most / far);
  bar.scale.set(1 + (now.from - 1) * (1 - u) ** 3 + 0.12 * Math.sin(u * Math.PI) * (1 - u), 1, 1);
  if (!rod.visible || inHand.on) return;
  a.set(0, now.hook, 0.02).applyEuler(bar.rotation).add(bar.position);
  layRod(a, b);
}
