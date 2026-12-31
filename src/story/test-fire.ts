// The test fire after the igniter is installed: Bolt steps back, Mira counts down in her control voice, all her windows but one sink
// together while the igniter takes her power, the engine burns, the ground shakes, the windows come back one by one, and Bolt hops for joy.
// Nobody speaks between 「1……」 and 「……動いた。」: that it needs all she has is seen, not said (docs/design/story-script.md, `fire`). It stands still while the page is hidden. The player watches, and may leave it (ui/watch.ts). Ends with S.phase = 'reward' (the caller shows the reward).
import { CAMERA, OLD_TRACKS, TEST_FIRE as T } from '../config/tuning';
import { RM } from '../core/env';
import { rad } from '../core/math';
import { V } from '../core/three-helpers';
import { cueMusic, hushMusic } from '../audio/music';
import { countdown, cue, endLampChord, hush, lampChord, lampChordLeft, roar } from '../audio/sfx';
import { azOf } from '../world/layout';
import { heightAt } from '../world/terrain';
import { blowPrints } from '../fx/ground-marks';
import { sweepTracks } from '../world/old-tracks';
import { ignite, resetIgnite } from '../world/rocket';
import { dimWorld, drainWindows, refillWindows, resetWindows, swellWindows } from '../world/mira-lights';
import { setGauge } from '../world/ship-gauge';
import { setDust } from '../world/ship-pose';
import { B } from '../actors/bolt';
import { cineShot } from '../camera/rig';
import { cam } from '../camera/state';
import { camera } from '../render/renderer';
import { OP, S, reduced } from '../game/state';
import { D } from '../ui/dom';
import { hideHint } from '../ui/hud';
import { clearSub, dropLines, miraLine, miraSay, showSub } from '../ui/text';
import { scenes } from '../ui/watch';
import { seenDelay } from './timing';

/** The fire that runs: call it to leave. */
let leave: (() => void) | null = null;
scenes.push({ on: () => !!leave, leave: () => leave?.() });

