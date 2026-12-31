// The visit to the dark crater, from the rim until light stands in all seven blades (docs/design/dark-crater.md). The place and its light
// are world/dark/; what is said is lines.ts; taking and putting down is carry.ts. This file knows no solution: it hands him the mirrors,
// notes what he has seen for the first time (for words and for whoever is lost, never for a lock), and asks one question of the light:
// do all seven blades stand in it?
import * as THREE from 'three';
import { lerp, smooth } from '../../../core/math';
import { V, glowSprite } from '../../../core/three-helpers';
import { B, gaze } from '../../../actors/bolt';
import { load as tray, snapLoad } from '../../../actors/bolt-load';
import { cam } from '../../../camera/state';
import { releaseCine } from '../../../camera/rig';
import { cueMusic, hushMusic } from '../../../audio/music';
import { LIGHT_NOTES, PING_NOTES, craterTone, cue, prepareDark } from '../../../audio/sfx';
import { OP, S, SETTINGS, reduced } from '../../../game/state';
import { abilities, progress, puzzleState, registerChapter, solve } from '../../../game/chapters';
import { ask, hintCfg } from '../../../game/hints';
import { readAside, requestSave, saveCur, writeAside } from '../../../game/save';
import { IN, actHooks, joy, keys, standStill, touch } from '../../../input/controls';
import { runSequence, seqState, type SeqCtx } from '../../../story/sequencer';
import { askNear, glowGoal, hideHint, renderGoal, setAction, showHint, type ActionLabel, type Goal } from '../../../ui/hud';
import { menuHooks } from '../../../ui/menu';
import { clearVoice, sayLine, voice } from '../../../ui/mira-voice';
import { clearSub } from '../../../ui/text';
import { DARK_TAU } from '../../../config/ch2-dark';
import { setSun } from '../../../world/sky';
import { heightAt } from '../../../world/terrain';
import { apart as turnBy, toward } from '../../../world/dark/beams';
import { START as LIGHT, at as spotAt, solveLight, targets, turned, turnedRim, type Lit } from '../../../world/dark/light';
import { DOWN, ORIGIN, PLAN as P, RAD, ROCKS, apart, azOf, azOfFace, faceOf, flat, fromWorld, goesDown, groundAt, inIce, keepByGlass, keepIn, stand, toWorld, type P2, type Point, type Spot } from '../../../world/dark/plan';
import { anew, dark, darkSet, enterDark, him, inDark, poseGlasses, setBright, solve as solveNow } from '../../../world/dark/set';
import { BEAMS, U } from '../../../world/dark/shade';
import { PRINT } from '../../../world/dark/things';
import { dust, emit } from '../../../fx/particles';
import { noSand, stepSand, toss } from '../../../world/dark/sand';
import { STANCE, eased, follow, placeOf, ringOf, stanceAt, stepStance, type Stance } from './stance';
import { besideGlobe, clearOfIce, firstWay, globeAt, putAt, shadowView } from './carry';
import { GOAL, HINTS, HOW, MENU, SAY, TITLE } from './lines';

export const KEY = 'c2-light';
type Hand = 'A' | 'B' | 'C' | 'G';
type Row = keyof typeof HINTS;
/** m from which a thing can be reached; the great mirror is broad, and he looks close to it sooner. */
const REACH = 2.9, reachTo = (w: Hand): number => (w === 'B' ? 3.6 : REACH), ALL = { hold: 0.35 } as const;
/** s without a new sight: the world gives a sign, she can be asked, she says one thing about light. */
const LOST = [75, 120, 165] as const;

