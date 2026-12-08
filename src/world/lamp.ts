// The work lamp beside the rocket. Mira swings it round to point at a puzzle's answer as a late hint.
import * as THREE from 'three';
import { LIGHTS } from '../config/tuning';
import { RM } from '../core/env';
import { V, col, cyl, glowSprite, legacyLightFactor, outline, toon } from '../core/three-helpers';
import { noiseBurst } from '../audio/sfx';
import { scene } from '../render/renderer';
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
  const lm = toon('#2a2e39');
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4, f = V(base.x + Math.cos(a) * 0.6, 0, base.z + Math.sin(a) * 0.6);
    f.y = heightAt(f.x, f.z);
    scene.add(cyl(head.clone().add(V(0, -0.25, 0)), f, 0.03, lm));
  }
  const hg = new THREE.Group();
  hg.position.copy(head);
  scene.add(hg);
  hg.lookAt(tgt);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.3), toon('#ff7a2e'));
  box.castShadow = true;
  outline(box, 1.06);
  hg.add(box);
  const lensMat = new THREE.MeshBasicMaterial({ color: col('#fff2d8') });
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.26), lensMat);
  lens.position.z = 0.155;
  hg.add(lens);
  const gl = glowSprite('#ffb066', 2.2, 0.85);
  gl.position.z = 0.3;
  hg.add(gl);
  const L = LIGHTS.lamp, restIntensity = L.r128 * legacyLightFactor(L.range, L.decay, L.matchAt, L.newDecay);
  const spot = new THREE.SpotLight(col('#ffab66'), restIntensity, L.range, L.angle, L.penumbra, L.newDecay);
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
