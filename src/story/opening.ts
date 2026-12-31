// The first three minutes: an alarm in the dark, the impact, Bolt opening his eyes, sitting up, the view leaving his
// eyes, the walk to the rocket (and the first jump), two whacks that bring the power back, Mira's first word,
// turning round to see Earth, the title, and the broken photo that starts puzzle 1.
import { NIGHT, OPENING as O } from '../config/tuning';
import { RM } from '../core/env';
import { azOf, ED2, OPENING_START, RABBIT, SKIP_START } from '../world/layout';
import { heightAt } from '../world/terrain';
import { rad } from '../core/math';
import { burning, cue, endLampChord, hush, impact, lampChord, rumble } from '../audio/sfx';
import { cueMusic, hushMusic } from '../audio/music';
import { col, V } from '../core/three-helpers';
import { applyPower, flicker, rocket } from '../world/rocket';
import { shipPose } from '../world/ship-pose';
import { LAMP } from '../world/lamp';
import { dust, emit } from '../fx/particles';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { craneOut, releaseCine, zoomCam } from '../camera/rig';
import { SPACE_SHOTS } from '../config/space';
import { LANDING_SHOTS } from '../config/landing';
import { landingReady, landingShot, leaveLanding } from '../world/landing';
import { leaveSpace, spaceReady, spaceShot } from '../world/space';
import { G, OP, S, reduced, setPaused } from '../game/state';
import { keys, touch } from '../input/controls';
import { D } from '../ui/dom';
import { showPhoto } from '../ui/cards';
import { hideCue, hideHint, renderGoal, showCue, showHint } from '../ui/hud';
import { clearSub, say } from '../ui/text';
import { veil } from '../ui/movie-ui';
import { lightWindows, resetWindows } from '../world/mira-lights';
import { endShot, firstWord, shipView } from './first-word';
import { leaveNight, showNight } from './night-passes';
import { speechReset } from './speech';
import { earthSight, sitUpSight, tiltSight, wakeSight } from './bolt-sight';
import { robotView } from '../ui/robot-view';
import { scenes } from '../ui/watch';
import { OPSKIP, opCtl, opHold, opWait, step, until } from './timing';

/** Bolt makes a wrench strike, facing the rocket. */
function strike(): void {
  B.face = Math.atan2(-B.pos.x, -B.pos.z);
  B.strikeT = 0;
  B.struck = false;
}

/** What is seen before the crash is over, or never was: his closed eyes again. */
function shutEyes(): void {
  leaveSpace();
  leaveLanding();
  leaveNight();
  endLampChord(0.4);
  veil(0, 0);
  D.lids.hidden = false;
}

/** The ship on her way, all windows lit; then the same ship dark, turning end over end. `false`: this device cannot show it, and it stays black. */
async function flight(over: () => boolean): Promise<boolean> {
  veil(1, 0);
  const up = await spaceReady(over);
  if (over()) throw OPSKIP;
  if (!up) {
    veil(0, 0);
    return false;
  }
  D.lids.hidden = true; // he does not dream it: it is seen from outside
  spaceShot('O1');
  lampChord(2.4, 5); // very low: only her deepest voices
  veil(0, O.flightIn / 1000);
  await step(opHold(SPACE_SHOTS.O1.secs * 1000 - O.flightOut));
  endLampChord(0.5); // her voices go with her light
  veil(1, O.flightOut / 1000);
  await step(opHold(O.flightOut + 120));
  void landingReady(); // the plain's shaders, behind this short black: neither before the first picture nor at the cut to the plain
  spaceShot('O2');
  veil(0, 0.35);
  return true;
}
/** He lies there. A light goes, a night passes, the light comes back; then his eyes are still shut. */
async function nightPasses(): Promise<void> {
  const { dark, dusk, dawn, secs } = NIGHT;
  await step(opHold(dark[0]));
  D.lids.hidden = true; // seen from outside again
  veil(1, 0);
  showNight();
  veil(0, 0.3);
  await step(opHold(dusk[0] * 1000));
  cue('nightfall');
  await step(opHold((dawn[0] - dusk[0]) * 1000));
  cueMusic('dawn');
  await step(opHold((secs - dawn[0]) * 1000));
  veil(1, 0.15);
  await step(opHold(180));
  shutEyes();
  await step(opHold(dark[1] - 180));
}
/** Over the plain, behind Bolt and above him: the ship he saw lies there, and the black streaks run from her. */
function overview(): { pos: ReturnType<typeof V>; look: ReturnType<typeof V> } {
  const o = O.overview, d = Math.hypot(B.pos.x, B.pos.z), ux = B.pos.x / d, uz = B.pos.z / d; // from the ship to Bolt; to his right: (uz, -ux)
  const at = (back: number, right: number, up: number): ReturnType<typeof V> => V(B.pos.x + ux * back + uz * right, B.pos.y + up, B.pos.z + uz * back - ux * right);
  return { pos: at(o.back, o.right, o.up), look: at(-o.ahead, o.aim, -o.below) };
}

