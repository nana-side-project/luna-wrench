// One night in the neighbour's ship, inside the movie of the workshop: the cabin of the short movies (world/cabin.ts) with its lamps out, a
// lantern in Bolt's hand, Yui on a box before the first round window she fits, and the hole in the pillar open. Everything here is put
// into the cabin's scene for the shot and taken out after it, and it uses the cabin's own three lights, so that no shader is built anew.
import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { V } from '../core/three-helpers';
import type { Stage } from '../render/stage';
import { cabin, cabinLights, cabinNode, cabinShot, exposeCabin, lightLamps, resetCabin, showHole, showProps } from './cabin';
import { roundThing } from './notch';
import { coreHalo, haloSprite, part, story } from './workshop';

/** Where the window sits: this way from the middle of the ship, so high, in the wall, which leans inwards there. */
export const WAY = V(-1, 0, 0.22).normalize(), WINDOW = WAY.clone().multiplyScalar(1.442).setY(1.62);
const LEAN = 0.18;
/** How far from the middle she stands before it. */
export const STAND = 0.79;
const DARK = new THREE.Color(0.014, 0.022, 0.045), WARM = new THREE.Color(1.8, 1.02, 0.4);

interface Night {
  all: THREE.Group;
  yui: THREE.Object3D;
  lantern: THREE.Object3D;
  chest: THREE.Object3D;
  lid: THREE.Object3D;
  ring: THREE.Group;
  pane: THREE.MeshBasicMaterial;
  sky: THREE.Points;
  halo: { lantern: THREE.Sprite; window: THREE.Sprite };
  /** the model it was taken from: another one means it is made again */
  of: THREE.Object3D;
}
let night: Night | null = null;

