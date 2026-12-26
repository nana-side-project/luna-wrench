// The rake as it is seen: a bar with teeth that runs behind him on a rod hooked into his pack, wider with each level, with
// magnets at its ends once he has the pull. Where it is and whether it works says game/raking.ts; this only shows it.
// Two draw calls and one in the shadow map.
import * as THREE from 'three';
import { barX, block, joined, painted } from '../core/painted';
import { getNode } from '../core/models';
import { V } from '../core/three-helpers';
import { isFull, kit } from '../game/iron';
import { rake } from '../game/raking';
import { reduced } from '../game/state';
import { onTools, tools } from '../game/tools';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';
import { TOOTH_GAP } from '../world/terrain/comb-map';
import { sinceLanding } from '../world/terrain/iron-map';
import { B, bolt } from './bolt';

const CREAM = '#cfc4b0', ORANGE = '#d9682a', DARK = '#2b2a2c', STEEL = '#77787a', BLACK = '#141315', COPPER = '#c07a3c', AMBER = '#ffb35c';
/** m: length of the teeth by how deep they reach (1..4). */
const TEETH = [0.22, 0.3, 0.37, 0.42];

/** level 1..5 of the width w (m), the teeth's reach 1..4, the pull's level 0..4. The bar along x, pulled towards +z, the soil at y = 0. */
export function rakeGeometry(level: number, w: number, deep: number, pull: number): { g: THREE.BufferGeometry; bar: number; hook: number } {
  const plate = level === 1 && deep === 1, tooth = plate ? 0.1 : TEETH[deep - 1]!, y = plate ? 0.12 : tooth + 0.03;
  // what casts, first: the bar. The first one is a plate off the wreck
  const first = plate ? [block(w, 0.07, 0.24, DARK, 0, y, 0), block(w + 0.04, 0.05, 0.06, ORANGE, 0, y + 0.045, 0.12)] : [block(w * 0.98, 0.085, 0.1, ORANGE, 0, y, 0)], g: THREE.BufferGeometry[] = [];
  if (plate) for (const x of [-0.5, 0.5]) g.push(block(0.09, 0.1, 0.27, CREAM, x * w, y + 0.02, 0));
  else {
    g.push(block(w * 0.98, 0.045, 0.065, DARK, 0, y - 0.065, -0.01));
    for (const s of [-1, 1]) g.push(block(0.07, 0.15, 0.17, CREAM, s * w * 0.49, y, 0));
  }
  const n = Math.round(w / TOOTH_GAP);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * TOOTH_GAP, rod = (r: number, l: number, hex: string, up: number, z: number): void => void g.push(painted(new THREE.CylinderGeometry(r, r * 0.75, l, 6).rotateX(0.35).translate(x, up, z), hex));
    rod(deep > 2 ? 0.025 : 0.021, tooth, deep > 1 ? CREAM : STEEL, y - 0.03 - tooth / 2, -0.04);
    if (deep > 2) rod(0.031, 0.08, AMBER, y - 0.05, -0.02);
    if (deep > 3) rod(0.033, 0.12, BLACK, y + 0.02 - tooth, -0.05 - tooth * 0.16);
  }
  if (level >= 4) {
    // a wing in three pieces, held by stays from a small mast
    const l = w * 0.4, a = Math.atan2(0.3, l);
    g.push(block(0.05, 0.36, 0.05, STEEL, 0, y + 0.2, 0.03));
    for (const s of [-1, 1]) {
      g.push(block(0.12, 0.15, 0.17, STEEL, s * w * 0.17, y, 0));
      g.push(painted(new THREE.CylinderGeometry(0.016, 0.016, Math.hypot(l, 0.3), 5).rotateZ(s * (Math.PI / 2 - a)).translate((s * l) / 2, y + 0.19, 0.03), DARK));
      if (level > 4) g.push(block(0.12, 0.15, 0.17, STEEL, s * w * 0.34, y, 0));
    }
  }
  if (pull) {
    // magnets: a black core in copper rings, one more with each level
    const R = 0.07 + 0.022 * pull;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + 0.05 + R * 0.6);
      g.push(barX(R * 0.6, 0.16 + 0.05 * pull, BLACK, x, y - 0.02, 0));
      for (let i = 0; i <= pull; i++) g.push(painted(new THREE.TorusGeometry(R, 0.017, 4, 10).rotateY(Math.PI / 2).translate(x + (i - pull / 2) * 0.05, y - 0.02, 0), COPPER));
    }
  }
  // the eye in the middle, where the rod is hooked in
  g.push(painted(new THREE.CylinderGeometry(0.09, 0.1, 0.1, 8).translate(0, y + 0.075, 0.02), DARK), painted(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 8).translate(0, y + 0.1, 0.02), AMBER));
  const b = joined(first);
  return { g: joined([b, ...g]), bar: b.getAttribute('position').count, hook: y + 0.13 };
}

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 });
const bar = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(rakeGeometry(1, 0.8, 1, 0).g, mat);
/** One metre along +z, stretched between his pack and the bar. */
const rod = new THREE.Mesh(joined([-1, 1].map((s) => painted(new THREE.CylinderGeometry(0.02, 0.02, 1, 6).rotateX(Math.PI / 2).translate(s * 0.055, 0, 0.5), STEEL)).concat(block(0.16, 0.05, 0.05, ORANGE, 0, 0, 0.12), block(0.16, 0.05, 0.05, ORANGE, 0, 0, 0.55))), mat);
bar.name = 'Rake';
rod.name = 'RakeRod';
bar.castShadow = bar.receiveShadow = rod.receiveShadow = true;
bar.frustumCulled = rod.frustumCulled = false;
bar.visible = rod.visible = false;
bar.rotation.order = 'YXZ';
scene.add(bar, rod);
sinceLanding.push(bar, rod);
/** worn: the level it shows; from: share of its width as it unfolds; spring: 0..1 of that; high: it rides high, his back is full. */
const now = { worn: 0, hook: 0.2, from: 1, spring: 1, high: 0, t: 0, solid: Infinity };
bar.onBeforeShadow = () => bar.geometry.setDrawRange(0, now.solid);
bar.onAfterShadow = () => bar.geometry.setDrawRange(0, Infinity);