const run = {
  /** every sight he has had and every line said, once each */
  seen: {} as Record<string, boolean>,
  hand: null as Hand | null,
  /** s his view has been going to the glass; how far it has turned since the last tick */
  view: 0, tick: 0,
  /** s the stick has been held over */
  pushed: 0,
  slip: false,
  landed: 9,
  lost: 0, signs: 0,
  /** how often she was asked about each */
  asked: {} as Partial<Record<Row, number>>,
  /** s his face has stood in a glass; s the vein has stood lit; s all seven have */
  face: 0, vein: 0, all: 0,
  /** a throw: s since his arm went back */
  arm: -1, ran: 0,
  /** s his hand has lain on the small mirror before he lifts it (-1: no), how long it is to lie there, s since he reached for it */
  grab: -1, rest: 0.35, reach: 0,
  busy: false, over: false,
  pin: null as { at: Point; left: number } | null,
  /** a grain of light that runs down the south blade, or a glint on something: where from, where to */
  glint: null as { a: Point; b: Point; t: number; secs: number } | null,
  grain: 0,
};
const fresh = (): void => {
  Object.assign(run, { seen: {}, hand: null, view: 0, tick: 0, lost: 0, signs: 0, asked: {}, face: 0, vein: 0, all: 0, arm: -1, grab: -1, busy: false, over: false, pin: null, glint: null });
  Object.assign(dark, { light: LIGHT(), free: 0, warm: 0, carried: null, cage: 20, hand: null, great: -1, burst: 0, down: null, pull: -1, noFace: false, aside: false });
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
function say(key: string, lines: readonly string[], fits: () => boolean = () => true, late = 0, left = 14): void {
  if (run.seen['say:' + key]) return;
  run.seen['say:' + key] = true;
  wait.push({ s: late, lines, fits, left });
}
const wait: { s: number; lines: readonly string[]; fits: () => boolean; left: number }[] = [];
function stepSay(rdt: number): void {
  for (let i = wait.length - 1; i >= 0; i--) {
    const w = wait[i]!;
    w.s -= rdt;
    w.left -= rdt;
    if (w.s > 0 || run.hand || run.busy) {
      if (w.left < 0) wait.splice(i, 1);
      continue;
    }
    wait.splice(i, 1);
    if (w.fits()) for (const text of w.lines) void sayLine({ text, prio: 'story', fits: () => !run.busy && !run.hand });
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
standStill.push(() => inDark() && (run.hand !== null || run.arm >= 0 || run.grab >= 0 || run.busy || dark.pull >= 0 || shot.path !== null));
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
const azHand = (w: Hand): number => (w === 'A' ? dark.light.A.az : w === 'B' ? dark.light.B.az : w === 'C' ? dark.light.C.az : dark.cage);
function begin(w: Hand): void {
  run.hand = dark.hand = w;
  run.view = 0;
  sight('hand:' + w);
  cam.fp = false;
  shot.path = null;
  view.from = here();
  view.yaw = azHand(w);
  view.up = 0;
  view.back = 1;
  standBy(w);
  if (!run.seen.how) showHint(touch.mode ? HOW.touch : w === 'A' ? HOW.keysRim : HOW.keys);
  cue('mirrorTick');
}
function letGo(): void {
  const w = run.hand;
  if (!w) return;
  if (w === 'C' && palmOn('C') > 0.5) print(0.7); // the hand goes, and the print of one is left there to be seen
  run.hand = dark.hand = by.at = null;
  B.vel.set(0, 0, 0); // the step he was taking round the glass does not carry him on, over the lip
  hideHint();
  requestSave();
  if (w !== 'G') {
    cam.yaw = faceOf(azHand(w)) + Math.PI;
    cam.pitch = w === 'A' ? 0.5 : 0.13; // up here what he has done lies below him
    back(900);
  }
  // he has left the lower mirror in the dark: once he looks up to where its light used to come from
  if (w === 'B' && !dark.lit?.on.has('B') && !run.seen.lookUp) (run.seen.lookUp = true), (look.at = v3(P.A)), (look.left = 2.2);
}
const look = { at: null as THREE.Vector3 | null, left: 0 };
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
  if (!w && run.grab >= 0 && run.rest > 1 && by.at && S.phase === 'play') return goRound('C', v3(middle('C')), dark.light.C.az, dt), true;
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
  if (pushed && !run.seen.how) (run.seen.how = true), hideHint();
  run.tick += moved;
  if (run.tick > 6) {
    run.tick = 0;
    cue('mirrorTick', { level: 0.7 });
  }
  dark.down = null;
  dark.slip = false;
  run.view = Math.min(1, run.view + dt / 1.1);
  const m = v3(middle(w)), az = azHand(w);
  if (w === 'G') { // a lamp has no direction: he stands beside it, and the shadows of its cage go round
    B.face += turnBy(toward(B.pos, m), B.face) * (1 - Math.exp(-dt * 7));
    B.vel.set(0, 0, 0);
    return true;
  }
  solveNow();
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
  h.at.set(-S - 0.095, y, -0.012).applyMatrix4(e);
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

/* ---------- 持つ, 置く ---------- */
function take(w: 'C' | 'G'): void {
  sight('took:' + w);
  if (w === 'C' && dark.free < 1) {
    // it stands in the snow: it rocks, powder slides down, it stays
    if (dark.pull < 0) (dark.pull = 0), (dark.free = Math.min(0.96, dark.free + 0.04)), powder(10);
    B.face = toward(B.pos, world(dark.light.C));
    cue('iceTug');
    return;
  }
  // first his hand lies on it, for a moment, then it goes on his back
  if (w === 'C' && run.grab < 0) {
    // the first time he steps behind it, and long enough to see how it fits
    const first = !run.seen['say:hand'];
    if (first) standBy('C');
    if (first ? by.at : palmOn('C') > 0.5) return Object.assign(run, { grab: 0, rest: first ? 1.6 : 0.35, reach: 0 }), undefined;
  }
  run.grab = -1;
  if (w === 'C') print(2);
  dark.carried = w === 'C' ? 'c' : 'g';
  if (w === 'G') cam.pitch = Math.max(cam.pitch, 0.2);
  tray.out = true;
  cue('snapOn');
  anew();
  requestSave();
}
/** She has seen where his hand lay, while it lies there or as it leaves it. Not whose it was; and nobody says more. */
const print = (late: number): void => say('hand', SAY.hand, () => true, late);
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
type Deed = { do: 'turn' | 'leave' | 'lay' | 'throw'; w?: Hand } | null;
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
  if (d?.do === 'turn') begin(d.w!);
  else if (d?.do === 'leave') letGo();
  else if (d?.do === 'lay') lay();
  else if (d?.do === 'throw' && run.arm < 0) run.arm = 0;
  return true; // nothing of chapter 1 answers down here
}
/** The view's button: 「持つ」 where something can be taken, and nothing while his hands are full. */
function second(): boolean {
  if (!inDark()) return false;
  const d = deed();
  if (d?.do === 'turn' && (d.w === 'C' || d.w === 'G')) take(d.w);
  else if (d?.do === 'lay' && d.w) begin(d.w); // with a load on his back his hands are free for a glass
  return d?.do !== 'throw';
}
function label(): ActionLabel {
  const d = deed();
  if (!d) return { verb: null, also: null };
  if (d.do === 'leave') return { verb: 'leave', quiet: true, also: null };
  if (d.do === 'lay') return { verb: 'lay', quiet: true, also: d.w ? 'turn' : null };
  if (d.do === 'turn') return { verb: 'turn', also: d.w === 'C' || d.w === 'G' ? 'take' : null };
  // a step too far off to take it, the same button must not open another view
  return (['C', 'G'] as const).some((w) => flat(him(), spot(w)) < REACH + 1.5) ? { verb: 'throw', quiet: true, also: null } : { verb: 'throw', quiet: true };
}
function throwing(rdt: number): void {
  if (run.arm < 0) return;
  const was = run.arm;
  run.arm += rdt;
  B.throwT = run.arm;
  if (was < 0.24 && run.arm >= 0.24) {
    const s = Math.sin(B.face), c = Math.cos(B.face);
    cue('scoop', { level: 0.6 });
    toss(V(B.pos.x + s * 0.7 - c * 0.35, B.pos.y + 1.5, B.pos.z + c * 0.7 + s * 0.35), B.face, (beam) => {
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
  const quiet = (): boolean => !run.hand;
  if (heightHere() < 20 && dark.down === 'chute') say('frost', SAY.frost, () => heightHere() < 34);
  if (dark.sees && (run.face += rdt) > 0.8 && !run.seen['say:face']) (B.tilt = 1), say('face', SAY.face, () => flat(him(), P.B) < 7 || flat(him(), dark.light.C) < 7), sight('face');
  if (!dark.sees) run.face = 0;
  const through = l.legs.some((x) => x.self === 'T' && x.t > 3);
  run.vein = through ? run.vein + rdt : 0;
  for (const i of l.blades.keys()) {
    const inside = through || l.on.has('C') || l.on.has('G');
    if (sight('blade')) newGoal();
    if (through && l.on.has('C')) sight('bend');
    if (inside && heightHere() < -8 && !l.all && sight('inner')) newGoal();
    if (inside && heightHere() < -8 && !l.all) say('inner', SAY.inner, () => heightHere() < -8 && !run.over, 0.6, 60);
  }
  if (run.vein > 0) sight('vein');
  if (run.vein > 1 && !run.over && !l.all) say('vein', SAY.vein, () => run.vein > 0 && quiet());
  if (dark.carried === 'g' && l.on.has('G')) sight('lamp'), say('globe', SAY.globe, () => dark.carried === 'g', 0.8);
  if (l.on.has('C') && !dark.carried) sight('C lit');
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
const row = (): Row => {
  if (!dark.lit?.on.has('B') && !dark.lit?.on.has('M')) return 'dark';
  if (!run.seen.vein) return 'vein';
  if (dark.free < 1) return 'free';
  return run.seen.bend ? 'ring' : 'bend';
};
const WHERE: Record<Row, () => Point> = { dark: () => (heightHere() > 20 ? P.B : P.A), vein: () => P.M, free: () => spotAt(dark.light.C), bend: () => spotAt({ u: 3, v: -23.5 }), ring: () => spotAt(P.flower) };
/** Asked, she answers by what is still unseen: what she sees, what light does, and the third time plainly, with a mark for some seconds. */
function answer(): string | null {
  if (run.over) return null;
  const r = row(), n = Math.min(2, run.asked[r] ?? 0);
  run.asked[r] = n + 1;
  run.lost = Math.min(run.lost, 60);
  if (n === 2) run.pin = { at: WHERE[r](), left: 6 };
  return HINTS[r][n]!;
}
/** The clock counts s without a new sight. First the world gives a sign, without a word; then she can be asked. */
function help(rdt: number, playing: boolean): void {
  if (!playing || run.over || voice.busy || run.busy) return;
  const slow = SETTINGS.hintSpeed === 'soon' ? 0.5 : 1;
  if (SETTINGS.hintSpeed === 'off') return void (abilities.ask = false);
  run.lost += rdt * (run.hand ? 0.5 : 1);
  if (run.lost > LOST[run.signs]! * slow) {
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
function signal(): void {
  const p = him(), things: [string, Point][] = [['hand:B', P.B], ['took:G', spotAt(dark.light.G)], ['took:C', spotAt(dark.light.C)], ['vein', P.M]];
  // while the great mirror is dark: from the rim it glints; from beside it, the one up there in the sun does
  if (!dark.lit?.on.has('B') && !dark.lit?.on.has('M') && !run.seen.vein) {
    const at = p.h > 20 ? P.B : P.A;
    run.glint = { a: at, b: at, t: 0, secs: 2.4 };
    return cue('darkPing', { hz: PING_NOTES[0], level: 0.9 });
  }
  const near = dark.carried ? null : things.filter(([k, q]) => !run.seen[k] && flat(p, q) < 25 && Math.abs(q.h - p.h) < 6).sort((a, b) => flat(p, a[1]) - flat(p, b[1]))[0];
  const top: Point = { u: P.flower.u, v: P.flower.v - P.flower.r + 0.6, h: DOWN + P.flower.top[3]! };
  run.glint = near ? { a: near[1], b: near[1], t: 0, secs: 1.6 } : { a: top, b: { ...top, h: DOWN + 3 }, t: 0, secs: 4 };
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
    if ((p.left -= rdt) <= 0) run.pin = null;
    sprites.pin!.position.copy(v3(p.at));
    sprites.pin!.material.opacity = 0.55 * smooth(0, 1.5, p.left) * (0.6 + 0.4 * Math.sin(p.left * 3));
    sprites.pin!.scale.setScalar(1.3 + 0.04 * flat(p.at, him()));
  }
  if (g) {
    const k = Math.min(1, (g.t += rdt) / g.secs), m = sprites.glint!;
    m.position.copy(v3(g.a)).lerp(v3(g.b), k * k);
    m.material.opacity = 0.9 * Math.sin(Math.PI * k);
    m.scale.setScalar(0.5 + 0.02 * flat(g.a, him()));
    if (k >= 1) run.glint = null;
  }
}

/* ---------- the end ---------- */
/** All seven stand in the light. The picture was whole one frame after the last turn; this only gives it time, silence and a little company. */
async function finale(again = false): Promise<void> {
  if (run.busy) return;
  const l = dark.light, still = reduced();
  const inside = again || heightHere() < -8, F = P.flower;
  hideHint();
  run.hand = dark.hand = null;
  run.grab = -1;
  dark.warm = 0;
  run.busy = true;
  run.seen.end = true;
  dark.great = 0;
  dark.noFace = dark.aside = true;
  clearVoice();
  clearSub(); // also what she was just saying: everything is silent now
  hushMusic(0.05);
  craterTone(0, 0.1);
  const hold = here(), side = { p: besideGlobe(l) as Spot };
  let hail = -1;
  scene.step = (rdt) => {
    if (hail >= 0) B.hail = smooth(0, 0.9, (hail += rdt)) * (1 - smooth(8, 9.4, hail));
  };
  /** The globe stands, and he beside it: as it will be when he has the stick again. */
  const settle = (): void => {
    if (dark.carried === 'g') lay(globeAt(l), true);
    else if (dark.carried) lay(undefined, true);
    side.p = besideGlobe(l);
    B.vel.set(0, 0, 0);
    B.pos.copy(v3({ ...side.p, h: groundAt(side.p.u, side.p.v) }));
    dark.lampWant = 0;
  };
  const g = (du: number, dv: number, h: number): THREE.Vector3 => v3({ u: F.u + du, v: F.v + dv, h: DOWN + h });
  if (!shot.path) travel(0, hold); // the first picture is the one he made himself
  await runSequence({ id: 'c2-dark-end', skipFirst: true, onSkip: settle }, async (q: SeqCtx) => {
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
    const s = side.p, out = azOf(l.G, s) * RAD, bu = -Math.sin(out), bv = -Math.cos(out), see = shadowView(l, s), far = v3(see.at), eye2 = v3(see.eye);
    // round him and round the globe, never over them: m behind the globe, m aside of the line, m up
    const at = (back: number, aside: number, h: number): Point => ({ u: l.G.u + bu * back + bv * aside, v: l.G.v + bv * back - bu * aside, h: DOWN + h });
    const ball = v3({ ...l.G, h: DOWN + 1.6 }), he = v3({ ...s, h: DOWN + 1.8 }), away = flat(l.G, s);
    // on the side where he will be looked at from, unless the ice stands there: then on the other one, and across behind the globe
    const behind = (see.eye.u - l.G.u) * bu + (see.eye.v - l.G.v) * bv, k = (see.eye.u - l.G.u) * bv - (see.eye.v - l.G.v) * bu < 0 ? -1 : 1, first = (w: number): Point => at(-away + 0.4, 1.75 * w, 2.3), way = clearOfIce(first(k)) > 0.7 || clearOfIce(first(k)) > clearOfIce(first(-k)) ? k : -k;
    const round: Eye[] = [{ pos: v3(first(way)), look: ball }, { pos: v3(at(-0.4, 2.9 * way, 2.3)), look: ball }];
    round.push({ pos: v3(way === k ? at(Math.max(0.8, behind * 0.75), 2.2 * k, 2.4) : at(2.4, 0.6 * way, 2.6)), look: he });
    if (!inside) {
      const over = v3({ u: -2, v: -6, h: 9 }), mid = v3({ u: -1, v: -20, h: 1 });
      if (still) travel(0, { pos: eye2, look: far });
      else travel(9.5, here(), { pos: over, look: g(0, 0, 6) }, { pos: mid, look: g(0, 0, 4) }, { pos: v3({ u: s.u + 0.6, v: s.v + 6, h: DOWN + 4.4 }), look: g(0, 0, 2.5) });
      await q.hold(still ? 200 : 7500);
      B.pos.copy(v3({ ...s, h: groundAt(s.u, s.v) }));
      B.face = toward(B.pos, v3(l.G));
      if (!still) {
        await q.hold(2000);
        travel(7.5, here(), ...round, { pos: eye2, look: far });
        await q.hold(1500);
      }
    } else if (!still) travel(9.5, here(), ...round, { pos: eye2, look: far });
    await q.hold(1700);
    // he notices the shadow, as soon as he has come to where he stands
    scene.face = Math.atan2(far.x - B.pos.x, far.z - B.pos.z);
    look.at = far.clone().setY(far.y + 2);
    look.left = 9;
    // the view has come to rest on it before he lifts the hand
    await q.hold(still ? 1200 : 3600);
    if (scene.to) B.pos.copy(v3({ ...s, h: groundAt(s.u, s.v) })), (scene.to = null);
    hail = 0;
    await q.hold(2000);
    await q.say(SAY.end[0]);
    await q.hold(2600);
    await q.say(SAY.end[1]);
    await q.hold(1800);
    // straight up: 24 m of ice, and grains against the stars
    look.left = 0;
    const by = l.G.u > F.u ? -1 : 1; // past the globe, on its free side
    if (!still) travel(13, here(), { pos: g(by * 2.3, 0.2, 1.7), look: g(-by * 0.4, -4.4, 6) }, { pos: g(by * 1.9, 1.0, 0.9), look: g(0, -3.8, 17) });
    await q.hold(5200);
    await q.say(SAY.end[2]);
    await q.hold(6500);
    scene.face = toward(B.pos, v3(l.G));
    if (still) return;
    // back over his head to where the view stands behind him, not through the ice at his side
    const n = -bu, m = -bv; // from the globe to him
    travel(4, here(), { pos: v3({ u: s.u, v: s.v, h: DOWN + 5.6 }), look: g(0, 0, 4.5) }, { pos: v3({ u: s.u + n * 7, v: s.v + m * 7, h: DOWN + 3.2 }), look: v3({ ...s, h: DOWN + 2.4 }) });
    await q.hold(4000);
  });
  settle();
  Object.assign(scene, { to: null, face: null, step: null });
  B.hail = 0;
  look.left = 0;
  dark.noFace = dark.aside = false;
  B.face = toward(B.pos, v3(l.G));
  cam.yaw = B.face + Math.PI;
  back(1200);
  run.busy = false;
  run.over = true;
  if (dark.great < 0) dark.great = 0;
  craterTone(0.6, 6);
  if (puzzleState(KEY) !== 'solved') solve(KEY);
  requestSave();
  renderGoal();
}
/** What a scene has him do. */
const scene = { to: null as Spot | null, face: null as number | null, step: null as ((rdt: number) => void) | null };

/* ---------- every frame ---------- */
function update(rdt: number): void {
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
    // down on his feet, the view lifts from the ground before him to what he has come to, unless a finger is on it
    run.landed = dark.down ? 0 : run.landed + rdt;
    if (run.landed < 3 && B.ground && performance.now() - IN.camManualT > 1200) cam.pitch += (0.13 - cam.pitch) * (1 - Math.exp(-rdt * 2.4));
  }
  if (run.grab >= 0) {
    run.reach += rdt;
    if (run.rest < 1 || B.palm.k > 0.7) run.grab += rdt;
    if (run.rest > 1 && B.palm.k > 0.7) print(0.5);
    if (run.grab > run.rest || run.reach > 4) by.at = null, take('C');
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
    thaw(rdt, l);
    run.all = l.all && !run.over ? run.all + rdt : 0;
    if (run.all > ALL.hold) void finale();
  }
  stepSay(rdt);
  stepSand(rdt);
  marks(rdt);
  help(rdt, playing);
  setAction(label());
}

/* ---------- the chapter ---------- */
/** The card has a new line: it glows once, softly, so that he sees it. */
const newGoal = (): void => (renderGoal(), glowGoal());
const goal = (): Goal => (run.over ? GOAL.done : run.seen.inner ? GOAL.one : run.seen.blade ? GOAL.seen : GOAL.first);
const BRIGHT = 'dark-bright';
const num = (x: unknown, or: number, lo = -1e3, hi = 1e3): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : or);
export function registerDark(): void {
  registerChapter({
    id: 2,
    title: TITLE,
    order: 'free',
    puzzles: [{
      key: KEY, title: TITLE, goal,
      save: () => {
        const l = dark.light, r = (x: number): number => Math.round(x * 1000) / 1000;
        return { a: [r(l.A.az), r(Math.atan(l.A.slope) / RAD)], b: r(l.B.az), c: [r(l.C.u), r(l.C.v), r(l.C.az)], free: r(dark.free), g: [r(l.G.u), r(l.G.v), r(dark.cage)], carried: dark.carried, seen: Object.keys(run.seen), over: run.over };
      },
      load: (d) => {
        fresh();
        const v = (d ?? {}) as { a?: number[]; b?: number; c?: number[]; free?: number; g?: number[]; carried?: string; seen?: string[]; over?: boolean }, l = dark.light;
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
        run.over = !!v.over;
        anew();
      },
    }],
    goal,
    begin: () => {},
    resume: (s) => enter(!s.puzzles[KEY]?.data),
    hint: answer,
    update,
  });
  dark.work = turn;
  actHooks.down = press;
  actHooks.second = second;
  const kept = Number(readAside(BRIGHT));
  if (kept === 0 || kept === 2) dark.bright = readAside(BRIGHT) === null ? 1 : kept;
  menuHooks.extra.push(
    { key: 'dark', name: MENU.bright, on: inDark, opts: MENU.steps.map((t, i) => [String(i), t] as [string, string]), now: () => String(dark.bright), set: (v) => { setBright(Number(v) as 0 | 1 | 2); writeAside(BRIGHT, v); } },
    { key: 'dark-ask', name: MENU.ask, on: () => inDark() && !run.over && !run.busy, opts: [['ask', MENU.askNow]], now: () => null, set: () => {
      hintCfg.enabled = true;
      ask();
      return true;
    } },
  );
}
/** Into the place, as far as one had come. first: from the very beginning. */
async function enter(first: boolean): Promise<void> {
  setSun(DARK_TAU);
  prepareDark();
  enterDark();
  noSand();
  if (first) fresh();
  wait.length = 0;
  lit0.on.clear();
  shot.path = null;
  Object.assign(scene, { to: null, face: null, step: null });
  B.palm.k = 0;
  run.grab = -1;
  askNear(true);
  Object.assign(dark, { warm: 0, lamp: 0, lampWant: 0, down: null, pull: -1, hand: null });
  abilities.ask = false;
  const b = saveCur.save?.bolt, p = first || !b ? P.start : { u: b.x - ORIGIN.x, v: ORIGIN.z - b.z }, [u, v] = keepIn(p.u, p.v);
  B.pos.copy(v3({ u, v, h: groundAt(u, v) }));
  if (first) B.face = faceOf(P.start.az);
  B.vel.set(0, 0, 0);
  B.hail = 0;
  Object.assign(cam, { fp: false, yaw: B.face + Math.PI, pitch: 0.13, dist: 7.2 });
  // what he had on his back stands where he does
  if (dark.carried) lay(putAt({ u, v }, azOfFace(B.face), dark.light, dark.carried), true);
  tray.out = false;
  snapLoad();
  OP.cineCam = null;
  OP.snap = true;
  IN.camManualT = 0;
  S.phase = 'play';
  const l = solveLight({ ...dark.light, him: him() });
  dark.great = run.over && l.all ? 60 : -1;
  if (heightHere() < 34) craterTone(run.over ? 0.6 : 1, 6);
  renderGoal();
  if (first) return arrive();
  // the page was closed between the light and its scene
  if (!run.over && l.all) {
    // wherever he was when it was last written down, he stands before the lamp
    const F = P.flower, by = besideGlobe(dark.light);
    B.pos.copy(v3({ ...by, h: groundAt(by.u, by.v) }));
    B.face = toward(B.pos, v3(dark.light.G));
    travel(0, { pos: v3({ u: F.u + 1.2, v: F.v + 11.5, h: DOWN + 4.6 }), look: v3({ u: F.u, v: F.v, h: DOWN + 3 }) });
    return finale(true);
  }
}
/** The first picture: a mirror in the last sun, under it a hole without a floor, and down there one glint, with the spot of its light beside it. It stands still for two seconds, then the stick is his. */
async function arrive(): Promise<void> {
  const m = P.A;
  await runSequence({ id: 'c2-dark-in', skipFirst: true }, async (q) => {
    travel(0, { pos: v3({ u: m.u - 0.9, v: m.v + 4.4, h: m.h + 6.4 }), look: v3({ u: m.u - 5.5, v: m.v - 20, h: m.h - 17 }) });
    await q.hold(2000);
  });
  cam.yaw = B.face + Math.PI;
  cam.pitch = 0.82;
  back(1600);
}
/** For the tests and the films. */
export const visit = { run, finale, begin, letGo, take, lay, press, second, deed, goal, answer, row, atHand };
