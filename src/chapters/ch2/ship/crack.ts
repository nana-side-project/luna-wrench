// 2-4, its beginning: something low on her shaded side is cold. His lamp comes on by itself in her shadow, he finds the crack by its frost,
// and closes it with a plate and six blows (docs/design/ch2-parts/south.md 3). It never asks for iron.
import { cue } from '../../../audio/sfx';
import { B, gaze } from '../../../actors/bolt';
import { cam } from '../../../camera/state';
import { CRACK as C, CRACK_WORK, PATCH } from '../../../config/ch2-ship';
import { lerp, smooth } from '../../../core/math';
import { activate, progress, puzzleState, solve } from '../../../game/chapters';
import type { ChapterPuzzle } from '../../../game/puzzle';
import { G, OP, S } from '../../../game/state';
import { actHooks } from '../../../input/controls';
import { place } from '../../../story/mend-score';
import { play } from '../../../story/mending';
import { D } from '../../../ui/dom';
import { setAction, type ActionLabel } from '../../../ui/hud';
import { sayLine } from '../../../ui/mira-voice';
import { goOn, mline } from '../../../ui/text';
import { headlamp, resetHeadlamp, stepHeadlamp } from '../../../world/headlamp';
import { callOut, facing, lightWindows, resetWindows, swellWindows } from '../../../world/mira-lights';
import { oldFit, resetFit, stepFit } from '../../../world/old-fit';
import { setGauge } from '../../../world/ship-gauge';
import { showPieces } from '../../../world/ship-mend';
import { BY_STATION, openPicture, type Station } from '../station';
import { putBolt } from './bed';
import { crackPlay } from './crack-play';
import { crackAt, crackLook, putPlate, showCrack, stepCrack, stopFrost } from './crack-thing';
import { CRACK, SAY } from './lines';

const KEY = 'c2-crack';
export const crackPuzzle: ChapterPuzzle = {
  key: KEY,
  title: CRACK.title,
  requires: [BY_STATION],
  goal: () => CRACK.goal,
  hints: { lines: [...CRACK.hints], profile: 'short' },
  anchor: () => crackAt(),
  save: () => ({ closed: puzzleState(KEY) === 'solved' }),
  // in every later station of a save the plate is on her, and the gauge has its small flame
  load: (d) => {
    showCrack((d as { closed?: unknown } | null)?.closed === true ? 'closed' : 'none');
    setGauge({ percent: 3, small: true, big: false });
  },
};

let run = 0;
/** It has come to its end: the south goes on in the same picture, and his lamp with it. */
let over = false;
/** He looks for it; found: the press that begins the work. lost: s without coming near. */
const seek = { on: false, lost: 0, called: false, found: null as (() => void) | null };
const stand = (): { x: number; z: number } => place(...C.stand);
/** One question for the word on the screen and for the press: where it says 「直す」, he mends. */
export const mayMend = (): boolean => {
  if (!seek.on || !seek.found || S.phase !== 'play' || !B.ground || G.holdKind) return false;
  const s = stand();
  return Math.hypot(B.pos.x - s.x, B.pos.z - s.z) <= C.reach;
};
const LABEL: ActionLabel = { verb: 'mend', say: CRACK.mend };
let offered = false;
function offer(on: boolean): void {
  if (on === offered) return;
  offered = on;
  setAction(on ? LABEL : null);
}
function press(): boolean {
  if (!mayMend()) return false;
  offer(false);
  goOn(); // her line has been heard: he is there already
  seek.found!();
  return true;
}

/** Her windows over the place breathe. No arrow. */
function callHim(): void {
  if (!seek.called) lightWindows(facing(crackAt(), 1), 0.6);
  seek.called = true;
  callOut(1);
}

