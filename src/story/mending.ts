// Bolt mends the ship with his own hands: from the press on the button to the wide picture, blow by blow, and each blow moves one
// piece of her one step. This is the runner; what happens is the list in config/mend.ts, every sum is in mend-score.ts, how he
// looks at it is actors/bolt-mend.ts. One clock, the frame's real time: it stands still with the page and with the pause.
//   flow.finishInstall() calls mend(n, seat); main.ts calls stepMending() every frame before Bolt is drawn.
// The save is made when the part sits (`seat`); all that follows only changes what is seen, and ends in shipPose(n) however it ends.
import '../styles/mend.css';
import * as THREE from 'three';
import { BLOW, LEAVE, MENDS, SEAT, STEEL, WIDE, type Beat } from '../config/mend';
import { DUST } from '../config/ship';
import { cueMusic } from '../audio/music';
import { audio, cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { landSound } from '../audio/follow';
import { B, gaze } from '../actors/bolt';
import { newMending } from '../actors/bolt-mend';
import { cam } from '../camera/state';
import { angLerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { emit, sparks } from '../fx/particles';
import { OP, S, isPaused, reduced } from '../game/state';
import { IN, joy } from '../input/controls';
import { FLASH, flash } from '../render/renderer';
import { displayLight } from '../world/halo';
import { hangDish } from '../world/dish';
import { azOf } from '../world/layout';
import { stutterWindows } from '../world/mira-lights';
import { rocket, setRepaired, ship } from '../world/rocket';
import { drivePlate, hastenPlate, seatPlate } from '../world/ship-plates';
import { heatPiece, showPieces, snapPiece, steelOn } from '../world/ship-mend';
import { dustWaits, joints, pose, setDust, shipPose } from '../world/ship-pose';
import { pol, type Joint } from '../world/ship-stance';
import { heightAt } from '../world/terrain';
import { D } from '../ui/dom';
import { hideHint } from '../ui/hud';
import { CLING, HEART, PLATE_CLAP, boltAt, decide, heldClock, hurtOf, isBlow, isPull, newClock, onShip, passed, place, platesOf, prepare, tail, valuesOf, viewAt, viewOf, type Clock, type Course, type Finger, type Play, type Values } from './mend-score';
import { VOICES, billow, home, lowFoot, puffAt, shed } from './ship-feel';
import { fastText } from './timing';

export type Part = 1 | 2 | 3 | 4;
interface Run {
  p: Play;
  c: Clock;
  o: Course;
  f: Finger;
  t: number;
  /** the part is on her, and the save made */
  seated: boolean;
  /** the beat whose sound is on its way */
  ordered: number;
  sung: boolean;
  /** what still comes after a blow: dust, a heartbeat */
  later: { at: number; run: () => void }[];
  /** the stick: it has been let go once; for how long it is pushed */
  free: boolean;
  pushed: number;
  /** last frame: where he was, and in the air */
  was: THREE.Vector3 | null;
  air: boolean;
  /** what of her is seen, as last set */
  said: string;
  shown: string;
  /** the wrench on its way from one point to the next: the beat, and since when */
  hand: { i: number; t: number; aim: THREE.Vector3; dir: THREE.Vector3; up: THREE.Vector3 };
  ends: Ends;
  done: (whole: boolean) => void;
}
/** What is the game's and not the scene's: story/mending.ts plays, whoever starts it says what counts. */
export interface Ends {
  /** the moment from which on it counts: the save. Called once, also when the player leaves before it */
  seat: () => void;
  /** the last blow has been: sounds, music. Called once */
  sing: () => void;
  /** she shall stand like this now, whatever has been seen; left: the player has ended it */
  settle: (left: boolean) => void;
  /** false: what he works on is no longer there (another save, a leap in the story), and it ends without a word */
  still?: () => boolean;
  /** S.phase meanwhile; 'cine' (else) is saved as fitted, so what is no repair (a plate) must stay in 'play' */
  phase?: 'cine' | 'play';
}
let run: Run | null = null;
/** Read by the save, the button and the tests. */
export const mending = {
  get on(): boolean {
    return !!run;
  },
  /** Where the save shall have him: on the ground, clear of her. */
  get ground(): THREE.Vector3 | null {
    return run && standAt(run.p);
  },
};
const standAt = (p: Play): THREE.Vector3 => {
  const g = place(...p.score.end);
  return g.setY(heightAt(g.x, g.z));
};

/* ---------- the finger ---------- */
const down = new Set<string | number>(), ways = new Set<string>(), WAYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
const ours = (e: Event): boolean => !(e.target instanceof Element && e.target.closest('#joy,#vol,#status'));
function press(e: PointerEvent): void {
  if (!run || !ours(e) || isPaused()) return;
  down.add(e.pointerId);
  tapped(run);
}
function key(e: KeyboardEvent): void {
  const k = e.key.toLowerCase();
  if (!run || e.repeat || !ours(e) || isPaused()) return;
  if (k === ' ') leave(run);
  else if (WAYS.includes(k)) ways.add(k);
  else if (k === 'e' || k === 'enter') {
    down.add(k);
    tapped(run);
  } else return;
  e.preventDefault();
}
const release = (e: PointerEvent): void => void down.delete(e.pointerId);
const keyUp = (e: KeyboardEvent): void => {
  down.delete(e.key.toLowerCase());
  ways.delete(e.key.toLowerCase());
};
const letAll = (): void => (down.clear(), ways.clear());
const EARS = [['pointerdown', press], ['pointerup', release], ['pointercancel', release], ['keydown', key], ['keyup', keyUp], ['blur', letAll]] as [string, EventListener][];
function listen(on: boolean): void {
  letAll();
  for (const [name, f] of EARS) on ? window.addEventListener(name, f, true) : window.removeEventListener(name, f, true);
}
/** One tap: one blow; in the wide picture, once it has been seen, the end of it. */
function tapped(r: Run): void {
  const last = r.c.at.at(-1)!;
  if (r.o.n < r.p.score.beats.length) r.f.taps++;
  else if (!r.p.score.plates && r.t > last + WIDE.tap) finish(r); // up at a plate he has to come down first
}
/** The stick: he goes. What is left comes home together, with one soft blow; in the wide picture it is simply over. */
function leave(r: Run): void {
  if (r.c.left < Infinity) return;
  if (r.o.n >= r.p.score.beats.length) {
    if (r.p.score.plates) r.c.left = r.t; // he only comes down a little faster
    else finish(r);
    return;
  }
  r.c.left = r.t;
  if (!r.seated) seat(r);
  cue('tapIron', { hz: note('D5'), level: 0.8, at: 0.3 });
  cue('shipSeat', { level: 0.6, at: 0.32 });
  for (const n of r.p.score.plates ?? []) r.later.push({ at: r.t + LEAVE.ease, run: () => seatPlate(n) });
  r.later.push({ at: r.t + LEAVE.ease, run: () => (sing(r), shed(5)) });
}
function feel(r: Run, dt: number): void {
  const held = IN.eHeld || down.size > 0, far = Math.hypot(joy.x, joy.y);
  if (r.f.held && !held) r.f.let = r.t;
  r.f.held = held;
  r.free ||= far < LEAVE.off;
  r.pushed = (r.free && far > LEAVE.on) || ways.size ? r.pushed + dt : 0;
  if (r.pushed >= LEAVE.secs) leave(r);
}

/* ---------- what a beat does ---------- */
function seat(r: Run): void {
  r.seated = true;
  r.shown = '';
  r.ends.seat();
  OP.actLabel = '叩く';
}
/** The sounds of a beat, `at` seconds from now: they are ordered while the wrench still falls, so that they meet the blow. */
function sounds(b: Beat, at: number): void {
  const hz = note(b.note ?? 'D5'), out = audio.ctx?.outputLatency ?? 0;
  at = Math.max(0, at - out);
  if (b.do === 'set') cue('snapOn', { level: 0.8, at });
  if (b.do === 'ton') (cue('tonk', { level: 0.6, at }), cue('tapIron', { hz, level: 0.55, at }));
  if (b.do === 'ten') cue('tapIron', { hz, level: 1.6, at }); // the higher the note, the thinner it sounds
  if (b.do === 'kan') (cue('tapIron', { hz, level: 1.6, at }), cue('shipSeat', { at: at + 0.02 }));
  if (b.do === 'tap') cue('tapWood', { hz, level: 0.5, at });
  if (b.do === 'turn') (cue('tapIron', { hz, level: 0.9, at }), cue('ratchet', { at: at + BLOW.turned.secs + 0.03 }));
  if (b.do === 'heave') (cue('shipLift', { level: 0.3, at }), cue('tonk', { level: 0.6, at: at + (b.shut ?? 0) }), cue('tapIron', { hz, level: 0.8, at: at + (b.shut ?? 0) }));
  if (b.voices) for (const v of VOICES) cue('shipVoice', { hz: note(v), at: at + 0.12 });
  if (b.to?.lean != null && b.do !== 'kan') cue('shipLift', { level: b.do === 'ton' ? 0.5 : 0.36, at });
  if (b.do === 'ton' && (b.to?.fin110 != null || b.to?.finL != null)) cue('shipLift', { level: 0.7, at: at + 0.05 });
}
/** Metal meets metal. */
function strike(p: THREE.Vector3, n: number): void {
  const R = (a: number): number => (Math.random() - 0.5) * a;
  for (let i = 0; i < n; i++) emit(sparks, p.x, p.y, p.z, R(3), 0.5 + Math.random() * 2, R(3), 0.5 + Math.random() * 0.7, 1.8, 1, 0.33);
  flash.position.copy(p);
  flash.intensity = FLASH.strike * 0.5;
}
function moment(r: Run, i: number): void {
  const b = r.p.score.beats[i]!, at = r.c.at[i]!, calm = reduced();
  if (b.do === 'set') seat(r);
  if (isBlow(b.do) && !isPull(b.do) && b.aim) strike(onShip(b.aim.at, b.aim.joint, r.p.after[i]!), b.do === 'kan' ? 16 : b.do === 'tap' ? 5 : 11);
  if (b.do === 'heave' && b.aim) r.later.push({ at: at + (b.shut ?? 0), run: () => strike(onShip(b.aim!.at, b.aim!.joint, r.p.after[i + 1]!), 11) });
  const soilAt = (): THREE.Vector3 => (b.at ? place(...b.at) : lowFoot());
  for (const [s, n, v, clouds] of b.soil ?? []) r.later.push({ at: at + s, run: () => { const p = soilAt(); p.y = heightAt(p.x, p.z); puffAt(p, n, v); billow(p, clouds, v * 0.7); } });
  if (b.plate?.to === 0) r.later.push({ at: at + PLATE_CLAP, run: () => seatPlate(b.plate!.n) });
  if (b.shed) r.later.push({ at: at + 0.05, run: () => shed(b.shed!) });
  if (b.beats) {
    for (const s of HEART) r.later.push({ at: at + s - 0.04, run: () => (cue('shipBeat', { level: 0.85 }), shed(2)) });
    if (!calm) r.later.push({ at: at + HEART[0], run: () => stutterWindows(40, 0.6) });
  }
  if (i === r.p.score.beats.length - 1) r.later.push({ at: at + (calm ? 0.35 : viewOf(r.p).after), run: () => sing(r) });
}
function sing(r: Run): void {
  if (r.sung) return;
  r.sung = true;
  r.ends.sing();
}

/* ---------- what is seen ---------- */
const inv = new THREE.Matrix4(), frame = new THREE.Matrix4(), UP = V(0, 1, 0), ONE = V(1, 1, 1), pt = V(0, 0, 0), DIR = [-0.15, -0.25, 1] as const;
const M = newMending();
/** The part's own bone, where it belongs. */
const seatOf = (n: Part): THREE.Bone => ship.bones[`rep${n}`];
const homes = new Map<Part, THREE.Vector3>();
const partOut = (n: Part, az: number, k: number): void => {
  const b = seatOf(n);
  if (!homes.has(n)) homes.set(n, b.position.clone());
  b.position.copy(homes.get(n)!).addScaledVector(pol(az, 1, 0), SEAT.out * k);
};

/** The view as last set here: only this one may be taken away. */
let shot: typeof OP.cineCam = null;
/** Shows second t. dt: s since the last picture (0: a jump, nothing eases). */
function show(r: Run, dt: number): void {
  const { p, c, t } = r, still = reduced(), v = valuesOf(p, c, t, still), said = Object.values(v).map((x) => x.toFixed(4)).join();
  if (said !== r.said) {
    r.said = said;
    pose(hurtOf(v));
    setDust(v.dust);
    if (p.score.seat) partOut(p.n, p.score.seat.az, v.part);
    if (p.score.seat) wake(p.n, v.sleep);
  }
  dressed(r);
  // new steel snaps round her, glows, and once more in the wide picture
  const last = c.at.at(-1)!;
  let nth = 0;
  p.score.beats.forEach((b, i) => {
    for (const [k, name] of (b.hold ?? []).entries()) {
      const s = t - Math.min(c.at[i]! + (still ? 0 : (b.apart ?? 0) * k), c.left + 0.2 + 0.1 * nth), again = t - (last + viewOf(p).after + 0.5 + WIDE.apart * nth);
      nth++;
      showPieces({ [name]: s >= 0 });
      if (s < 0) continue;
      const on = steelOn(name);
      snapPiece(name, on && joints[on], still ? 1 : 1 + 0.35 * (1 - smooth(0, STEEL.snap, s)));
      heatPiece(name, Math.max(STEEL.hot * (1 - smooth(0, STEEL.cool, s)), again > 0 && c.left === Infinity ? WIDE.again * smooth(0, 0.25, again) * (1 - smooth(0.25, WIDE.cool, again)) : 0));
    }
  });
  // an iron plate goes in under his hammer; until its first blow it climbs up by itself, in time for it
  for (const [n, x] of platesOf(p, c, t, still)) {
    if (x.since < Infinity || t > c.left) drivePlate(n, x.k, x.bolts, x.since < Infinity ? 0.4 * Math.exp(-7 * x.since) : 0);
    else hastenPlate(n, c.at[p.score.beats.findIndex((b) => b.plate?.n === n)]! - 0.12 - t);
  }
  showBolt(r, dt, still, v);
  const { pos, look } = viewAt(p, c, t, still);
  OP.tween = OP.release = null;
  OP.cineCam = shot = { pos, look, move: { t0: 0, dur: 0, from: pos, fromLook: look } };
}
/** The new part wakes with his blow: the antenna turns up to the sky, the core's screen lights up. (The two lamps are parts of her: `show` in the list.) */
function wake(n: Part, sleep: number): void {
  if (n === 2) hangDish(MENDS[2].seat!.up!, sleep);
  if (n === 3) displayLight(1 - 0.93 * Math.max(0, sleep));
}
/** What is on her at this second and what not yet: the new cover from the first picture on, the torn wires until it is shut. */
function dressed(r: Run): void {
  const { p, c, t } = r, now = { ...p.score.begin };
  p.score.beats.forEach((b, i) => t >= Math.min(c.at[i]! + (b.shut ?? 0), c.left + 0.25) && Object.assign(now, b.show));
  if (p.score.begin && p.n === 4) now.cover = true;
  const said = JSON.stringify(now);
  if (said === r.shown) return;
  r.shown = said;
  ship.show(now);
}
const yaw = new THREE.Quaternion(), hang = new THREE.Quaternion(), LIFT = 0.55;
function showBolt(r: Run, dt: number, still: boolean, now: Values): void {
  const { p, c, t } = r, { beats } = p.score, b = boltAt(p, c, t, still), n = Math.min(r.o.n, beats.length), v = beats[n]?.ride ? now : p.after[n]!, last = c.at.at(-1)!;
  const jump = !r.was || dt <= 0 || !!(beats[n - 1]?.cut && r.was.distanceTo(b.at) > 0.8);
  // his feet and his way
  if (b.way >= 0 && !jump && !still) B.vel.set((b.at.x - r.was!.x) / dt, 0, (b.at.z - r.was!.z) / dt);
  else B.vel.set(0, 0, 0);
  const vy = jump ? 0 : (b.at.y - r.was!.y) / dt, sets = beats[n - 1]?.note, tok = { hz: note(sets ?? 'D4'), level: 0.7 };
  if (b.air && !r.air && !jump) {
    cue('jump', { level: b.turn && b.cling > 0.4 ? 0.35 : 0.5 });
    if (heightAt(b.at.x, b.at.z) > b.at.y - 0.5) puffAt(b.at, 12, 0.9, 0.4);
  } else if (!b.air && r.air && !jump) {
    if (b.turn) {
      // his palm and his soles find her: a soft tok, a note higher each time
      cue('tapWood', tok);
      cue('snapOn', { level: 0.35 });
      puffAt(pt.set(0, 1, 0.55).applyQuaternion(b.turn).add(b.at), 5, 0.3, 0);
    } else {
      landSound(1);
      puffAt(b.at, 14, 1, 0.4);
    }
  }
  if (b.air || b.turn) B.vy = vy;
  B.ground = !b.air && !b.turn;
  r.air = b.air;
  r.was = b.at.clone();
  B.pos.copy(b.at);
  B.moveAmt = Math.min(1, Math.hypot(B.vel.x, B.vel.z) / 7);
  // his body faces what he works at; on the way he is half turned to where he goes
  const work = beats[b.body]!, eyes = beats[b.i]!, face = work.aim && onShip(work.aim.at, work.aim.joint, v);
  if (b.turn) {
    // he climbs with his face to her
    const f = Math.atan2(-b.at.x, -b.at.z);
    B.face = jump ? f : angLerp(B.face, f, 1 - Math.exp(-9 * dt));
  } else if (face) {
    let f = Math.atan2(face.x - b.at.x, face.z - b.at.z);
    if (b.way >= 0 && Math.hypot(B.vel.x, B.vel.z) > 1) f = angLerp(f, Math.atan2(B.vel.x, B.vel.z), (work.ride ? 0.25 : 0.6) * Math.sin(Math.PI * b.way));
    B.face = jump ? f : angLerp(B.face, f, 1 - Math.exp(-13 * dt));
  }
  yaw.setFromAxisAngle(UP, B.face);
  B.hang = b.turn ? hang.copy(yaw).slerp(b.turn, p.turns[n] && !b.sinks ? 1 : b.cling) : null;
  // his hands
  inv.copy(frame.compose(B.pos, B.hang ?? yaw, ONE)).invert();
  const inHis = (at: readonly [number, number, number], joint: Joint | undefined, o: THREE.Vector3): THREE.Vector3 => o.copy(rocket.inner.localToWorld(joint ? pol(...at).applyMatrix4(joints[joint]) : pol(...at))).applyMatrix4(inv);
  const h = beats[b.hand]!, a = h.aim;
  M.cut = jump;
  M.work = b.work;
  M.raise = b.raise;
  M.cling = b.cling;
  M.dip = b.dip;
  M.pull = b.pull;
  M.grip = Math.max(b.grip, b.cling);
  M.wall = CLING.wall;
  if (a) {
    // the wrench goes for the point as it moves; to another point it swings over while it is off the metal
    const d = a.pull ? pullDir(a.pull, b.pull) : (a.dir ?? DIR), u = a.up ?? [0, 1, 0.1], q = r.hand;
    if (q.i !== b.hand) Object.assign(q, { i: b.hand, t: jump ? -9 : t, aim: M.aim.clone(), dir: M.dir.clone(), up: M.up.clone() });
    const k = jump ? 1 : Math.max(smooth(0, 0.24, t - q.t), isPull(h.do) ? 0 : smooth(0, LIFT, 1 - b.raise));
    M.aim.lerpVectors(q.aim, inHis(a.at, a.joint, pt), k);
    M.dir.lerpVectors(q.dir, pt.set(d[0], d[1], d[2]), k);
    M.up.lerpVectors(q.up, pt.set(u[0], u[1], u[2]), k);
    const e = jump ? 1 : 1 - Math.exp(-14 * dt);
    M.high += ((a.high ?? 0) - M.high) * e;
    M.crouch += ((a.crouch ?? 0) - M.crouch) * e;
    M.twist += ((a.twist ?? 0) - M.twist) * e;
  }
  const ride = beats[n]?.ride ? beats[n]!.aim : null;
  if (b.cling > 0.02) M.palm = (M.palm ?? V(0, 0, 0)).set(-0.42, 1.45, CLING.wall);
  else if (ride?.palm) M.palm = inHis(ride.palm, ride.joint, M.palm ?? V(0, 0, 0));
  else if (!M.grip) M.palm = null;
  M.bring = b.bring;
  const { seat: s } = p.score;
  if (s) M.part.copy(rocket.inner.localToWorld(pol(...s.at).addScaledVector(pol(s.az, 1, 0), SEAT.out))).applyMatrix4(inv);
  if (s) M.partUp.set(...(s.up ?? ([0, 1, 0] as const))).transformDirection(rocket.inner.matrixWorld).transformDirection(inv);
  // his eyes: on the piece; while he climbs, up to where he goes; when it is done, up to her
  const over = t > last + 0.4 || t > c.left + 0.2;
  if (over || !eyes.aim) pt.set(0, heightAt(0, 0) + (p.score.gaze ?? 7), 0).applyMatrix4(inv);
  else pt.copy(onShip(eyes.aim.at, eyes.aim.joint, v)).applyMatrix4(inv);
  M.look = [Math.max(-0.55, Math.min(0.5, -Math.atan2(pt.y - 1.55, Math.hypot(pt.x, pt.z)))), Math.max(-1, Math.min(1, Math.atan2(pt.x, pt.z)))];
  B.mend = M;
  B.proud = t > last + 0.95 && B.ground;
  if (b.turn && !b.sinks && t > last + 0.5) B.gladT = 0.2; // he stays with her up there, and is content
}
const pullTo: [number, number, number] = [0.1, 0, 0];
/** Which way the wrench points: its handle hangs below the nut, and comes up with the pull. */
function pullDir([low, up]: readonly [number, number], k: number): [number, number, number] {
  const a = rad(low + (up - low) * k);
  pullTo[1] = Math.sin(a);
  pullTo[2] = Math.cos(a);
  return pullTo;
}

/* ---------- from the press to the end ---------- */
/**
 * Mends part n. seat: called once, when the part sits: the save. Ends true when it is over (also by the stick), false
 * when another game or save has begun meanwhile. S.phase is 'cine' until then; whoever called sets what comes next. It never rejects.
 */
export function mend(n: Part, sat: () => void): Promise<boolean> {
  shipPose((n - 1) as 0 | 1 | 2 | 3);
  return play(prepare(n, MENDS[n]), {
    seat: sat,
    // two notes that come home, a voice for every part, and the piano
    sing: () => (home(n), cueMusic('installed', n)),
    settle: () => {
      setRepaired(n);
      shipPose(n);
      if (!MENDS[n].goesOn) return;
      setDust(DUST.at[3]);
      dustWaits(); // the test fire shakes it off
    },
  }).then((whole) => {
    if (whole) stands(n);
    return whole;
  });
}
/** He is put on the ground: under the cut to whatever comes next, never in the picture. */
function stands(n: Part): void {
  const { goesOn, end } = MENDS[n], at = place(...end);
  if (!goesOn) return;
  B.pos.copy(at.setY(heightAt(at.x, at.z)));
  B.face = Math.atan2(-at.x, -at.z);
}
const hand0 = (): Run['hand'] => ({ i: -1, t: -9, aim: V(0, 0, 0), dir: V(0, 0, 1), up: V(0, 1, 0) });
/** Any list of beats, from how she stands now: a repair (mend), or the plates he drives home (game/plating.ts). */
export function play(p: Play, ends: Ends): Promise<boolean> {
  return new Promise((done) => {
    S.phase = ends.phase ?? 'cine';
    run = { p, c: newClock(p), o: { n: 0, alone: false, hurried: -1 }, f: { held: IN.eHeld, taps: 0, let: 0 }, t: 0, seated: false, ordered: -1, sung: false, later: [], free: Math.hypot(joy.x, joy.y) < LEAVE.off, pushed: 0, was: null, air: false, said: '', shown: '', hand: hand0(), ends, done };
    listen(true);
    if (!p.score.plates) hideHint(); // else it steps back with the rest of the screen (styles/mend.css) and is there again afterwards
    D.prompt.hidden = true;
    D.stage.classList.add('mending');
    OP.actLabel = p.score.plates ? '叩く' : '';
    B.vy = B.stumble = B.tilt = 0;
    B.strikeT = null;
    gaze.at = null;
    cam.fp = false;
    M.work = 0;
    show(run, 0);
  });
}
/** Once a frame, before Bolt is drawn. rdt: the frame's real time (s). */
export function stepMending(rdt: number): void {
  const r = run;
  if (!r) return;
  if (S.phase !== (r.ends.phase ?? 'cine') || S.p !== r.p.n || r.ends.still?.() === false) return close(r, false);
  try {
    const dt = rdt * (fastText.on && reduced() ? 25 : 1);
    r.t += dt;
    feel(r, dt);
    for (const { beats } = r.p.score; run === r && r.o.n < beats.length && r.c.left === Infinity; ) {
      const i = r.o.n;
      if (decide(r.p, r.c, r.o, r.f, r.t) && r.ordered < i) {
        r.ordered = i;
        sounds(beats[i]!, r.c.at[i]! - r.t);
      }
      if (r.c.at[i]! > r.t) break;
      moment(r, i);
      passed(r.p, r.c, r.o, r.f);
    }
    if (run !== r) return;
    for (const x of r.later.filter((l) => l.at <= r.t)) x.run();
    r.later = r.later.filter((l) => l.at > r.t);
    if (r.t >= Math.min(r.c.at.at(-1)! + tail(r.p, reduced()), r.c.left + LEAVE.ease + LEAVE.then)) return finish(r);
    show(r, dt);
  } catch (e) {
    console.error(e);
    finish(r);
  }
}
/** She stands as she shall, he on the ground, and the next picture is a cut. */
function finish(r: Run): void {
  if (run !== r) return;
  if (!r.seated) seat(r);
  sing(r);
  for (const n of r.p.score.plates ?? []) seatPlate(n);
  close(r, true);
  r.ends.settle(r.c.left < Infinity);
  B.vel.set(0, 0, 0);
  B.vy = B.moveAmt = 0;
  B.ground = true;
  if (r.p.score.goesOn) return r.done(true); // the next scene makes the cut, with the next picture
  B.pos.copy(standAt(r.p));
  B.face = Math.atan2(-B.pos.x, -B.pos.z);
  Object.assign(cam, { fp: false, yaw: -rad(azOf(-B.pos.x, -B.pos.z)), pitch: 0.16, dist: 7.5 });
  OP.cineCam = null;
  OP.snap = true;
  r.done(true);
}
/** Nothing of the scene is left on him, on her or on the page. */
function close(r: Run, whole: boolean): void {
  run = null;
  listen(false);
  D.stage.classList.remove('mending');
  OP.actLabel = '';
  B.mend = null;
  B.hang = null;
  B.proud = false;
  if (r.p.score.seat) partOut(r.p.n, r.p.score.seat.az, 0);
  if (r.p.score.seat) wake(r.p.n, 0);
  M.cling = M.grip = M.dip = M.pull = 0;
  if (whole) return;
  // something else has begun: its camera stays, this one goes
  if (OP.cineCam === shot) (OP.cineCam = null), (OP.snap = true);
  r.done(false);
}

/* ---------- for the tests and the still pictures ---------- */
/** Second t of part n in a player's hand that never lets go, in one jump: nothing sounds, nothing is saved. Call close() of it when done. */
export const seek = (n: Part, t: number, c?: Clock): Play => seekIn(prepare(n, MENDS[n]), t, c);
/** The same of any list of beats. */
export function seekIn(p: Play, t: number, c?: Clock): Play {
  const clock = c ?? heldClock(p), i = clock.at.findIndex((x) => x > t);
  const r: Run = { p, c: clock, o: { n: i < 0 ? clock.at.length : i, alone: false, hurried: -1 }, f: { held: true, taps: 0, let: 0 }, t, seated: true, ordered: 99, sung: true, later: [], free: false, pushed: 0, was: null, air: false, said: '', shown: '', hand: hand0(), ends: { seat: () => {}, sing: () => {}, settle: () => {} }, done: () => {} };
  show(r, 0);
  return p;
}
/** What the runner knows now. */
export const mendState = (): object | null => run && { n: run.p.n, t: run.t, beat: run.o.n, at: run.c.at, left: run.c.left, held: run.f.held, seated: run.seated, wide: run.t - run.c.at.at(-1)! };
/** Clears what seek() has left on him. */
export function unseek(): void {
  B.mend = B.hang = null;
  B.proud = false;
  B.ground = true;
  M.cling = M.grip = M.dip = M.pull = 0;
  OP.cineCam = null;
}
