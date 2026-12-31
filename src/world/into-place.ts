// Into a place of its own (game/place.ts) and out of it again: what comes along with Bolt, what is drawn, and whose rules hold.
// docs/ARCHITECTURE.md, "Places of their own". Only this file writes `place.now`.
import type * as THREE from 'three';
import { boltRoot, casting } from '../actors/bolt';
import { prints } from '../fx/ground-marks';
import { dust, sparks } from '../fx/particles';
import { place, type Place } from '../game/place';
import { flash } from '../render/renderer';
import { stage, type Stage } from '../render/stage';

/** What came along, and where it is at home. */
const guests: [THREE.Object3D, THREE.Object3D | null][] = [];
let inside: Stage | null = null;

export const isIn = (set: Stage | null): boolean => set !== null && stage.now === set;
/** He is there from this frame on. From another place he goes straight over. Where he stands, his view and the time of day are the caller's to set. */
export function goInto(set: Stage, here: Place): void {
  if (inside !== set) {
    comeOut();
    for (const o of [boltRoot, dust.obj, sparks.obj, flash, ...(here.hard ? [] : [prints])]) {
      guests.push([o, o.parent]);
      set.scene.add(o);
    }
    inside = set;
  }
  stage.now = set;
  place.now = here;
  casting.all = !!here.wholeShadow;
}
/** Back on the plain. */
export function comeOut(): void {
  if (!inside) return;
  for (const [o, home] of guests.splice(0)) home?.add(o);
  if (stage.now === inside) stage.now = null;
  inside = place.now = null;
  casting.all = false;
}
