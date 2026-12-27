// Bolt drives the iron plates home himself (docs/design/healing-ship/mend.md, section 5): the sand he hands in climbs up her side as
// a glowing plate, hangs loose, and his hammer closes the hole with it. All plates of the tear, always; later ones only if his finger
// stays down after the last grain, and only where he can hang (story/plate-score.ts, canHang). It is no scene of the story:
// S.phase stays 'play', the plates count from closePlate() on, and a closed page finds them flat. What he does up there is
// story/plate-score.ts, who plays it is story/mending.ts.
import { LINE } from '../config/line';
import type { Shot } from '../config/mend';
import { CAMERA } from '../config/tuning';
import { B } from '../actors/bolt';
import { releaseCine } from '../camera/rig';
import { cam } from '../camera/state';
import { V } from '../core/three-helpers';
import { IN, standStill } from '../input/controls';
import { camera } from '../render/renderer';
import { place, prepare } from '../story/mend-score';
import { play } from '../story/mending';
import { canHang, hangAt, plateScore, viewOn, wingBetween } from '../story/plate-score';
import { scenes } from '../ui/watch';
import { holeAt, letPlate, plates } from '../world/ship-plates';
import { shipPose } from '../world/ship-pose';
import { OUTER } from '../world/ship-stance';
import { heightAt } from '../world/terrain';
import type { ShipStage } from '../config/ship';
import { S, reduced } from './state';

/**
 * open: he is handing in; up: plates that have left the hatch meanwhile and may wait for him; on: he is at work on some of them, or about to be (wait: s
 * until he sets off); how: how the last work ended: with the view on the closed tear, or because the player left; eye: from which side (rad, world) that view is. off: the debug
 * hooks close the tear at once, and no plate waits.
 */
export const plating = { open: false, up: [] as number[], on: null as null | { plates: number[]; line: boolean; closes: boolean; sets: number }, wait: 0, how: '' as '' | 'seen' | 'left', eye: 0, off: false };
/** m round her within which he starts from where he stands, and degrees beside his place on her: else the picture is cut to him. */
const NEAR = { r: 7.5, az: 62 };
/** Degrees the closing view goes on round her, away from him, while it draws back. */
const WIDE = 6;
/** The last grains are still on their way when he sets off (s). */
const LATE = 0.18;

const deg = (a: number): number => (a * 180) / Math.PI;
/** From the world to [az, r, h] of the ship's outer frame: the way config/mend.ts gives views and places. */
const inOuter = (p: { x: number; y: number; z: number }): [number, number, number] => [deg(Math.atan2(p.x, p.z) - OUTER), Math.hypot(p.x, p.z), p.y - heightAt(0, 0)];
const apart = (a: number, b: number): number => ((((a - b) % 360) + 540) % 360) - 180;

/** The view on the tear from behind him, a little aside of him, when he stands at (x, z); or from the side `eye`. */
export function tearView(x: number, z: number, pos = V(0, 0, 0), look = V(0, 0, 0), eye?: number): { pos: typeof pos; look: typeof look } {
  const W = LINE.view, hole = holeAt(0, look), tear = Math.atan2(hole.x, hole.z), at = Math.atan2(x, z);
  const off = Math.atan2(Math.sin(at - tear), Math.cos(at - tear)), side = off + (off < 0 ? -W.side : W.side);
  const a = eye ?? tear + Math.max(-W.aside, Math.min(W.aside, side)), r = Math.max(Math.hypot(x, z) + W.back, W.least);
  pos.set(Math.sin(a) * r, 0, Math.cos(a) * r);
  pos.y = Math.max(heightAt(pos.x, pos.z) + CAMERA.groundClear, heightAt(0, 0) + W.over);
  look.y += (heightAt(0, 0) - look.y) * W.down;
  return { pos, look };
}

/** Whether a plate that leaves the hatch now stops loose before its place. */
export const staysLoose = (n: number): boolean => plating.open && !plating.off && canHang(n, S.p - 1);
/** A plate has left the hatch. */
export function isUp(n: number): void {
  if (plating.open && n >= 0) plating.up.push(n);
}
/** He begins to hand in. */
export function pourBegins(): void {
  plating.open = true;
  plating.up.length = 0;
}
/** It is over, and all plates that come of it are on their way. line: the first iron; closes: with it the tear is closed; held: his finger is still down. */
export function pourOver(line: boolean, closes: boolean, held: boolean): void {
  plating.open = false;
  plating.how = '';
  const up = plating.up.splice(0), can = up.filter((n) => canHang(n, S.p - 1));
  // later on two at the most, and the second only beside the first: this can happen a dozen times
  const mine = plating.off || S.carry || !(line || held) ? [] : line ? can : can.filter((n, i) => i < 2 && Math.floor(n / 4) === Math.floor(can[0]! / 4));
  for (const n of up) if (!mine.includes(n)) letPlate(n);
  if (!mine.length) return;
  plating.on = { plates: mine, line, closes, sets: plates.sets };
  plating.wait = reduced() ? 0 : LATE;
}
const mine = (): boolean => !!plating.on && plating.on.sets === plates.sets;

