// How the ship stands, breaks and comes to rest on her way over the ground (landing-way.ts): pure sums, no scene (tests: landing.test.ts).
// t: seconds since her feet touched the ground. Her last moment is exactly the wreck of ship-stance.ts at stage 0.
import * as THREE from 'three';
import { DOWN } from '../config/landing';
import { clamp01, smooth } from '../core/math';
import { FEET, STOP, alongAt, hopAt, lineZ, turnAt } from './landing-way';
import { OUTER, hurtAt, pol, stance, type Hurt, type Joint } from './ship-stance';
import { heightAt } from './terrain';

const rad = THREE.MathUtils.degToRad, M = (): THREE.Matrix4 => new THREE.Matrix4();
/** How far the blow has gone, 0..1. */
export const blowAt = (t: number): number => clamp01((t - DOWN.blow) / DOWN.falls);
/** Quick, a little too far, and still. */
const thrown = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-5.5 * u) * Math.cos(7.5 * u) * (1 - u));

export interface Down {
  /** the ship's own frame in the world */
  at: THREE.Matrix4;
  joints: Record<Joint, THREE.Matrix4>;
  /** how far each thing has gone */
  hurt: Hurt;
}
const whole = (): Hurt => ({ lean: 0, terminal: 0, nose: 0, loose: 0, fin110: 0, finL: 0, ajar110: 0, ajarL: 0, cover: 0, upright: 0 });
/** The ship at a moment. The two wings that come off are only named in `hurt`: they fly by themselves (wingAt). */
export function downAt(t: number): Down {
  const u = blowAt(t), hurt = whole(), last = hurtAt(0);
  hurt.lean = last.lean * thrown(u * 1.1);
  hurt.nose = last.nose * thrown((u - 0.04) * 1.25);
  hurt.loose = last.loose * thrown((u - 0.1) * 1.4);
  hurt.terminal = last.terminal * smooth(0.05, 0.3, u);
  const s = stance(hurt), x = alongAt(t), z = lineZ(x), yaw = OUTER + rad(turnAt(t));
  // she leans back while the ground brakes her feet, trembles over it, and nods forward when they are caught
  const drag = smooth(-0.1, 0.5, t) * (1 - smooth(DOWN.blow - 0.1, DOWN.blow + 0.25, t)), hop = t > 0 && t < DOWN.hop ? Math.sin((Math.PI * t) / DOWN.hop) : 0;
  const back = DOWN.approach * (1 - smooth(-0.5, 0.7, t)) + drag * (DOWN.lean + 1.1 * Math.sin(t * 9.1) + 0.6 * Math.sin(t * 15.7)) - 5 * hop, side = drag * (1.3 * Math.sin(t * 7.3 + 1) + 0.7 * Math.sin(t * 12.9)) + 3 * hop;
  // the soil under her three feet carries her
  let g = 0;
  for (const [az, r] of FEET) {
    const p = pol(az, r, 0), c = Math.cos(yaw), n = Math.sin(yaw);
    g += heightAt(x + p.x * c + p.z * n, z + p.z * c - p.x * n) / 3;
  }
  const rest = smooth(DOWN.blow - 0.5, STOP, t), y = g + (heightAt(0, 0) - g) * rest + 0.32 * (1 - rest) + hopAt(t);
  const at = M().makeTranslation(x, y, z).multiply(M().makeRotationZ(rad(back))).multiply(M().makeRotationX(rad(side))).multiply(M().makeRotationY(yaw)).multiply(s.inner);
  return { at, joints: s.joints, hurt };
}
/** The wreck as Bolt finds her, in the world. */
export const lying = (): Down => {
  const s = stance(hurtAt(0));
  return { at: M().makeTranslation(0, heightAt(0, 0), 0).multiply(M().makeRotationY(OUTER)).multiply(s.inner), joints: s.joints, hurt: hurtAt(0) };
};

/** When each wing comes off (s after the first touch), how long it flies, how high, and how often it turns over. */
const WING = { fin110: { from: 0.02, secs: 2.3, up: 0.5, turns: 1 }, finL: { from: DOWN.blow + 0.03, secs: 1.7, up: 0.9, turns: -1 } } as const;
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), s0 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const starts: Partial<Record<keyof typeof WING, [THREE.Matrix4, THREE.Matrix4]>> = {};
/** A torn wing in the world at a moment, or null while it is still on her: from her side, over in an arc, to where it lies in the game. */
export function wingAt(name: keyof typeof WING, t: number): THREE.Matrix4 | null {
  const w = WING[name], u = clamp01((t - w.from) / w.secs);
  if (u <= 0) return null;
  const end = lying(), [a, b] = (starts[name] ??= [downAt(w.from).at, end.at.clone().multiply(end.joints[name])]);
  if (u >= 1) return b.clone();
  // it turns about its own middle
  const m = pol(name === 'fin110' ? 110 : -42, 2.2, 5.6);
  a.decompose(p0, q0, s0);
  b.decompose(p1, q1, s0);
  p0.copy(m).applyMatrix4(a);
  p1.copy(m).applyMatrix4(b);
  const flat = 1 - (1 - u) ** 1.35, rise = 4 * w.up * u * (1 - u);
  p0.set(p0.x + (p1.x - p0.x) * flat, p0.y + (p1.y - p0.y) * u * u + rise, p0.z + (p1.z - p0.z) * flat);
  q0.slerp(q1, u).multiply(q1.setFromAxisAngle(s0.set(1, 0.3, 0).normalize(), 2 * Math.PI * w.turns * smooth(0, 1, u)));
  return M().compose(p0, q0, one).multiply(M().makeTranslation(-m.x, -m.y, -m.z));
}
