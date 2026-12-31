// Yui in her workshop (world/workshop.ts): her hand and sleeve near his eyes, and her whole figure from behind. Never her face.
// Nothing is baked: a hand is a pose (where the wrist is, where the fingers point, how each is bent), and a gesture is a way from pose to
// pose. Both are worked out from the second of the shot alone, so that any moment can be drawn by itself and a pause holds her where she is.
import * as THREE from 'three';
import { V } from '../core/three-helpers';
import { reduced } from '../game/state';
import { part, workshopCast } from '../world/workshop';

type N3 = readonly [number, number, number];
export type Five = readonly [number, number, number, number, number];
/** p: the wrist; dir: where the fingers point; back: where the back of the hand looks; curl: thumb to little finger, 0 straight .. 1 a fist; elbow, wrist: how the arm behind it bends (degrees). */
export interface HandPose {
  p: N3;
  dir: N3;
  back: N3;
  curl: number | Five;
  spread?: number;
  elbow?: N3;
  wrist?: N3;
  /** a hand that grips: how far the three joints of its fingers are folded (all alike, or first to little finger) and how the thumb's three are turned (degrees), in place of `curl` */
  grip?: { fold: N3 | readonly [N3, N3, N3, N3]; thumb: readonly [N3, N3, N3] };
}
/** A pose worked out, ready to be mixed with another. */
interface Hand { p: THREE.Vector3; q: THREE.Quaternion; curl: number[]; spread: number; elbow: number[]; wrist: number[]; grip?: HandPose['grip'] }
/** [second, pose]: he is in the pose at that second; between two she moves with a soft start and a soft end. */
export type HandWay = readonly (readonly [number, HandPose])[];

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const, D = Math.PI / 180, ZERO: N3 = [0, 0, 0];
/** She is thirteen: her hand beside the model's. */
const SIZE = 0.94;
/** The fingers come a little after the hand. */
const LATE = 0.08;
export const soft = (k: number): number => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * x * (x * (6 * x - 15) + 10);
};

const x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), m = new THREE.Matrix4(), side = V(0, 0, 0);
function handOf(h: HandPose): Hand {
  z.set(...h.dir).normalize();
  x.set(...h.back).cross(z).normalize();
  y.copy(z).cross(x);
  return {
    p: V(...h.p), q: new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x, y, z)), curl: typeof h.curl === 'number' ? FINGERS.map(() => h.curl as number) : [...h.curl],
    spread: h.spread ?? 0, elbow: [...(h.elbow ?? ZERO)], wrist: [...(h.wrist ?? ZERO)], grip: h.grip,
  };
}
const mix = (a: number[], b: number[], k: number): number[] => a.map((v, i) => v + (b[i]! - v) * k);
/** Where on a way he is at second `t`: the two poses beside it and how far between them. With reduced motion she stands in the nearer one. */
function between(way: HandWay, t: number): [HandPose, HandPose, number] {
  let i = way.findIndex(([at]) => at > t);
  if (i < 0) i = way.length;
  if (i === 0) return [way[0]![1], way[0]![1], 0];
  const [t0, a] = way[i - 1]!, next = way[i];
  if (!next) return [a, a, 0];
  const k = soft((t - t0) / Math.max(1e-3, next[0] - t0));
  return [a, next[1], reduced() ? Math.round(k) : k];
}
function at(way: HandWay, t: number): Hand {
  const [a, b, k] = between(way, t), A = handOf(a), B = handOf(b), [fa, fb, fk] = between(way, t - LATE);
  if (k > 0 && k < 1) { // a hand never goes in a straight line
    side.subVectors(B.p, A.p);
    const far = side.length();
    A.p.lerp(B.p, k).y += 0.06 * far * 4 * k * (1 - k);
  } else A.p.lerp(B.p, k);
  A.q.slerp(B.q, k);
  A.elbow = mix(A.elbow, B.elbow, k);
  A.wrist = mix(A.wrist, B.wrist, k);
  A.spread += (B.spread - A.spread) * k;
  A.curl = mix(handOf(fa).curl, handOf(fb).curl, fk);
  return A;
}
/** What lives in a hand that rests: two millimetres, half a degree, each finger by itself. */
function alive(h: Hand, t: number): void {
  if (reduced()) return;
  h.p.x += 0.002 * Math.sin(t * 1.3);
  h.p.y += 0.0022 * Math.sin(t * 0.9 + 1);
  h.p.z += 0.0018 * Math.sin(t * 1.1 + 2);
  h.q.multiply(q.setFromEuler(e.set(0.6 * D * Math.sin(t * 1.2), 0.6 * D * Math.sin(t * 0.8 + 1), 0.5 * D * Math.sin(t * 1.05 + 3))));
  h.curl = h.curl.map((c, i) => c + 0.03 * Math.sin(t * (0.9 + 0.17 * i) + i * 1.7));
}

