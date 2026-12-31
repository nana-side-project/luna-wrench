// 「いない席」, puzzle 4 of chapter 4 (docs/design/seat.md). Mira's memory lies on the round wall; walking along it moves it forwards and
// back; in it a seat becomes empty, and at the foot of the pillar something is missing. This file asks one question, when his arms go up:
// does his shadow lie in what is missing? It never says so before, never moves him towards it, and has no wrong answer.
import * as THREE from 'three';
import { V } from '../../../core/three-helpers';
import { B, gaze } from '../../../actors/bolt';
import { cam } from '../../../camera/state';
import { cueMusic, hushMusic } from '../../../audio/music';
import { setCloseRoom, setStill } from '../../../audio/mixer';
import { TICK_NOTES, cue, prepareRound, roomTone } from '../../../audio/sfx';
import { OP, S, reduced } from '../../../game/state';
import { abilities, puzzleState, registerChapter, solve } from '../../../game/chapters';
import { ask, hintCfg } from '../../../game/hints';
import { actHooks, standStill } from '../../../input/controls';
import { placeRing, soundRing } from '../../../ui/movie-ui';
import { D } from '../../../ui/dom';
import { askNear, renderGoal, setAction, type ActionLabel } from '../../../ui/hud';
import { menuHooks } from '../../../ui/menu';
import { clearVoice, sayLine, voicePending } from '../../../ui/mira-voice';
import { clearSub } from '../../../ui/text';
import { PART, PILLAR, STRAP } from '../../../world/round/drawing';
import { CLICK, FALL, LAMPS, Past, bendAt, holeAt, lampAt, outAt, passed, seated, strapAt } from '../../../world/round/past';
import { FIT, ROOM, offBy, offSeat, outward, place2, polar, tooLarge, wrap } from '../../../world/round/plan';
import { enterRound, inRound, round, roundSet, shadowAt, stepRound } from '../../../world/round/set';
import { U } from '../../../world/round/shade';
import { ANSWERS, CLICK as CLICK_WORD, END, MENU, REACH, SAY, TITLE } from './lines';

export const KEY = 'c4-seat';
/** How he comes in: close to the lamp, his shadow a giant beside him. */
const START = { phi: -105, d: 1.35 } as const;
const T = {
  /** the lamp comes up; from when on he can walk */
  dawn: 2.5, free: 1,
  /** the memory begins: once his shadow has changed by a third, or this long after his first step, or after this long at all */
  third: Math.log(4 / 3), after: 8, latest: 14,
  /** the lines begin to be drawn this long after her first word, and need so long */
  draw: 1.4, drawing: 3,
  /** the click waits for her second line, but never longer than this after her first */
  us: 6.5,
  /** her line about his lamp comes so long after the click */
  lamp: 1.2,
  /** the answer: his arms are round it; the lines have joined; her words; the sound comes back; the card */
  held: 0.7, joined: 2.7, words: 4.2, sound: 7.5, card: 9,
  /** with the hole open this long and never close to it, 「ミラに聞く」 stands by his thumb; after so long, near enough is wider */
  lost: 75, wide: 240,
  /** so long at the right place without the press, and the button breathes */
  breathe: 6,
  /** a tap lifts his arms for this long at least */
  tap: 0.75,
} as const;

const past = new Past(FALL);
const run = {
  t: 0, moved: -1, begun: -1,
  /** her second line has begun; he came over the far side and has not seen anything yet */
  us: false, far: false,
  clicked: false, clickT: -1, seatNote: false, saidLamp: false, saidHeld: false,
  /** s since the hole was first open; the nearest he has been; s he has stood right; s he has stood still */
  open: 0, nearest: 99, right: 0, still: 0,
  asked: 0, wide: false, edge: 0,
  /** the button is down; s since it went down; his arms, 0..1, and where they go */
  down: false, press: 99, arms: 0,
  /** s since his shadow took hold; -1: not yet */
  answer: -1, over: false, voiced: false, sounded: false, carded: false,
  creak: 1, noise: 0,
};
const fresh = (): void => {
  Object.assign(run, { t: 0, moved: -1, begun: -1, us: false, far: false, clicked: false, clickT: -1, seatNote: false, saidLamp: false, saidHeld: false, open: 0, nearest: 99, right: 0, still: 0, asked: 0, wide: false, edge: 0, down: false, press: 99, arms: 0, answer: -1, over: false, voiced: false, sounded: false, carded: false, creak: 1, noise: 0 });
  past.at = FALL.from;
  U.uJoin.value = U.uMend.value = U.uHole.value = U.uAll.value = 0;
};
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

