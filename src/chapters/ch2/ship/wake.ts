// 2-3 `prints2`: the tap that opens his eyes, his boots fall into the old prints, he turns round once and sees how far they go
// (docs/design/ch2-parts/south.md 2). Nobody says whose they are. No goal, no arrow.
import { pianoNotes } from '../../../audio/music';
import { cue } from '../../../audio/sfx';
import { B, gaze, turnBolt } from '../../../actors/bolt';
import { pace } from '../../../actors/controller';
import { cam } from '../../../camera/state';
import { zoomCam } from '../../../camera/rig';
import { BED, WAKE as W } from '../../../config/ch2-ship';
import { MOVE } from '../../../config/tuning';
import { lerp, rad, smooth } from '../../../core/math';
import { glowSprite } from '../../../core/three-helpers';
import { requestSave } from '../../../game/save';
import { OP, S, isPaused, reduced } from '../../../game/state';
import { scene } from '../../../render/renderer';
import { scenes } from '../../../ui/watch';
import { runSequence, started } from '../../../story/sequencer';
import { pdelay } from '../../../story/timing';
import { D } from '../../../ui/dom';
import { sayLine, voice } from '../../../ui/mira-voice';
import { goOn, mayAnswer, mline } from '../../../ui/text';
import { darkWord, veil } from '../../../ui/movie-ui';
import { robotView } from '../../../ui/robot-view';
import { dropDeepPrints, makeDeepPrints, showDeepPrints } from '../../../world/deep-print';
import { oldFit, onFitStep, resetFit, stepFit, type Fit } from '../../../world/old-fit';
import { oldBack } from '../../../world/old-way';
import { setGauge } from '../../../world/ship-gauge';
import { heightAt } from '../../../world/terrain';
import { rowPrints } from '../../../world/valley-rows';
import type { Station } from '../station';
import { lieThere, putBolt } from './bed';
import { bootPlace, stoodIn } from './boot-place';
import { SAY, WAKE } from './lines';

/** Kept in the save among the scenes that have begun: his eyes were open already when the game was closed. */
const OPENED = 'c2-wake';

let run = 0;
/** What he does until he turns round: how many steps fell in, how far he has gone; look: call it when it is time. */
const walk = { on: false, fits: 0, far: 0, x: 0, z: 0, still: 0, look: null as (() => void) | null };
/** 0: he walks as slowly as he woke .. 1: as always */
let ease = 1, easing = false;

