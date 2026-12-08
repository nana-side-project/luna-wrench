// Mira's memory photos: a fixed 4:3 frame rendered through its own camera, and the amber "memory" look.
import * as THREE from 'three';
import { RENDER } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { getRenderer, scene } from './renderer';

/** The camera memories are taken with. */
export const photoCam = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);

/**
 * Render a 4:3 frame through `cam` into a corner of the canvas and copy it out,
 * so a memory frames the same on any screen. Returns a canvas at most 960 px wide.
 */
export function grab43(cam: THREE.PerspectiveCamera): HTMLCanvasElement {
  const renderer = getRenderer();
  const pr = renderer.getPixelRatio(), cw = renderer.domElement.width, ch = renderer.domElement.height;
  const vw = Math.floor(Math.min(cw, (ch * 4) / 3) / pr), vh = Math.floor((vw * 3) / 4), bw = Math.round(vw * pr), bh = Math.round(vh * pr);
  cam.aspect = 4 / 3;
  cam.updateProjectionMatrix();
  renderer.setViewport(0, 0, vw, vh);
  renderer.setScissor(0, 0, vw, vh);
  renderer.setScissorTest(true);
  renderer.render(scene, cam);
  const pw = Math.min(960, bw), ph = Math.round((pw * 3) / 4), c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  c.getContext('2d')!.drawImage(renderer.domElement, 0, ch - bh, bw, bh, 0, 0, pw, ph);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, cw / pr, ch / pr);
  return c;
}

/** Mira's memories: amber, scan lines, a few torn rows. */
export function amberize(color: HTMLCanvasElement, seed: number): HTMLCanvasElement {
  const pw = color.width, ph = color.height;
  const amber = document.createElement('canvas');
  amber.width = pw;
  amber.height = ph;
  const ag = amber.getContext('2d')!;
  ag.drawImage(color, 0, 0);
  const im = ag.getImageData(0, 0, pw, ph), d = im.data;
  for (let yy = 0; yy < ph; yy++) {
    const scan = yy % 3 === 0 ? 0.7 : 1;
    for (let xx = 0; xx < pw; xx++) {
      const i = (yy * pw + xx) * 4, L = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, vx = xx / pw - 0.5, vy = yy / ph - 0.5;
      const k = scan * (1 - Math.min(1, (vx * vx + vy * vy) * 1.5));
      d[i] = (Math.min(255, L * 1.35 + 16) * 0.8 + d[i] * 0.2) * k;
      d[i + 1] = ((L * 0.9 + 5) * 0.8 + d[i + 1] * 0.2) * k;
      d[i + 2] = (L * 0.5 * 0.8 + d[i + 2] * 0.2) * k;
    }
  }
  ag.putImageData(im, 0, 0);
  const r = mulberry32(seed);
  for (let n = 0; n < 7; n++) {
    const yy = Math.floor(r() * ph), hh = 2 + Math.floor(r() * 8), off = (r() - 0.5) * 60;
    ag.drawImage(amber, 0, yy, pw, hh, off, yy, pw, hh);
  }
  return amber;
}

/** Point a camera from `pos` in a direction and refresh its matrices (memory cameras are not in the scene). */
export function placePhotoCam(pos: THREE.Vector3, look: THREE.Vector3, fov = RENDER.fov): void {
  photoCam.fov = fov;
  photoCam.position.copy(pos);
  photoCam.lookAt(look);
  photoCam.updateMatrixWorld();
  photoCam.matrixWorldInverse.copy(photoCam.matrixWorld).invert();
}