/** Set the scene for the opening: Bolt lying on his back far from the rocket, seen through his eyes, power off. */
export function primeOpening(): void {
  S.phase = 'cold';
  D.stage.classList.add('op');
  D.cold.hidden = false;
  shutEyes();
  zoomCam(null, 0);
  D.lids.classList.remove('open', 'peek');
  B.pos.set(OPENING_START.x, 0, OPENING_START.z);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  B.face = Math.atan2(-B.pos.x, -B.pos.z);
  B.lie = B.lieTarget = 1;
  cam.fp = true;
  cam.fpPitch = 1.15;
  cam.yaw = rad(165);
  cam.pitch = 0.22;
  cam.dist = 7;
  OP.lock = true;
  applyPower(0);
  shipPose(0);
  resetWindows();
  speechReset();
  D.photo.hidden = true;
  D.keys.hidden = true;
  D.touch.hidden = true;
}

/** He asks for something: the eyes, the walk, the two whacks. In all the rest the player watches. */
const turn = { yours: false };
scenes.push({ on: () => S.phase === 'op' && !turn.yours, leave: () => finishOpening(true) });

let run = 0;
export async function runOpening(): Promise<void> {
  const mine = ++run, away = (): void => setPaused('away', document.hidden);
  opCtl.skip = turn.yours = false;
  S.phase = 'op';
  D.skip.hidden = false;
  document.addEventListener('visibilitychange', away); // as a movie, it waits for whoever looks away
  away();
  try {
    const outside = await flight(() => opCtl.skip || mine !== run); // skipped, or skipped and begun again
    await step(opWait(outside ? O.dark : O.start));
    cue('alarm');
    await step(say('ケイコク……ケイコク……', 85, 0, { who: 'ship', blocks: ['ケイコク……', 'ケイコク……'] }));
    // down on the real plain, from the ground: out of the sky and over us. When the plain is not ready, she goes on turning
    const plain = outside && (await landingReady(O.plainLate, () => opCtl.skip || mine !== run));
    await step(Promise.resolve());
    if (plain) {
      const l0 = LANDING_SHOTS.L0;
      clearSub();
      landingShot('L0');
      burning(l0.burn, 0.6);
      for (const [at, , , , level] of l0.gas) cue('gas', { at, level });
      await step(opHold(O.plainFirst));
    } else rumble(3.4);
    const last = 'ショウトツ マデ……ザザッ……3、2……', count = last.indexOf('3');
    // the picture goes with the count; with reduced motion the line stands there whole, and it goes after it
    await step(say(last, 80, 0, { who: 'ship', blocks: ['ショウトツ ', 'マデ……', 'ザザッ……', '3、', '2……'], steady: true, onChar: (i) => { if (outside && i === count && !reduced()) veil(1, O.flightLast / 1000); } }));
    if (outside) {
      veil(1, 0);
      shutEyes();
    }
    impact();
    clearSub();
    if (outside) await nightPasses();
    else await step(opWait(O.afterImpact));
    OP.actLabel = '目を開ける';
    OP.touchOK = false;
    showCue(touch.mode ? '画面をタップして　目を開ける' : '<kbd>E</kbd>　目を開ける');
    OP.press = false;
    turn.yours = true;
    await step(until(() => OP.press));
    turn.yours = false;
    hideCue();
    wakeSight(); // drawn over the lids below, which open unseen behind it
    D.canvas.classList.add('blur');
    D.lids.classList.add('peek');
    cue('eyesOpen');
    await step(opWait(O.peek));
    D.lids.classList.remove('peek');
    await step(opWait(O.peekGap));
    D.lids.classList.add('open');
    await step(opWait(O.lidsOpen));
    D.canvas.classList.remove('blur');
    await step(opWait(O.afterEyes));
    // sit up: still in Bolt's eyes, the gaze comes down from the stars to the horizon
    B.lieTarget = 0;
    cue('getUp');
    sitUpSight();
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * 6.28, v = 0.3 + Math.random() * 1.2;
      emit(dust, B.pos.x + Math.cos(a) * 0.5, B.pos.y + 0.3, B.pos.z + Math.sin(a) * 0.5, Math.cos(a) * v, 0.4 + Math.random() * 1.2, Math.sin(a) * v, 2 + Math.random() * 1.5, 0.78, 0.74, 0.68);
    }
    OP.tween = { from: { fpPitch: cam.fpPitch }, to: { fpPitch: 0.03 }, t0: performance.now(), dur: RM ? 400 : O.sitUp };
    await step(opWait(O.afterSitUp));
    // the rocket's beacon, far off: Bolt tilts his head
    B.tilt = 1.2;
    cue('huh');
    tiltSight();
    // ... and looks closer
    const z = O.zoom;
    await step(opWait(z.wait));
    zoomCam(z.fov, z.in);
    OP.tween = { from: { fpPitch: cam.fpPitch }, to: { fpPitch: z.pitch }, t0: performance.now(), dur: RM ? 1 : z.in };
    await step(opHold(z.in + z.hold));
    zoomCam(null, z.out);
    await step(opWait(O.tilt - z.wait - z.in - z.hold));
    // leave his eyes: the view rises out of his head, high over the plain, and comes down behind him
    const v = O.overview, { pos, look } = overview();
    craneOut(v.rise, pos, look);
    robotView.leave(v.eyes);
    await step(opHold(reduced() ? v.still : v.rise + v.hold));
    releaseCine(v.fall, true);
    await step(opWait(v.fall + 100));
    OP.lock = false;
    OP.canMove = turn.yours = true;
    OP.touchOK = true;
    if (touch.mode) D.touch.hidden = false;
    OP.actLabel = '…';
    showHint(touch.mode ? '左のスティックで、ロケットまで歩こう' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>で、ロケットまで歩こう');
    const p0 = B.pos.clone();
    await step(until(() => Math.hypot(B.pos.x - p0.x, B.pos.z - p0.z) > O.walkHint));
    hideHint();
    OP.watchJump = true;
    OP.jumped = false;
    await step(until(() => Math.hypot(B.pos.x, B.pos.z) < O.rocketReach));
    OP.watchJump = false;
    hideHint();
    // two whacks
    OP.canMove = false;
    keys.clear();
    OP.actLabel = '叩く';
    showHint(touch.mode ? '「叩く」で、パネルを叩く' : '<kbd>E</kbd>　パネルを叩く');
    OP.press = false;
    await step(until(() => OP.press));
    hideHint();
    strike();
    await step(opWait(O.strikeHit));
    flicker();
    await step(opWait(O.betweenWhacks));
    showHint(touch.mode ? 'もう一回「叩く」' : '<kbd>E</kbd>　もう一回、叩く');
    OP.press = false;
    await step(until(() => OP.press));
    hideHint();
    turn.yours = false; // from here to the end of the opening there is nothing to press
    strike();
    await step(opWait(O.strikeHit));
    cue('powerOn');
    rocket.hatchMat.color.copy(col('#ffb35c'));
    rocket.hatchGlow.visible = true;
    await step(opWait(O.hatchOn));
    rocket.pg.visible = true;
    rocket.glassMat.color.copy(col('#ffb35c'));
    await step(opWait(O.portOn));
    LAMP.spot.intensity = LAMP.restIntensity;
    LAMP.lens.color.copy(col('#fff2d8'));
    LAMP.glow.visible = true;
    cue('lamp');
    await step(opWait(O.lampOn));
    applyPower(1);
    OP.actLabel = '…';
    await firstWord();
    // turn around: see Earth through Bolt's eyes
    OP.lock = true;
    cam.fp = true;
    cam.fpPitch = 0;
    const earthFace = Math.atan2(ED2.x, ED2.z);
    OP.tween = { from: { yaw: cam.yaw, fpPitch: 0 }, to: { yaw: rad(345), fpPitch: O.earthPitch }, t0: performance.now(), dur: RM ? 400 : O.earthTurn };
    B.face = earthFace;
    cueMusic('earth');
    earthSight();
    await step(opWait(O.afterTurn));
    cueMusic('title');
    D.title.classList.add('show');
    lightWindows(null, 0.6); // from the three that faced Bolt to three round the whole ship
    await step(opWait(O.title));
    D.title.classList.remove('show');
    await step(opWait(O.afterTitle));
    // after the title: a soft dip to black, then the ship again as at her first word: these lines are hers
    D.canvas.classList.add('dip');
    await step(opWait(O.dip));
    cam.fp = false;
    OP.tween = null;
    B.face = Math.atan2(-B.pos.x, -B.pos.z);
    const leaveShip = shipView(true);
    await step(opWait(O.dipHold));
    D.canvas.classList.remove('dip');
    await step(opWait(O.afterDip));
    await step(say('……カエ……リタイ', 160, 900));
    clearSub();
    // Mira sends the one thing she can: a broken photo
    flicker();
    cue('photo');
    await step(opWait(O.photoDelay));
    D.stage.classList.remove('op');
    D.stage.classList.add('photo-told'); // she sends it, so it is seen while the rest of the screen still waits (styles/watch.css)
    showPhoto(true);
    await step(opWait(O.afterPhoto));
    await step(say('……ポンプ……ココ……ドコ？', 150, 700));
    clearSub();
    // Bolt looks toward the rabbit rock, and the camera follows his gaze
    B.face = Math.atan2(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z);
    Object.assign(cam, { yaw: -rad(azOf(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z)), pitch: 0.16, dist: 8 });
    leaveShip(O.lookTween);
    await step(opWait(O.afterLook));
    await step(opWait(O.end));
    finishOpening(false);
  } catch (e) {
    if (e !== OPSKIP) throw e;
  } finally {
    document.removeEventListener('visibilitychange', away);
    setPaused('away', false);
  }
}