/* ---------- a tap, or any key ---------- */
let opened: (() => void) | null = null;
const press = (e: Event): void => {
  if (e instanceof KeyboardEvent && (e.repeat || ['Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
  if (!isPaused()) opened?.();
};
function listen(on: boolean): void {
  const f = on ? 'addEventListener' : 'removeEventListener';
  window[f]('pointerup', press, true);
  window[f]('keydown', press, true);
}
// that tap opens his eyes and asks for nothing else: no small button comes up with it
scenes.push({ on: () => opened !== null, quiet: () => true });
let breathing: Animation | null = null;
async function theTap(no: number): Promise<void> {
  veil(1, 0);
  await pdelay(W.dark * 1000, W.dark * 1000);
  if (no !== run) return;
  const tapped = new Promise<void>((r) => (opened = r));
  darkWord(WAKE.tap);
  listen(true);
  void pdelay(W.breathes * 1000, W.breathes * 1000).then(() => {
    // it is not the end: the words breathe, slowly
    if (no === run && opened) breathing = D.stage.querySelector('.mv-word')?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.45)' }, { filter: 'brightness(1)' }], { duration: 4000, iterations: Infinity, easing: 'ease-in-out' }) ?? null;
  });
  await tapped;
  quietTap();
}
function quietTap(): void {
  opened = null;
  listen(false);
  breathing?.cancel();
  breathing = null;
  darkWord(null);
}

/* ---------- his eyes open: first through them, then from behind ---------- */
async function theEyes(no: number): Promise<void> {
  Object.assign(cam, { fp: true, yaw: rad(W.lookYaw), fpPitch: W.lookPitch });
  OP.snap = true;
  robotView.wake({ title: WAKE.name, word: WAKE.again, rows: ['視界', '腕', '足', '電池'], shy: 3 });
  robotView.after(reduced() ? 200 : 2820, () => cue('peep'));
  cue('eyesOpen');
  veil(0, 0.2);
  await pdelay(W.eyes * 1000, 3600);
  if (no === run) robotView.off();
}
/** He stands on his feet where he lay, the ship before him, and we behind him. */
function standUp(): void {
  putBolt(BED.x, BED.z, Math.PI);
  B.lids = null;
  Object.assign(cam, { fp: false, yaw: 0, pitch: 0.2, dist: 7 });
  OP.snap = true;
  OP.lock = false;
  OP.tween = OP.cineCam = null;
}

/* ---------- his steps ---------- */
const onStep = (_f: Fit, nth: number): void => {
  if (!walk.on) return;
  walk.fits++;
  cue('fitStep', { level: 0.9 });
  if (nth % 2 === 0) pianoNotes(`0 ${W.tune[(nth / 2 - 1) % W.tune.length]!}.${W.touch}`);
};
function stepWalk(rdt: number): void {
  if (!walk.on || S.phase !== 'play') return;
  const d = Math.hypot(B.pos.x - walk.x, B.pos.z - walk.z);
  walk.x = B.pos.x;
  walk.z = B.pos.z;
  if (d < 1) walk.far += d;
  walk.still = d > 0.002 || B.moveAmt > 0.02 ? 0 : walk.still + rdt;
  // the scene waits for her words, unless he is about to leave the old soil
  const due = walk.fits >= W.fits || walk.far >= W.far, last = B.pos.z < W.last && Math.abs(B.pos.x) < 12;
  if (walk.look && ((due && mayAnswer()) || last)) walk.look();
}

/* ---------- a low glint along the old prints, for whoever stands still ---------- */
const glint = glowSprite('#ffdca0', 0.5, 0);
glint.visible = false;
let glintT = -1;
function stepGlint(rdt: number): void {
  const G = W.glint;
  if (walk.on && walk.still > G.still) {
    walk.still = G.still - G.again; // and again
    glintT = 0;
    if (!glint.parent) scene.add(glint);
  }
  if (glintT < 0) return;
  glintT += rdt;
  const u = glintT / G.secs, near = oldBack.reduce((a, p, i) => (Math.abs(p.z - B.pos.z) < Math.abs(oldBack[a]!.z - B.pos.z) ? i : a), 0);
  const p = oldBack[Math.max(0, Math.round(near - (G.long * smooth(0, 1, u)) / 0.1))]!;
  glint.visible = u < 1 && p.z > 26;
  glint.position.set(p.x, heightAt(p.x, p.z) + 0.07, p.z);
  glint.scale.set(1.5, 0.34, 1);
  glint.material.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, u));
  if (u >= 1) glintT = -1;
}

/* ---------- he stops, looks under his boot, and turns round ---------- */
/** Where his left boot stands in an old print, near where he is, on soil the fire has not blown clean. */
export function footPlace(x: number, z: number): { x: number; z: number; face: number } {
  const z0 = Math.min(W.from, Math.max(W.to, z));
  let best = null as { x: number; z: number; face: number } | null, least = 1e9;
  rowPrints('back').forEach((p) => {
    if (p.z < W.to - 0.4 || p.z > W.from + 0.4) return;
    const way = oldBack.reduce((a, q) => ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (a.x - p.x) ** 2 + (a.z - p.z) ** 2 ? q : a), oldBack[0]!);
    const side = (p.x - way.x) * -way.dz + (p.z - way.z) * way.dx, face = Math.atan2(-way.dx, -way.dz), d = Math.hypot((p.x - x) * 0.5, p.z - z0);
    if (side > 0 || d >= least) return; // the left ones only
    least = d;
    best = stoodIn(p, face);
  });
  return best ?? { x: BED.x, z: z0, face: Math.PI };
}
const from = (f: number, x: number, y: number, z: number): { x: number; y: number; z: number } => {
  const wx = B.pos.x + x * Math.cos(f) + z * Math.sin(f), wz = B.pos.z - x * Math.sin(f) + z * Math.cos(f);
  return { x: wx, y: heightAt(wx, wz) + y, z: wz };
};
let boot = -1; // s into the picture of his boot
async function lookBack(): Promise<void> {
  const at = footPlace(B.pos.x, B.pos.z);
  walk.on = false;
  goOn(); // she has been heard
  await runSequence({ id: 'c2-prints', skipFirst: true, movie: true, checkpoint: false }, async (q) => {
    const T = W.boot, K = W.back;
    const old = bootPlace();
    putBolt(old.x, old.z, old.face);
    showDeepPrints(old.prints);
    zoomCam(T.fov, 0);
    q.shot(from(old.face, ...T.eye), from(old.face, ...T.look), { cut: true });
    boot = 0;
    await q.hold(T.down[1] * 1000 - 120);
    cue('fitStep', { level: 1 }); // it fits
    await q.hold((T.secs - T.down[1]) * 1000 + 120);
    boot = -1;
    B.boot = 0;
    dropDeepPrints();
    putBolt(at.x, at.z, at.face);
    // over his shoulder to the south; he turns as we do. No sound at all
    const south = at.face - Math.PI;
    zoomCam(K.fov, 0);
    q.shot(from(south, ...K.eye), from(south, ...K.look), { cut: true });
    turnBolt(south);
    await q.hold((K.turn + K.still) * 1000);
    void q.say(SAY.mountain).then(() => {}, () => {});
    await q.hold(300);
    await q.until(() => !voice.busy && !mline.busy);
    B.tilt = K.tilt;
    await q.hold(K.after * 1000);
  });
  boot = -1;
  dropDeepPrints();
  zoomCam(null, 0);
  // he goes on to the ship, watched or not
  putBolt(at.x, at.z, at.face);
  Object.assign(cam, { fp: false, yaw: at.face - Math.PI, pitch: 0.2, dist: 7 });
  OP.snap = true;
}

