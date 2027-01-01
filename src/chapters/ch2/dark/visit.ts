// The visit to the dark crater, from the rim until light stands in all seven blades (docs/design/dark-crater.md). The place and its light
// are world/dark/; what is said is lines.ts; taking and putting down is carry.ts. This file knows no solution: it hands him the mirrors,
// notes what he has seen for the first time (for words and for whoever is lost, never for a lock), and asks one question of the light:
// do all seven blades stand in it? The two scenes at the old mirror are old-mirror.ts; as a part of the run it is station.ts.
import * as THREE from 'three';
import { lerp, smooth } from '../../../core/math';
import { V, glowSprite } from '../../../core/three-helpers';
import { B, gaze } from '../../../actors/bolt';
import { load as tray, snapLoad } from '../../../actors/bolt-load';
import { cam } from '../../../camera/state';
import { releaseCine, zoomCam } from '../../../camera/rig';
import { CAMERA } from '../../../config/tuning';
import { camera } from '../../../render/renderer';
import { cueMusic, hushMusic } from '../../../audio/music';
import { LIGHT_NOTES, PING_NOTES, craterTone, cue, prepareDark } from '../../../audio/sfx';
import { OP, S, SETTINGS, reduced } from '../../../game/state';
import { abilities, activate, progress, puzzleState, registerChapter, solve } from '../../../game/chapters';
import { ask, hintCfg } from '../../../game/hints';
import { readAside, requestSave, saveCur, writeAside } from '../../../game/save';
import { IN, actHooks, joy, keys, standStill, touch } from '../../../input/controls';
import { runSequence, seqState, skipSequence, type SeqCtx } from '../../../story/sequencer';
import { askNear, glowGoal, hideHint, renderGoal, setAction, showHint, type ActionLabel, type Goal } from '../../../ui/hud';
import { endChapterTitle } from '../../../ui/ability';
import { menuHooks } from '../../../ui/menu';
import { clearVoice, sayLine, voice } from '../../../ui/mira-voice';
import { clearSub } from '../../../ui/text';
import { DARK_TAU, EDGE, HAIL, LANDING, LOST, REST } from '../../../config/ch2-dark';
import { pdelay } from '../../../story/timing';
import { D } from '../../../ui/dom';
import { openPicture } from '../station';
import { setHand } from '../state';
import './dark.css';
import { setSun } from '../../../world/sky';
import { heightAt } from '../../../world/terrain';
import { apart as turnBy, toward } from '../../../world/dark/beams';
import { START as LIGHT, at as spotAt, sees, solveLight, targets, turned, turnedRim, type Lit } from '../../../world/dark/light';
import { DOWN, ORIGIN, PLAN as P, RAD, ROCKS, alongWay, apart, azOf, azOfFace, faceOf, flat, fromWorld, goesDown, groundAt, inIce, keepByGlass, keepIn, stand, toWorld, type P2, type Point, type Spot } from '../../../world/dark/plan';
import { anew, dark, darkSet, enterDark, leaveDark, him, inDark, poseGlasses, setBright, solve as solveNow } from '../../../world/dark/set';
import { BEAMS, U } from '../../../world/dark/shade';
import { PRINT } from '../../../world/dark/things';
import { dust, emit } from '../../../fx/particles';
import { beamBefore, fan, noSand, stepSand, toss } from '../../../world/dark/sand';
import { STANCE, eased, follow, placeOf, ringOf, stanceAt, stepStance, type Stance } from './stance';
import { RIM, BOWL, answerOf, moves, type AskState, type Row } from './ask';
import { bare, besideGlobe, clearOfIce, firstWay, globeAt, putAt, shadowView } from './carry';
import { faceScene, handScene } from './old-mirror';
import { GOAL, HINTS, HOW, HOW_DARK, MENU, SAY, TITLE, UP_AT_GLASS, VEIN_IN_BOWL } from './lines';

export const KEY = 'c2-light';
type Hand = 'A' | 'B' | 'C' | 'G';
/** m from which a thing can be reached; the great mirror is broad, and he looks close to it sooner. */
const REACH = 2.9, reachTo = (w: Hand): number => (w === 'B' ? 3.6 : REACH), ALL = { hold: 0.35 } as const;

const run = {
  /** every sight he has had and every line said, once each */
  seen: {} as Record<string, boolean>,
  hand: null as Hand | null,
  /** s his view has been going to the glass; how far it has turned since the last tick */
  view: 0, tick: 0,
  /** s the stick has been held over */
  pushed: 0,
  slip: false,
  landed: 9, fell: false,
  lost: 0, signs: 0,
  /** how often she was asked about each */
  asked: {} as Partial<Record<Row, number>>,
  /** s he has been at the old mirror without having looked into it (-1: there is no room for that, until he comes anew); s the vein has stood lit; s all seven have */
  face: 0, vein: 0, all: 0,
  /** a throw: s since his arm went back */
  arm: -1, ran: 0,
  /** s his hand has lain on the small mirror before he lifts it (-1: no) */
  grab: -1,
  /** the last scene: 1 it waits for the player's hand, 2 pressed; s of that */
  wish: 0 as 0 | 1 | 2, wished: 0,
  /** s he has pushed on against the far edge of the rim (below 0: he looks back, or has just done so); s since the great mirror last called him who turns the upper one past it */
  edge: 0, call: 0,
  busy: false, over: false,
  /** a soft mark for whoever has asked plainly */
  pin: null as { at: Point; left: number } | null,
  /** the view turns to something she has spoken of: s left of it */
  turn: null as { yaw: number; pitch: number | null; left: number } | null,
  /** a sign of the world that waits, s, until its place is in the picture */
  sign: null as { a: Point; b: Point; secs: number; left: number } | null,
  /** a grain of light that runs down the south blade, or a glint on something: where from, where to */
  glint: null as { a: Point; b: Point; t: number; secs: number; big?: number } | null,
  grain: 0,
};
/** Which visit this is, and whether anything of one is known (else it begins at the beginning). What still waits for something asks whether it is still the same. */
const life = { no: 0, begun: false, over: null as (() => void) | null };
const fresh = (): void => {
  Object.assign(run, { seen: {}, hand: null, view: 0, tick: 0, lost: 0, signs: 0, asked: {}, face: 0, vein: 0, all: 0, arm: -1, grab: -1, wish: 0, wished: 0, edge: 0, call: 0, busy: false, over: false, pin: null, turn: null, sign: null, glint: null });
  looking.left = -1;
  Object.assign(dark, { light: LIGHT(), free: 0, warm: 0, carried: null, cage: 20, hand: null, great: -1, burst: 0, down: null, pull: -1, lift: -1, close: 0, beside: null, calm: 0, noFace: false, aside: false, done: false });
  anew();
};
/** A sight for the first time: whoever had lost his way has found another. True only then. */
function sight(key: string): boolean {
  if (run.seen[key]) return false;
  run.seen[key] = true;
  run.lost = run.signs = 0;
  abilities.ask = false;
  progress(KEY);
  return true;
}
/** Said once, after it was seen, and never while he turns something; what belongs to a moment that has passed is dropped. */
function say(key: string, lines: readonly string[], fits: () => boolean = () => true, late = 0, left = 14, keep = false): void {
  if (run.seen['say:' + key]) return;
  run.seen['say:' + key] = true;
  wait.push({ s: late, lines, fits, left, keep });
}
/** keep: it is said whatever he does meanwhile. */
const wait: { s: number; lines: readonly string[]; fits: () => boolean; left: number; keep: boolean }[] = [];
function stepSay(rdt: number): void {
  for (let i = wait.length - 1; i >= 0; i--) {
    const w = wait[i]!;
    w.s -= rdt;
    w.left -= rdt;
    if (w.s > 0 || (!w.keep && run.hand) || run.busy) {
      if (w.left < 0) wait.splice(i, 1);
      continue;
    }
    wait.splice(i, 1);
    if (w.fits()) for (const text of w.lines) void sayLine({ text, prio: 'story', fits: () => w.keep || (!run.busy && !run.hand) });
  }
}
const spot = (w: Hand): Spot => (w === 'A' ? P.A : w === 'B' ? P.B : dark.light[w]);
const middle = (w: Hand): Point => (w === 'A' ? P.A : w === 'B' ? P.B : spotAt(dark.light[w]));
const world = (p: Spot): P2 => ({ x: ORIGIN.x + p.u, z: ORIGIN.z - p.v });
const v3 = (p: Point): THREE.Vector3 => { const w = toWorld(p); return V(w.x, w.y, w.z); };
const heightHere = (): number => B.pos.y - ORIGIN.y;

/* ---------- a view that goes from one place to the next ---------- */
interface Eye { pos: THREE.Vector3; look: THREE.Vector3 }
const shot = { path: null as Eye[] | null, t: 0, secs: 1 };
const p1 = V(0, 0, 0), l1 = V(0, 0, 0);
const setEye = (pos: THREE.Vector3, at: THREE.Vector3): void => void (OP.cineCam = { pos, look: at, move: { t0: 0, dur: 0, from: pos, fromLook: at } });
/** Along these places in `secs`, softly off and softly in; one place alone is a cut. */
function travel(secs: number, ...path: Eye[]): void {
  Object.assign(shot, { path, t: 0, secs });
  stepShot(0);
}
const spline = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, k: number, o: THREE.Vector3): void => {
  for (const x of ['x', 'y', 'z'] as const) o[x] = 0.5 * (2 * b[x] + (c[x] - a[x]) * k + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * k * k + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * k ** 3);
};
function stepShot(rdt: number): void {
  const p = shot.path;
  if (!p) return;
  shot.t += rdt;
  if (p.length < 2) return setEye(p[0]!.pos, p[0]!.look);
  const x = shot.secs <= 0 ? 1 : Math.min(1, shot.t / shot.secs), u = x * x * x * (x * (x * 6 - 15) + 10) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(u)), n = (j: number): Eye => p[Math.max(0, Math.min(p.length - 1, j))]!;
  spline(n(i - 1).pos, n(i).pos, n(i + 1).pos, n(i + 2).pos, u - i, p1);
  spline(n(i - 1).look, n(i).look, n(i + 1).look, n(i + 2).look, u - i, l1);
  setEye(p1.clone(), l1.clone());
}
const here = (): Eye => {
  const c = darkSet().camera, d = c.getWorldDirection(V(0, 0, 0));
  return { pos: c.position.clone(), look: c.position.clone().addScaledVector(d, 8) };
};
/** Back behind him, easily. */
function back(ms: number): void {
  shot.path = null;
  releaseCine(reduced() ? 0 : ms);
}

