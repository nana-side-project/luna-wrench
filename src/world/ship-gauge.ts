// The fuel gauge on her hull: eight windows, a small flame and a big one, a number (docs/design/ch2-run.md). STUB (package ship).
import * as THREE from 'three';

export interface Gauge {
  /** 0..100 */
  percent: number;
  /** the small flame's mark is lit, the big one's */
  small: boolean;
  big: boolean;
}
export const gauge: Gauge = { percent: 3, small: false, big: false };
export function setGauge(g: Partial<Gauge>): void {
  Object.assign(gauge, g);
}
/** Its middle and its axes in the world, for a camera. */
export const gaugeFrame = (): { mid: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; out: THREE.Vector3 } => ({
  mid: new THREE.Vector3(0, 4.15, 2), right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), out: new THREE.Vector3(0, 0, 1),
});