/** A part of the workshop to stand by itself: its meshes are drawn again one by one. */
function copyOf(name: string): THREE.Object3D {
  const o = part(name).clone(true);
  o.visible = true;
  o.traverse((m) => m.layers.set(0));
  return o;
}
function windowRing(): { group: THREE.Group; ring: THREE.Group; pane: THREE.MeshBasicMaterial; sky: THREE.Points } {
  const group = new THREE.Group(), ring = new THREE.Group(), v = (x: number, y: number): THREE.Vector2 => new THREE.Vector2(x, y);
  const gun = new THREE.MeshStandardMaterial({ color: 0x6b6154, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), orange = new THREE.MeshStandardMaterial({ color: 0xb04a10, roughness: 0.55, metalness: 0.05 });
  const pane = new THREE.MeshBasicMaterial({ color: DARK });
  const frame = new THREE.Mesh(new THREE.LatheGeometry([v(0.262, -0.06), v(0.258, 0.004), v(0.246, 0.016), v(0.208, 0.02), v(0.196, 0.034), v(0.188, 0.026), v(0.186, -0.02)], 40).rotateX(Math.PI / 2), gun);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.19, 40), pane);
  const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8).rotateX(Math.PI / 2), gun, 8), m = new THREE.Matrix4();
  for (let i = 0; i < 8; i++) bolts.setMatrixAt(i, m.makeTranslation(0.23 * Math.sin((i * Math.PI) / 4 + 0.2), 0.23 * Math.cos((i * Math.PI) / 4 + 0.2), 0.022));
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.026, 10, 48), orange));
  for (const a of [0.6, 2.7, 4.8]) { // the ears by which it is turned tight
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.028), orange);
    ear.position.set(0.208 * Math.cos(a), 0.208 * Math.sin(a), 0);
    ear.rotation.z = a;
    ring.add(ear);
  }
  const p: number[] = [];
  for (const [x, y] of [[-0.09, 0.05], [0.04, 0.11], [0.1, -0.03], [-0.03, -0.1], [-0.12, -0.05], [0.02, 0.02], [0.07, 0.07], [-0.05, 0.13]] as const) p.push(x, y, 0.004);
  const sky = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, color: new THREE.Color(1.4, 1.5, 1.7), transparent: true }));
  group.add(frame, glass, bolts, sky, ring);
  group.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = o.receiveShadow = o !== glass) : 0));
  return { group, ring, pane, sky };
}
function make(): Night {
  const all = new THREE.Group(), yui = cloneRig(part('Yui')), lantern = copyOf('Lantern'), chest = copyOf('Chest'), w = windowRing();
  yui.visible = true;
  yui.traverse((o) => void (o.frustumCulled = false));
  (lantern.getObjectByName('Lantern_Glow')!.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 2.3, 0.75) });
  for (const n of ['Batteries_11', 'Battery_12', 'Core_Live', 'Chest_Bars']) {
    const o = chest.getObjectByName(n)!;
    o.parent!.remove(o);
  }
  const round = roundThing(true), core = round.group;
  round.glow(0.6); // the room is dark, and his eyes wide open
  const warm = coreHalo();
  warm.material.opacity = 0.45; // his eye is over it: more would fill the notch
  core.add(warm);
  core.rotation.z = Math.PI;
  core.position.z = 0.058;
  chest.add(core);
  w.group.position.copy(WINDOW);
  w.group.rotation.set(LEAN, Math.atan2(-WAY.x, -WAY.z), 0, 'YXZ');
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.85 }));
  box.position.copy(WAY).multiplyScalar(STAND).setY(0.11);
  box.rotation.y = Math.atan2(WAY.x, WAY.z);
  box.castShadow = box.receiveShadow = true;
  const halo = { lantern: haloSprite(0.55, 0.42, 0.2, 0.07), window: haloSprite(1.1, 0.5, 0.27, 0.1) };
  halo.window.position.copy(WINDOW).addScaledVector(WAY, -0.06);
  all.add(yui, lantern, w.group, box, halo.lantern, halo.window);
  return { all, yui, lantern, chest, lid: chest.getObjectByName('Chest_Lid')!, ring: w.ring, pane: w.pane, sky: w.sky, halo, of: part('Yui') };
}
/** The one of a workshop that is gone (what it had from there is gone already). */
function throwAway(n: Night): void {
  for (const o of [n.all, n.chest]) {
    o.removeFromParent();
    o.traverse((q) => {
      const m = q as THREE.SkinnedMesh;
      if (!(q as THREE.Object3D as THREE.Sprite).isSprite) m.geometry?.dispose();
      m.skeleton?.dispose();
      for (const k of m.material ? [m.material].flat() : []) k.dispose();
    });
  }
}
/** Everything of this night, made when first asked for: behind the dark, before the movie begins. */
export function shipNight(): Night {
  if (!night || night.of !== part('Yui')) {
    if (night) throwAway(night);
    night = make();
  }
  return night;
}
/** The set for render/stage.ts: the cabin, lit by what is held and by what lights up here. */
export const shipStage: Stage = {
  scene: cabin.scene,
  camera: cabin.camera,
  look: cabin.look,
  shadows: true,
  update(rdt) {
    story.beforeDraw?.(rdt);
    cabin.update(rdt);
    lit();
  },
};
const now = { lantern: V(0, 1, 0), k: 1, window: 0 };
function lit(): void {
  const { key, fill, hemi } = cabinLights, w = now.window;
  fill.position.copy(now.lantern);
  fill.color.setHex(0xffa050);
  fill.intensity = 2.1 * now.k;
  // the one light with a shadow hangs weakly under the roof; when the window comes on it is the window
  key.color.setHex(0xffc88c);
  key.position.set(-0.1, 2.75, 0.75).lerp(LIGHT_AT, w);
  key.target.position.set(-0.3, 0.8, 0).lerp(LIGHT_TO, w);
  key.intensity = 3.2 * (1 - w) + 9 * w;
  hemi.intensity = 0.14;
  cabin.scene.environmentIntensity = 0.2;
}
const LIGHT_AT = WINDOW.clone().addScaledVector(WAY, -0.02), LIGHT_TO = V(0.3, 1, 0.1);
/** Into the cabin for the shot. */
export function enterShip(): void {
  const n = shipNight();
  resetCabin();
  showProps(['Door', 'Socket_Cover']);
  showHole(true); // the plate hangs open
  lightLamps(null, 0);
  exposeCabin(1.75, 0);
  cabinNode('Socket_Cover').quaternion.copy(cabinNode('Socket').quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (100 * Math.PI) / 180));
  cabin.scene.add(n.all);
}
/** ... and out of it again: the cabin is as the movies of chapter 1 know it. */
export function leaveShip(): void {
  if (!night) return;
  night.all.removeFromParent();
  night.chest.removeFromParent();
  if (!cabin.scene.children.length) return;
  cabinNode('Socket_Cover').quaternion.copy(cabinNode('Socket').quaternion);
  const { key, fill } = cabinLights;
  key.color.setHex(0xffdcb6);
  fill.color.setHex(0xffc890);
  exposeCabin(1, 0);
}
/** This moment of it. ring: how far the window is screwed tight (degrees) and how near it is to its frame (0..1); glow: of the window, 0..1; far: 0 when his eye goes past the lantern, whose haze would lie over everything. */
export function shipMoment(o: { lantern: THREE.Vector3; ring: number; near: number; glow: number; far: number }): void {
  const n = shipNight();
  n.lantern.position.copy(o.lantern);
  now.lantern.copy(o.lantern).add(V(-0.12, 0.3, 0.1));
  now.window = o.glow;
  n.halo.lantern.material.opacity = o.far;
  n.halo.lantern.position.copy(o.lantern).add(V(0, 0.18, 0));
  n.ring.rotation.z = (-o.ring * Math.PI) / 180;
  n.ring.position.z = 0.04 + 0.06 * (1 - o.near);
  n.pane.color.copy(DARK).lerp(WARM, o.glow);
  (n.sky.material as THREE.PointsMaterial).opacity = 1 - o.glow;
  n.halo.window.visible = o.glow > 0.01;
  n.halo.window.material.color.setRGB(0.5 * o.glow, 0.27 * o.glow, 0.1 * o.glow);
}
/** The hole in the pillar: its middle, and where it opens to. */
export function holeAt(): { at: THREE.Vector3; out: THREE.Vector3 } {
  const s = cabinNode('Socket');
  return { at: s.getWorldPosition(V(0, 0, 0)), out: V(0, 0, 1).applyQuaternion(s.getWorldQuaternion(new THREE.Quaternion())) };
}
export const shipLook = (pos: THREE.Vector3, at: THREE.Vector3, fov: number): void => cabinShot({ pos, at, fov });
