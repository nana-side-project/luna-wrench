// What a scene of the south does with him while nobody steers: a few steps to a place, turned as he should stand at its end.
import { B } from '../../../actors/bolt';
import { angLerp, lerp } from '../../../core/math';

interface Way {
  x0: number;
  z0: number;
  x: number;
  z: number;
  /** goes round this axis of the plain instead of straight (the ship) */
  round: boolean;
  face: number | null;
  t: number;
  secs: number;
}
let way: Way | null = null;
const at = (w: Way, k: number): { x: number; z: number } => {
  if (!w.round) return { x: lerp(w.x0, w.x, k), z: lerp(w.z0, w.z, k) };
  const a = Math.atan2(w.x0, w.z0), d = Math.atan2(w.x, w.z) - a, b = a + Math.atan2(Math.sin(d), Math.cos(d)) * k, r = lerp(Math.hypot(w.x0, w.z0), Math.hypot(w.x, w.z), k);
  return { x: Math.sin(b) * r, z: Math.cos(b) * r };
};
/** He goes there in `secs`. face: how he stands at the end (null: as he is); back: he does not turn to where he goes. */
export function sendHim(x: number, z: number, face: number | null, secs: number, o: { round?: boolean } = {}): void {
  way = { x0: B.pos.x, z0: B.pos.z, x, z, round: !!o.round, face, t: 0, secs: Math.max(0.05, secs) };
}
export const onHisWay = (): boolean => way !== null;
/** Is let go where he is. */
export const letHim = (): void => void (way = null);
/** At the end at once. */
export function putHim(x: number, z: number, face: number): void {
  way = null;
  B.pos.x = x;
  B.pos.z = z;
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  B.moveAmt = 0;
  B.face = face;
}
/** The `hand` of the place's rules: true while he is being moved. */
export function handHim(dt: number): boolean {
  if (!way || !(dt > 0)) return way !== null;
  const w = way, x = B.pos.x, z = B.pos.z;
  w.t += dt;
  const u = Math.min(1, w.t / w.secs), p = at(w, u * u * (3 - 2 * u)), far = Math.hypot(w.x - w.x0, w.z - w.z0);
  B.pos.x = p.x;
  B.pos.z = p.z;
  B.vel.set((p.x - x) / dt, 0, (p.z - z) / dt);
  const goes = Math.atan2(B.vel.x, B.vel.z), turns = far > 1.6 && u < 0.7 ? goes : w.face;
  if (turns !== null) B.face = angLerp(B.face, turns, Math.min(1, 9 * dt));
  if (u >= 1) {
    way = null;
    B.vel.set(0, 0, 0);
  }
  return true;
}