/* ---------- a hand on a glass ---------- */
const stick = (): { x: number; y: number } => {
  const k = (a: string, b: string): number => (keys.has(a) || keys.has(b) ? 1 : 0), one = (x: number): number => Math.max(-1, Math.min(1, x));
  return { x: one(joy.x + k('d', 'arrowright') - k('a', 'arrowleft')), y: one(joy.y + k('w', 'arrowup') - k('s', 'arrowdown')) };
};
standStill.push(() => inDark() && (run.hand !== null || run.arm >= 0 || run.grab >= 0 || run.busy || (run.edge < 0 && run.edge > -EDGE.look) || dark.pull >= 0 || shot.path !== null));
const view = { from: null as Eye | null, yaw: 0, up: 0, back: 1, pos: new Float64Array(3), vPos: new Float64Array(3), look: new Float64Array(3), vLook: new Float64Array(3) };
/** Where he stands at it, and how far he still is from there (m east, m north). */
const by = { at: null as Stance | null, turn: 0, off: new Float64Array(2), vOff: new Float64Array(2) };
/** m from the middle of a glass: where he stands if there is room, and the least (his body and its foot want that much). */
const ROOM: Record<Exclude<Hand, 'G'>, readonly [number, number]> = { A: [1.25, 1.06], B: [1.3, 1.06], C: [1, 0.98] };
function standBy(w: Hand): void {
  by.at = null;
  by.turn = 0;
  if (w === 'G') return;
  const m = spot(w), h = groundAt(m.u, m.v);
  const others: [Spot, number][] = ([['A', 1.06], ['B', 1.06], ['C', 0.98], ['G', 0.96]] as const).filter(([k]) => k !== w && dark.carried !== k.toLowerCase()).map(([k, r]) => [spot(k), r]);
  others.push([P.M, 1.28]);
  const p = him();
  by.at = stanceAt(m, p, ringOf(m, ROOM[w][0], ROOM[w][1], (u, v) => {
    const [a, b] = keepByGlass(u, v);
    return stand(u, v) && Math.hypot(a - u, b - v) < 0.02 && !goesDown(u, v) && Math.abs(groundAt(u, v) - h) < 1.3 && Math.hypot(groundAt(u + 0.2, v) - groundAt(u - 0.2, v), groundAt(u, v + 0.2) - groundAt(u, v - 0.2)) < 0.42 && !others.some(([o, r]) => flat(o, { u, v }) < r);
  }));
  if (!by.at) return;
  const to = placeOf(m, by.at);
  by.off.set([p.u - to.u, p.v - to.v]);
  by.vOff.fill(0);
}
/** ... and at once where turning it would bring him in a while: behind it, out of its light. */
function behind(w: Exclude<Hand, 'G'>): void {
  standBy(w);
  if (!by.at) return;
  const n = V(0, 0, 1).applyQuaternion(darkSet().things[w].plate.quaternion), ways = (dark.lit?.legs ?? []).flatMap((l) => (l.self === w ? [l.az] : l.on === w ? [l.az + 180] : []));
  for (let i = 0; i < 300; i++) stepStance(by.at, azOfFace(Math.atan2(-n.x, -n.z)), ways, 1 / 30);
  by.off.fill(0);
}
const azHand = (w: Hand): number => (w === 'A' ? dark.light.A.az : w === 'B' ? dark.light.B.az : w === 'C' ? dark.light.C.az : dark.cage);
function begin(w: Hand): void {
  run.hand = dark.hand = w;
  endChapterTitle(); // whoever goes straight to the glass on the rim reads there what the stick does now
  run.view = 0;
  sight('hand:' + w);
  cam.fp = false;
  shot.path = null;
  view.from = here();
  view.yaw = azHand(w);
  view.up = 0;
  view.back = 1;
  standBy(w);
  cue('mirrorTick');
}
function letGo(): void {
  const w = run.hand;
  if (!w) return;
  run.hand = dark.hand = by.at = null;
  B.vel.set(0, 0, 0); // the step he was taking round the glass does not carry him on, over the lip
  hideHint();
  requestSave();
  if (w === 'B' && noLight() && !dark.carried && !run.seen.lookUp) return lookUp();
  if (w !== 'G') {
    cam.yaw = faceOf(azHand(w)) + Math.PI;
    cam.pitch = w === 'A' ? 0.5 : 0.13; // up here what he has done lies below him
    back(900);
  }
  // the small mirror left in the dark on the floor: once he and the view turn to the great one, which is dark as well
  if (w === 'C' && noLight() && Math.abs(heightHere()) < 2 && !run.seen.lookOver && canSee(P.B)) {
    run.seen.lookOver = true;
    cam.yaw = faceOf(azOf(him(), P.B)) + Math.PI;
    lookAt(P.B, 2.2);
    run.glint = { a: P.B, b: P.B, t: -0.7, secs: 1.2 };
  }
}
const look = { at: null as THREE.Vector3 | null, left: 0 };
const lookAt = (p: Point, secs: number): void => void Object.assign(look, { at: v3(p), left: secs });
/** No light has come down to where it could go on. */
const noLight = (): boolean => !dark.lit?.on.has('B') && !dark.lit?.on.has('M');
/** Nothing stands between his eyes and that place. */
const canSee = (p: Point): boolean => { const q = him(); return sees({ ...q, h: q.h + 2.3 }, p, 1.2); };
/** It lies in the picture, clear of its edge, the strip above and the buttons below. */
const inPicture = (p: Point): boolean => {
  const q = v3(p).project(darkSet().camera), x = (q.x + 1) / 2, y = (1 - q.y) / 2;
  return q.z < 1 && x > 0.05 && x < 0.95 && y > 0.17 && y < 0.9;
};
/**
 * He lets go of the great mirror and no light is on it. From beside it the mirror on the rim, from which all of its light comes, lies over the upper edge of every
 * picture, so whoever leapt before he had turned that one could not find out what is missing by looking. Once in a game, and again only with an answer he has
 * asked for, the view stands low in the frost for two seconds: he looks up, before him the dark glass, over both the one in the sun, and its light passing by.
 * It is a cut: from where he stands a way there would spin. The place is one of three, by the side of the glass he is on, so that he never hides behind it.
 */
const LOOK = {
  secs: 2, least: 0.6, up: 23 * RAD,
  /** where the eye stands, which way it looks, which way the view looks afterwards: over the glass and the red rock beside it, where that light lands */
  from: [{ eye: { u: -7, v: 2.75, h: 0.8 }, az: 25, then: 25 }, { eye: { u: -9.25, v: 5, h: 0.8 }, az: 45, then: 65 }, { eye: { u: -4, v: 2, h: 0.75 }, az: 5, then: -20 }],
} as const;
const looking = { left: -1, then: 0 };
function lookUp(): void {
  run.seen.lookUp = true;
  const a = (azOf(P.B, him()) + 180) % 360, L = LOOK.from[a > 200 && a < 292 ? 2 : a > 82 && a <= 200 ? 1 : 0]!, far = Math.cos(LOOK.up) * 8;
  OP.release = null;
  travel(0, { pos: v3(L.eye), look: v3({ u: L.eye.u + Math.sin(L.az * RAD) * far, v: L.eye.v + Math.cos(L.az * RAD) * far, h: L.eye.h + Math.sin(LOOK.up) * 8 }) });
  lookAt(P.A, 2.2);
  Object.assign(run, { glint: { a: P.A, b: P.A, t: -0.3, secs: 1.2 }, pin: null, sign: null, turn: null });
  cue('darkPing', { hz: PING_NOTES[0], level: 0.5, at: 0.3 });
  Object.assign(looking, { left: LOOK.secs, then: L.then });
}
function stepLook(rdt: number): void {
  if (looking.left < 0) return;
  looking.left -= rdt;
  const s = stick();
  if (looking.left >= 0 && !(looking.left < LOOK.secs - LOOK.least && Math.hypot(s.x, s.y) > 0.3)) return;
  looking.left = -1;
  if (run.busy || !shot.path) return;
  cam.yaw = faceOf(looking.then) + Math.PI;
  cam.pitch = 0.1;
  back(900);
}
/** The words by the glass: what the stick does with it now. Light or no light under his hand are two things; having read of one does not use up the other. */
function words(w: Hand, pushed: boolean): void {
  const on = moves(w, dark.lit!.on), dim = w !== 'G' && !run.seen.howDark && !run.seen.how;
  const h = on ? (run.seen.how ? '' : touch.mode ? HOW.touch : w === 'A' ? HOW.keysRim : HOW.keys) : dim ? (touch.mode ? HOW_DARK.touch : HOW_DARK.keys) : '';
  if (h && pushed) run.seen[on ? 'how' : 'howDark'] = true;
  if (h && !pushed) showHint(h);
  else hideHint();
}
/** Is this in the ground, in a rock or in the ice of the ring? */
const walled = (p: THREE.Vector3): boolean => {
  const { u, v } = fromWorld(p.x, p.z), h = p.y - ORIGIN.y;
  return heightAt(p.x, p.z) > p.y - 0.4 || inIce(u, v, h) || ROCKS.some((r) => h < r.top + 0.3 && Math.hypot(u - r.u, v - r.v) < r.r + 0.4);
};
/** Where the light of this glass ends, or a place 14 m along it, whichever is nearer. */
function patch(w: Hand, most: number): Point {
  const l = dark.lit?.legs.find((x) => x.self === w), m = middle(w), az = azHand(w), t = Math.min(most, l ? l.t : most), slope = l?.slope ?? 0;
  return { u: m.u + Math.sin(az * RAD) * t, v: m.v + Math.cos(az * RAD) * t, h: m.h + slope * t };
}
/**
 * A hand on a glass, in every step before he, the eye and the picture are moved: the stick turns the glass, the light is worked out
 * anew, and he and the eye go after it in the very same step. True: he is moved by it, and nothing else moves him.
 */
