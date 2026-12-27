// The antenna Bolt puts on the ship in puzzle 2 can turn on its joint (a bone of the ship, ship-parts.ts): it stays as he
// mounted it until the movie after that puzzle, in which it slowly turns towards the Earth, and stays so from then on. The
// Earth itself stands behind the hull from there: `Repair_2_Aim` in the model is as near as the antenna gets to it.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { getModel, getNode } from '../core/models';
import { markShadowsDirty } from '../render/renderer';
import { ship } from './rocket';

const dish = ship.bones.dish, rest = dish.quaternion.clone(), aimed = getNode(getModel('rocket'), 'Repair_2_Aim').quaternion.clone();

/** 0: as Bolt mounted it. 1: towards the Earth. */
export function turnDish(k: number): void {
  dish.quaternion.copy(rest).slerp(aimed, smooth(0, 1, k));
  markShadowsDirty();
}

const looks = new THREE.Vector3(), way = new THREE.Vector3(), q = new THREE.Quaternion();
/** 1: it hangs on its joint and looks along `to` (ship's frame). 0: as Bolt mounts it. Below 0 it goes too far. */
export function hangDish(to: readonly [number, number, number], k: number): void {
  looks.set(0, 0, 1).applyQuaternion(rest); // its axis
  way.set(...to).normalize();
  const angle = looks.angleTo(way);
  dish.quaternion.copy(q.setFromAxisAngle(looks.cross(way).normalize(), angle * k)).multiply(rest);
}