const q = new THREE.Quaternion(), e = new THREE.Euler(), wq = new THREE.Quaternion(), wp = V(0, 0, 0), ws = V(0, 0, 0), inv = new THREE.Matrix4();
const bone = (n: string): THREE.Object3D => part('YuiH_' + n);
const turn = (n: string, a: readonly number[]): void => void bone(n).rotation.set(a[0]! * D, a[1]! * D, a[2]! * D);
function put(h: Hand): void {
  const arm = part('Yui_Arm');
  arm.visible = true;
  part('Yui_Sleeve_15').visible = false;
  arm.position.set(0, 0, 0);
  arm.quaternion.identity();
  arm.scale.setScalar(SIZE);
  turn('Elbow', h.elbow);
  turn('Wrist', h.wrist);
  const fold = h.grip?.fold, joint = (i: number, k: number): number => (typeof fold![0] === 'number' ? (fold as N3)[k]! + (k === 1 ? 3 * (i - 2.5) : 0) : (fold as readonly N3[])[i - 1]![k]!);
  FINGERS.forEach((f, i) => {
    bone(f + 1).scale.set(1.08, 1.08, i ? 0.93 : 0.97); // a child's fingers
    const c = h.curl[i]!;
    for (let k = 1; k <= 3; k++) {
      const b = bone(f + k);
      if (h.grip) {
        if (i) b.rotation.set(joint(i, k - 1) * D, k === 1 ? h.spread * (2.2 - i) * 0.16 : 0, 0);
        else turn(f + k, h.grip.thumb[k - 1]!);
      } else if (i) b.rotation.set(c * [1.35, 1.65, 1.1][k - 1]!, k === 1 ? h.spread * (2.2 - i) * 0.16 : 0, 0);
      else b.rotation.set(c * 0.35, -c * [0.55, 0.7, 0.8][k - 1]!, k === 1 ? -c * 0.5 : 0);
    }
  });
  arm.updateMatrixWorld(true);
  inv.copy(arm.matrixWorld).invert().multiply(bone('Wrist').matrixWorld).decompose(wp, wq, ws);
  arm.quaternion.copy(h.q).multiply(wq.invert());
  arm.position.copy(h.p).sub(wp.multiplyScalar(SIZE).applyQuaternion(arm.quaternion));
  arm.updateMatrixWorld(true);
}
/** Her hand at second `t` of a way. */
export function handAt(way: HandWay, t: number): void {
  const h = at(way, t);
  alive(h, t);
  put(h);
}
/** Her hand in a pose that a shot works out itself. */
export function handIs(pose: HandPose, t: number): void {
  const h = handOf(pose);
  alive(h, t);
  put(h);
}
export function noHand(): void {
  part('Yui_Arm').visible = false;
}
/** Move the hand (as it lies now) so that this place of it, seen from the wrist, is there in the room. Across the palm, at the roots of the fingers, by default. */
export function bringHand(to: THREE.Vector3, off: N3 = [0, -0.036, 0.072]): void {
  const arm = part('Yui_Arm'), now = bone('Wrist').localToWorld(V(...off)); // where it is, before anything moves
  arm.position.add(to).sub(now);
  arm.updateMatrixWorld(true);
}
/** Where her thumb and first finger meet. */
function pinch(): THREE.Vector3 {
  return bone('Thumb3').localToWorld(V(0.004, 0, 0.016)).add(bone('Index3').localToWorld(V(0, -0.003, 0.012))).multiplyScalar(0.5);
}
/** Move the hand so that what it pinches is there. */
export function bringPinch(to: THREE.Vector3): void {
  const arm = part('Yui_Arm'), now = pinch();
  arm.position.add(to).sub(now);
  arm.updateMatrixWorld(true);
}
/** A thing in her hand: its place and turn as seen from the wrist. */
export function holdIn(name: string, off: N3, deg: N3): void {
  const o = part(name);
  bone('Wrist').updateWorldMatrix(true, false);
  m.compose(V(...off), q.setFromEuler(e.set(deg[0] * D, deg[1] * D, deg[2] * D)), V(1, 1, 1)).premultiply(bone('Wrist').matrixWorld).decompose(o.position, o.quaternion, ws);
  o.visible = true;
}
/** Where her arm ends, for the test that nobody ever sees it: the sleeve goes on for 0.35 m behind the shoulder joint. */
export const armEnds = (): THREE.Vector3[] => {
  if (!part('Yui_Arm').visible) return [];
  const at = bone('Shoulder').getWorldPosition(V(0, 0, 0)), back = at.clone().sub(bone('Elbow').getWorldPosition(V(0, 0, 0))).normalize();
  return [at.addScaledVector(back, 0.35)];
};