function tidy(): void {
  quietTap();
  robotView.off();
  resetFit();
  const i = onFitStep.indexOf(onStep);
  if (i >= 0) onFitStep.splice(i, 1);
  walk.on = false;
  walk.look = null;
  easing = false;
  pace.k = 1;
  boot = glintT = -1;
  dropDeepPrints();
  glint.visible = false;
  B.lids = gaze.at = null;
  B.boot = 0;
  OP.lock = false;
  zoomCam(null, 0);
  D.stage.classList.remove('movie');
}

export const printsStation: Station = {
  at: 'prints',
  ownAsk: true,
  async enter(fresh) {
    const no = ++run;
    tidy();
    if (fresh) started.delete(OPENED);
    setGauge({ percent: 3, small: true, big: false });
    S.phase = 'cine';
    OP.lock = true;
    OP.cineCam = null;
    D.lids.classList.add('open');
    lieThere();
    B.lids = 0;
    if (!started.has(OPENED)) {
      D.stage.classList.add('movie');
      Object.assign(cam, { fp: true, yaw: rad(W.lookYaw), fpPitch: W.lookPitch });
      await theTap(no);
      if (no !== run) return;
      makeDeepPrints(bootPlace().prints);
      started.add(OPENED);
      requestSave();
      await theEyes(no);
      if (no !== run) return;
      D.stage.classList.remove('movie');
      standUp();
      void sayLine({ text: SAY.morning, prio: 'story' });
    } else {
      makeDeepPrints(bootPlace().prints);
      standUp();
      veil(0, 0.6);
    }
    S.phase = 'play';
    oldFit.on = true;
    onFitStep.push(onStep);
    pace.k = W.walk / MOVE.run;
    ease = 0;
    Object.assign(walk, { on: true, fits: 0, far: 0, x: B.pos.x, z: B.pos.z, still: 0 });
    await new Promise<void>((r) => (walk.look = r));
    walk.look = null;
    if (no !== run) return;
    await lookBack();
    if (no !== run) return;
    easing = true;
    await pdelay(W.rest * 1000, W.rest * 1000);
  },
  leave() {
    run++;
    walk.look?.(); // whoever waits goes on, sees that the run is another, and ends
    opened?.();
    tidy();
  },
  update(rdt) {
    stepFit(rdt);
    stepWalk(rdt);
    stepGlint(rdt);
    if (easing && ease < 1) {
      ease = Math.min(1, ease + rdt / W.ease);
      pace.k = lerp(W.walk / MOVE.run, 1, smooth(0, 1, ease));
    }
    if (boot >= 0) {
      const T = W.boot;
      boot += rdt;
      B.boot = smooth(T.up[0], T.up[1], boot) * (1 - smooth(T.down[0], T.down[1], boot));
    }
  },
  goal: () => null,
  hint: () => null,
  calm: () => S.phase === 'play' && walk.on,
};
