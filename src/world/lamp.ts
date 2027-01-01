// The work lamp beside the rocket. Mira swings it round to point at a puzzle's answer as a late hint.
import * as THREE from 'three';
import { LIGHTS } from '../config/tuning';
import { getModel, getNode } from '../core/models';
import { V, col, legacyLightFactor } from '../core/three-helpers';
import { cue } from '../audio/sfx';
import { scene } from '../render/renderer';
import { emptyUnseen, limitCasters } from './casters';
import { halo } from './halo';
import { reduced } from '../game/state';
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
  for (const g of [hg, stand]) (limitCasters(g, { Lamp_Head_Mesh: 500, Lamp_Stand_Mesh: 700 }), emptyUnseen(g));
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

const turn = { n: 0 };
/**
 * Turn the lamp's head to a place (to the rabbit rock's ears, 6 m up), or back to rest with null. Only the head tells the
 * way: the light it throws on the ship's side goes out meanwhile, and no pool of light lies on the ground out there.
 * quiet: at once and without a sound (a continued or a new game).
 */
export function aimLamp(on: GP | null, quiet = false): void {
  const to = on ? V(on.x, heightAt(on.x, on.z) + (on === RABBIT ? 6 : 0.5), on.z) : LAMP.tgt.clone();
  const from = LAMP.spot.target.position.clone(), t0 = performance.now(), n = ++turn.n;
  const lit = LAMP.spot.intensity, rest = on ? 0 : LAMP.restIntensity;
  const stepA = (): void => {
    if (n !== turn.n) return; // it has been turned elsewhere meanwhile
    const k = Math.min(1, (performance.now() - t0) / (!quiet && !reduced() ? LIGHTS.lampAimed.turnMs : 1)), e = k * k * (3 - 2 * k), p = from.clone().lerp(to, e);
    LAMP.head.lookAt(p);
    LAMP.spot.intensity = lit + (rest - lit) * Math.min(1, e * 2);
    LAMP.spot.target.position.copy(p);
    LAMP.spot.target.updateMatrixWorld();
    if (k < 1) requestAnimationFrame(stepA);
  };
  stepA();
  if (on && !quiet) cue('lamp');
}
