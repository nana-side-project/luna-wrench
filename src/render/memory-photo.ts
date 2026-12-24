// Mira's memory photos: a fixed 4:3 frame rendered through its own camera, and the amber "memory" look.
import * as THREE from 'three';
import { RENDER } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { hasChain, renderFrame, renderPhoto } from './post';
import { tier } from './quality';
import { getRenderer, markShadowsDirty, scene } from './renderer';

/** The camera memories are taken with. */
export const photoCam = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);

const PHOTO_W = tier.test ? 480 : 960;

/**
 * Take a 4:3 picture through `cam`, with the same light, bloom and grading as the live view, so that a memory frames
 * and looks the same on any screen. Returns a canvas (960 x 720).
 */
export function grab43(cam: THREE.PerspectiveCamera): HTMLCanvasElement {
  cam.aspect = 4 / 3;
  cam.updateProjectionMatrix();
  return hasChain() ? renderPhoto(scene, cam, PHOTO_W, (PHOTO_W * 3) / 4) : grabFromCanvas(cam);
}

/** Without float buffers: draw into a corner of the canvas and copy it out. */
function grabFromCanvas(cam: THREE.PerspectiveCamera): HTMLCanvasElement {
  const renderer = getRenderer();
  const pr = renderer.getPixelRatio(), cw = renderer.domElement.width, ch = renderer.domElement.height;
  const vw = Math.floor(Math.min(cw, (ch * 4) / 3) / pr), vh = Math.floor((vw * 3) / 4), bw = Math.round(vw * pr), bh = Math.round(vh * pr);
  renderer.setViewport(0, 0, vw, vh);
  renderer.setScissor(0, 0, vw, vh);
  renderer.setScissorTest(true);
  renderFrame(scene, cam, true);
  const pw = Math.min(PHOTO_W, bw), ph = Math.round((pw * 3) / 4), c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const g = c.getContext('2d')!;
  g.fillRect(0, 0, pw, ph); // the sky is transparent (post.ts)
  g.drawImage(renderer.domElement, 0, ch - bh, bw, bh, 0, 0, pw, ph);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, cw / pr, ch / pr);
  markShadowsDirty();
  return c;
}

/** Mira's memories: amber, scan lines, a few torn rows. `contrast` above 1 darkens shadows and lifts lit ground, for a clue that must show through the noise. */
export function amberize(color: HTMLCanvasElement, seed: number, contrast = 1): HTMLCanvasElement {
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
      const i = (yy * pw + xx) * 4, L = Math.max(0, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 - 70) * contrast + 70), vx = xx / pw - 0.5, vy = yy / ph - 0.5;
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
