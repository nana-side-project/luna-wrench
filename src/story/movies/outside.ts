// What the movies share: getting the cabin (or going on without it), and the shots on the Moon that end each of them.
import * as THREE from 'three';
import { PACK } from '../../config/tuning';
import { V } from '../../core/three-helpers';
import { needPack } from '../../core/packs';
import { B, bolt, gaze } from '../../actors/bolt';
import { returnBolt } from '../../actors/bolt-stage';
import { reduced, OP, playNow } from '../../game/state';
import { camera, scene } from '../../render/renderer';
import { stage } from '../../render/stage';
import { cabin, resetCabin } from '../../world/cabin';
import { nameMemoryUnit } from '../../world/memory-unit';
import { rocket } from '../../world/rocket';
import { heightAt } from '../../world/terrain';

const frame = (): Promise<void> => new Promise((r) => setTimeout(r, 30));
/** Behind the dark: the cabin takes the Moon's place. False when it cannot (not in this build, or late): the movie then tells itself in words. */
export async function enterCabin(): Promise<boolean> {
  if (!(await needPack('cabin', PACK.late, frame, playNow))) return false;
  resetCabin();
  nameMemoryUnit('記憶装置');
  goCabin();
  return true;
}
/** Back inside after a shot from outside: the cabin as it is by now. */
export const goCabin = (): void => {
  stage.now = cabin;
};

/** A point given in the ship's own frame (it leans), in the world. */
export const shipPoint = (x: number, y: number, z: number): THREE.Vector3 => {
  rocket.outer.updateMatrixWorld(true);
  return rocket.inner.localToWorld(V(x, y, z));
};
/** Bolt on the ground before the ship: azimuth round it (degrees, from the side of the porthole) and distance. He faces the ship. */
export function boltAt(az: number, r: number): THREE.Vector3 {
  const a = rocket.outer.rotation.y + THREE.MathUtils.degToRad(az);
  B.pos.set(Math.sin(a) * r, 0, Math.cos(a) * r);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  B.face = a + Math.PI;
  return B.pos;
}
export const lookUpAt = (p: THREE.Vector3 | null): void => {
  gaze.at = p;
};

/** The crater's rim, a seventh of a phone's triangles: away while a shot looks down and cannot see it. */
export function showRim(on: boolean): void {
  const rim = scene.getObjectByName('Rim');
  if (rim) rim.visible = on;
}
/** Back on the Moon: a standing shot that drifts from `pos` to `to` over `secs` (it stands still with reduced motion). */
export function moonShot(pos: THREE.Vector3, look: THREE.Vector3, to: THREE.Vector3, secs: number): void {
  stage.now = null;
  returnBolt();
  bolt.group.visible = true;
  camera.position.copy(pos);
  camera.lookAt(look);
  OP.cineCam = { pos: reduced() ? pos : to, look, move: { t0: performance.now(), dur: reduced() ? 0 : secs * 1000, from: pos.clone(), fromLook: look.clone() } };
}
