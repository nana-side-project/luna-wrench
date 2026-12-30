// The test fire after the igniter is installed: Bolt steps back, Mira counts down, the engine burns, the ground
// shakes, and Bolt hops for joy. It stands still while the page is hidden. The player watches, and may leave it (ui/watch.ts). Ends with S.phase = 'reward' (the caller shows the reward).
import { OLD_TRACKS, TEST_FIRE as T } from '../config/tuning';
import { RM } from '../core/env';
import { rad } from '../core/math';
import { V } from '../core/three-helpers';
import { cueMusic, hushMusic } from '../audio/music';
import { countdown, cue, hush, roar } from '../audio/sfx';
import { azOf } from '../world/layout';
import { heightAt } from '../world/terrain';
import { blowPrints } from '../fx/ground-marks';
import { sweepTracks } from '../world/old-tracks';
import { ignite, resetIgnite } from '../world/rocket';
import { setDust } from '../world/ship-pose';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { OP, S } from '../game/state';
import { D } from '../ui/dom';
import { hideHint } from '../ui/hud';
import { clearSub, dropLines, miraSay, showSub } from '../ui/text';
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
    setDust(0);
    sweepTracks(OLD_TRACKS.swept);
    blowPrints(OLD_TRACKS.swept, B.pos.x, B.pos.z);
    D.flash.style.opacity = '0';
    B.tilt = 0;
  }
  OP.cineCam = null;
  S.phase = 'reward';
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
  OP.cineCam = { pos: V(Math.sin(ca) * T.camDist, r0 + 3.2, Math.cos(ca) * T.camDist), look: V(0, r0 + 3.9, 0) }; // her tip is in the picture: there the dust begins to fall; the workbench stands beside her fire, not before it
  await seenDelay(T.before);
  if (left()) return;
  await miraSay(['イグナイター、接続確認。', '……点火シーケンス、開始。'], 60, { beat: true });
  await seenDelay(0); // her lines may have run out behind another app: the countdown waits until it is seen
  if (left()) return;
  cueMusic('fire'); // the low strings under the countdown; the motif opens with the flame and comes home with the hop
  for (const n of ['3', '2', '1']) {
    showSub(n + '……');
    countdown(n === '1');
    await seenDelay(T.count);
    if (left()) return;
  }
  clearSub();
  ignite.on = true;
  ignite.t = 0;
  roar(T.roar);
  B.tilt = 1;
  const fl = D.flash;
  if (!RM) {
    fl.style.transition = 'opacity .15s ease-out';
    fl.style.opacity = '.45';
    setTimeout(() => {
      fl.style.transition = 'opacity 1.6s ease';
      fl.style.opacity = '0';
    }, 180);
  }
  await seenDelay(T.burn);
  if (left()) return;
  ignite.on = false;
  ignite.off = 1.1;
  await seenDelay(T.sputter);
  if (left()) return;
  // a hop for joy
  B.vy = 2.2;
  B.ground = false;
  B.air = 0;
  cue('joy');
  await miraSay(['……動いた。', '動いたよ、ボルト！'], 60, { beat: true });
  await seenDelay(T.after);
}
