// Throwing a ball of sand to the ship by hand: Bolt sets the force, the player only the direction. The grains are kept by
// game/iron.ts (toss, land, pickUp); the numbers are config/throwing.ts and `kit.reach`. [frame of step 3: a ball without a
// picture that lands after its flight, or comes back onto his back; the owner of the throwing builds on this; the exported
// names are the contract]
import { THROW } from '../config/throwing';
import { B } from '../actors/bolt';
import { standStill } from '../input/controls';
import { cam } from '../camera/state';
import { bench } from './bench';
import { canGather, occupied } from './gather';
import { iron, kit, known, land, onIron, pickUp, toss } from './iron';
import { G, S } from './state';

/** aiming: the button is down, or his arm is still moving. No other interaction begins meanwhile (interact.ts). */
export const throwing = { aiming: false };
const run = { down: false, held: 0, balls: [] as { n: number; t: number; hit: boolean }[] };

/** There is a button for it: from the first iron on, wherever he may gather. */
export const canThrow = (): boolean => canGather() && known();
/** He could throw this moment (else the button steps back). */
export const readyToThrow = (): boolean => canThrow() && S.phase === 'play' && !bench.open && !S.carry && !B.carryMesh && !G.holdKind && !S.waiting && iron.back >= 1;

/** R or the button goes down, and up. */
export function throwDown(): void {
  if (!readyToThrow()) return;
  run.down = throwing.aiming = true;
  run.held = 0;
  if (cam.fp) cam.fp = false; // he is seen while he throws
}
export function throwUp(): void {
  if (!run.down) return;
  cancelThrow();
  if (!canGather() || S.phase !== 'play') return;
  const d = Math.hypot(B.pos.x, B.pos.z), off = Math.abs(Math.atan2(Math.sin(cam.yaw - Math.atan2(B.pos.x, B.pos.z)), Math.cos(cam.yaw - Math.atan2(B.pos.x, B.pos.z))));
  run.balls.push({ n: toss(), t: THROW.flight[0] + THROW.flight[1] * d, hit: !iron.hits || (d <= kit.reach && Math.sin(Math.min(Math.PI / 2, off)) * d <= THROW.wide) });
}
/** Let go of it without a throw: a menu, a movie, the window lost its focus. */
export function cancelThrow(): void {
  run.down = throwing.aiming = false;
}
/** Once a frame in play, after the interactions. */
export function stepThrow(dt: number): void {
  if (run.down) run.held += dt;
  if (run.down && (S.phase !== 'play' || !canThrow())) cancelThrow();
  for (const b of [...run.balls]) {
    if ((b.t -= dt) > 0) continue;
    run.balls.splice(run.balls.indexOf(b), 1);
    if (b.hit) land(b.n);
    else land(b.n - pickUp(b.n));
  }
}
/** Another game or save: nothing is in the air (iron.ts has given what was to the ship). */
export function resetThrow(): void {
  cancelThrow();
  run.balls.length = 0;
}
export function initThrow(): void {
  occupied.push(() => throwing.aiming);
  standStill.push(() => run.down && run.held > THROW.tap); // a short press throws as he runs
  onIron('set', resetThrow);
}
