// Bolt's welding pose: small damped least-squares solvers keep the torch tip on a moving target and his left hand under the torch.
import * as THREE from 'three';
import { BOLT } from './layout';
import { need, smooth } from './util';

type Axis = 'x' | 'y' | 'z';
/** `rest` is the angle the joint eases back to: a raised arm with a nearly straight elbow. */
interface Joint { bone: string; axis: Axis; stiffness: number; rest: number }

const RIGHT: Joint[] = [
  { bone: 'Bolt_ArmR', axis: 'x', stiffness: 1, rest: -1.2 },
  { bone: 'Bolt_ArmR', axis: 'y', stiffness: 1, rest: 0 },
  { bone: 'Bolt_ArmR', axis: 'z', stiffness: 0.7, rest: 0.30 },
  { bone: 'Bolt_ForearmR', axis: 'x', stiffness: 0.35, rest: -0.28 },
  { bone: 'Bolt_ForearmR', axis: 'z', stiffness: 0.3, rest: 0.05 },
  { bone: 'Bolt_Torch', axis: 'x', stiffness: 0.5, rest: 0.45 },
];
const LEFT: Joint[] = [
  { bone: 'Bolt_ArmL', axis: 'x', stiffness: 1, rest: -1.1 },
  { bone: 'Bolt_ArmL', axis: 'y', stiffness: 1, rest: 0 },
  { bone: 'Bolt_ArmL', axis: 'z', stiffness: 1, rest: -0.3 },
  { bone: 'Bolt_ForearmL', axis: 'x', stiffness: 0.7, rest: -0.5 },
  { bone: 'Bolt_ForearmL', axis: 'z', stiffness: 0.7, rest: -0.6 },
];
/** Where the left hand is in its forearm, and the point of the torch it holds (both in bone space). */
const HAND_L = new THREE.Vector3(0, -0.33, 0), GRIP = new THREE.Vector3(0.09, -0.10, 0.05);

export interface BoltRig {
  /** target: world point for the torch tip; ease: 0 welding .. 1 looking over the work. */
  update(t: number, target: THREE.Vector3, ease: number, iterations: number): void;
  tip: THREE.Object3D;
}

/** Moves `point` (in the space of `end`) of an arm to a world target. Allocates nothing per call. */
function solver(bolt: THREE.Object3D, joints: Joint[], end: THREE.Object3D, point: THREE.Vector3): (target: THREE.Vector3, iterations: number) => void {
  const root = need(bolt, joints[0]!.bone), n = joints.length;
  const rot = joints.map((j) => need(bolt, j.bone).rotation);
  joints.forEach((j, i) => { rot[i]![j.axis] = j.rest; });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), e = new THREE.Vector3(), J = joints.map(() => new THREE.Vector3());
  const A = new THREE.Matrix3(), m = A.elements;
  const fk = (out: THREE.Vector3): THREE.Vector3 => { root.updateMatrixWorld(true); return out.copy(point).applyMatrix4(end.matrixWorld); };
  return (target, iterations) => {
    for (let k = 0; k < iterations; k++) {
      for (let i = 0; i < n; i++) { const j = joints[i]!; rot[i]![j.axis] += (j.rest - rot[i]![j.axis]) * 0.012; }
      fk(p);
      e.subVectors(target, p).clampLength(0, 0.25);
      const h = 1e-3;
      for (let i = 0; i < 9; i++) m[i] = 0;
      m[0] = m[4] = m[8] = 0.004;
      for (let i = 0; i < n; i++) {
        const { axis, stiffness } = joints[i]!, j = J[i]!;
        rot[i]![axis] += h;
        j.subVectors(fk(q), p).multiplyScalar(stiffness / h);
        rot[i]![axis] -= h;
        m[0] += j.x * j.x; m[4] += j.y * j.y; m[8] += j.z * j.z; // J * Jt, symmetric
        m[1] += j.x * j.y; m[2] += j.x * j.z; m[5] += j.y * j.z;
      }
      m[3] = m[1]!; m[6] = m[2]!; m[7] = m[5]!;
      e.applyMatrix3(A.invert());
      for (let i = 0; i < n; i++) { const { axis, stiffness } = joints[i]!; rot[i]![axis] += THREE.MathUtils.clamp(J[i]!.dot(e) * stiffness, -0.3, 0.3); }
    }
    root.updateMatrixWorld(true);
  };
}

export function rigBolt(bolt: THREE.Object3D): BoltRig {
  const pose = bolt.userData.weldPose as Record<string, [number, number, number]>;
  for (const [k, r] of Object.entries(pose)) need(bolt, k).rotation.set(...r);
  const tip = need(bolt, 'Torch_Tip'), torch = need(bolt, 'Bolt_Torch');
  const head = need(bolt, 'Bolt_Head'), body = need(bolt, 'Bolt_Body'), eye = need(bolt, 'Bolt_Eyes');
  const right = solver(bolt, RIGHT, tip, new THREE.Vector3()), left = solver(bolt, LEFT, need(bolt, 'Bolt_ForearmL'), HAND_L);
  const grip = new THREE.Vector3(), eyeScale = eye.scale.y;

  return {
    tip,
    update(t, target, ease, iterations) {
      body.rotation.set(pose.Bolt_Body![0] + 0.012 * Math.sin(t * 1.3), 0.02 * Math.sin(t * 0.7), 0.01 * Math.sin(t * 0.9));
      head.rotation.set(BOLT.headPitch + 0.02 * Math.sin(t * 1.1) + ease * 0.1, BOLT.headTurn - ease * 0.2 * Math.sin(t * 1.7), 0.03 + 0.05 * ease * Math.sin(t * 0.9));
      eye.scale.y = eyeScale * (1 - 0.9 * smooth(0.06, 0, Math.abs((t % 4.7) - 4.1))); // blink
      body.updateWorldMatrix(true, false);
      body.updateMatrixWorld(true);
      right(target, iterations);
      left(grip.copy(GRIP).applyMatrix4(torch.matrixWorld), iterations);
    },
  };
}