function turn(dt: number): boolean {
  const w = run.hand;
  if (!w || S.phase !== 'play' || seqState.id || run.busy) return false;
  const s = stick(), was = azHand(w), pushed = Math.hypot(s.x, w === 'A' ? s.y : 0) > 0.2, l = dark.light, near = targets(middle(w), l, w);
  let moved: number;
  if (w === 'A') {
    const e = Math.atan(l.A.slope) / RAD;
    l.A = turnedRim(l.A, s.x, s.y, dt, near, (run.pushed = pushed ? run.pushed + dt : 0));
    moved = Math.abs(apart(l.A.az, was)) * Math.cos(e * RAD) + Math.abs(Math.atan(l.A.slope) / RAD - e);
  } else {
    const now = turned(was, s.x, dt, w === 'G' ? [] : near);
    if (w === 'G') dark.cage = now;
    else l[w].az = now;
    moved = Math.abs(apart(now, was));
  }
  run.tick += moved;
  if (run.tick > 6) {
    run.tick = 0;
    cue('mirrorTick', { level: 0.7 });
  }
  dark.down = null;
  dark.slip = false;
  run.view = Math.min(1, run.view + dt / 1.1);
  const m = v3(middle(w)), az = azHand(w);
  if (w === 'G') words(w, pushed);
  if (w === 'G') { // a lamp has no direction: he stands beside it, and the shadows of its cage go round
    B.face += turnBy(toward(B.pos, m), B.face) * (1 - Math.exp(-dt * 7));
    B.vel.set(0, 0, 0);
    return true;
  }
  solveNow();
  words(w, pushed);
  poseGlasses(dt);
  // the view stands behind the glass and looks where its light goes
  const first = run.view < 0.05, still = reduced(), e = still ? 1 : smooth(0, 1, run.view), to = v3(patch(w, w === 'A' ? 95 : 14));
  view.yaw += apart(az, view.yaw) * (first && still ? 1 : 1 - Math.exp(-dt * 5)); // also with less movement: his own hand turns it, and a view that stayed would not see where the light goes
  const dx = Math.sin(view.yaw * RAD), dz = -Math.cos(view.yaw * RAD), rim = w === 'A';
  // with a wall behind his back it comes nearer, it does not climb the wall
  const shut = (k: number): boolean => walled(V(m.x - (dx * 4.3 + dz * 1.5) * k, m.y + 2.4, m.z - (dz * 4.3 - dx * 1.5) * k));
  let room = 1;
  while (!rim && room > 0.45 && shut(room)) room -= 0.05;
  if (room < 1) for (let k = 0, a = room, b = room + 0.05; k < 5; k++) shut((a + b) / 2) ? (b = (a + b) / 2) : (room = a = (a + b) / 2);
  view.back += (Math.max(0.45, room) - view.back) * (first ? 1 : 1 - Math.exp(-dt * 5));
  const q = view.back;
  const pos = rim ? V(m.x - dx * 2.7 - dz * 1.5, m.y + 4.6, m.z - dz * 2.7 + dx * 1.5) : V(m.x - (dx * 4.3 + dz * 1.5) * q, m.y + 2.6 + (1 - q) * 0.9, m.z - (dz * 4.3 - dx * 1.5) * q);
  // over what lies between the eye and the first metres of the way
  let up = 0;
  for (let k = 0.6; k < (rim ? 16 : 6); k += 0.8) {
    const f = k / Math.max(1, Math.hypot(to.x - pos.x, to.z - pos.z)), x = lerp(pos.x, to.x, f), z = lerp(pos.z, to.z, f);
    if (f < 0.8) up = Math.max(up, (heightAt(x, z) + 0.5 - lerp(pos.y, to.y, f)) / (1 - f));
  }
  view.up += (Math.min(9, Math.max(up, heightAt(pos.x, pos.z) + 0.6 - pos.y, 0)) - view.up) * (first ? 1 : 1 - Math.exp(-dt * 5));
  pos.y += view.up;
  const close = (1 - q) / 0.55, far = 7 - 4 * close, aim = rim ? to : V(m.x + dx * far, lerp(m.y - 0.5, to.y, 0.25) - 0.5 * close, m.z + dz * far);
  // light that ends far off and high up, on the black tip over the ridge, is what he turns for: it stands well below the edge of the picture
  const end = rim ? null : dark.lit?.legs.find((x) => x.self === w);
  if (end && end.t > 25) {
    const o = v3(patch(w, 99)), d = Math.hypot(o.x - pos.x, o.z - pos.z), high = end.on === 'blade' ? 2.5 : 0;
    const most = Math.min(-0.1, Math.atan2(o.y + high - pos.y, d) - 0.26), a = Math.hypot(aim.x - pos.x, aim.z - pos.z);
    aim.y = Math.max(aim.y, pos.y + Math.tan(most) * a);
  }
  // no step of it comes through to the eye: not a wall that begins, not a patch that leaps from a rock to the far wall
  if (first) view.pos.set(pos.toArray()), view.look.set(aim.toArray()), view.vPos.fill(0), view.vLook.fill(0);
  follow(view.pos, view.vPos, pos.toArray(), 0.16, 7, dt);
  follow(view.look, view.vLook, aim.toArray(), rim ? 0.2 : 0.16, rim ? 60 : 14, dt);
  setEye(view.from!.pos.clone().lerp(p1.fromArray(view.pos), e), view.from!.look.clone().lerp(l1.fromArray(view.look), e));
  goRound(w, m, az, dt);
  stepPalm(dt);
  return true;
}
/** His right hand lies on the back of the glass, by its upright: on the old mirror just where the print of a hand is. */
const hold = { m: new THREE.Matrix4(), x: V(0, 0, 0), y: V(0, 0, 0), z: V(0, 0, 0), at: V(0, 0, 0), sh: V(0, 0, 0) };
function stepPalm(dt: number): void {
  if (scene.palm !== null) return palmOn('C'), void (B.palm.k = scene.palm);
  const w = run.hand ?? (run.grab >= 0 || dark.pull >= 0 ? 'C' : null);
  let k = 0;
  if (w && w !== 'G') k = palmOn(w);
  B.palm.k += (k - B.palm.k) * (1 - Math.exp(-dt * (k > B.palm.k ? 14 : 9)));
  if (B.palm.k < 0.004 && !k) B.palm.k = 0;
}
/** Where the hand would lie: from outside round the upright, three fingers on the back of it. How well he reaches there from where he stands, 0..1. */
function palmOn(w: Exclude<Hand, 'G'>): number {
  const m = darkSet().things[w], S = m.half, post = m.plate.position.y, h = hold;
  m.plate.updateWorldMatrix(true, false);
  const e = m.plate.matrixWorld, y = w === 'C' ? PRINT.y : Math.max(0.2 - S, Math.min(0, 1.2 - post));
  h.x.set(0, 0, 1).transformDirection(e); // through the plate, away from him
  h.y.set(-1, 0, 0).transformDirection(e); // from the finger tips out to the wrist
  h.z.crossVectors(h.x, h.y);
  // on the old one just so that the three fingers of it lie on the three marks (their middle is not the middle of the hand)
  if (w === 'C') h.at.set(-S - 0.12, y + 0.042, -0.012).applyMatrix4(e);
  else h.at.set(-S - 0.095, y, -0.012).applyMatrix4(e);
  B.palm.p.copy(h.at);
  B.palm.q.setFromRotationMatrix(h.m.makeBasis(h.x, h.y, h.z));
  const c = Math.cos(B.face), s2 = Math.sin(B.face);
  h.sh.set(B.pos.x - 0.49 * c, B.pos.y + 1.06, B.pos.z + 0.49 * s2);
  h.at.sub(h.sh);
  return (1 - smooth(1.04, 1.14, h.at.length())) * smooth(-0.1, 0.2, h.at.dot(h.x) / Math.max(0.1, h.at.length()));
}
/** He goes round with the glass, behind it and out of both ways of its light, as far as there is ground to stand on. */
function goRound(w: Exclude<Hand, 'G'>, m: THREE.Vector3, az: number, dt: number): void {
  // set down elsewhere meanwhile (a test, a save): from there
  const mid = spot(w), here = him(), far = (): number => { const p = placeOf(mid, by.at!); return Math.hypot(p.u + by.off[0]! - here.u, p.v + by.off[1]! - here.v); };
  if (!by.at || far() > 0.5) standBy(w);
  const s = by.at;
  B.vel.set(0, 0, 0);
  const n = V(0, 0, 1).applyQuaternion(darkSet().things[w].plate.quaternion), back = azOfFace(Math.atan2(-n.x, -n.z));
  let face = faceOf(az);
  if (s) {
    const ways: number[] = [], x = dark.lit!;
    if (w === 'A' || x.on.has(w)) {
      ways.push(az);
      for (const l of x.legs) if (l.on === w) ways.push(l.az + 180);
    }
    stepStance(s, back, ways, dt);
    follow(by.off, by.vOff, [0, 0], STANCE.lag * 1.4, STANCE.most, dt);
    const p = placeOf(mid, s), to = world({ u: p.u + by.off[0]!, v: p.v + by.off[1]! }), vx = (to.x - B.pos.x) / dt, vz = (to.z - B.pos.z) / dt;
    B.pos.x = to.x;
    B.pos.z = to.z;
    B.vel.set(vx, 0, vz);
    // his eyes stay on where the light goes; pressed to its side by a wall, he looks at the glass
    if (Math.abs(apart(s.a, back)) > 75) face = toward(B.pos, m);
    // at the old one his body stays square to the glass, so that his hand keeps its place, and only his head goes with the light
    else if (w === 'C') (face = faceOf(back + 180)), (look.at = v3(patch(w, 14))), (look.left = 0.2);
  }
  [B.face, by.turn] = eased(B.face, B.face + turnBy(face, B.face), by.turn, 0.24, 3.4, dt);
}
/** He goes there by himself, and stands turned to `face`. */
function walk(rdt: number, to: P2, face: number, most: number, keen = 3.5): void {
  const dx = to.x - B.pos.x, dz = to.z - B.pos.z, d = Math.hypot(dx, dz), v = Math.min(most, d * keen);
  if (d > 0.05) B.vel.set((dx / d) * v, 0, (dz / d) * v);
  B.face += turnBy(d > 0.6 ? Math.atan2(dx, dz) : face, B.face) * (1 - Math.exp(-rdt * 7));
}

