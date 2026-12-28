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
import { hideHint, renderGoal, setAction, showHint, type ActionLabel, type Goal } from '../../../ui/hud';
import { menuHooks } from '../../../ui/menu';
import { clearVoice, sayLine, voice } from '../../../ui/mira-voice';
import { clearSub } from '../../../ui/text';
import { setSun } from '../../../world/sky';
import { heightAt } from '../../../world/terrain';
import { apart as turnBy, toward } from '../../../world/dark/beams';
import { START as LIGHT, at as spotAt, solveLight, targets, turned, turnedRim, type Lit } from '../../../world/dark/light';
import { DOWN, ORIGIN, PLAN as P, RAD, ROCKS, apart, azOf, azOfFace, faceOf, flat, fromWorld, groundAt, keepIn, stand, toWorld, type P2, type Point, type Spot } from '../../../world/dark/plan';
import { DARK_TAU, anew, dark, darkSet, enterDark, him, inDark, setBright, solve as solveNow } from '../../../world/dark/set';
import { BEAMS, U } from '../../../world/dark/shade';
import { noSand, stepSand, toss } from '../../../world/dark/sand';
import { besideGlobe, clearOfIce, firstWay, globeAt, putAt, shadowView } from './carry';
import { GOAL, HINTS, HOW, MENU, SAY, TITLE } from './lines';

