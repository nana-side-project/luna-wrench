// The workbench by the ship: first a heap of her wreck, then the bench he puts together from it. [frame of step 3: only
// placeholder boxes; the owner of the bench replaces everything behind showBench()]
import * as THREE from 'three';
import { BENCH } from '../config/tools';
import { scene } from '../render/renderer';
import { COLLIDERS } from './props';
import { heightAt } from './terrain';
import { sinceLanding } from './terrain/iron-map';

const [x, z] = BENCH.at;
/** Its middle, a little over the ground: for his eyes and the camera. */
export const benchAt = new THREE.Vector3(x, heightAt(x, z) + 0.9, z);
const group = new THREE.Group(), body = { x, z, r: BENCH.r, h: 1 };
group.name = 'Bench';
group.visible = false;
group.position.set(x, heightAt(x, z), z);
group.rotation.y = Math.atan2(x, z); // its back to the ship
const steel = new THREE.MeshStandardMaterial({ color: '#b9ae9c', roughness: 0.7, metalness: 0.3 });
const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.9), steel), foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.12), steel);
top.receiveShadow = foot.receiveShadow = top.castShadow = foot.castShadow = true;
group.add(top, foot);
scene.add(group);
sinceLanding.push(group); // not in her memories

/** The bench as it is now. built: he has just put it together (else it simply is so: a save, a new game). */
export function showBench(stage: 'none' | 'wreck' | 'ready' | 'up', built: boolean): void {
  void built;
  group.visible = stage !== 'none';
  const i = COLLIDERS.indexOf(body);
  if (group.visible && i < 0) COLLIDERS.push(body);
  if (!group.visible && i >= 0) COLLIDERS.splice(i, 1);
  const up = stage === 'up';
  top.position.set(0, up ? 0.95 : 0.25, 0);
  top.rotation.set(up ? 0 : 0.35, 0, up ? 0 : 0.2);
  foot.position.set(0, up ? 0.46 : 0.12, 0);
  foot.rotation.x = up ? 0 : 1.4;
}