/** What a scene has him do. */
const scene = { to: null as Spot | null, face: null as number | null, step: null as ((rdt: number) => void) | null,
  /** 0..1: his right hand on the old mirror, as the scene has it (null: by itself) */
  palm: null as number | null };

/* ---------- 持つ, 置く ---------- */
function take(w: 'C' | 'G'): void {
  if (w === 'G') sight('took:G');
  if (w === 'C' && dark.free < 1) {
    // it stands in the snow: it rocks, powder slides down, it stays
    sight('tug:C');
    if (dark.pull < 0) (dark.pull = 0), (dark.free = Math.min(0.96, dark.free + 0.04)), powder(10);
    B.face = toward(B.pos, world(dark.light.C));
    cue('iceTug');
    return;
  }
  // the first time it is a scene: whose hand lay there
  if (w === 'C' && !run.seen.fit && !run.busy) {
    behind('C');
    if (by.at) return void hand();
  }
  // later his hand lies on it for a moment, then it goes on his back
  if (w === 'C' && run.grab < 0 && palmOn('C') > 0.5) return void Object.assign(run, { grab: 0 });
  run.grab = -1;
  mount(w);
}
/** On his back it goes. */
function mount(w: 'C' | 'G'): void {
  dark.carried = w === 'C' ? 'c' : 'g';
  if (w === 'G') cam.pitch = Math.max(cam.pitch, 0.2);
  tray.out = true;
  cue('snapOn');
  anew();
  requestSave();
}
/** The first time he comes near the old mirror he sees himself in it. then: what he had pressed when it began. */
async function face(then: (() => void) | null = null): Promise<void> {
  const no = life.no, at = faceSpot();
  if (!at) {
    run.face = -1;
    return then?.();
  }
  await faceScene(tools, at, () => no === life.no);
  if (no !== life.no) return;
  sight('face');
  run.seen['say:face'] = true;
  dark.lampWant = 1;
  then?.();
}
/** Where he stands to look into its glass: straight before it, or a little beside, if there is room. */
function faceSpot(): { spot: Spot; az: number } | null {
  const C = dark.light.C, n = V(0, 0, 1).applyQuaternion(darkSet().things.C.plate.getWorldQuaternion(new THREE.Quaternion())), az = azOf({ u: 0, v: 0 }, { u: n.x, v: -n.z }), h = groundAt(C.u, C.v);
  for (const off of [0, 10, -10, 20, -20, 30, -30]) {
    const a = (az + off) * RAD, p = { u: C.u + Math.sin(a) * 1.55, v: C.v + Math.cos(a) * 1.55 };
    if (stand(p.u, p.v) && Math.abs(groundAt(p.u, p.v) - h) < 0.6 && ![P.A, P.B, P.M, dark.light.G].some((o) => flat(o, p) < 0.95)) return { spot: p, az: az + off + 180 };
  }
  return null;
}
async function hand(): Promise<void> {
  const no = life.no, done = await handScene(tools, placeOf(dark.light.C, by.at!), () => no === life.no);
  if (no !== life.no) return;
  // watched or left early, the glass is on his back now
  if (dark.carried !== 'c') tools.fitted();
  run.busy = false;
  // while he walks on; whoever has left the scene is told nothing more
  if (done) say('alone', SAY.alone, () => true, 0.5, 1e9, true);
  else run.seen['say:alone'] = true;
}
/** What the scenes at the old mirror are given (old-mirror.ts). */
const tools = {
  begin: (): void => {
    run.busy = true;
    run.hand = dark.hand = null;
    dark.aside = true;
    hideHint();
    clearVoice();
    clearSub();
  },
  end: (): void => {
    by.at = null;
    Object.assign(scene, { step: null, palm: null });
    dark.aside = false;
    dark.lift = dark.pull = -1;
    run.busy = false;
    zoomCam(null, 0);
    cam.yaw = B.face + Math.PI;
    cam.pitch = 0.13;
    IN.camManualT = 0;
    back(700);
  },
  travel, scene, powder: (n: number): void => powder(n),
  /** Its print and his hand are one, and the glass is on his back. */
  fitted: (): void => {
    run.seen.fit = true;
    sight('took:C');
    dark.lift = dark.pull = -1;
    mount('C');
    setHand();
    requestSave();
  },
};
/** 「回す」 or 「持つ」 at the old mirror, before he has ever looked into it: first that. */
const faceFirst = (w: Hand | undefined, then: () => void): boolean => {
  if (w !== 'C' || run.seen['say:face'] || dark.carried || heightHere() > 2 || !faceSpot()) return false;
  void face(then);
  return true;
};
/** A little of the snow comes loose and drifts off. */
function powder(n: number): void {
  const o = darkSet().things.heap.position, k = darkSet().things.heap.scale;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, x = 0.3 + 0.6 * Math.random();
    emit(dust, o.x + Math.sin(a) * x * k.x, o.y + 0.9 * (1 - x * x) * k.y + 0.1, o.z + Math.cos(a) * x * k.z, Math.sin(a) * 0.25, 0.35 + 0.5 * Math.random(), Math.cos(a) * 0.25, 1.4 + Math.random(), 0.75, 0.82, 0.95);
  }
}
/** Down it goes; a mirror is then in his hand already. at: just there (a save, the last scene). */
function lay(at?: Spot, quiet = false): void {
  const c = dark.carried, l = dark.light;
  if (!c) return;
  const p = him(), az = azOfFace(B.face), to = at ?? putAt(p, az, l, c);
  dark.carried = null;
  tray.out = false;
  if (c === 'c') Object.assign(l.C, { u: to.u, v: to.v, az: firstWay(to, az, l), on: false });
  else Object.assign(l.G, { ...spotAt(to), on: false }), (dark.cage = az);
  anew();
  if (quiet) return;
  B.strikeT = null;
  cue('tonk', { level: 0.7 });
  B.face = toward(B.pos, world(to));
  sight(`put:${c}:${region(to)}`);
  requestSave();
  if (c === 'c') begin('C');
}
const region = (p: Spot): string => (groundAt(p.u, p.v) < -8 ? (flat(p, P.flower) < 6.5 ? 'ring' : 'bowl') : p.u < -12 ? 'west' : 'floor');

/* ---------- the buttons ---------- */
type Deed = { do: 'turn' | 'leave' | 'lay' | 'throw' | 'hail'; w?: Hand } | null;
/** What he stands at: the nearest thing within reach, one before him rather than one behind. */
function atHand(): Hand | null {
  let best: Hand | null = null, d = 9;
  for (const w of ['A', 'B', 'C', 'G'] as const) {
    if (dark.carried === w.toLowerCase()) continue; // it is on his back
    const p = world(spot(w)), h = middle(w).h - heightHere(), off = Math.hypot(B.pos.x - p.x, B.pos.z - p.z);
    if (h > 4 || h < -2) continue;
    const k = off + 0.35 * Math.abs(turnBy(toward(B.pos, p), B.face)) / Math.PI;
    if (off < reachTo(w) && k < d + 0.35) (best = w), (d = k - 0.35);
  }
  return best;
}
function deed(): Deed {
  if (run.wish === 1 && S.phase === 'play' && inDark()) return { do: 'hail' }; // the last scene waits for his hand
  if (S.phase !== 'play' || seqState.id || run.busy || !inDark()) return null;
  if (run.hand) return { do: 'leave' }; // always, whatever else is the matter with him
  if (dark.down || dark.pull >= 0 || run.grab >= 0 || shot.path) return null;
  if (!B.ground) return null;
  const w = atHand();
  if (dark.carried) return { do: 'lay', w: w ?? undefined };
  return w ? { do: 'turn', w } : { do: 'throw' };
}
function press(): boolean {
  if (!inDark()) return false;
  const d = deed();
  if (d?.do === 'hail') run.wish = 2;
  else if (d?.do === 'turn') faceFirst(d.w, () => begin(d.w!)) || begin(d.w!);
  else if (d?.do === 'leave') letGo();
  else if (d?.do === 'lay') lay();
  else if (d?.do === 'throw' && run.arm < 0) run.arm = 0;
  return true; // nothing of chapter 1 answers down here
}
/** The view's button: 「持つ」 where something can be taken, and nothing while his hands are full. */
function second(): boolean {
  if (!inDark()) return false;
  const d = deed();
  if (d?.do === 'turn' && (d.w === 'C' || d.w === 'G')) { const w = d.w; faceFirst(w, () => take(w)) || take(w); }
  else if (d?.do === 'lay' && d.w) begin(d.w); // with a load on his back his hands are free for a glass
  return d?.do !== 'throw';
}
function label(): ActionLabel {
  const d = deed();
  if (!d) return { verb: null, also: null };
  if (d.do === 'hail') return { verb: 'hail', also: null };
  if (d.do === 'leave') return { verb: 'leave', quiet: true, also: null };
  if (d.do === 'lay') return { verb: 'lay', quiet: true, also: d.w ? 'turn' : null };
  if (d.do === 'turn') return { verb: 'turn', also: d.w === 'C' && dark.free < 1 ? 'tug' : d.w === 'C' || d.w === 'G' ? 'take' : null }; // in the snow it only rocks, and the word says so
  // a step too far off to take it, the same button must not open another view
  return (['C', 'G'] as const).some((w) => flat(him(), spot(w)) < REACH + 1.5) ? { verb: 'throw', quiet: true, also: null } : { verb: 'throw', quiet: true };
}
/** Whether a beam stands near enough before him for sand to show it; it holds for a moment, so that the button does not flicker while he runs. */
const near = { left: 0, ask: 0 };
function stepNear(rdt: number): void {
  near.left -= rdt;
  if ((near.ask -= rdt) <= 0) (near.ask = 0.15), beamBefore(B.pos.x, B.pos.z, B.face) && (near.left = 0.6);
  D.stage.classList.toggle('dark-calm', near.left <= 0 && deed()?.do === 'throw');
}
function throwing(rdt: number): void {
  if (run.arm < 0) return;
  const was = run.arm;
  run.arm += rdt;
  B.throwT = run.arm;
  if (was < 0.24 && run.arm >= 0.24) {
    const s = Math.sin(B.face), c = Math.cos(B.face);
    cue('scoop', { level: 0.6 });
    const from = V(B.pos.x + s * 0.7 - c * 0.35, B.pos.y + 1.5, B.pos.z + c * 0.7 + s * 0.35);
    fan(from, B.face, dark.lamp);
    toss(from, B.face, (beam) => {
      cue('sandBurst');
      if (beam >= 0) cue('sandGold');
    });
  }
  if (run.arm < 0.62) return;
  run.arm = -1;
  B.throwT = null;
}