/* ---------- what he can do ---------- */
const him = (): { phi: number; d: number } => polar(B.pos.x, B.pos.z);
const open = (): boolean => holeAt(past.at) > 0.9 && run.answer < 0;
function press(): boolean {
  if (!inRound()) return false;
  if (!run.clicked || S.phase !== 'play') return true;
  run.down = true;
  run.press = 0;
  const { phi, d } = him();
  if (open() && B.ground && offBy(phi, d, run.wide) <= 1) takeHold();
  return true;
}
function release(): void {
  run.down = false;
}
/** 「視点」 at the first touch of the button: with a thumb on the stick a browser makes no click of it. */
function eyes(): boolean {
  if (!inRound()) return false;
  if (S.phase !== 'play' || (run.answer >= 0 && run.answer < T.held)) return true;
  cam.fp = !cam.fp;
  if (cam.fp) {
    cam.fpPitch = 0.1;
    // whoever stands looks at the wall, where his shadow is; whoever walks looks where he goes
    if (!round.stick) cam.yaw = outward(him().phi) + Math.PI;
  }
  return true;
}
/** His shadow lies in what was missing: he takes the step or two that are left himself, and holds the pillar. */
function takeHold(): void {
  run.answer = 0;
  const p = place2(FIT.phi, FIT.d);
  round.go = { ...p, secs: T.held - 0.05, t: 0, x0: B.pos.x, z0: B.pos.z };
  round.face = outward(FIT.phi);
  clearVoice();
}
const label = (): ActionLabel => (run.clicked ? { verb: null, say: REACH, quiet: true } : { verb: null });

/* ---------- asking ---------- */
function answer(): string {
  if (!run.clicked) {
    // of what he has not seen yet she says nothing; and afterwards she does not begin again with what she said now
    run.asked = 1;
    return ANSWERS[0];
  }
  const n = run.asked++;
  if (n >= 2) run.wide = true;
  if (n >= 3) run.edge = 6;
  return ANSWERS[Math.min(2, n)]!;
}

/* ---------- the memory ---------- */
const light = U.uLight.value;
const say = (text: string, fits?: () => boolean): void => void sayLine({ text, prio: 'story', fits });
const spot = V(0, 0, 0);
function where(u: number, v: number): { x: number; y: number } {
  const a = u / ROOM.R, q = spot.set(Math.sin(a) * ROOM.R, v, -Math.cos(a) * ROOM.R).project(roundSet().camera);
  return q.z > 1 ? { x: 0.5, y: 0.5 } : { x: Math.max(0.12, Math.min(0.88, (q.x + 1) / 2)), y: Math.max(0.15, Math.min(0.8, (1 - q.y) / 2)) };
}
function stepPast(rdt: number, phi: number, d: number): void {
  const drawn = run.begun >= 0 ? run.t - run.begun - T.draw : -1;
  U.uAll.value = drawn <= 0 ? 0 : reduced() ? smooth(0, 0.3, drawn) : 1;
  U.uDrawn.value = reduced() ? 99 : 0.2 + 11 * smooth(0, T.drawing, drawn) ** 0.9 + (drawn > T.drawing ? 90 : 0);
  // whoever comes over the far side sees the memory from its beginning, and not first when all is over behind his back
  if (Math.abs(phi) > 150) run.far = phi > 0 && !run.clicked;
  else if (phi < 30) run.far = false;
  if (drawn < 0) return;
  // the click waits, for a second at most, until she has said whose memory it is
  const to = run.far ? FALL.from : run.us || run.t - run.begun > T.us ? phi : Math.min(phi, CLICK - 4);
  const was = past.step(to, rdt), now = past.at, heard = run.answer < 0 || run.answer > T.sound;
  for (let n = 1; n < LAMPS; n++) {
    const p = passed(outAt(n) + 0.8, was, now);
    if (p && heard) cue('lampTick', { hz: TICK_NOTES[n - 1], level: p > 0 ? 1 : 0.4 });
  }
  const c = passed(CLICK, was, now);
  if (c && heard) cue('buckle', { level: c > 0 ? 1 : 0.4 });
  if (c > 0 && !run.clicked) {
    run.clicked = true;
    run.clickT = 0;
    soundRing(CLICK_WORD, where(STRAP[0], 1.3));
  }
  if (run.clickT >= 0) {
    run.clickT += rdt;
    if (run.clickT < 2.6) placeRing(where(STRAP[0], 1.3));
    if (run.clickT > T.lamp && !run.saidLamp) {
      run.saidLamp = true;
      if (run.answer < 0) say(SAY.lamp, () => run.answer < 0);
    }
  }
  if (run.saidLamp && !run.saidHeld && now >= FALL.to - 0.01 && !voicePending()) {
    run.saidHeld = true;
    if (run.answer < 0) say(SAY.held, () => run.answer < 0);
  }

  // what is seen follows from the place in time alone
  const sits = seated(now), still = reduced();
  for (let i = 0; i < LAMPS; i++) {
    const on = lampAt(i, now);
    light[PART.lamps + i] = 0.5 + 0.6 * on;
    light[PART.glows + i] = on * (i ? 0.62 : 0.8 + 0.35 * smooth(-60, -20, now));
  }
  // his shadow lies over somebody who sits there: the lines grow warmer, and one low note sounds
  const over = sits > 0.9 ? 1 - smooth(0.6, 1.5, offSeat(phi, d)) : 0;
  light[PART.him] = sits * (1 + 0.55 * over);
  light[PART.seat] = 1 + 0.25 * over;
  light[PART.strap] = 1 - sits;
  if (over > 0.6 && !run.seatNote && run.still > 0.25) {
    run.seatNote = true;
    cueMusic('seated');
  }
  U.uStrap.value = still ? (now > CLICK ? 0.42 : 0) : strapAt(now);
  U.uHole.value = still ? (now > CLICK + 3 ? 1 : 0) : holeAt(now);
  U.uBend.value = bendAt(still ? (now >= 7.5 ? 8 : now >= 3 ? 3 : now >= -3 ? -3 : -20) : now);
}

