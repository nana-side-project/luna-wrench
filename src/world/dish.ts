// The antenna Bolt puts on the ship in puzzle 2 can turn on its joint (a bone of the ship, ship-parts.ts): it stays as he
// mounted it until the movie after that puzzle, in which it slowly turns towards the Earth, and stays so from then on. The
// Earth itself stands behind the hull from there: `Repair_2_Aim` in the model is as near as the antenna gets to it.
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