/* ---------- what he sees, and what sounds ---------- */
const lit0 = { on: new Set<string>(), t: {} as Record<string, number> };
/** Anything that begins to shine gives one soft note: the same for the useful and the useless. The seven blades have each their own. */
function sing(l: Lit): void {
  const now = new Set<string>([...l.on, ...[...l.blades].filter(([, k]) => k > 0.1).map(([i]) => 'b' + i)]), t = U.uT.value;
  for (const k of now) {
    if (lit0.on.has(k) || t - (lit0.t[k] ?? -9) < 0.5) continue;
    lit0.t[k] = t;
    if (l.all && now.size - lit0.on.size > 3) continue; // all at once: first there is no sound at all
    if (k[0] === 'b') cue('lightOn', { hz: LIGHT_NOTES[ORDER.indexOf(+k[1]!)], level: 0.75 });
    else if (k !== 'B' || lit0.on.size) cue('darkPing', { hz: PING_NOTES[k === 'G' || k === 'M' ? 1 : 0], level: 0.8 });
  }
  lit0.on = now;
}
/** The blades from the lowest note to the highest: the tall one is the lowest. */
const ORDER = [3, 2, 4, 1, 5, 0, 6];
function notice(rdt: number, l: Lit): void {
  if (heightHere() < 20 && dark.down === 'chute') say('frost', SAY.frost, () => heightHere() < 34);
  // at the old mirror for the first time, with nothing on his back and no hand on a glass
  const byC = heightHere() < 2 && !dark.carried && flat(him(), dark.light.C) < 2.6;
  if (!byC) run.face = 0;
  else if (!run.seen['say:face'] && run.face >= 0 && !run.hand && B.ground && run.grab < 0 && dark.pull < 0 && (run.face += rdt) > 0.25) return void face();
  const through = l.legs.some((x) => x.self === 'T' && x.t > 3);
  run.vein = through ? run.vein + rdt : 0;
  for (const i of l.blades.keys()) {
    const inside = through || l.on.has('C') || l.on.has('G');
    if (sight('blade')) newGoal();
    if (through && l.on.has('C')) sight('bend');
    if (inside && heightHere() < -8 && !l.all && sight('inner')) newGoal();
  }
  if (run.vein > 0) sight('vein');
  if (dark.carried === 'g' && l.on.has('G')) sight('lamp');
  if (l.on.has('C') && !dark.carried) sight('C lit');
  if (l.on.has('B')) sight('B lit');
  if (l.thaw) sight('thaw');
  // new parts of the crater are sights too
  const p = him(), h = heightHere();
  if (h < 2) sight('floor');
  if (h < -8) sight('bowl');
  if (h < 2 && flat(p, P.G) < 7) sight('camp');
  if (h < 2 && flat(p, P.C) < 5) sight('pocket');
  if (h < 2 && flat(p, P.M) < 5) sight('knob');
  if (h < -8 && flat(p, P.flower) < 4) sight('ring');
}
/** s until the snow round the old mirror is gone: under a mirror's own light, under the lit globe near by, in his lamp alone. It adds up, and never grows back. */
const WARM = { beam: 2.4, globe: 3, lamp: 27, near: 5.5, cone: 22 } as const;
function thaw(rdt: number, l: Lit): void {
  const c = dark.light.C, p = him(), was = dark.free;
  const lamp = dark.lamp > 0.5 && Math.abs(p.h - groundAt(c.u, c.v)) < 2 && flat(p, c) < WARM.near && Math.abs(apart(azOfFace(dark.beamYaw), azOf(p, c))) < WARM.cone;
  dark.warm = was >= 1 ? 0 : l.on.has('C') ? 1 : l.thaw ? 0.8 : lamp ? 0.12 : 0;
  if (!dark.warm) return;
  dark.free = Math.min(1, was + rdt * (l.on.has('C') ? 1 / WARM.beam : l.thaw ? 1 / WARM.globe : 0) + (lamp ? rdt / WARM.lamp : 0));
  run.grain -= rdt * (dark.warm > 0.5 ? 1 : 0.3);
  if (run.grain <= 0) (run.grain = 0.3), powder(dark.warm > 0.5 ? 5 : 1), cue('iceGrain', { level: dark.warm > 0.5 ? 0.9 : 0.4 });
  if (Math.floor(was * 5) !== Math.floor(dark.free * 5)) requestSave();
  if (dark.free < 1) return;
  dark.light.C.free = true;
  dark.warm = 0;
  cue('iceTug', { level: 0.8 });
  cue('tonk', { level: 0.35 });
  sight('free');
  requestSave();
}
/** He runs through a beam: the dust of his boots shows it for a moment. */
function stir(rdt: number): void {
  if (!B.ground || B.moveAmt < 0.5) return void (run.ran = 0);
  for (let i = 0; i < BEAMS; i++) {
    const f = U.uFrom.value[i]!, w = U.uWay.value[i]!;
    if (f.w < 0.5 || Math.abs(w.y) > 0.3) continue;
    const dx = B.pos.x - f.x, dz = B.pos.z - f.z, l = Math.hypot(w.x, w.z), along = (dx * w.x + dz * w.z) / l, side = Math.abs(dx * w.z - dz * w.x) / l;
    if (along > 0.6 && along < w.w && side < 1) dark.burst = Math.max(dark.burst, 1.6);
  }
}

/* ---------- somebody who is lost ---------- */
/** How things stand, for ask.ts. Neither his body nor what he carries, in a beam for a moment, changes what she says. */
function askState(): AskState {
  const l = dark.light, p = him(), on = dark.lit?.on ?? new Set(), set = solveLight(bare(l, dark.carried));
  const near = (['B', 'C'] as const).some((w) => (run.hand ? run.hand === w : dark.carried !== w.toLowerCase() && flat(p, spot(w)) < reachTo(w) && Math.abs(middle(w).h - p.h) < 3) && !on.has(w));
  return { h: p.h, chute: dark.down === 'chute', set, awake: [...(dark.lit?.blades.values() ?? [])].filter((k) => k >= 0.05).length, atDark: near,
    free: dark.free >= 1, globeInRing: dark.carried !== 'g' && flat(l.G, P.flower) < P.flower.r - 0.5, seen: run.seen };
}
const row = (): Row => answerOf(askState(), 0).row;
const LIP: Point = { u: 7.5, v: 45.4, h: P.rimBand.h }, WHERE: Record<Row, () => Point> = { dark: () => P.B, up: () => P.B, down: () => LIP, vein: () => P.M, free: () => spotAt(dark.light.C), bend: () => spotAt({ u: 3, v: -23.5 }), sleep: () => spotAt({ u: 3, v: -23.5 }), ring: () => spotAt(P.flower) };
/** The two ways one can walk up, from the bowl and from the floor: where a grain of light runs up them. */
const WAYS = [[{ u: 31, v: -28 }, { u: 39, v: -15 }], [{ u: 36, v: 12.5 }, { u: 33, v: 26 }]] as const;
const over = (p: Spot, up = 1): Point => ({ ...p, h: groundAt(p.u, p.v) + up });
/** The view turns there, and only then the mark begins to count. A stick or a finger on the view ends it; with a hand on a glass the view is the glass's. */
function turnTo(p: Spot, pitch: number | null = null): void {
  if (!run.hand && !run.busy && !shot.path) run.turn = { yaw: faceOf(azOf(him(), p)) + Math.PI, pitch, left: 0.6 };
}
function stepTurn(rdt: number): void {
  const t = run.turn, s = stick();
  if (!t) return;
  t.left -= rdt;
  if (t.left <= 0 || run.hand || run.busy || Math.hypot(s.x, s.y) > 0.3 || IN.camManualT > performance.now() - 300) return void (run.turn = null);
  const k = Math.min(1, rdt / t.left * 1.6);
  cam.yaw += turnBy(t.yaw, cam.yaw) * k;
  if (t.pitch !== null) cam.pitch += (t.pitch - cam.pitch) * k;
}
/** A soft mark there for some seconds. */
function point(p: Point): void {
  if (!inPicture(p)) turnTo(p);
  run.pin = { at: p, left: 6 };
}
/** What goes with an answer: a mark with the plain one, and where from below nothing could be seen of it, the look up, or a grain of light on the way that leads there. */
function showWith(r: Row, i: number, n: number, s: AskState): void {
  const p = him(), byB = Math.abs(p.h) < 2 && flat(p, P.B) < 8;
  if (r === 'up') {
    if ((i === 0 && s.atDark && byB) || (i === 2 && byB)) return run.hand ? void delete run.seen.lookUp : lookUp(); // with his hand on it: when he lets go
    if (i === 2 && p.h > BOWL) point(P.B);
    if (i !== 3) return;
    const [a, b] = WAYS[p.h < BOWL ? 0 : 1]!;
    turnTo(flat(p, a) < 12 ? b : a, 0.1);
    run.glint = { a: over(a), b: over(b), t: -0.6, secs: 3, big: 3 };
  } else if (r === 'down' ? n >= 2 && !dark.down : i === 2) point(WHERE[r]());
}
/** Asked, she answers by what is missing now: what she sees, what light does, and the third time plainly, with a mark for some seconds. */
export function answer(): string | null {
  if (run.over) return null;
  const s = askState(), { count } = answerOf(s, 0), n = run.asked[count] ?? 0, { row: r, i } = answerOf(s, n);
  run.asked[count] = n + 1;
  run.lost = Math.min(run.lost, Math.max(0, clockOf()[2] * slowness() - QUIET)); // after an answer she does not speak by herself for a while
  showWith(r, i, n, s);
  if (r === 'up' && i === 0 && s.atDark) return UP_AT_GLASS;
  if (r === 'vein' && i === 1 && s.h < BOWL) return VEIN_IN_BOWL;
  return HINTS[r][i]!;
}
const QUIET = 30, clockOf = (): readonly [number, number, number] => (noLight() ? LOST.dark : LOST.lit), slowness = (): number => (SETTINGS.hintSpeed === 'soon' ? 0.5 : 1);
/** The clock counts s without a new sight. First the world gives a sign, without a word; then she can be asked. */
function help(rdt: number, playing: boolean): void {
  if (!playing || run.over || run.busy) return;
  if (SETTINGS.hintSpeed === 'off') return void (abilities.ask = false);
  const s = stick();
  if (run.hand && Math.hypot(s.x, s.y) > 0.05) return; // he turns a glass
  run.lost += rdt;
  if (voice.busy) return; // her words belong to the time, but nothing comes into them
  if (run.lost > clockOf()[run.signs]! * slowness()) {
    run.signs++;
    if (run.signs === 1) signal();
    if (run.signs === 2) abilities.ask = hintCfg.enabled = true;
    if (run.signs >= 3) {
      run.signs = 1;
      run.lost = 0; // and again from the start, but for the line, which is said once
      say('lost', SAY.lost);
    }
  }
}
/** The first sign, without a word: something glints. Only what he can see from where he stands; if it lies outside the picture he looks there, and it waits for the view to come. */
function signal(): void {
  const p = him(), things: [string, Point][] = [['hand:B', P.B], ['took:G', spotAt(dark.light.G)], ['tug:C', spotAt(dark.light.C)], ['vein', P.M]];
  const note = (): void => cue('darkPing', { hz: PING_NOTES[0], level: 0.9 });
  const shine = (a: Point, b: Point, secs: number): void => {
    run.sign = { a, b, secs, left: SIGN.waits };
    if (!inPicture(a)) lookAt(a, SIGN.waits);
  };
  // no light has come down yet: from the rim the great mirror glints
  if (noLight()) {
    if (p.h > RIM) return shine(P.B, P.B, 2.4);
    if (Math.abs(p.h) < 2 && flat(p, P.B) < 8) { // beside it, what is missing is the one up there in the sun
      if (!run.seen.lookUp && !run.hand && !dark.carried && B.ground) return lookUp();
      return lookAt(P.A, 2.2), note();
    }
    const at = p.h < BOWL ? over(WAYS[0][0]) : P.B;
    return canSee(at) ? shine(at, at, 2.4) : note();
  }
  const near = dark.carried ? null : things.filter(([k, q]) => !run.seen[k] && !(k === 'tug:C' && run.seen.fit) && flat(p, q) < 25 && Math.abs(q.h - p.h) < 6 && canSee(q)).sort((a, b) => flat(p, a[1]) - flat(p, b[1]))[0];
  if (near) return shine(near[1], near[1], 1.6);
  const top: Point = { u: P.flower.u, v: P.flower.v - P.flower.r + 0.6, h: DOWN + P.flower.top[3]! };
  if (canSee(top)) shine(top, { ...top, h: DOWN + 3 }, 4);
  else note();
}
const SIGN = { waits: 8 } as const;
function stepSign(rdt: number): void {
  const s = run.sign;
  if (!s) return;
  s.left -= rdt;
  const there = inPicture(s.a);
  if (!there && s.left > 0) return;
  run.sign = null;
  if (there) run.glint = { a: s.a, b: s.b, t: 0, secs: s.secs };
  cue('darkPing', { hz: PING_NOTES[0], level: 0.9 });
}
const sprites = { pin: null as THREE.Sprite | null, glint: null as THREE.Sprite | null };
function marks(rdt: number): void {
  const scene = darkSet().scene;
  const p = run.pin, g = run.glint;
  if (p && !sprites.pin) scene.add((sprites.pin = glowSprite('#9fd4ff', 1.5, 0.5)));
  if (g && !sprites.glint) scene.add((sprites.glint = glowSprite('#dfeaff', 0.8, 0)));
  if (sprites.pin) sprites.pin.visible = !!p;
  if (sprites.glint) sprites.glint.visible = !!g;
  if (p) {
    if (!run.turn && (p.left -= rdt) <= 0) run.pin = null;
    sprites.pin!.position.copy(v3(p.at));
    sprites.pin!.material.opacity = 0.55 * smooth(0, 1.5, p.left) * (0.6 + 0.4 * Math.sin(p.left * 3));
    sprites.pin!.scale.setScalar(1.3 + 0.04 * flat(p.at, him()));
  }
  if (g) {
    const k = Math.min(1, (g.t += rdt) / g.secs), m = sprites.glint!;
    m.position.copy(v3(g.a)).lerp(v3(g.b), k * k);
    m.material.opacity = 0.9 * Math.max(0, Math.sin(Math.PI * k)); // it may still have to begin
    m.scale.setScalar((0.5 + 0.02 * flat(g.a, him())) * (g.big ?? 1));
    if (k >= 1) run.glint = null;
  }
}