export async function igniteCine(): Promise<void> {
  S.phase = 'cine';
  let left = false;
  const gone = new Promise<void>((r) => (leave = () => ((left = true), (leave = null), r())));
  await Promise.race([fire(() => left), gone]);
  leave = null;
  if (left) {
    // she burns no longer, and the dust it would have shaken off is gone
    dropLines();
    hush();
    hushMusic();
    resetIgnite();
    setGauge({ small: true });
    resetWindows();
    setDust(0);
    sweepTracks(OLD_TRACKS.swept);
    blowPrints(OLD_TRACKS.swept, B.pos.x, B.pos.z);
    D.flash.style.opacity = '0';
    B.tilt = 0;
  }
  OP.cineCam = null;
  S.phase = 'reward';
}
/** She steers the ship: in blocks, on one note, as the ship's alarm did, and as an old machine will in chapter 4. */
const ORDERS = [['イグナイター、', '接続', '確認。'], ['……点火', 'シーケンス、', '開始。']] as const;
/** How near the eye may come on a screen of this shape, so that all of him (T.room wide) stays in the picture (m from her). */
function howNear(aspect: number): number {
  const c = rad(-T.camAngle), half = Math.atan(Math.tan(rad(CAMERA.fov / 2)) * aspect);
  for (let d: number = T.near[0]; d < T.camDist; d += 0.1) if (Math.atan2(T.standOff * Math.sin(c) + T.room, d - T.standOff * Math.cos(c)) - Math.atan2(T.beside, d) < half) return d;
  return T.camDist;
}
/** left: the player has gone; then nothing of it goes on. */
async function fire(left: () => boolean): Promise<void> {
  hideHint();
  D.prompt.hidden = true;
  dropLines(); // a quick player may still have the puzzle's lines waiting: they would play over the countdown
  // step back to watch: ten metres out, facing the rocket
  const a = Math.atan2(B.pos.x, B.pos.z), bx = Math.sin(a) * T.standOff, bz = Math.cos(a) * T.standOff;
  B.pos.set(bx, heightAt(bx, bz), bz);
  B.vel.set(0, 0, 0);
  B.face = Math.atan2(-bx, -bz);
  cam.fp = false;
  cam.yaw = -rad(azOf(-bx, -bz));
  cam.pitch = 0.16;
  cam.dist = 7.5;
  OP.snap = true;
  const ca = a + rad(T.camAngle), r0 = heightAt(0, 0);
  // the eye looks a little past her, to his side: he watches with the player, also on a screen that is less wide; there it does not come so near
  const at = (dist: number, look: number): { pos: ReturnType<typeof V>; look: ReturnType<typeof V> } => ({ pos: V(Math.sin(ca) * dist, r0 + 3.2, Math.cos(ca) * dist), look: V(Math.cos(ca) * T.beside, r0 + look, -Math.sin(ca) * T.beside) });
  const wide = at(T.camDist, 3.9), near = at(howNear(camera.aspect), T.near[1]);
  OP.cineCam = wide; // her tip is in the picture: there the dust begins to fall; the workbench stands beside her fire, not before it
  await seenDelay(T.before);
  if (left()) return;
  await Promise.all(ORDERS.map((blocks) => miraLine(blocks.join(''), 60, { beat: true, blocks })));
  await seenDelay(0); // her lines may have run out behind another app: the countdown waits until it is seen
  if (left()) return;
  // her windows shine, all twelve, and her lamps are heard: what is about to sink is there to be seen first
  if (!reduced()) cineShot(near.pos, near.look, 3 * T.count); // her windows and the bell in one picture, both large enough for a phone
  dimWorld(T.held, (2 * T.count) / 1000);
  swellWindows(T.shine, (2 * T.count) / 1000);
  lampChord((2.4 * T.count) / 1000);
  const strings = 3 * T.count + T.sink + T.breath - T.lead; // the motif opens with the flame and comes home with the hop
  for (const [i, n] of ['3', '2', '1'].entries()) {
    showSub(n + '……');
    countdown(n === '1');
    const now = strings - i * T.count, here = now >= 0 && now < T.count;
    if (here) {
      await seenDelay(now, true);
      if (left()) return;
      cueMusic('fire');
    }
    await seenDelay(here ? T.count - now : T.count, true);
    if (left()) return;
  }
  clearSub();
  drainWindows(T.sink / 1000);
  ignite.heat = 1; // and below, where it all goes, the bell begins to glow
  lampChordLeft(1, (1.6 * T.sink) / 1000);
  await seenDelay(T.sink + T.breath, true);
  if (left()) return;
  ignite.on = true;
  ignite.heat = 0;
  ignite.t = 0;
  setGauge({ small: true }); // on her gauge the small flame lights; nobody points at it
  roar(T.roar);
  endLampChord(2);
  dimWorld(1, T.opens);
  B.tilt = 1;
  if (!reduced()) cineShot(wide.pos, wide.look, T.burn);
  const fl = D.flash;
  if (!RM) {
    fl.style.transition = `opacity ${T.catches}s ease-in-out`;
    fl.style.opacity = String(T.glow);
    setTimeout(() => {
      fl.style.transition = 'opacity 2s ease';
      fl.style.opacity = '0';
    }, T.catches * 1000);
  }
  await seenDelay(T.refill, true);
  if (left()) return;
  refillWindows(T.one / 1000); // it burns by itself now, and gives her light back
  swellWindows(0, (T.burn - T.refill) / 1000);
  await seenDelay(T.burn - T.refill, true);
  if (left()) return;
  ignite.on = false;
  ignite.off = 1.1;
  await seenDelay(T.sputter, true);
  if (left()) return;
  // a hop for joy
  B.vy = 2.2;
  B.ground = false;
  B.air = 0;
  cue('joy');
  await miraSay(['……動いた。', '動いたよ、ボルト！'], 60, { beat: true });
  await seenDelay(T.after);
  if (!left()) resetWindows();
}