/* ---------- the pillar groans until something holds it ---------- */
function stepCreak(rdt: number, phi: number, d: number): void {
  const e = offBy(phi, d, run.wide), n = open() ? e : 0;
  // louder the farther off, loudest when his shadow is much too large; silent when it fits; and from the far side of the room hardly heard
  const large = tooLarge(d), far = 1 - 0.75 * smooth(35, 120, Math.abs(wrap(phi - FIT.phi)));
  const loud = n <= 1 ? 0 : Math.min(1, 0.1 + 0.5 * clamp((n - 1) / 3) + (large > 0 ? 0.4 * clamp(large / 0.7) : 0)) * far;
  run.noise += (loud - run.noise) * (1 - Math.exp(-rdt / 0.25));
  // between the click and the end of its bending the past itself creaks, while it moves
  const goes = past.at > -14 && past.at < FALL.to - 0.05 && run.answer < 0 && round.stick ? (past.at < CLICK ? 0.25 : 0.7) : 0;
  const level = Math.max(run.noise, goes);
  run.creak -= rdt;
  if (level > 0.04 && run.creak <= 0) {
    // whoever stands and thinks is not nagged: it grows rarer
    run.creak = (0.16 + Math.random() * 0.4) * (goes ? 1 : 1 + 2.6 * smooth(3, 14, run.still));
    cue('creak', { level: level * (0.7 + 0.5 * Math.random()) });
  }
  U.uShake.value = reduced() || run.answer >= 0 ? 0 : 0.012 * run.noise * (Math.sin(run.t * 18.8) + 0.4 * Math.sin(run.t * 31));
  U.uEnds.value = run.answer >= 0 ? 0 : 0.7 * (1 - clamp((e - 1) / 3.5));
  light[PART.edge] = run.edge > 0 && run.answer < 0 ? Math.min(1, run.edge, 6 - run.edge) * 0.8 * holeAt(past.at) : 0;
  run.edge = Math.max(0, run.edge - rdt);
}

/* ---------- the answer ---------- */
function stepAnswer(rdt: number): void {
  if (run.answer < 0) return;
  const was = run.answer, now = (run.answer += rdt), at = (s: number): boolean => was < s && now >= s;
  // through his own eyes he turns with him
  if (now < T.held && cam.fp) cam.yaw += wrap((outward(FIT.phi) + Math.PI - cam.yaw) * (180 / Math.PI)) * (Math.PI / 180) * Math.min(1, 9 * rdt);
  if (at(T.held)) {
    run.over = true;
    clearSub();
    hushMusic(0.05);
    roomTone(0, 0.05);
    setStill(true, 0.12);
    solve(KEY);
    round.lean = !cam.fp && !round.stick;
  }
  if (reduced()) U.uMend.value = smooth(T.held, T.joined, now);
  else U.uJoin.value = smooth(T.held, T.joined, now);
  if (at(T.words)) say(SAY.you);
  if (at(T.sound)) {
    setStill(false, 3);
    roomTone(0.6, 3);
  }
  if (at(T.sound + 1.1)) cueMusic('after');
  if (at(T.card)) {
    run.carded = true;
    renderGoal();
    D.stage.classList.add('round-end');
  }
}