/* ---------- the end ---------- */
/** All seven stand in the light. The picture was whole one frame after the last turn; this only gives it time, silence and a little company. */
async function finale(again = false): Promise<void> {
  if (run.busy) return;
  const no = life.no;
  const l = dark.light, still = reduced();
  const inside = again || heightHere() < -8, F = P.flower;
  hideHint();
  run.hand = dark.hand = null;
  run.grab = -1;
  dark.warm = 0;
  run.busy = true;
  run.seen.end = true;
  run.wish = 0;
  dark.pull = dark.lift = -1;
  requestSave();
  dark.great = 0;
  dark.noFace = dark.aside = true;
  clearVoice();
  clearSub(); // also what she was just saying: everything is silent now
  hushMusic(0.05);
  craterTone(0, 0.1);
  const hold = here(), side = { p: besideGlobe(l) as Spot };
  let hail = -1, calm = 0;
  scene.step = (rdt) => {
    dark.calm += Math.max(-rdt / 1.5, Math.min(rdt / 1.5, calm - dark.calm));
    // the hand is the player's; whoever only looks sees him do it by himself
    if (run.wish === 1 && (run.wished += rdt) > HAIL.self) run.wish = 2;
    if (run.wish === 2 && hail < 0) hail = 0;
    if (hail >= 0) B.hail = smooth(0, HAIL.up, (hail += rdt)) * (1 - smooth(HAIL.up + HAIL.stays, HAIL.up + HAIL.stays + 1.4, hail));
  };
  /** The globe stands, and he beside it: as it will be when he has the stick again. */
  const settle = (): void => {
    if (no !== life.no) return;
    if (dark.carried === 'g') lay(globeAt(l), true);
    else if (dark.carried) lay(undefined, true);
    side.p = besideGlobe(l);
    B.vel.set(0, 0, 0);
    B.pos.copy(v3({ ...side.p, h: groundAt(side.p.u, side.p.v) }));
    dark.lampWant = 0;
  };
  const g = (du: number, dv: number, h: number): THREE.Vector3 => v3({ u: F.u + du, v: F.v + dv, h: DOWN + h });
  if (!shot.path) travel(0, hold); // the first picture is the one he made himself
  await runSequence({ id: 'c2-dark-end', skipFirst: true, checkpoint: false, onSkip: settle }, async (q: SeqCtx) => {
    await q.hold(600);
    for (const i of [0, 1, 2, 3, 4, 5, 6]) cue('lightOn', { hz: LIGHT_NOTES[i], level: 0.55, at: i * 0.07 });
    cue('iceWake');
    cueMusic('light');
    await q.hold(1400);
    if (dark.carried === 'g') {
      lay(globeAt(l), true);
      cue('tonk', { level: 0.6 });
    } else if (dark.carried) lay(undefined, true);
    side.p = besideGlobe(l);
    if (inside) scene.to = side.p;
    await q.hold(1600);
    dark.lampWant = 0;
    cue('lampClick');
    await q.hold(500);
    // back and up, inside the ring, until he stands before the lamp and his shadow behind him on the wall
    const s = side.p, out = azOf(l.G, s) * RAD, bu = -Math.sin(out), bv = -Math.cos(out), see = shadowView(l, s), far = v3(see.at), eye2 = v3(see.eye), aim = v3({ ...see.at, h: see.at.h - 1.9 }); // he too is in that picture, under his shadow
    // round him and round the globe, never over them: m behind the globe, m aside of the line, m up
    const at = (back: number, aside: number, h: number): Point => ({ u: l.G.u + bu * back + bv * aside, v: l.G.v + bv * back - bu * aside, h: DOWN + h });
    const ball = v3({ ...l.G, h: DOWN + 1.6 }), he = v3({ ...s, h: DOWN + 1.8 }), away = flat(l.G, s);
    // on the side where he will be looked at from, unless the ice stands there: then on the other one, and across behind the globe
    const behind = (see.eye.u - l.G.u) * bu + (see.eye.v - l.G.v) * bv, k = (see.eye.u - l.G.u) * bv - (see.eye.v - l.G.v) * bu < 0 ? -1 : 1, first = (w: number): Point => at(-away + 0.4, 1.75 * w, 2.3), way = clearOfIce(first(k)) > 0.7 || clearOfIce(first(k)) > clearOfIce(first(-k)) ? k : -k;
    const round: Eye[] = [{ pos: v3(first(way)), look: ball }, { pos: v3(at(-0.4, 2.9 * way, 2.3)), look: ball }];
    // the eye comes to stand between the globe and him: round from the side, the globe behind it
    if (behind < 0.8) round.push({ pos: v3(at(Math.min(behind + 0.3, -away * 0.45), 1.9 * way, 2.7)), look: he });
    else round.push({ pos: v3(way === k ? at(Math.max(0.8, behind * 0.75), 2.2 * k, 2.4) : at(2.4, 0.6 * way, 2.6)), look: he });
    if (!inside) {
      const over = v3({ u: -2, v: -6, h: 9 }), mid = v3({ u: -1, v: -20, h: 1 });
      if (still) travel(0, { pos: eye2, look: aim });
      else travel(9.5, here(), { pos: over, look: g(0, 0, 6) }, { pos: mid, look: g(0, 0, 4) }, { pos: v3({ u: s.u + 0.6, v: s.v + 6, h: DOWN + 4.4 }), look: g(0, 0, 2.5) });
      await q.hold(still ? 200 : 7500);
      B.pos.copy(v3({ ...s, h: groundAt(s.u, s.v) }));
      B.face = toward(B.pos, v3(l.G));
      if (!still) {
        await q.hold(2000);
        travel(7.5, here(), ...round, { pos: eye2, look: aim });
        await q.hold(1500);
      }
    } else travel(still ? 0 : 8, ...(still ? [] : [here(), ...round]), { pos: eye2, look: aim }); // with less movement: one cut
    await q.hold(1700);
    calm = 1;
    zoomCam(see.lens, Math.max(0, (shot.secs - shot.t) * 1000));
    // he notices the shadow, as soon as he has come to where he stands
    scene.face = Math.atan2(far.x - B.pos.x, far.z - B.pos.z);
    look.at = far.clone().setY(far.y + 2);
    look.left = 9;
    // the view has come to rest on it before he lifts the hand
    await q.hold(still ? 1200 : Math.max(3600, (shot.secs - shot.t) * 1000 - 700));
    if (scene.to) B.pos.copy(v3({ ...s, h: groundAt(s.u, s.v) })), (scene.to = null);
    D.stage.classList.add('dark-hail');
    Object.assign(run, { wish: 1, wished: 0 });
    await q.play(() => run.wish === 2, null);
    D.stage.classList.remove('dark-hail');
    await q.hold(1800);
    await q.say(SAY.end[0]);
    await q.hold(1600);
    // slowly up: 24 m of ice, and grains against the stars
    calm = 0;
    zoomCam(null, 3000);
    look.left = 0;
    const by = l.G.u > F.u ? -1 : 1; // past the globe, on its free side
    if (!still) travel(9, here(), { pos: g(by * 2.3, 0.2, 1.7), look: g(-by * 0.4, -4.4, 6) }, { pos: g(by * 1.9, 1.0, 0.9), look: g(0, -3.8, 17) });
    await q.hold(2500);
    await q.say(SAY.end[1]);
    await q.hold(Math.max(1000, still ? 0 : 1000 + (shot.secs - shot.t) * 1000));
    scene.face = toward(B.pos, v3(l.G));
    if (still) return;
    // back over his head to where the view stands behind him, not through the ice at his side
    const n = -bu, m = -bv; // from the globe to him
    travel(4, here(), { pos: v3({ u: s.u, v: s.v, h: DOWN + 5.6 }), look: g(0, 0, 4.5) }, { pos: v3({ u: s.u + n * 7, v: s.v + m * 7, h: DOWN + 3.2 }), look: v3({ ...s, h: DOWN + 2.4 }) });
    await q.hold(4000);
  });
  D.stage.classList.remove('dark-hail');
  if (no !== life.no) return;
  run.wish = 0;
  settle();
  Object.assign(scene, { to: null, face: null, step: null });
  zoomCam(null, 0);
  dark.calm = 0;
  B.hail = 0;
  look.left = 0;
  dark.noFace = dark.aside = false;
  B.face = toward(B.pos, v3(l.G));
  cam.yaw = B.face + Math.PI;
  back(1200);
  run.busy = false;
  run.over = dark.done = true;
  if (dark.great < 0) dark.great = 0;
  craterTone(0.6, 6);
  if (puzzleState(KEY) !== 'solved') solve(KEY);
  requestSave();
  renderGoal();
  // the view has come to rest: a while of it, then whatever comes next
  await pdelay(REST * 1000, REST * 1000);
  if (no === life.no) life.over?.();
}

