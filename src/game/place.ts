// Where he is, when that is not the plain: a place of its own can hold him inside its walls, bring its own rocks and mirrors, and let the
// camera stand differently (world/dark/set.ts). `now` is null on the plain, and everything is as it always was.
import type * as THREE from 'three';
import type { Collider } from '../world/props';

export interface Place {
  colliders: readonly Collider[];
  /** the nearest place where he may stand */
  keep(x: number, z: number): { x: number; z: number };
  /** the height the camera returns to as he walks (rad), and how far over his chest it looks (m) */
  pitch: number;
  lookAbove: number;
  /** last word on where the camera wants to stand; at: his chest */
  view(want: THREE.Vector3, at: THREE.Vector3): void;
  /** ... and on where it looks */
  gaze(at: THREE.Vector3): void;
  /** what is under his boots there (null: the usual dust), and what the piano plays here */
  step(x: number, z: number): 'stepFrost' | null;
  music(): 'well' | 'lit';
  /** °C where he stands */
  cold(x: number, z: number): number;
  /** the colour of the dust he throws up */
  dust: readonly [number, number, number];
}
export const place: { now: Place | null } = { now: null };