/* ---------- every frame ---------- */
const look = V(0, 0, 0);
let looks: THREE.Vector3 | null = null;
function update(rdt: number): void {
  if (!inRound()) return;
  stepRound();
  if (S.phase !== 'play') return;
  run.t += rdt;
  round.lamp = smooth(0, reduced() ? 0.3 : T.dawn, run.t - 0.15);
  const { phi, d } = him(), here = round.stick;
  run.still = here || !B.ground ? 0 : run.still + rdt;
  if (here && run.moved < 0) run.moved = run.t;
  if (run.begun < 0 && run.t > T.dawn + 0.4 && (Math.abs(Math.log(d / START.d)) > T.third || (run.moved >= 0 && run.t - run.moved > T.after) || run.t > T.latest)) {
    run.begun = run.t;
    say(SAY.begin);
    say(SAY.us, () => (run.us = true));
  }
  stepPast(rdt, phi, d);
  stepCreak(rdt, phi, d);
  stepAnswer(rdt);

  // his arms: as long as the button is held, a moment at least, and while he holds the pillar, until he is sent on
  run.press += rdt;
  const holds = run.answer >= 0 && run.answer < T.card && !(run.answer > T.held && here), up = holds || ((run.down || run.press < T.tap) && run.answer < 0 && !(here && run.press > 0.25)) || (run.answer >= T.card && run.down && !here);
  run.arms += Math.sign((up ? 1 : 0) - run.arms) * Math.min(Math.abs((up ? 1 : 0) - run.arms), rdt / (up ? 0.6 : 0.4));
  B.hug = run.arms;

  // standing near it he turns to the wall, as someone does who looks at something there; he is never moved
  const e = offBy(phi, d, run.wide);
  if (!round.go) round.face = up && !here ? outward(run.answer >= 0 ? FIT.phi : phi) : run.still > 0.4 && ((open() && e < 1.6) || (seated(past.at) > 0.9 && run.begun >= 0 && offSeat(phi, d) < 1.6)) ? outward(phi) : null;
  // his eyes: at the wall behind his shadow, level
  const near = !here && (up || run.still > 0.5) && U.uAll.value > 0;
  if (near) looks = shadowAt(look).setY(up || round.face !== null ? B.pos.y + 1.75 : 2.2);
  else looks = null;
  gaze.at = looks;

  if (open()) {
    run.open += rdt;
    run.nearest = Math.min(run.nearest, e);
    if (run.open > T.wide) run.wide = true;
    run.right = e <= 1 && !here ? run.right + rdt : 0;
  } else run.right = 0;
  abilities.ask = run.answer < 0 && (abilities.ask || (run.open > T.lost && run.nearest > 1.6) || run.open > T.lost * 2);
  setAction(label());
  D.stage.classList.toggle('round-idle', !run.clicked);
  D.tAct.classList.toggle('round-breath', run.right > T.breathe && !reduced());
}
async function enter(): Promise<void> {
  fresh();
  prepareRound();
  roundSet();
  setCloseRoom(true);
  B.face = outward(START.phi) - 0.9;
  B.hug = 0;
  round.lamp = 0;
  enterRound(START.phi, START.d);
  D.stage.classList.add('in-round');
  askNear(true);
  abilities.ask = false;
  OP.cineCam = null;
  OP.snap = true;
  S.phase = 'play';
  roomTone(1, 4);
  renderGoal();
}
export function registerSeat(): void {
  registerChapter({
    id: 4,
    title: TITLE,
    order: 'free',
    puzzles: [{ key: KEY, title: TITLE, goal: () => (run.carded ? END : { t: '', p: '' }) }],
    goal: () => (run.carded ? END : { t: '', p: '' }),
    begin: enter,
    resume: enter,
    hint: answer,
    update,
  });
  actHooks.down = press;
  actHooks.up = release;
  actHooks.second = eyes;
  // the first second belongs to the lamp; and the few tenths in which he takes hold are his own
  standStill.push(() => inRound() && (run.t < T.free || (run.answer >= 0 && run.answer < T.held)));
  menuHooks.extra.push({
    key: 'seat-ask', name: MENU.ask, on: () => inRound() && run.answer < 0, opts: [['ask', MENU.askNow]], now: () => null, set: () => {
      hintCfg.enabled = true;
      ask();
      return true;
    },
  });
}
export const visit = { run, past, press, release, answer, open, him, off: (): number => offBy(him().phi, him().d, run.wide), solved: (): boolean => puzzleState(KEY) === 'solved', pillar: PILLAR };
