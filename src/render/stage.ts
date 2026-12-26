// What the frame loop draws: the Moon, or a set of its own (the ship's cabin) in its place. Never both: a set has its own
// scene, lights and camera, and while one is on the plain is not drawn at all.
import type * as THREE from 'three';
import { renderFrame, type Look } from './post';
import { camera, scene } from './renderer';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  look: Look;
  /** it moves as a whole, and its light with it: draw its shadows anew in every frame (an old shadow map would lie beside it) */
  shadows?: boolean;
  /** once a frame, before it is drawn */
  update(rdt: number): void;
}
export const stage = { now: null as Stage | null };

/** Draw this frame. `shadows` as in renderFrame(). */
export function drawNow(shadows?: boolean): void {
  const s = stage.now;
  if (!s) return renderFrame(scene, camera, shadows);
  if (s.camera.aspect !== camera.aspect) {
    s.camera.aspect = camera.aspect;
    s.camera.updateProjectionMatrix();
  }
  renderFrame(s.scene, s.camera, shadows ?? (s.shadows || undefined), s.look);
}
