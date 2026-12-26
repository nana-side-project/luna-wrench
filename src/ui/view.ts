// Where things of the world stand on the screen this frame, in CSS pixels of the stage: any point, and Bolt with what he
// carries. Shared by the words above his head and by his sight.
import type * as THREE from 'three';
import { V } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { OP, S } from '../game/state';
import { camera } from '../render/renderer';
import { D } from './dom';
import type { Box } from './sight-rules';

/** w, h: the stage; pxm: px of one metre seen from one metre away. */
export const view = { w: 1, h: 1, pxm: 1 };
/** Bolt on the screen, and whether he is on it at all (not through his own eyes). */
export const boltBox: Box & { there: boolean } = { x0: 0, y0: 0, x1: 0, y1: 0, there: false };
/** The thin antenna over his head. */
export const tipBox: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
/** What nothing may lie on. */
export const boltBoxes: readonly Box[] = [boltBox, tipBox];

const v = V(0, 0, 0), p = V(0, 0, 0);
export interface Seen {
  x: number;
  y: number;
  /** m before the camera (<= 0: behind it) */
  z: number;
}
export function project(at: THREE.Vector3): Seen {
  v.copy(at).applyMatrix4(camera.matrixWorldInverse);
  const z = -v.z, k = view.pxm / Math.max(0.05, z);
  return { x: view.w / 2 + v.x * k, y: view.h / 2 - v.y * k, z };
}

/** m, on his own axes (z: ahead of him): his body (with the wrench on his back), what he carries over it, and his antenna,
 * which stands beside the middle of his head; tests/e2e/words-sight.mjs measures them on the model. */
const CORNERS = [[-0.62, -0.72], [0.62, -0.72], [-0.62, 0.42], [0.62, 0.42]] as const;
/** The same with the basket he wears (B.pack 0..1), which stands out behind him. */
const withBasket = (): readonly (readonly [number, number])[] => (B.pack ? CORNERS.map(([x, z]) => [x, z < 0 ? -0.92 - 0.2 * B.pack : z] as const) : CORNERS);
const TIP = [[0.13, -0.17], [0.37, -0.17], [0.13, 0.07], [0.37, 0.07]] as const;
const TALL = { body: 2, tip: 2.3, carrying: 2.7 } as const;
function boxOf(b: Box, corners: readonly (readonly [number, number])[], lo: number, hi: number): void {
  const s = Math.sin(B.face), c = Math.cos(B.face);
  b.x0 = b.y0 = 1e9;
  b.x1 = b.y1 = -1e9;
  if (cam.fp && !OP.cineCam) return;
  for (const [x, z] of corners)
    for (const y of [lo, hi]) {
      const q = project(p.set(B.pos.x + x * c + z * s, B.pos.y + y, B.pos.z - x * s + z * c));
      if (q.z < 0.3) continue;
      b.x0 = Math.min(b.x0, q.x);
      b.x1 = Math.max(b.x1, q.x);
      b.y0 = Math.min(b.y0, q.y);
      b.y1 = Math.max(b.y1, q.y);
    }
}
/** Per frame, after the camera has moved. */
export function updateView(): void {
  view.w = D.stage.clientWidth || 1;
  view.h = D.stage.clientHeight || 1;
  view.pxm = view.h / 2 / Math.tan((camera.fov * Math.PI) / 360);
  camera.updateMatrixWorld();
  const b = boltBox, tall = S.carry || B.carryMesh ? TALL.carrying : TALL.body;
  boxOf(b, withBasket(), 0, tall);
  boxOf(tipBox, TIP, TALL.body, Math.max(tall, TALL.tip));
  b.there = b.x1 > 0 && b.x0 < view.w && b.y1 > 0 && b.y0 < view.h;
}