/** The plate and the blows, to the picture after them. False: something else has begun. */
function theWork(): Promise<boolean> {
  const no = run, blows = PATCH.off.length - 1;
  let quiet = false;
  S.p = 4;
  const p = crackPlay();
  const done = (): void => {
    if (no !== run) return;
    showCrack('closed');
    solve(KEY);
  };
  // the crack stays, dark behind the plate, until the last blow: only then is it closed
  return play(p, {
    seat: () => {},
    sing: () => {
      stopFrost();
      swellWindows(0.8, 1.2);
    },
    settle: done,
    still: () => no === run,
    each: (t, c) => {
      const [from, up] = PATCH.lifts, k = smooth(from, up, t);
      let n = 0;
      while (n < blows && t >= c.at[n + 1]!) n++;
      const since = n ? t - c.at[n]! : 0, left = smooth(0, 0.5, t - c.left);
      const off = lerp(n ? lerp(PATCH.off[n - 1]!, PATCH.off[n]!, smooth(0, 0.05, since)) : PATCH.off[0], 0, left);
      showPieces({ patch: t > from || left > 0 }); // the rivets come with the blows
      const out = off + PATCH.far * (1 - k), low = -PATCH.low * (1 - k);
      putPlate(out, low, 0.05 * smooth(0, PATCH.off[2], off));
      if (n === blows && !quiet) {
        quiet = true;
        stopFrost();
      }
      return { at: crackAt(0.06 + out, PATCH.palm[1] + low, PATCH.palm[0]), k: smooth(from - 0.4, from, t) * (1 - smooth(0.12, 0.6, t - c.at[3]!)) * (1 - smooth(0, 0.3, t - c.left)) };
    },
  });
}
function tidy(): void {
  seek.on = false;
  seek.found = null;
  seek.lost = 0;
  seek.called = false;
  offer(false);
  setAction(null);
  actHooks.down = () => false;
  actHooks.up = () => {};
  gaze.at = null;
}
function rest(): void {
  // one step back from her, with the closed place before him
  const at = place(...CRACK_WORK.end), c = crackAt();
  putBolt(at.x, at.z, Math.atan2(c.x - at.x, c.z - at.z));
  S.phase = 'cine';
  over = true;
}

export const crackStation: Station = {
  at: 'crack',
  async enter(fresh) {
    const no = ++run;
    over = false;
    tidy();
    D.lids.classList.add('open');
    setGauge({ percent: 3, small: true, big: false });
    oldFit.on = true;
    headlamp.mode = 'auto';
    if (!fresh && puzzleState(KEY) === 'solved') {
      showCrack('closed');
      rest();
      openPicture();
      return;
    }
    showCrack('open');
    activate(KEY);
    if (!fresh) {
      const [x, z] = C.from;
      putBolt(x, z, Math.atan2(-x, -z));
      Object.assign(cam, { fp: false, yaw: Math.atan2(x, z), pitch: 0.16, dist: 7 });
      OP.snap = true;
      OP.tween = OP.cineCam = null;
    }
    OP.lock = false;
    S.phase = 'play';
    openPicture();
    const found = new Promise<void>((r) => (seek.found = r));
    actHooks.down = press;
    actHooks.up = () => {};
    seek.on = true;
    void sayLine({ text: SAY.cold, prio: 'story' });
    await found;
    if (no !== run) return;
    seek.on = false;
    seek.found = null;
    if (seek.called) resetWindows();
    progress(KEY);
    const whole = await theWork();
    if (no !== run || !whole) return;
    S.phase = 'cine';
    Object.assign(cam, { pitch: 0.05, dist: 5 }); // near enough to see the plate over his head
    gaze.at = crackAt();
    await sayLine({ text: SAY.mended, prio: 'story' });
    if (no !== run) return;
    gaze.at = null;
    rest();
  },
  leave() {
    run++;
    seek.found?.(); // whoever waits goes on, sees that the run is another, and ends
    if (seek.called) resetWindows();
    tidy();
    if (crackLook() === 'open' || puzzleState(KEY) !== 'solved') showCrack('none');
    resetFit();
    if (!over) resetHeadlamp();
    over = false;
  },
  update(rdt) {
    stepFit(rdt);
    const was = headlamp.k;
    stepHeadlamp(rdt);
    if (was === 0 && headlamp.k > 0) cue('headlampOn');
    const s = stand(), near = Math.hypot(B.pos.x - s.x, B.pos.z - s.z);
    stepCrack(rdt, near);
    offer(mayMend());
    if (!seek.on || S.phase !== 'play') return;
    // the clock of who is lost: it runs while nobody speaks and he is not before it
    seek.lost = near < C.reach || mline.busy ? Math.min(seek.lost, C.lost - 3) : seek.lost + rdt;
    if (seek.lost >= C.lost) {
      seek.lost = C.lost - C.again;
      callHim();
    }
  },
  goal: () => (puzzleState(KEY) === 'active' ? CRACK.goal : null),
  hint: () => null,
  calm: () => false,
};
