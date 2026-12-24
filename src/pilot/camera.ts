// Fixed composition with a slow idle drift; dragging looks around a little and eases back on release.
import * as THREE from 'three';
import { VIEW } from './layout';

export interface CameraRig { camera: THREE.PerspectiveCamera; update(t: number, dt: number): boolean; resize(aspect: number): void; reset(): void }

const MAX_YAW = 0.34, UP = 0.16, DOWN = 0.12;

export function buildCamera(canvas: HTMLCanvasElement): CameraRig {
  const camera = new THREE.PerspectiveCamera(VIEW.fov, 1.8, 0.15, 1200);
  let yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, id = -1, x = 0, y = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId; x = e.clientX; y = e.clientY;
    canvas.setPointerCapture(id);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const k = 1.1 / Math.min(innerWidth, 900);
    wantYaw = THREE.MathUtils.clamp(wantYaw - (e.clientX - x) * k, -MAX_YAW, MAX_YAW);
    wantPitch = THREE.MathUtils.clamp(wantPitch + (e.clientY - y) * k, -DOWN, UP);
    x = e.clientX; y = e.clientY;
  });
  const end = (e: PointerEvent): void => { if (e.pointerId === id) { id = -1; wantYaw = wantPitch = 0; } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);

  const arm = new THREE.Vector3(), s = new THREE.Spherical();
  return {
    camera,
    /** Returns true while the view is still easing, so a frozen scene knows it must redraw. */
    update(t, dt) {
      const k = 1 - Math.exp(-dt * (id === -1 ? 2.2 : 9));
      const before = yaw + pitch * 7;
      yaw += (wantYaw - yaw) * k;
      pitch += (wantPitch - pitch) * k;
      const d = still ? 0 : 1;
      arm.subVectors(VIEW.pos, VIEW.target);
      s.setFromVector3(arm);
      s.theta += yaw + d * 0.018 * Math.sin(t * 0.11);
      s.phi -= pitch + d * 0.006 * Math.sin(t * 0.17);
      s.radius *= 1 + d * 0.008 * Math.sin(t * 0.09);
      camera.position.setFromSpherical(s).add(VIEW.target);
      camera.lookAt(VIEW.target);
      camera.updateMatrixWorld();
      return Math.abs(yaw + pitch * 7 - before) > 1e-5;
    },
    resize(aspect) {
      camera.aspect = aspect;
      // Wider than the reference (phones): keep the height. Narrower: open up so the width still fits.
      const ref = 1458 / 805;
      camera.fov = aspect >= ref ? VIEW.fov : (2 * Math.atan(Math.tan((VIEW.fov * Math.PI) / 360) * (ref / aspect)) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    reset() { yaw = pitch = wantYaw = wantPitch = 0; id = -1; },
  };
}