/** End the opening (at its natural end, or skipped: then Bolt starts beside the rocket facing the rabbit rock). */
export function finishOpening(skipped: boolean): void {
  if (S.opened) return;
  opCtl.skip = true;
  if (skipped) {
    hush();
    hushMusic();
  }
  S.opened = true;
  D.stage.classList.remove('op');
  if (D.stage.classList.contains('photo-told')) {
    D.stage.classList.remove('photo-told');
    D.stage.classList.add('told-over');
    setTimeout(() => D.stage.classList.remove('told-over'), 1300);
  }
  D.skip.hidden = true;
  D.cold.hidden = true;
  shutEyes();
  zoomCam(null, 0);
  robotView.off();
  D.lids.classList.remove('peek');
  D.lids.classList.add('open');
  D.canvas.classList.remove('blur', 'dip');
  D.title.classList.remove('show');
  clearSub();
  hideCue();
  hideHint();
  OP.tween = null;
  OP.pull = null;
  OP.cineCam = null;
  if (skipped) OP.release = null; // else the last way of the view, from the ship to behind him, comes to its end
  endShot();
  resetWindows();
  speechReset();
  S.metRocket = !skipped;
  cam.fp = false;
  OP.lock = false;
  OP.canMove = false;
  OP.watchJump = false;
  G.speaking = 0;
  if (skipped) {
    B.pos.set(SKIP_START.x, 0, SKIP_START.z);
    B.pos.y = heightAt(B.pos.x, B.pos.z);
    B.face = Math.atan2(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z);
    B.lie = B.lieTarget = 0;
    cam.fp = false;
    cam.fpPitch = 0.06;
    cam.yaw = -rad(azOf(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z));
    cam.pitch = 0.18;
    cam.dist = 8;
  }
  applyPower(1);
  showPhoto(skipped);
  S.phase = 'play';
  S.t0 = performance.now();
  renderGoal();
  D.keys.hidden = touch.mode;
  if (touch.mode) D.touch.hidden = false;
  D.canvas.focus();
}