/** byItself: it shows a new level as soon as it is made. Whoever has him fit it with his own hands takes that over: byItself = false, then fitRake(true) at that moment. */
export const rakeFit = { byItself: true };
/** Put on what he has. unfold: it springs open from the width it had. */
export function fitRake(unfold: boolean): void {
  const lv = tools.lv.width, was = now.worn;
  now.worn = lv;
  if (!lv) return;
  const { g, bar: solid, hook } = rakeGeometry(lv, kit.rake, Math.max(1, tools.lv.teeth + 1), tools.lv.pull);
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

const back = getNode(bolt.group, 'Bolt_Body'), a = V(0, 0, 0), b = V(0, 0, 0);
/** Once a frame, after stepRake(). shown: false in scenes that know no gear. */
export function drawRake(dt: number, shown: boolean): void {
  bar.visible = shown && now.worn > 0 && B.lie < 0.1;
  rod.visible = bar.visible && bolt.group.visible;
  if (!bar.visible) return;
  now.t += dt;
  now.spring = Math.min(1, now.spring + dt / 0.38);
  now.high += ((isFull() ? 1 : 0) - now.high) * Math.min(1, dt * 5);
  const { x, z, hx, hz } = rake.at, up = rake.up, u = now.spring, h = kit.rake * 0.42, y = heightAt(x, z), yl = heightAt(x + hz * h, z - hx * h), yr = heightAt(x - hz * h, z + hx * h);
  const tremble = rake.bar + rake.side > 0 && !reduced() ? 0.006 * Math.sin(now.t * 47) : 0;
  bar.position.set(x, Math.max(y, (yl + yr) / 2) + (0.36 + 0.3 * now.high) * up + tremble, z);
  // lifted, its teeth hang back towards him; it lies along the ground where it works (+x is his left)
  bar.rotation.set((-0.5 - 0.4 * now.high) * up, Math.atan2(hx, hz), Math.atan2(yl - yr, 2 * h) * (1 - 0.5 * up));
  bar.scale.set(1 + (now.from - 1) * (1 - u) ** 3 + 0.12 * Math.sin(u * Math.PI) * (1 - u), 1, 1);
  if (!rod.visible) return;
  a.set(0, now.hook, 0.02).applyEuler(bar.rotation).add(bar.position);
  back.localToWorld(b.set(0, 0.16, -0.4));
  rod.position.copy(a);
  rod.scale.set(1, 1, a.distanceTo(b));
  rod.lookAt(b);
}
export function initRakeLook(): void {
  onTools('set', () => fitRake(false));
  onTools('made', (e) => {
    if (rakeFit.byItself && (e.id === 'width' || e.id === 'pull' || e.id === 'teeth')) fitRake(true);
  });
}
