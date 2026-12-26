// Bolt mends the ship with his own hands: from the press on the button to the wide picture, blow by blow, and each blow moves one
// piece of her one step. This is the runner; what happens is the list in config/mend.ts, every sum is in mend-score.ts, how he
// looks at it is actors/bolt-mend.ts. One clock, the frame's real time: it stands still with the page and with the pause.
//   flow.finishInstall() calls mend(n, seat); main.ts calls stepMending() every frame before Bolt is drawn.
// The save is made when the part sits (`seat`); all that follows only changes what is seen, and ends in shipPose(n) however it ends.
import '../styles/mend.css';
import * as THREE from 'three';
import { BLOW, LEAVE, MENDS, SEAT, STEEL, WIDE, type Beat } from '../config/mend';
import { cueMusic } from '../audio/music';
import { audio, cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { landSound } from '../audio/follow';
import { B, gaze } from '../actors/bolt';
import { newMending } from '../actors/bolt-mend';
import { cam } from '../camera/state';
import { angLerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { dust, emit, sparks } from '../fx/particles';
import { OP, S, reduced } from '../game/state';
import { IN, joy } from '../input/controls';
import { FLASH, flash } from '../render/renderer';
import { azOf } from '../world/layout';
import { stutterWindows } from '../world/mira-lights';
import { rocket, ship } from '../world/rocket';
import { heatPiece, showPieces, snapPiece } from '../world/ship-mend';
import { joints, pose, setDust, shipPose } from '../world/ship-pose';
import { pol } from '../world/ship-stance';
import { heightAt } from '../world/terrain';
import { D } from '../ui/dom';
import { hideHint } from '../ui/hud';
import { HEART, boltAt, decide, heldClock, hurtOf, isBlow, newClock, onShip, passed, place, prepare, tail, valuesOf, viewAt, type Clock, type Course, type Finger, type Play } from './mend-score';
import { billow, home, lowFoot, puffAt, shed } from './ship-heal';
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
  said: string;
  ends: Ends;
  done: (whole: boolean) => void;
}
/** What is the game's and not the scene's: story/mending.ts plays, whoever starts it says what counts. */
export interface Ends {
  /** the moment from which on it counts: the save. Called once, also when the player leaves before it */
  seat: () => void;
  /** the last blow has been: sounds, music. Called once */
  sing: () => void;
  /** she shall stand like this now, whatever has been seen */
  settle: () => void;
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
export const canMend = (n: number): n is Part => !!MENDS[n as Part];

/* ---------- the finger ---------- */
const down = new Set<string | number>(), ways = new Set<string>(), WAYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
const ours = (e: Event): boolean => !(e.target instanceof Element && e.target.closest('#joy,#vol,#status'));
function press(e: PointerEvent): void {
  if (!run || !ours(e)) return;
  down.add(e.pointerId);
  tapped(run);
}
function key(e: KeyboardEvent): void {
  const k = e.key.toLowerCase();
  if (!run || e.repeat || !ours(e)) return;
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
  else if (r.t > last + WIDE.tap) finish(r);
}
/** The stick: he goes. What is left comes home together, with one soft blow; in the wide picture it is simply over. */
function leave(r: Run): void {
  if (r.c.left < Infinity) return;
  if (r.o.n >= r.p.score.beats.length) return finish(r);
  r.c.left = r.t;
  if (!r.seated) seat(r);
  cue('tapIron', { hz: note('D5'), level: 0.8, at: 0.3 });
  cue('shipSeat', { level: 0.6, at: 0.32 });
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
  if (b.to?.lean != null && b.do !== 'kan') cue('shipLift', { level: b.do === 'ton' ? 0.5 : 0.36, at });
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
  if (isBlow(b.do) && b.aim) strike(onShip(b.aim.at, b.aim.joint, r.p.after[i]!), b.do === 'kan' ? 16 : b.do === 'tap' ? 5 : 11);
  for (const [s, n, v, clouds] of b.soil ?? []) r.later.push({ at: at + s, run: () => (puffAt(lowFoot(), n, v), billow(lowFoot(), clouds, v * 0.7)) });
  if (b.shed) r.later.push({ at: at + 0.05, run: () => shed(b.shed!) });
  if (b.beats) {
    for (const s of HEART) r.later.push({ at: at + s - 0.04, run: () => (cue('shipBeat', { level: 0.85 }), shed(2)) });
    if (!calm) r.later.push({ at: at + HEART[0], run: () => stutterWindows(40, 0.6) });
  }
  if (i === r.p.score.beats.length - 1) r.later.push({ at: at + (calm ? 0.35 : WIDE.after), run: () => sing(r) });
}
function sing(r: Run): void {
  if (r.sung) return;
  r.sung = true;
  r.ends.sing();
}

/* ---------- what is seen ---------- */
const inv = new THREE.Matrix4(), frame = new THREE.Matrix4(), UP = V(0, 1, 0), ONE = V(1, 1, 1), turn = new THREE.Quaternion(), pt = V(0, 0, 0), DIR = [-0.15, -0.25, 1] as const;
const M = newMending();
/** The part's own bone, where it belongs. */
const seatOf = (n: Part): THREE.Bone => ship.bones[`rep${n}`];
const homes = new Map<Part, THREE.Vector3>();
const partOut = (n: Part, az: number, k: number): void => {
  const b = seatOf(n);
  if (!homes.has(n)) homes.set(n, b.position.clone());
  b.position.copy(homes.get(n)!).addScaledVector(pol(az, 1, 0), SEAT.out * k);
};

/** Shows second t. dt: s since the last picture (0: a jump, nothing eases). */
function show(r: Run, dt: number): void {
  const { p, c, t } = r, still = reduced(), v = valuesOf(p, c, t, still), said = Object.values(v).map((x) => x.toFixed(4)).join();
  if (said !== r.said) {
    r.said = said;
    pose(hurtOf(v));
    setDust(v.dust);
    if (p.score.seat) partOut(p.n, p.score.seat.az, v.part);
  }
  // new steel snaps round her, glows, and once more in the wide picture
  const last = c.at.at(-1)!;
  let nth = 0;
  p.score.beats.forEach((b, i) => {
    for (const name of b.hold ?? []) {
      const s = t - Math.min(c.at[i]!, c.left + 0.2 + 0.1 * nth), again = t - (last + WIDE.after + 0.5 + WIDE.apart * nth);
      nth++;
      showPieces({ [name]: s >= 0 });
      if (s < 0) continue;
      snapPiece(name, b.aim?.joint ? joints[b.aim.joint] : null, still ? 1 : 1 + 0.35 * (1 - smooth(0, STEEL.snap, s)));
      heatPiece(name, Math.max(STEEL.hot * (1 - smooth(0, STEEL.cool, s)), again > 0 && c.left === Infinity ? WIDE.again * smooth(0, 0.25, again) * (1 - smooth(0.25, WIDE.cool, again)) : 0));
    }
  });
  showBolt(r, dt, still);
  const { pos, look } = viewAt(p, c, t, still);
  OP.tween = OP.release = null;
  OP.cineCam = { pos, look, move: { t0: 0, dur: 0, from: pos, fromLook: look } };
}
function showBolt(r: Run, dt: number, still: boolean): void {
  const { p, c, t } = r, { beats } = p.score, b = boltAt(p, c, t, still), v = p.after[Math.min(r.o.n, beats.length)]!, last = c.at.at(-1)!;
  const jump = !r.was || dt <= 0;
  // his feet and his way
  if (b.way >= 0 && !jump && !still) B.vel.set((b.at.x - r.was!.x) / dt, 0, (b.at.z - r.was!.z) / dt);
  else B.vel.set(0, 0, 0);
  const vy = jump ? 0 : (b.at.y - r.was!.y) / dt;
  if (b.air && !r.air && !jump) {
    cue('jump', { level: 0.5 });
    puffAt(b.at, 10, 0.8, 0.4);
  } else if (!b.air && r.air) {
    landSound(1);
    puffAt(b.at, 14, 1, 0.4);
  }
  if (b.air) B.vy = vy;
  B.ground = !b.air;
  r.air = b.air;
  r.was = b.at.clone();
  B.pos.copy(b.at);
  B.moveAmt = Math.min(1, Math.hypot(B.vel.x, B.vel.z) / 7);
  // his body faces what he works at; on the way he is half turned to where he goes
  const work = beats[b.body]!, eyes = beats[b.i]!, face = work.aim && onShip(work.aim.at, work.aim.joint, v);
  if (face) {
    let f = Math.atan2(face.x - b.at.x, face.z - b.at.z);
    if (b.way >= 0 && Math.hypot(B.vel.x, B.vel.z) > 1) f = angLerp(f, Math.atan2(B.vel.x, B.vel.z), 0.6 * Math.sin(Math.PI * b.way));
    B.face = jump ? f : angLerp(B.face, f, 1 - Math.exp(-13 * dt));
  }
  // his hands
  inv.copy(frame.compose(B.pos, turn.setFromAxisAngle(UP, B.face), ONE)).invert();
  const hand = beats[b.hand]!, a = hand.aim;
  M.work = b.work;
  M.raise = b.raise;
  if (a) {
    // the wrench goes for the point as it moves; to another point it swings over while it is raised
    const k = jump || b.raise < 0.5 ? 1 : 1 - Math.exp(-14 * dt), d = a.dir ?? DIR;
    pt.copy(rocket.inner.localToWorld(a.joint ? pol(...a.at).applyMatrix4(joints[a.joint]) : pol(...a.at))).applyMatrix4(inv);
    M.aim.lerp(pt, k);
    M.dir.lerp(pt.set(d[0], d[1], d[2]), k);
    M.up.lerp(a.up ? pt.set(a.up[0], a.up[1], a.up[2]) : pt.set(0, 1, 0.1), k);
    M.high += ((a.high ?? 0) - M.high) * k;
    M.crouch += ((a.crouch ?? 0) - M.crouch) * k;
    M.twist += ((a.twist ?? 0) - M.twist) * k;
  }
  M.bring = b.bring;
  const { seat: s } = p.score;
  if (s) M.part.copy(rocket.inner.localToWorld(pol(...s.at).addScaledVector(pol(s.az, 1, 0), SEAT.out))).applyMatrix4(inv);
  // his eyes: on the piece; when it is done, up to her
  const over = t > last + 0.4 || t > c.left + 0.2;
  if (over || !eyes.aim) pt.set(0, heightAt(0, 0) + 7, 0).applyMatrix4(inv);
  else pt.copy(onShip(eyes.aim.at, eyes.aim.joint, v)).applyMatrix4(inv);
  M.look = [Math.max(-0.55, Math.min(0.5, -Math.atan2(pt.y - 1.55, Math.hypot(pt.x, pt.z)))), Math.max(-1, Math.min(1, Math.atan2(pt.x, pt.z)))];
  B.mend = M;
  B.proud = t > last + 0.95;
}

/* ---------- from the press to the end ---------- */
/**
 * Mends part n (canMend). seat: called once, when the part sits: the save. Ends true when it is over (also by the stick), false
 * when another game or save has begun meanwhile. S.phase is 'cine' until then; whoever called sets what comes next. It never rejects.
 */
export function mend(n: Part, sat: () => void): Promise<boolean> {
  shipPose((n - 1) as 0 | 1 | 2 | 3);
  return play(prepare(n, MENDS[n]!), {
    seat: sat,
    // two notes that come home, a voice for every part, and the piano
    sing: () => (home(n), cueMusic('installed', n)),
    settle: () => shipPose(n),
  });
}
/** Any list of beats, from how she stands now. The plates of the line can come through here too: a Play of their own, without `seat` and `wide`. */
export function play(p: Play, ends: Ends): Promise<boolean> {
  return new Promise((done) => {
    S.phase = ends.phase ?? 'cine';
    run = { p, c: newClock(p), o: { n: 0, alone: false, hurried: -1 }, f: { held: IN.eHeld, taps: 0, let: 0 }, t: 0, seated: false, ordered: -1, sung: false, later: [], free: Math.hypot(joy.x, joy.y) < LEAVE.off, pushed: 0, was: null, air: false, said: '', ends, done };
    listen(true);
    hideHint();
    D.prompt.hidden = true;
    D.stage.classList.add('mending');
    OP.actLabel = '';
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
  if (S.phase !== (r.ends.phase ?? 'cine') || S.p !== r.p.n) return close(r, false);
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
  close(r, true);
  r.ends.settle();
  B.pos.copy(standAt(r.p));
  B.vel.set(0, 0, 0);
  B.vy = B.moveAmt = 0;
  B.ground = true;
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
  if (whole) return;
  r.done(false);
}

/* ---------- for the tests and the still pictures ---------- */
/** Second t of part n in a player's hand that never lets go, in one jump: nothing sounds, nothing is saved. Call close() of it when done. */
export function seek(n: Part, t: number, c?: Clock): Play {
  const p = prepare(n, MENDS[n]!), clock = c ?? heldClock(p), i = clock.at.findIndex((x) => x > t);
  const r: Run = { p, c: clock, o: { n: i < 0 ? clock.at.length : i, alone: false, hurried: -1 }, f: { held: true, taps: 0, let: 0 }, t, seated: true, ordered: 99, sung: true, later: [], free: false, pushed: 0, was: null, air: false, said: '', ends: { seat: () => {}, sing: () => {}, settle: () => {} }, done: () => {} };
  show(r, 0);
  return p;
}
/** What the runner knows now. */
export const mendState = (): object | null => run && { n: run.p.n, t: run.t, beat: run.o.n, at: run.c.at, left: run.c.left, held: run.f.held, seated: run.seated, wide: run.t - run.c.at.at(-1)! };
/** Clears what seek() has left on him. */
export function unseek(): void {
  B.mend = B.hang = null;
  B.proud = false;
  OP.cineCam = null;
}
