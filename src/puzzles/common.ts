// Small pieces of the puzzles: the "it matches!" chime, the pump's torn pipe, a twinkle over a part, the part meshes.
import * as THREE from 'three';
import { LOOK_THERE } from '../config/tuning';
import { getModel, getNode } from '../core/models';
import { col, glowSprite } from '../core/three-helpers';
import { cueMusic } from '../audio/music';
import { cue } from '../audio/sfx';
import { B, turnBolt } from '../actors/bolt';
import { tweenCam } from '../camera/rig';
import { cam } from '../camera/state';
import { S, reduced } from '../game/state';
import { IN, steering } from '../input/controls';
import { scene } from '../render/renderer';
import { shrinkTextures } from '../render/shrink';
import { halo, litDisplay } from '../world/halo';
import type { GP } from '../world/layout';
import { heightAt } from '../world/terrain';
import { longestAgo } from '../game/lost';
import { miraLine } from '../ui/text';
import { words } from '../ui/words';

/** The sound when a clue clicks into place; the piano answers it. */
export function matchChime(): void {
  cue('match');
  cueMusic('match');
}

/**
 * The end of the pipe that tore off with the fuel pump, sticking up out of the soil and bent over: what shows where the
 * pump lies. Its foot is at the origin, it leans along +x. One mesh, painted by its corners.
 */
export function tornPipe(): THREE.Mesh {
  const SEG = 9, R = 0.075;
  const way = new THREE.CatmullRomCurve3([[0, -0.4, 0], [0.01, 0.15, 0], [0.05, 0.5, 0], [0.2, 0.74, 0.02], [0.46, 0.8, 0.05], [0.68, 0.74, 0.08]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const g = new THREE.TubeGeometry(way, 22, R, SEG, false), at = g.getAttribute('position'), n = g.getAttribute('normal'), tint = new Float32Array(at.count * 3);
  const steel = col('#5f5c58'), orange = col('#c85a12'), soot = col('#2a2623'), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const ring = Math.floor(i / (SEG + 1)), k = ring / 22, a = (i % (SEG + 1)) % SEG;
    // a flange half way, two bands of the ship's orange, and the end torn open into teeth
    const wide = ring === 9 || ring === 10 ? 0.045 : ring >= 21 ? 0.02 * (ring - 20) : 0;
    c.copy(ring === 9 || ring === 10 ? steel : k > 0.42 && k < 0.86 ? orange : k >= 0.95 ? soot : steel);
    at.setXYZ(i, at.getX(i) + n.getX(i) * wide + (ring === 22 ? 0.09 * (((a * 5) % 7) / 6 - 0.4) : 0), at.getY(i) + n.getY(i) * wide, at.getZ(i) + n.getZ(i) * wide);
    tint.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }));
  m.name = 'Torn_Pipe';
  m.scale.setScalar(1.45);
  m.castShadow = m.receiveShadow = true;
  m.visible = false;
  scene.add(m);
  return m;
}

const there = { at: null as GP | null, t: 0 };
/**
 * "There it is": Bolt turns to it, and the view comes round if it would miss it, or have it behind his back. The stick
 * steers by the view, so while he runs it waits until he stands (if that takes too long he has better things to do).
 */
export function lookThere(p: GP | null): void {
  there.at = p;
  there.t = 0;
}
/** Once a frame. */
export function stepLookThere(rdt: number): void {
  const p = there.at;
  if (!p) return;
  if (S.found || (there.t += rdt) > LOOK_THERE.wait) {
    there.at = null;
    return;
  }
  if (B.moveAmt >= 0.1 || steering()) return; // also against a rock: his thumb steers
  there.at = null;
  const dx = p.x - B.pos.x, dz = p.z - B.pos.z, now = performance.now();
  turnBolt(Math.atan2(dx, dz));
  if (cam.fp || IN.looking || now - IN.camManualT < LOOK_THERE.hands) return;
  const want = Math.atan2(-dx, -dz), off = Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw));
  const side = off < 0 ? -1 : 1, past = LOOK_THERE.past + LOOK_THERE.close / Math.max(1.8, Math.hypot(dx, dz));
  const k = Math.min(Math.max(LOOK_THERE.off, past), Math.max(past, Math.abs(off)));
  if (Math.abs(Math.abs(off) - k) > 0.01) tweenCam({ yaw: cam.yaw + off - side * k }, reduced() ? 1 : LOOK_THERE.ms, undefined, true);
}

/** A twinkle on the ground over a buried part. */
export function glint(hex: string, scale: number, x: number, z: number, up: number): THREE.Sprite {
  const s = glowSprite(hex, scale, 0);
  s.position.set(x, heightAt(x, z) + up, z);
  s.visible = false;
  scene.add(s);
  return s;
}
/** How bright it is; dark it is not drawn at all. */
export function lightGlint(s: THREE.Sprite, k: number): void {
  s.material.opacity = Math.max(0, k);
  s.visible = k > 0;
}

/** Each part casts shadows and carries a glow sprite (shown while it floats up and while carried). */
export function partGlow(g: THREE.Group): THREE.Sprite {
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  const gl = halo('#7ef3ff', 2.0, 0);
  g.add(gl);
  return gl;
}

/* the four parts (art/blender/game_parts.py), centred on what Bolt holds */
const partsModel = getModel('parts');
shrinkTextures(partsModel, 512, 256);
partsModel.traverse((o) => {
  const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  if (!m.isMesh) return;
  if (m.material.name.startsWith('LED')) m.material.emissiveIntensity = 3; // above 1: small lights bloom
  else m.receiveShadow = true;
});
litDisplay(getNode(partsModel, 'Core_Screen'));
const part = (name: string): THREE.Group => new THREE.Group().add(getNode(partsModel, name).clone());
export const buildPump = (): THREE.Group => part('Pump');
export const buildAntenna = (): THREE.Group => part('Antenna');
export const buildCore = (): THREE.Group => part('Core');
export const buildIgniter = (): THREE.Group => part('Igniter');

/** Put a part back in the ground, hidden. */
export function homePart(m: THREE.Object3D, x: number, z: number, up: number, rx: number, ry: number, rz: number): void {
  if (m.parent !== scene) scene.add(m);
  m.position.set(x, heightAt(x, z) + up, z);
  m.rotation.set(rx, ry, rz);
  m.scale.setScalar(1);
  m.visible = false;
}

/** She helps a player who is still lost once more: of these lines the one she has said longest ago. */
export function sayAgain(from: readonly string[], speed?: number): void {
  S.hints++;
  void miraLine(longestAgo(from, words()), speed);
}