/* ---------- the rim, and coming down from it ---------- */
/** The view lifts before he is down, and he and it turn to what he has lit, unless he goes where he likes or a finger is on the view. */
function land(rdt: number): void {
  run.landed = dark.down ? 0 : run.landed + rdt;
  if (dark.down) land0.t = performance.now();
  dark.ownView = IN.camManualT > land0.t;
  if (dark.ownView || !B.ground) return;
  const p = him(), t = dark.down === 'chute' ? alongWay(P.chute, p.u, p.v).t : 0;
  if (t > LANDING.lift || run.landed < 3) cam.pitch += (LANDING.pitch - cam.pitch) * (1 - Math.exp(-rdt * LANDING.keen));
  const s = stick();
  if ((t > LANDING.turn || (run.landed < LANDING.secs && heightHere() < 2)) && run.fell && Math.hypot(s.x, s.y) < 0.1) {
    const to = toward(B.pos, world(P.B)), k = 1 - Math.exp(-rdt * 7);
    if (!dark.down) B.face += turnBy(to, B.face) * k;
    cam.yaw += turnBy(to + Math.PI, cam.yaw) * k;
  }
  if (dark.down) run.fell = dark.down === 'chute';
  else if (run.landed > 4) run.fell = false;
}
const land0 = { t: 0 };
/** At the far edge of the rim there is nothing but the way he came: pushed on against it he stands, looks back to the hole, and down there it glints. */
function edge(rdt: number): void {
  const { v } = him(), s = stick(), north = Math.cos(cam.yaw) * s.y - Math.sin(cam.yaw) * s.x; // how much of the push goes that way (the world's -z)
  if (run.edge < 0) {
    if (run.edge > -EDGE.look) B.face += turnBy(toward(B.pos, world(P.B)), B.face) * (1 - Math.exp(-rdt * 9)), (look.at = v3(P.B)), (look.left = 0.2);
    run.edge -= rdt;
    if (run.edge < -EDGE.again && v < 49) run.edge = 0;
    return;
  }
  run.edge = heightHere() > 30 && v > P.rimBand.v1 - 0.15 && north > 0.5 ? run.edge + rdt : 0;
  if (run.edge < EDGE.push) return;
  run.edge = -0.001;
  run.glint = { a: P.B, b: P.B, t: 0, secs: 1.2 };
  cue('darkPing', { hz: PING_NOTES[0], level: 0.5 });
}
/** While he turns the upper mirror past the great one: how near its light lies there, and from time to time that one's own glint. */
function call(rdt: number): void {
  const on = run.hand === 'A' && !dark.lit?.on.has('B'), spot2 = on ? dark.lit?.legs.find((l) => l.self === 'A')?.at : null, k = spot2 ? 1 - smooth(2, 14, Math.hypot(flat(spot2, P.B), spot2.h - P.B.h)) : 0;
  dark.close += (k - dark.close) * (1 - Math.exp(-rdt * 8));
  if (!on || run.seen['B lit']) return void (run.call = 0);
  if ((run.call += rdt) < 7) return;
  run.call = 0;
  if (k > 0.5) return; // it shines steadily already
  run.glint = { a: P.B, b: P.B, t: 0, secs: 1.2 };
  cue('darkPing', { hz: PING_NOTES[0], level: 0.5 });
}

/* ---------- every frame ---------- */
export function update(rdt: number): void {
  if (!inDark()) return;
  const playing = S.phase === 'play' && !seqState.id && !run.busy;
  stepShot(rdt);
  // the lamp comes on where the sun ends
  if (!run.busy && !run.over) {
    const h = heightHere();
    if (h < 34 && dark.lampWant === 0) {
      dark.lampWant = 1;
      cue('lampClick');
      if (!run.seen.down) (craterTone(1, 9), (run.seen.down = true));
    } else if (h > 35.2 && dark.lampWant > 0) dark.lampWant = 0;
  }
  if (playing) {
    throwing(rdt);
    stir(rdt);
    if (dark.slip && !run.slip) cue('iceTug', { level: 0.6 });
    run.slip = dark.slip;
    land(rdt);
    edge(rdt);
    call(rdt);
    // standing still at a thing he would hide it
    const w = B.moveAmt < 0.05 && !dark.carried && !run.hand && run.grab < 0 && B.ground ? atHand() : null;
    dark.beside = w === 'C' || w === 'G' ? w : null;
  }
  if (run.grab >= 0) {
    run.grab += rdt;
    if (run.grab > 0.35) (run.grab = -1), mount('C');
  }
  if (!run.hand || !playing) stepPalm(rdt);
  scene.step?.(rdt);
  if (scene.to) {
    walk(rdt, world(scene.to), toward(B.pos, v3(dark.light.G)), 2.4);
    // round the globe and the small mirror, if they stand in his way
    for (const o of [dark.light.G, dark.light.C]) {
      const g = world(o), dx = B.pos.x - g.x, dz = B.pos.z - g.z, d = Math.hypot(dx, dz) || 1, near = smooth(1.7, 1, d) * 2.4, side = Math.sign(B.vel.x * dz - B.vel.z * dx) || 1;
      if (B.vel.x * dx + B.vel.z * dz < 0) (B.vel.x += (dz / d) * side * near), (B.vel.z -= (dx / d) * side * near);
    }
    if (scene.face !== null && flat(him(), scene.to) < 0.3) scene.to = null;
  }
  else if (scene.face !== null) (B.face += turnBy(scene.face, B.face) * (1 - Math.exp(-rdt * 3))), B.vel.set(0, 0, 0);
  if (look.at) {
    look.left -= rdt;
    gaze.at = look.left > 0 ? look.at : null;
    if (look.left <= 0) look.at = null;
  }
  // the light, after the hands: what is asked of it here is what stands in the next picture
  const l = solveNow();
  sing(l);
  if (dark.great >= 0) {
    dark.great += rdt;
    run.grain -= rdt;
    if (dark.great > 2.4 && run.grain <= 0 && l.all) (run.grain = 0.4 + 1.1 * Math.random()), cue('iceGrain', { level: 0.3 + 0.5 * Math.random(), pan: (Math.random() - 0.5) * 0.8 });
  }
  if (playing) {
    notice(rdt, l);
    if (!run.busy) thaw(rdt, l);
    run.all = l.all && !run.over ? run.all + rdt : 0;
    if (run.all > ALL.hold) void finale();
  }
  stepLook(rdt);
  stepTurn(rdt);
  stepSign(rdt);
  stepSay(rdt);
  stepSand(rdt);
  marks(rdt);
  help(rdt, playing);
  setAction(label());
  stepNear(rdt);
}

