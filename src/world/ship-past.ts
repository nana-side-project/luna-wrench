// The ship as she was before the fall, for the space set of the movies (world/space.ts). Out of the same parts as the wreck
// on the Moon (ship-parts.ts), with an index, bones and materials of her own, so nothing that happens to one shows on the other.
import * as THREE from 'three';
import { buildRig, type Rig } from './ship-parts';

export interface PastShip {
  /** In her own frame: upright, y along her axis, the porthole towards +z, feet near y = 0. Lights, windows and lean are the set's. */
  root: THREE.Group;
  rig: Rig;
}
let past: PastShip | null = null;
/**
 * Made at the first call, then always the same one. FIRST VERSION: everything is on her and nothing is torn, but the hole in
 * her tail is still open and Bolt's later cover over the wires is on it; the ship's builder adds the skin panel and splits Repair_4.
 */
export function pastShip(): PastShip {
  if (past) return past;
  const root = new THREE.Group(), rig = buildRig('past');
  root.name = 'PastShip';
  root.add(rig.bones.body, rig.near);
  rig.show({ torn: false });
  return (past = { root, rig });
}
