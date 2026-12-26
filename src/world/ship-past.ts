// The ship as she was before the fall, for the space set of the movies (world/space.ts). Out of the same parts as the wreck
// on the Moon (ship-parts.ts), with an index, bones and materials of her own, so nothing that happens to one shows on the other.
import * as THREE from 'three';
import { buildRig, copyPart, type Rig } from './ship-parts';
import { hullR } from './ship-stance';

export interface PastShip {
  /** In her own frame: upright, y along her axis, the porthole towards +z, feet near y = 0. Lights, windows and lean are the set's. */
  root: THREE.Group;
  rig: Rig;
  /** The stone has torn the plate off her tail: the hole and the torn wires are seen. false: whole again. */
  struck(on: boolean): void;
  /** That plate, at home on her tail (azimuth 180, height 1.45); whoever lets it drift away may move it or copy it. */
  plate: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
}
/** Her own plate of that size, from which the lost one is copied: its azimuth and height; and where the copy belongs. */
const LIKE = { az: -171.3, y: 5.58 }, TAIL = { az: 180, y: 1.445 };
let past: PastShip | null = null;
/** Made at the first call, then always the same one. All of her: every plate and wing, the igniter in, nothing of Bolt's on her and no dust. */
export function pastShip(): PastShip {
  if (past) return past;
  const root = new THREE.Group(), rig = buildRig('past');
  root.name = 'PastShip';
  const g = copyPart('hull', (p) => Math.abs(p.az - LIKE.az) < 2 && Math.abs((p.y0 + p.y1) / 2 - LIKE.y) < 0.05 && p.y1 - p.y0 > 0.9), k = (hullR(TAIL.y) + 0.02) / hullR(LIKE.y);
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(TAIL.az - LIKE.az)).scale(new THREE.Vector3(k, 1, k)).setPosition(0, TAIL.y - LIKE.y, 0));
  const material = rig.meshes.hull.material.clone();
  delete material.defines?.RIGID; // it is no skinned mesh
  const plate = new THREE.Mesh(g, material);
  plate.name = 'Past_Plate';
  plate.castShadow = plate.receiveShadow = true;
  root.add(rig.bones.body, rig.near, plate);
  const struck = (on: boolean): void => {
    plate.visible = !on;
    rig.show({ torn: on, cover: false, holed: on });
  };
  struck(false);
  return (past = { root, rig, struck, plate });
}