function begin(): void {
  const { plates: list, line, closes } = plating.on!, stage = (S.p - 1) as ShipStage, first = hangAt(list), last = hangAt(list.slice(-1));
  const [az, r] = inOuter(B.pos), near = r < NEAR.r && Math.abs(apart(az, first.az)) < NEAR.az && Math.abs(apart(az, last.az)) < NEAR.az && !cam.fp && !wingBetween(az, first.az, stage);
  const eyes = cam.fp, yaw = cam.yaw, dist = cam.dist, pitch = cam.pitch;
  // he comes down where he has stood, if that is on this side of her
  const from: [number, number] = near ? [first.az + apart(az, first.az), r] : [first.az + 6, 4.4];
  // under the closed tear he stays close to her: farther out the workbench would stand before him
  const down: [number, number] = !near ? [last.az + 4, 4.4] : closes ? [Math.min(last.az + 14, Math.max(last.az - 30, from[0])), Math.min(5, r)] : from, g = place(...down);
  g.y = heightAt(g.x, g.z);
  let back: { pos: ReturnType<typeof V>; look: ReturnType<typeof V> };
  if (closes) {
    // straight back from the last blow: from behind him the view would go through the workbench
    plating.eye = OUTER + ((viewOn(list.at(-1)!).eye[0] - WIDE) * Math.PI) / 180;
    back = tearView(g.x, g.z, undefined, undefined, plating.eye);
  }
  else {
    if (!near) cam.yaw = Math.atan2(g.x, g.z);
    const y = cam.yaw, d = Math.cos(pitch) * dist, look = V(g.x, g.y + CAMERA.targetHeight + CAMERA.lookAbove, g.z);
    back = { pos: V(g.x + Math.sin(y) * d, g.y + CAMERA.targetHeight + Math.sin(pitch) * dist, g.z + Math.cos(y) * d), look };
  }
  // the view goes round her the short way, seen from where it stands while he works
  const work = viewOn(list[0]!).eye[0], shot = (pos: typeof back.pos, look: typeof back.look): Shot => {
    const e = inOuter(pos);
    e[0] = work + apart(e[0], work);
    return { eye: e, look: inOuter(look) };
  };
  const ahead = camera.getWorldDirection(V(0, 0, 0)).multiplyScalar(camera.position.distanceTo(B.pos)).add(camera.position);
  const score = plateScore({ plates: list, later: !line, from, cam: near ? shot(camera.position, ahead) : undefined, down, wide: shot(back.pos, back.look) });
  void play(prepare(S.p as 2 | 3 | 4, score), {
    phase: 'play',
    still: mine,
    seat: () => {},
    sing: () => {},
    settle: (left) => {
      shipPose(stage);
      B.pos.copy(g);
      B.face = Math.atan2(-g.x, -g.z);
      IN.eHeld = false; // the press that brought him here begins nothing else
      cam.fp = eyes;
      plating.how = left ? 'left' : 'seen';
      if (!closes) releaseCine(eyes ? 0 : left ? 900 : 450);
    },
  }).then((whole) => {
    if (!whole) for (const n of list) letPlate(n);
    plating.on = null;
  });
}
/** Once a frame, before story/mending.ts. */
export function stepPlating(rdt: number): void {
  if (!plating.on || plating.wait < 0) return;
  if (!mine() || S.phase !== 'play') {
    return dropPlating();
  }
  if ((plating.wait -= rdt) > 0) return;
  plating.wait = -1;
  begin();
}
/** Another scene begins: his plates seat themselves. */
export function dropPlating(): void {
  for (const n of plating.on?.plates ?? []) letPlate(n);
  plating.on = null; // stops the runner too (still)
}
export function initPlating(): void {
  standStill.push(() => !!plating.on);
  scenes.push({ on: () => !!plating.on }); // who leaves, leaves the runner (story/mending.ts)
}