/* ---------- as a puzzle ---------- */
/** The card has a new line: it glows once, softly, so that he sees it. */
const newGoal = (): void => (renderGoal(), glowGoal());
export const goal = (): Goal => (run.over ? GOAL.done : run.seen.inner ? GOAL.one : run.seen.blade ? GOAL.seen : GOAL.first);
const num = (x: unknown, or: number, lo = -1e3, hi = 1e3): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : or);
/** Nothing, as long as he has never been here. */
export function save(): unknown {
  if (!life.begun || puzzleState(KEY) === 'locked') return undefined;
  const l = dark.light, r = (x: number): number => Math.round(x * 1000) / 1000;
  return { a: [r(l.A.az), r(Math.atan(l.A.slope) / RAD)], b: r(l.B.az), c: [r(l.C.u), r(l.C.v), r(l.C.az)], free: r(dark.free), g: [r(l.G.u), r(l.G.v), r(dark.cage)], carried: dark.carried, seen: Object.keys(run.seen), over: run.over };
}
/** Whatever stands in it: what cannot be is left as it is found. */
export function load(d: unknown): void {
  fresh();
  life.begun = !!d && typeof d === 'object';
  const v = (life.begun ? d : {}) as { a?: number[]; b?: number; c?: number[]; free?: number; g?: number[]; carried?: string; seen?: string[]; over?: boolean }, l = dark.light;
  l.A = { az: num(v.a?.[0], l.A.az), slope: Math.tan(num(v.a?.[1], Math.atan(l.A.slope) / RAD, -80, 20) * RAD) };
  l.B.az = num(v.b, l.B.az);
  dark.free = num(v.free, 0, 0, 1);
  l.C.free = dark.free >= 1;
  const place = (o: Spot, q: number[] | undefined): void => {
    // what stood by a wall may lie a hair outside of it after the numbers were rounded: it stands there all the same
    const [u, w] = keepIn(num(q?.[0], o.u), num(q?.[1], o.v));
    if (flat({ u, v: w }, { u: num(q?.[0], o.u), v: num(q?.[1], o.v) }) < 0.5 && stand(u, w, 0.2)) (o.u = u), (o.v = w);
  };
  if (l.C.free) place(l.C, v.c);
  l.C.az = num(v.c?.[2], l.C.az);
  place(l.G, v.g);
  l.G.h = spotAt(l.G).h;
  dark.cage = num(v.g?.[2], dark.cage);
  dark.carried = v.carried === 'g' || (v.carried === 'c' && l.C.free) ? v.carried : null;
  for (const k of Array.isArray(v.seen) ? v.seen : []) run.seen[String(k)] = true;
  // before the scenes were there, whoever had carried it had seen both
  if (run.seen['took:C'] && !run.seen.fit) run.seen.fit = run.seen['say:face'] = run.seen['say:alone'] = true;
  run.over = dark.done = v.over === true;
  anew();
}

/* ---------- going there and away ---------- */
/** Its row in the pause menu. Once, and before the menu is made (ui/menu.ts: initMenu): registerCh2() calls it. */
export function darkMenu(): void {
  if (menuHooks.extra.some((x) => x.key === 'dark')) return;
  const kept = readAside(BRIGHT);
  if (kept === '0' || kept === '2') dark.bright = Number(kept) as 0 | 2;
  menuHooks.extra.push({ key: 'dark', name: MENU.bright, on: inDark, opts: MENU.steps.map((t, i) => [String(i), t] as [string, string]), now: () => String(dark.bright), set: (v) => { setBright(Number(v) as 0 | 1 | 2); writeAside(BRIGHT, v); } });
}
const BRIGHT = 'dark-bright';
/** What the buttons did before he came. */
let hooks: { down: typeof actHooks.down; second: typeof actHooks.second } | null = null;
/**
 * Into the place, as far as one had come. first: from the very beginning. The promise ends when all of it is over: the light stands in
 * all seven, the last scene has been seen, and the view has been at rest for a while.
 */
export async function enter(first: boolean): Promise<void> {
  if (!life.begun) first = true;
  const no = ++life.no;
  life.over = null;
  setSun(DARK_TAU);
  prepareDark();
  enterDark();
  D.stage.classList.add('dark-in');
  noSand();
  if (first) fresh();
  life.begun = true;
  activate(KEY);
  if (!hooks) hooks = { down: actHooks.down, second: actHooks.second };
  dark.work = turn;
  actHooks.down = press;
  actHooks.second = second;
  wait.length = 0;
  lit0.on.clear();
  shot.path = null;
  Object.assign(scene, { to: null, face: null, step: null, palm: null });
  B.palm.k = 0;
  B.carryMesh = null;
  Object.assign(run, { hand: null, grab: -1, arm: -1, busy: false, wish: 0, lost: 0, signs: 0, edge: 0, landed: 9, fell: false, slip: false, pin: null, turn: null, sign: null, glint: null });
  looking.left = -1;
  askNear(true);
  Object.assign(dark, { warm: 0, lamp: 0, lampWant: 0, down: null, pull: -1, lift: -1, hand: null, close: 0, beside: null, calm: 0, aside: false, noFace: false });
  gaze.at = look.at = null;
  abilities.ask = false;
  // a place in here, or the beginning
  const b = saveCur.save?.bolt, was = first || !b ? P.start : { u: b.x - ORIGIN.x, v: ORIGIN.z - b.z }, near = keepIn(was.u, was.v), known = flat(was, { u: near[0], v: near[1] }) < 3, p = known ? { u: near[0], v: near[1] } : P.start;
  B.pos.copy(v3({ ...p, h: groundAt(p.u, p.v) }));
  if (first || !known) B.face = faceOf(P.start.az);
  B.vel.set(0, 0, 0);
  B.ground = true;
  B.hail = 0;
  Object.assign(cam, { fp: false, yaw: B.face + Math.PI, pitch: 0.13, dist: 7.2 });
  // what he had on his back stands where he does
  if (dark.carried) lay(putAt(p, azOfFace(B.face), dark.light, dark.carried), true);
  tray.out = false;
  snapLoad();
  OP.cineCam = null;
  OP.snap = true;
  IN.camManualT = land0.t = 0;
  S.phase = 'play';
  const l = solveLight({ ...dark.light, him: run.seen.end ? null : him() }); // once all of them have woken he is not in their way any more
  dark.great = run.over && l.all ? 60 : -1;
  if (heightHere() < 34) craterTone(run.over ? 0.6 : 1, 6);
  if (run.seen.fit) setHand();
  renderGoal();
  openPicture();
  if (run.over) return;
  const over = new Promise<void>((r) => (life.over = r));
  if (first) await arrive(no);
  // the page was closed between the light and the end of its scene
  else if (l.all) {
    // wherever he was when it was last written down, he stands before the lamp
    const F = P.flower, by = besideGlobe(dark.light);
    B.pos.copy(v3({ ...by, h: groundAt(by.u, by.v) }));
    B.face = toward(B.pos, v3(dark.light.G));
    dark.aside = true; // his own shadow puts none of them out
    travel(0, { pos: v3({ u: F.u + 1.2, v: F.v + 11.5, h: DOWN + 4.6 }), look: v3({ u: F.u, v: F.v, h: DOWN + 3 }) });
    await pdelay(1000, 1000);
    if (no === life.no) void finale(true);
  }
  // it was closed after his hand had fitted, before she had said it
  else if (run.seen.fit) say('alone', SAY.alone, () => true, 1.2, 1e9, true);
  return over;
}
/** The first picture: a mirror in the last sun, under it a hole without a floor, and down there one glint, with the spot of its light beside it. It stands still for two seconds, then the stick is his. */
async function arrive(no: number): Promise<void> {
  const m = P.A;
  while (seqState.id && no === life.no) await pdelay(50); // left and come again at once: the scene he left ends first
  if (no !== life.no) return;
  await runSequence({ id: 'c2-dark-in', skipFirst: true, checkpoint: false }, async (q) => {
    travel(0, { pos: v3({ u: m.u - 0.9, v: m.v + 4.4, h: m.h + 6.4 }), look: v3({ u: m.u - 5.5, v: m.v - 20, h: m.h - 17 }) });
    await q.hold(2000);
  });
  if (no !== life.no) return;
  cam.yaw = B.face + Math.PI;
  cam.pitch = 0.82;
  back(1600);
}
/** Away from here, whatever he is doing: everything it has set is taken back. Nothing that still waits for something touches the game after this. */
export function leave(): void {
  life.no++;
  const over = life.over;
  life.over = null;
  if (seqState.id?.startsWith('c2-dark')) skipSequence(); // what is left of a scene ends within a tenth of a second
  const ours = shot.path !== null || run.busy || run.hand !== null;
  if (hooks) Object.assign(actHooks, hooks), (hooks = null);
  dark.work = null;
  shot.path = null;
  wait.length = 0;
  Object.assign(scene, { to: null, face: null, step: null, palm: null });
  // what he had in hand or on his back is written down as it was; only what a scene was doing is over
  Object.assign(run, { hand: null, grab: -1, arm: -1, busy: false, wish: 0, edge: 0, pin: null, turn: null, sign: null, glint: null });
  looking.left = -1;
  Object.assign(dark, { hand: null, lamp: 0, lampWant: 0, down: null, slip: false, pull: -1, lift: -1, close: 0, beside: null, calm: 0, aside: false, noFace: false, warm: 0 });
  for (const s of [sprites.pin, sprites.glint]) if (s) s.visible = false;
  if (inDark()) {
    if (ours) (OP.cineCam = null), (OP.release = null);
    zoomCam(null, 0);
    camera.fov = CAMERA.fov;
    camera.updateProjectionMatrix();
    craterTone(0, 0.3);
    setAction(null);
    hideHint();
    clearVoice();
    clearSub();
    askNear(false);
    abilities.ask = false;
    B.palm.k = B.hail = B.tilt = 0;
    B.throwT = null;
    gaze.at = look.at = null;
    look.left = 0;
    tray.out = false;
    D.stage.classList.remove('dark-hail', 'dark-in', 'dark-calm');
    leaveDark();
  }
  over?.();
}

/** The trial by itself, without what leads to it (`?try=dark`, debug/dark-hooks.ts). */
export function registerDark(): void {
  registerChapter({
    id: 2, title: TITLE, order: 'free',
    puzzles: [{ key: KEY, title: TITLE, goal, save, load }],
    goal, begin: () => {}, resume: () => void enter(false), hint: answer, update, leave,
  });
  darkMenu();
  menuHooks.extra.push({ key: 'dark-ask', name: MENU.ask, on: () => inDark() && !run.over && !run.busy, opts: [['ask', MENU.askNow]], now: () => null, set: () => {
    hintCfg.enabled = true;
    ask();
    return true;
  } });
}
/** For the tests and the films. */
export const visit = { run, finale, begin, letGo, take, lay, press, second, deed, goal, answer, row, atHand, enter, leave };
