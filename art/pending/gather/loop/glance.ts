// A gentle look at what Mira has found: the picture turns from Bolt to the place and comes back. Any push of the stick ends it;
// with reduced motion there is none.
import { V as V3 } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { OP, reduced } from '../game/state';
import { pushing } from '../input/controls';
import { camera } from '../render/renderer';
import { rocket } from '../world/rocket';
import { heightAt } from '../world/terrain';
import { compassState } from '../ui/hud';

const EASE = 0.5, shot = { pos: V3(0, 0, 0), look: V3(0, 0, 0), exact: true, fov: 34 };
const g = { t: -1, dur: 0, ring: 0, up: 3.5, fp: false, x: 0, z: 0, at: (): { x: number; z: number } => ({ x: 0, z: 0 }) };
export const glancing = (): boolean => g.t >= 0;
const ease = (): void => void (OP.ease = { t: 0, dur: EASE, pos: camera.position.clone(), q: camera.quaternion.clone() });
/** secs: how long it looks; ring: first so many seconds at the ship's window; at: the place (it may move). */
export function lookAtFind(secs: number, ring: number, at: () => { x: number; z: number }, far = false): void {
  if (reduced() || pushing() || OP.cineCam) return;
  const p = at();
  Object.assign(g, { t: 0, dur: secs + ring, ring, at, up: far ? 7 : 3.5, fp: cam.fp, x: p.x, z: p.z });
  shot.fov = far ? 20 : 34; // the way of the fall lies far out, against the sun: from higher up, and nearer
  cam.fp = false;
  ease();
  place();
  OP.cineCam = shot;
}
export function endGlance(): void {
  if (g.t < 0) return;
  g.t = -1;
  compassState.yaw = null;
  if (OP.cineCam !== shot) return;
  ease();
  OP.cineCam = null;
  OP.snap = true;
  cam.fp = g.fp;
}
const w = V3(0, 0, 0);
function place(): void {
  let tx = g.x, tz = g.z;
  if (g.t < g.ring) {
    // the window: from in front of it, low, the lamp above it still in the picture
    rocket.pg.getWorldPosition(w);
    const r = Math.hypot(w.x, w.z) || 1, x = (w.x / r) * 11 + (w.z / r) * 2.5, z = (w.z / r) * 11 - (w.x / r) * 2.5;
    shot.pos.set(x, heightAt(x, z) + 2.4, z);
    shot.look.set(w.x * 0.6, w.y + 0.2, w.z * 0.6);
    (tx = w.x), (tz = w.z);
  } else {
    const dx = tx - B.pos.x, dz = tz - B.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    // six metres behind him; if the ship stands in the way, so far to the side that it does not
    let x = 0, z = 0;
    for (let n = 0; n < 40; n++) {
      const s = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.5;
      x = B.pos.x - ux * 6 - uz * s;
      z = B.pos.z - uz * 6 + ux * s;
      const lx = tx - x, lz = tz - z, l2 = lx * lx + lz * lz, k = Math.max(0, Math.min(1, -(x * lx + z * lz) / l2));
      if (Math.hypot(x + lx * k, z + lz * k) > 4.6) break;
    }
    const y = Math.max(heightAt(x, z), B.pos.y) + g.up, l = Math.hypot(tx - x, tz - z);
    shot.pos.set(x, y, z);
    // the place a little above the middle, he himself below it
    shot.look.set(tx, g.up > 4 ? heightAt(tx, tz) - 0.5 : y - l * 0.115 + Math.max(-0.05, Math.min(0.05, (heightAt(tx, tz) - y) / l + 0.07)) * l, tz);
  }
  compassState.yaw = Math.atan2(shot.pos.x - tx, shot.pos.z - tz);
}
export function updateGlance(dt: number): void {
  if (g.t < 0) return;
  if (OP.cineCam !== shot || pushing()) return endGlance();
  const was = g.t, p = g.at(), k = Math.min(1, dt * 3);
  g.t += dt;
  g.x += (p.x - g.x) * k;
  g.z += (p.z - g.z) * k;
  if (was < g.ring && g.t >= g.ring) {
    ease();
    (g.x = p.x), (g.z = p.z);
  }
  place();
  if (g.t >= g.dur) endGlance();
}
