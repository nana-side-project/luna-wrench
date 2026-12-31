// Where he is, when that is not the plain: a place of its own can hold him inside its walls, bring its own rocks and mirrors, and let the
// camera stand differently (world/dark/set.ts, world/round/set.ts). `now` is null on the plain, and everything is as it always was; only
// world/into-place.ts writes it. One without `ground` is only rules: it holds on the drawn plain (setRules).
import type * as THREE from 'three';
import type { Place as Tune } from '../audio/music/phrases';
import type { Collider } from '../world/props';

export interface Place {
  /** its own ground, instead of the plain's (world/terrain.ts: heightAt) */
  ground?(x: number, z: number): number;
  colliders: readonly Collider[];
  /** the nearest place where he may stand */
  keep(x: number, z: number): { x: number; z: number };
  /**
   * where the ground is too steep to run it takes him down, on both feet: how fast and which way (m/s), or null;
   * (mx, mz) is where he would like to go. While he only flies over it, it holds how fast he flies. Asked in every step, with whether he stands.
   */
  carry?(x: number, z: number, ground: boolean, mx: number, mz: number): { vx: number; vz: number } | null;
  /** he has his hand on something here: the place itself moves him in this step (B.pos, B.vel, B.face), and nothing else does. True if it did. */
  hand?(dt: number): boolean;
  /** 0..1: how fast he can go with what he has on his back */
  load?(): number;
  /** the height the camera returns to as he walks (rad), and how far over his chest it looks (m) */
  pitch: number;
  lookAbove: number;
  /**
   * the stick here: how fast he goes now and which way (m/s, eased by the place itself), and which way he turns (null: as he is). It
   * takes the place of the stick relative to the picture; null: as always.
   */
  steer?(ix: number, iy: number, dt: number): { vx: number; vz: number; face: number | null } | null;
  /** the place moves the third-person view itself, in every frame */
  eye?(camera: THREE.PerspectiveCamera, dt: number): void;
  /** last word on where the camera wants to stand; at: his chest */
  view(want: THREE.Vector3, at: THREE.Vector3): void;
  /** ... and on where it looks */
  gaze(at: THREE.Vector3): void;
  /** what is under his boots there (null: the usual dust), and what the piano plays here */
  step(x: number, z: number): 'stepFrost' | 'stepStone' | null;
  /** the ground is too hard for his boots to leave prints */
  hard?: boolean;
  /** it lives by his shadow: every part of him casts it, also while he himself is not drawn (first person) */
  wholeShadow?: boolean;
  /** null: nothing by itself, only what a scene asks for */
  music(): Tune | null;
  /** °C where he stands (left out: as on the plain) */
  cold?(x: number, z: number): number;
  /** the colour of the dust he throws up (left out: as on the plain) */
  dust?: readonly [number, number, number];
}
export const place: { now: Place | null } = { now: null };
