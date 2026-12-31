// The far mirror as he found it, and on its way up. Pure sums: what draws it (set.ts) and what raises it (chapters/ch2/dark/raise-score.ts) agree by it.
import * as THREE from 'three';

/** How the far mirror lay when he found it: its head to the north, on its face (rad). */
export const LAID = { yaw: 2.4 / 2 + Math.PI / 2, tip: 1.36, roll: 0.1 } as const;
const laid = new THREE.Euler();
/** Its post, `up` 0 .. 1 raised, turned about its foot. */
export const farPose = (up: number, m: THREE.Matrix4): THREE.Matrix4 => m.makeRotationFromEuler(laid.set(LAID.tip * (1 - up), LAID.yaw, LAID.roll * Math.min(1, 1 - up), 'YXZ'));
