// The iron of an old mirror as bare geometry: a post on three feet, a bent neck that turns on it and
// carries the frame from behind (so that nothing stands before the glass, whichever way it looks), and the frame. The crater dresses it in its own dark
// light (things.ts), the plain in the evening sun (rim-mirror.ts): the same thing from both sides of the rim.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Half the height of the glass on the rim (m). */
export const HALF_A = 0.7;

/** S: half the height of its glass; post: m from its foot to the middle of the glass. foot and neck stand at the origin; frame is about the middle of the glass, which faces +z. */
export function mirrorShape(post: number, S: number): { foot: THREE.BufferGeometry; neck: THREE.BufferGeometry; frame: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0): void => void parts.push(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z)));
  const top = post - S - 0.16, back = 0.12 + 0.36 * S;
  add(new THREE.CylinderGeometry(0.05, 0.07, top, 10), 0, top / 2, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.5;
    add(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 7), Math.sin(a) * 0.3, 0.16, Math.cos(a) * 0.3, Math.cos(a) * 1.15, -Math.sin(a) * 1.15);
  }
  // the neck: a cap on the post, an arm back from it, and up to the middle of the frame
  const rise = post - top - 0.03, run = back - 0.13, long = Math.hypot(rise, run), neck = mergeGeometries([
    new THREE.CylinderGeometry(0.065, 0.065, 0.09, 10).translate(0, top, 0),
    new THREE.CylinderGeometry(0.034, 0.034, back, 8).rotateX(Math.PI / 2).translate(0, top + 0.01, -back / 2),
    new THREE.SphereGeometry(0.036, 8, 6).translate(0, top + 0.01, -back),
    new THREE.CylinderGeometry(0.03, 0.034, long, 8).rotateX(Math.atan2(run, rise)).translate(0, top + 0.01 + rise / 2, -back + run / 2),
  ]);
  const frame: THREE.BufferGeometry[] = [], bar = (w: number, h: number, x: number, y: number): void => void frame.push(new THREE.BoxGeometry(w, h, 0.09).translate(x, y, -0.01));
  bar(2 * S + 0.12, 0.07, 0, S + 0.02);
  bar(2 * S + 0.12, 0.07, 0, -S - 0.02);
  bar(0.07, 2 * S, S + 0.02, 0);
  bar(0.07, 2 * S, -S - 0.02, 0);
  frame.push(new THREE.BoxGeometry(2 * S, 2 * S, 0.02).translate(0, 0, -0.045), new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12).rotateX(Math.PI / 2).translate(0, 0, -0.09));
  return { foot: mergeGeometries(parts), neck, frame: mergeGeometries(frame) };
}