/* ---------- her whole figure, from behind ---------- */
export type Body = Partial<Record<'ArmL' | 'ArmR' | 'ForearmL' | 'ForearmR' | 'HandL' | 'HandR' | 'Head' | 'Spine', N3>>;
/** Turn her joints (of the figure `y`) and let her breathe. */
export function poseBody(y: THREE.Object3D, pose: Body, t: number): void {
  const still = reduced(), breath = still ? 0 : 0.8 * Math.sin((t * Math.PI * 2) / 4.2);
  for (const n of ['ArmL', 'ArmR', 'ForearmL', 'ForearmR', 'HandL', 'HandR', 'Head', 'Spine'] as const) {
    const a = pose[n] ?? ZERO, b = y.getObjectByName('Yui_' + n)!;
    b.rotation.set((a[0] + (n === 'Spine' ? breath : n === 'Head' ? -0.6 * breath : 0)) * D, a[1] * D, a[2] * D);
  }
}
export function bodyAt(p: N3, yaw: number, pose: Body, t: number): void {
  const b = part('Yui');
  b.visible = true;
  b.position.set(...p);
  b.rotation.set(0, yaw * D, 0);
  poseBody(b, pose, t);
}
/** Between two poses of her body, k 0..1. */
export const mixBody = (a: Body, b: Body, k: number): Body =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((n) => {
    const p = a[n as keyof Body] ?? ZERO, r = b[n as keyof Body] ?? ZERO;
    return [n, mix([...p], [...r], k)];
  })) as unknown as Body;

/* ---------- a hand that may be seen from near ---------- */
/**
 * The model's hand is cut for a view from across the room: near his eyes its ridges make it old. Its skin is evened out here (twelve
 * passes that keep the volume), a little fuller, and lit without any shine, with the light that comes through a warm hand at its edges.
 */
function softHand(): void {
  const hand = part('Yui_Hand') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>, g = hand.geometry.clone(), pos = g.attributes.position!, ix = g.index!, n = pos.count;
  const v = V(0, 0, 0), all: THREE.Vector3[] = [], same = new Map<string, number>(), at = new Int32Array(n);
  for (let i = 0; i < n; i++) { // the corners that a seam of the picture has split are one place
    v.fromBufferAttribute(pos, i);
    const k = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`;
    let j = same.get(k);
    if (j === undefined) same.set(k, (j = all.push(v.clone()) - 1));
    at[i] = j;
  }
  const near = all.map(() => new Map<number, number>());
  for (let i = 0; i < ix.count; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = at[ix.getX(i + k)]!, b = at[ix.getX(i + ((k + 1) % 3))]!;
      near[a]!.set(b, (near[a]!.get(b) ?? 0) + 1);
      near[b]!.set(a, (near[b]!.get(a) ?? 0) + 1);
    }
  const rim = near.map((m) => [...m.values()].some((c) => c === 1)); // the open end in the sleeve stays
  for (let pass = 0; pass < 24; pass++) {
    const k = pass % 2 ? -0.53 : 0.5;
    const next = all.map((p, i) => {
      if (rim[i]) return p;
      const sum = V(0, 0, 0);
      for (const j of near[i]!.keys()) sum.add(all[j]!);
      return sum.multiplyScalar(1 / near[i]!.size).sub(p).multiplyScalar(k).add(p);
    });
    next.forEach((p, i) => (all[i] = p));
  }
  const normal = all.map(() => V(0, 0, 0)), a = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i < ix.count; i += 3) {
    const [p, r, s] = [0, 1, 2].map((k) => at[ix.getX(i + k)]!) as [number, number, number];
    a.subVectors(all[r]!, all[p]!).cross(b.subVectors(all[s]!, all[p]!));
    for (const k of [p, r, s]) normal[k]!.add(a);
  }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const q = normal[at[i]!]!.normalize();
    v.copy(all[at[i]!]!).addScaledVector(q, 0.0009 / hand.scale.x).toArray(P, i * 3);
    q.toArray(N, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  hand.geometry = g;
  const old = hand.material as THREE.MeshStandardMaterial, skin = new THREE.MeshLambertMaterial({ name: 'Yui_Skin', map: old.map });
  skin.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .55, .40), .72);')
      .replace('#include <opaque_fragment>', `float edge = 1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
        outgoingLight += diffuseColor.rgb * vec3(1., .42, .22) * .22 * edge * edge * dot(outgoingLight, vec3(.6, .3, .1)) * 2.;
        #include <opaque_fragment>`);
  };
  hand.material = skin;
}
workshopCast.built.push(softHand);