export const KEY = 'c2-light';
type Hand = 'A' | 'B' | 'C' | 'G';
type Row = keyof typeof HINTS;
/** m from which a thing can be reached. */
const REACH = 2.9, ALL = { hold: 0.35 } as const;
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
  busy: false, over: false,
  pin: null as { at: Point; left: number } | null,
  /** a grain of light that runs down the south blade, or a glint on something: where from, where to */
  glint: null as { a: Point; b: Point; t: number; secs: number } | null,
  grain: 0,
};
const fresh = (): void => {
  Object.assign(run, { seen: {}, hand: null, view: 0, tick: 0, lost: 0, signs: 0, asked: {}, face: 0, vein: 0, all: 0, arm: -1, busy: false, over: false, pin: null, glint: null });
  Object.assign(dark, { light: LIGHT(), free: 0, carried: null, cage: 20, hand: null, great: -1, burst: 0, down: null, pull: -1, noFace: false, aside: false });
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
function say(key: string, lines: readonly string[], fits: () => boolean = () => true, late = 0): void {
  if (run.seen['say:' + key]) return;
  run.seen['say:' + key] = true;
  wait.push({ s: late, lines, fits, left: 14 });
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
standStill.push(() => inDark() && (run.hand !== null || run.arm >= 0 || run.busy || dark.pull >= 0 || shot.path !== null));
const view = { from: null as Eye | null, yaw: 0, look: V(0, 0, 0), pos: V(0, 0, 0), up: 0, back: 1 };
const azHand = (w: Hand): number => (w === 'A' ? dark.light.A.az : w === 'B' ? dark.light.B.az : w === 'C' ? dark.light.C.az : dark.cage);
function begin(w: Hand): void {
  run.hand = dark.hand = w;
  run.view = 0;
  sight('hand:' + w);
  cam.fp = false;
  shot.path = null;
  view.from = here();
  view.yaw = azHand(w);
  view.look.copy(view.from.look);
  view.up = 0;
  view.back = 1;
  if (!run.seen.how) showHint(touch.mode ? HOW.touch : w === 'A' ? HOW.keysRim : HOW.keys);
  cue('mirrorTick');
}
function letGo(): void {
  const w = run.hand;
  if (!w) return;
  run.hand = dark.hand = null;
  B.vel.set(0, 0, 0); // the step he was taking round the glass does not carry him on, over the lip
  hideHint();
  requestSave();
  if (w !== 'G') {
    cam.yaw = faceOf(azHand(w)) + Math.PI;
    cam.pitch = 0.13;
    back(900);
  }
  // he has left the lower mirror in the dark: once he looks up to where its light used to come from
  if (w === 'B' && !dark.lit?.on.has('B') && !run.seen.lookUp) (run.seen.lookUp = true), (look.at = v3(P.A)), (look.left = 2.2);
}
const look = { at: null as THREE.Vector3 | null, left: 0 };
/** Is this in the ground or in a rock? */
const walled = (p: THREE.Vector3): boolean => {
  const { u, v } = fromWorld(p.x, p.z), h = p.y - ORIGIN.y;
  return heightAt(p.x, p.z) > p.y - 0.4 || ROCKS.some((r) => h < r.top + 0.3 && Math.hypot(u - r.u, v - r.v) < r.r + 0.4);
};
/** Where the light of this glass ends, or a place 14 m along it, whichever is nearer. */
function patch(w: Hand, most: number): Point {
  const l = dark.lit?.legs.find((x) => x.self === w), m = middle(w), az = azHand(w), t = Math.min(most, l ? l.t : most), slope = l?.slope ?? 0;
  return { u: m.u + Math.sin(az * RAD) * t, v: m.v + Math.cos(az * RAD) * t, h: m.h + slope * t };
}
function turn(rdt: number): void {
  const w = run.hand;
  if (!w) return;
  const s = stick(), was = azHand(w), pushed = Math.hypot(s.x, w === 'A' ? s.y : 0) > 0.2, l = dark.light, near = targets(middle(w), l, w);
  let moved: number;
  if (w === 'A') {
    const e = Math.atan(l.A.slope) / RAD;
    l.A = turnedRim(l.A, s.x, s.y, rdt, near, (run.pushed = pushed ? run.pushed + rdt : 0));
    moved = Math.abs(apart(l.A.az, was)) * Math.cos(e * RAD) + Math.abs(Math.atan(l.A.slope) / RAD - e);
  } else {
    const now = turned(was, s.x, rdt, w === 'G' ? [] : near);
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
  run.view = Math.min(1, run.view + rdt / 1.1);
  const m = v3(middle(w)), az = azHand(w);
  if (w === 'G') { // a lamp has no direction: he stands beside it, and the shadows of its cage go round
    B.face += turnBy(toward(B.pos, m), B.face) * (1 - Math.exp(-rdt * 7));
    B.vel.set(0, 0, 0);
    return;
  }
  // the view stands behind the glass and looks where its light goes
  const still = reduced(), e = still ? 1 : smooth(0, 1, run.view), to = v3(patch(w, w === 'A' ? 95 : 14));
  view.yaw += apart(az, view.yaw) * (run.view < 0.05 && still ? 1 : 1 - Math.exp(-rdt * 4)); // also with less movement: his own hand turns it, and a view that stayed would not see where the light goes
  const dx = Math.sin(view.yaw * RAD), dz = -Math.cos(view.yaw * RAD), rim = w === 'A';
  // with a wall behind his back it comes nearer, it does not climb the wall
  let room = 1;
  while (!rim && room > 0.45 && walled(V(m.x - (dx * 4.3 + dz * 1.5) * room, m.y + 2.4, m.z - (dz * 4.3 - dx * 1.5) * room))) room -= 0.05;
  view.back += (room - view.back) * (run.view < 0.05 ? 1 : 1 - Math.exp(-rdt * 5));
  const q = view.back;
  const pos = rim ? V(m.x - dx * 2.7 - dz * 1.5, m.y + 4.6, m.z - dz * 2.7 + dx * 1.5) : V(m.x - (dx * 4.3 + dz * 1.5) * q, m.y + 2.6 + (1 - q) * 0.9, m.z - (dz * 4.3 - dx * 1.5) * q);
  // over what lies between the eye and the first metres of the way
  let up = 0;
  for (let k = 0.6; k < (rim ? 16 : 6); k += 0.8) {
    const f = k / Math.max(1, Math.hypot(to.x - pos.x, to.z - pos.z)), x = lerp(pos.x, to.x, f), z = lerp(pos.z, to.z, f);
    if (f < 0.8) up = Math.max(up, (heightAt(x, z) + 0.5 - lerp(pos.y, to.y, f)) / (1 - f));
  }
  view.up += (Math.min(9, Math.max(up, heightAt(pos.x, pos.z) + 0.6 - pos.y, 0)) - view.up) * (1 - Math.exp(-rdt * 5));
  pos.y += view.up;
  const close = (1 - q) / 0.55, far = 7 - 4 * close, aim = rim ? to : V(m.x + dx * far, lerp(m.y - 0.5, to.y, 0.25) - 0.5 * close, m.z + dz * far);
  view.look.lerp(aim, run.view < 0.05 ? 1 : 1 - Math.exp(-rdt * (rim ? 7 : 9)));
  setEye(view.from!.pos.clone().lerp(pos, e), view.from!.look.clone().lerp(view.look, e));
  // he stands behind the glass, out of both ways of the light, and goes round with it
  const plate = darkSet().things[w].plate, n = V(0, 0, 1).applyQuaternion(plate.getWorldQuaternion(new THREE.Quaternion())), a = Math.atan2(-n.x, -n.z) + 0.35, now = toward(m, B.pos), go = now + Math.max(-1, Math.min(1, turnBy(a, now)));
  walk(rdt, { x: m.x + Math.sin(go) * 1.35, z: m.z + Math.cos(go) * 1.35 }, faceOf(az), 6, 6, true); // he steps sideways, his eyes stay on where the light goes
}
/** He goes there by himself, and stands turned to `face`; `side`: turned so all the way. */
function walk(rdt: number, to: P2, face: number, most: number, keen = 3.5, side = false): void {
  const dx = to.x - B.pos.x, dz = to.z - B.pos.z, d = Math.hypot(dx, dz), v = Math.min(most, d * keen);
  if (d > 0.05) B.vel.set((dx / d) * v, 0, (dz / d) * v);
  B.face += turnBy(d > 0.6 && !side ? Math.atan2(dx, dz) : face, B.face) * (1 - Math.exp(-rdt * 7));
}

/* ---------- 持つ, 置く ---------- */
function take(w: 'C' | 'G'): void {
  sight('took:' + w);
  if (w === 'C' && dark.free < 1) {
    // its foot is in the ice: it rocks, a little frost trickles, it stays
    if (dark.pull < 0) dark.pull = 0;
    B.face = toward(B.pos, world(dark.light.C));
    cue('iceTug');
    return;
  }
  dark.carried = w === 'C' ? 'c' : 'g';
  if (w === 'G') cam.pitch = Math.max(cam.pitch, 0.2);
  tray.out = true;
  cue('snapOn');
  anew();
  requestSave();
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
  let best: Hand | null = null, d = REACH;
  for (const w of ['A', 'B', 'C', 'G'] as const) {
    if (dark.carried === w.toLowerCase()) continue; // it is on his back
    const p = world(spot(w)), h = middle(w).h - heightHere(), off = Math.hypot(B.pos.x - p.x, B.pos.z - p.z);
    if (h > 4 || h < -2) continue;
    const k = off + 0.35 * Math.abs(turnBy(toward(B.pos, p), B.face)) / Math.PI;
    if (off < REACH && k < d + 0.35) (best = w), (d = k - 0.35);
  }
  return best;
}
function deed(): Deed {
  if (S.phase !== 'play' || seqState.id || run.busy || !inDark()) return null;
  if (run.hand) return { do: 'leave' }; // always, whatever else is the matter with him
  if (dark.down || dark.pull >= 0 || shot.path) return null;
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
    if (sight('blade')) renderGoal();
    if (through && l.on.has('C')) sight('bend');
    if (inside && heightHere() < -8 && !l.all) sight('inner'), say('inner', SAY.inner, () => heightHere() < -8 && !run.over, 0.6);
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
/** The lit globe looks at the foot of the small mirror: the frost lets go of it. The warmth adds up. */
function thaw(rdt: number, l: Lit): void {
  if (!l.thaw || dark.free >= 1) return;
  dark.free = Math.min(1, dark.free + rdt / 3);
  run.grain -= rdt;
  if (run.grain <= 0) (run.grain = 0.3), cue('iceGrain', { level: 0.9 });
  if (dark.free < 1) return;
  dark.light.C.free = true;
  cue('iceTug', { level: 0.8 });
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
const WHERE: Record<Row, () => Point> = { dark: () => P.A, vein: () => P.M, free: () => spotAt({ u: -26, v: 1 }), bend: () => spotAt({ u: 3, v: -23.5 }), ring: () => spotAt(P.flower) };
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
    turn(rdt);
    throwing(rdt);
    stir(rdt);
    if (dark.slip && !run.slip) cue('iceTug', { level: 0.6 });
    run.slip = dark.slip;
    // down on his feet, the view lifts from the ground before him to what he has come to, unless a finger is on it
    run.landed = dark.down ? 0 : run.landed + rdt;
    if (run.landed < 3 && B.ground && performance.now() - IN.camManualT > 1200) cam.pitch += (0.13 - cam.pitch) * (1 - Math.exp(-rdt * 2.4));
  }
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
const goal = (): Goal => (run.over ? GOAL.done : run.seen.blade ? GOAL.seen : GOAL.first);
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
  Object.assign(dark, { lamp: 0, lampWant: 0, down: null, pull: -1, hand: null });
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
/** The first picture: a mirror in the last sun, and under it a hole without a floor. It stands still for two seconds, then the stick is his. */
async function arrive(): Promise<void> {
  const m = P.A;
  await runSequence({ id: 'c2-dark-in', skipFirst: true }, async (q) => {
    travel(0, { pos: v3({ u: m.u + 0.4, v: m.v + 7.4, h: m.h + 3.4 }), look: v3({ u: m.u - 6.5, v: m.v - 24, h: m.h - 15 }) });
    await q.hold(2000);
  });
  cam.yaw = B.face + Math.PI;
  cam.pitch = 0.24;
  back(1600);
}
/** For the tests and the films. */
export const visit = { run, finale, begin, letGo, take, lay, press, second, deed, goal, answer, row, atHand };
