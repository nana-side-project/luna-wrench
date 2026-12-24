// The work lamp beside the rocket. Mira swings it round to point at a puzzle's answer as a late hint.
import * as THREE from 'three';
import { LIGHTS } from '../config/tuning';
import { RM } from '../core/env';
import { getModel, getNode } from '../core/models';
import { V, col, legacyLightFactor } from '../core/three-helpers';
import { noiseBurst } from '../audio/sfx';
import { scene } from '../render/renderer';
import { limitCasters } from './casters';
import { halo } from './halo';
import { RABBIT, W, type GP } from './layout';
import { COLLIDERS } from './props';
import { heightAt } from './terrain';

export interface Lamp {
  head: THREE.Group;
  tgt: THREE.Vector3; // resting target on the rocket's side
  spot: THREE.SpotLight;
  lens: THREE.MeshBasicMaterial;
  glow: THREE.Sprite;
  /** r187 intensity matching the r128 lamp on the rocket's hull */
  restIntensity: number;
}

export const LAMP: Lamp = (() => {
  const p = W(-4.5, 3.5), base = V(p.x, heightAt(p.x, p.z), p.z), head = base.clone().add(V(0, 2.5, 0)), tgt = V(0.3, 1.6, 0.6);
  const src = getModel('parts');
  const hg = new THREE.Group();
  hg.position.copy(head);
  scene.add(hg);
  hg.lookAt(tgt);
  const stand = getNode(src, 'Lamp_Stand').clone();
  stand.position.copy(base);
  scene.add(stand);
  hg.add(getNode(src, 'Lamp_Head').clone());
  for (const g of [hg, stand]) g.traverse((o) => (o.castShadow = o.receiveShadow = true));
  for (const g of [hg, stand]) limitCasters(g, { Lamp_Head: 500, Lamp_Stand: 700 });
  const lensGeo = new THREE.PlaneGeometry(0.38, 0.26);
  lensGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(4), 3)); // above 1: it blooms while it is on
  const lensMat = new THREE.MeshBasicMaterial({ color: col('#fff2d8'), vertexColors: true });
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.z = 0.155;
  hg.add(lens);
  const gl = halo('#ffb066', 2.2, 0.85);
  gl.position.z = 0.3;
  hg.add(gl);
  const L = LIGHTS.lamp, restIntensity = L.r128 * legacyLightFactor(L.range, L.decay, L.matchAt, L.newDecay);
  const spot = new THREE.SpotLight(col('#ffd2a8'), restIntensity, L.range, L.angle, L.penumbra, L.newDecay);
  spot.position.copy(head);
  spot.target.position.copy(tgt);
  scene.add(spot, spot.target);
  COLLIDERS.push({ x: base.x, z: base.z, r: 0.7 });
  return { head: hg, tgt: tgt.clone(), spot, lens: lensMat, glow: gl, restIntensity };
})();

/** Swing the lamp to light a place (the rabbit rock is lit 6 m up), or back to rest with null. */
export function aimLamp(on: GP | null): void {
  const to = on ? V(on.x, heightAt(on.x, on.z) + (on === RABBIT ? 6 : 0.5), on.z) : LAMP.tgt.clone();
  const from = LAMP.spot.target.position.clone(), t0 = performance.now();
  const A = LIGHTS.lampAimed, R = LIGHTS.lamp;
  LAMP.spot.distance = on ? A.range : R.range;
  LAMP.spot.angle = on ? A.angle : R.angle;
  LAMP.spot.intensity = on ? A.r128 * legacyLightFactor(A.range, R.decay, LAMP.spot.position.distanceTo(to), R.newDecay) : LAMP.restIntensity;
  const stepA = (): void => {
    const k = Math.min(1, (performance.now() - t0) / (on && !RM ? A.turnMs : 1)), e = k * k * (3 - 2 * k), p = from.clone().lerp(to, e);
    LAMP.head.lookAt(p);
    LAMP.spot.target.position.copy(p);
    LAMP.spot.target.updateMatrixWorld();
    if (k < 1) requestAnimationFrame(stepA);
  };
  stepA();
  if (on) noiseBurst(300, 0.08, 0.3);
}
