// The antenna Bolt puts on the ship in puzzle 2 can turn on its joint: it stays as he mounted it until the movie after that
// puzzle, in which it slowly finds the Earth, and looks at the Earth from then on.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { getNode } from '../core/models';
import { V } from '../core/three-helpers';
import { markShadowsDirty } from '../render/renderer';
import { EARTH_DIR } from './layout';
import { rocket } from './rocket';

const holder = getNode(rocket.inner, 'Repair_2');
/** The joint: an empty of the model whose +Z is the dish's axis, or, when the model has the antenna in one piece, cut out here. */
const dish = holder.getObjectByName('Repair_2_Dish') ?? cutOut();

/** Axis of the dish as built, and its joint on the mast (the ship's frame; art/blender/game_rocket.py, R2). */
function cutOut(): THREE.Object3D {
  const axis = V(0.326, 0.788, 0.522).normalize(), lamp = getNode(holder, 'Repair_2_Lamp'), mast = getNode<THREE.Mesh>(holder, 'Repair_2_Mesh');
  const joint = new THREE.Object3D(), face = joint.position.copy(lamp.position).addScaledVector(axis, -0.332).clone();
  joint.position.addScaledVector(axis, -0.16);
  joint.quaternion.setFromUnitVectors(V(0, 0, 1), axis);
  holder.add(joint);
  mast.updateMatrix();
  const g = mast.geometry, pos = g.getAttribute('position'), index = g.index!, a = V(0, 0, 0), c = V(0, 0, 0), turning: number[] = [], still: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.addScaledVector(a.fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(mast.matrix), 1 / 3);
    const into = c.sub(face).dot(axis) > -0.12 ? turning : still;
    for (let k = 0; k < 3; k++) into.push(index.getX(i + k));
  }
  const part = (list: number[]): THREE.BufferGeometry => {
    const n = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(g.attributes)) n.setAttribute(k, v);
    n.setIndex(list);
    return n;
  };
  // both are small now: they cast and are drawn whole
  mast.onBeforeShadow = mast.onAfterShadow = mast.onBeforeRender = (): void => {};
  mast.geometry = part(still);
  const top = new THREE.Mesh(part(turning), mast.material);
  top.name = 'Repair_2_Dish_Mesh';
  top.castShadow = top.receiveShadow = true;
  holder.updateWorldMatrix(true, true);
  top.applyMatrix4(mast.matrix);
  holder.add(top);
  holder.updateWorldMatrix(true, true);
  joint.attach(top);
  joint.attach(lamp);
  return joint;
}
const rest = dish.quaternion.clone(), aimed = ((): THREE.Quaternion => {
  const built = holder.getObjectByName('Repair_2_Aim');
  if (built) return built.quaternion.clone();
  const parent = dish.parent!, inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  return new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1).applyQuaternion(rest), EARTH_DIR.clone().transformDirection(inv).normalize()).multiply(rest);
})();

/** 0: as Bolt mounted it. 1: at the Earth. */
export function turnDish(k: number): void {
  dish.quaternion.copy(rest).slerp(aimed, smooth(0, 1, k));
  markShadowsDirty();
}
