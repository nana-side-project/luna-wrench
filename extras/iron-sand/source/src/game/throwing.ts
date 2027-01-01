// Throwing a ball of sand to the ship by hand: Bolt sets the force, the player only the direction. A short press throws the
// way he faces, as he runs; a longer one draws back, stands, and lets the stick turn him finely until it is let go. What
// becomes of it is game/throw-rules.ts, the grains are kept by game/iron.ts (toss, land, pickUp), the numbers are
// config/throwing.ts and `kit.reach`. What is seen and heard: fx/throw-feel.ts, through throwHooks. No throw is ever lost.
import { THROW as T } from '../config/throwing';
import { B, palmOf } from '../actors/bolt';
import { cam } from '../camera/state';
import { V } from '../core/three-helpers';
import { angLerp } from '../core/math';
import { IN, joy, keys, standStill } from '../input/controls';
import { COLLIDERS } from '../world/props';
import { hatchFrom } from '../world/intake';
import { heightAt } from '../world/terrain';
import { rollTrack } from '../world/comb-lines';
import { bench } from './bench';
import { canGather, occupied } from './gather';
import { fellShort, iron, kit, known, land, onIron, pickUp, room, toss } from './iron';
import { G, OP, S } from './state';
import { along, arcOf, clearSpot, homeward, judge, thanksFor, wrap, type Arc, type Judged, type P3 } from './throw-rules';

/** fly: thrown; home: on its way to the hatch by itself; lie: on the ground; roll: towards the ship; grab: into his hand. */
export interface Ball {
  n: number;
  way: 'fly' | 'home' | 'lie' | 'roll' | 'grab';
  at: P3;
  /** s in this state */
  t: number;
  arc: Arc | null;
  centre: boolean;
  /** goes into the hatch at the end of its flight */
  hits: boolean;
}
export const balls: Ball[] = [];
/** A ball of sand is in the air just now (thrown, or on its last way to the hatch). */
export const ballUp = (): boolean => balls.some((b) => b.way === 'fly' || b.way === 'home');
/**
 * aiming: the button is down, or his arm is still moving: no other interaction begins meanwhile (interact.ts). drawn: he
 * stands drawn back, and the line is shown. lined: what a throw would do now, facing as he does (null: he has nothing to
 * throw); way: the way it would take, kept only while drawn.
 */
export const throwing = { aiming: false, drawn: false, lined: null as Judged | null, way: null as Arc | null };
/** For whoever shows it. */
export const throwHooks = {
  /** He begins: the sand on his back is pressed into a ball in his hand. */
  begin: (): void => {},
  /** It has left his hand. */
  off: (_b: Ball): void => {},
  /** It has come down on the ground. */
  down: (_b: Ball): void => {},
  /** He picks it up. */
  grab: (_b: Ball): void => {},
  /** It has gone in, and she made n + extra grains of it. */
  arrive: (_b: Ball, _extra: number): void => {},
};
/** down: the button is held, for `held` s; out: his arm does the throw, and `sent`: the ball has left it; slid: px the thumb has slid in all; turned: px of it he has turned by; yaw, by: the view as this file last left it, and when a hand last turned it; thrown: a ball has left his hand since this game was opened. */
const run = { down: false, held: 0, out: false, sent: false, slid: 0, turned: 0, yaw: 0, by: 0, thrown: false };

/** There is a button for it: once the tear is closed, wherever he may gather. */
export const canThrow = (): boolean => canGather() && known() && S.lined > 0 && !S.gather;
/** He could throw this moment (else the button steps back); not while the view is on the ship. */
export const readyToThrow = (): boolean => canThrow() && S.phase === 'play' && !bench.open && !S.carry && !B.carryMesh && !G.holdKind && !S.waiting && !OP.cineCam && iron.back >= 1;
/** He has never thrown yet: the button's rim is lit, until he does. (A first ball that he picks up again leaves nothing in the save.) */
export const neverThrown = (): boolean => !run.thrown && !iron.hits && !iron.shorts;
/** The ship lies beyond his reach: the button says so. */
export const outOfReach = (): boolean => Math.hypot(B.pos.x, B.pos.z) > kit.reach + T.mouth;

/** R or the button goes down, and up. */
export function throwDown(): void {
  if (!readyToThrow() || run.down || (run.out && !run.sent)) return;
  run.down = throwing.aiming = true;
  run.held = run.slid = run.turned = 0;
  run.yaw = cam.yaw;
  if (cam.fp) B.face = cam.yaw + Math.PI; // through his eyes: the way he looks
}
/** The finger that holds the button slides px to the right. */
export function throwSlide(px: number): void {
  if (run.down) run.slid += px;
}
export function throwUp(): void {
  if (!run.down) return;
  const drawn = throwing.drawn;
  run.down = throwing.drawn = false;
  if (!readyToThrow()) return cancelThrow();
  if (cam.fp) B.face = cam.yaw + Math.PI;
  run.out = true;
  run.sent = false;
  B.throwT = drawn ? T.windup : 0;
  if (!drawn) throwHooks.begin();
}
/** Let go of it without a throw: a menu, a movie, the window lost its focus. A ball that has left his hand flies on. */
export function cancelThrow(): void {
  run.down = throwing.drawn = false;
  throwing.way = null;
  if (run.out && run.sent) return;
  run.out = throwing.aiming = false;
  B.throwT = null;
}

const hand = V(0, 0, 0);
/** Where the ball leaves him; through his own eyes, at the lower right edge of the picture. */
function fromHand(): P3 {
  if (cam.fp) {
    const s = Math.sin(B.face), c = Math.cos(B.face);
    return { x: B.pos.x + s * 0.9 - c * 0.35, y: B.pos.y + 1.25, z: B.pos.z + c * 0.9 + s * 0.35 };
  }
  palmOf(hand);
  return { x: hand.x, y: hand.y, z: hand.z };
}
function wayOf(j: Judged, from: P3): Arc {
  if (j.kind === 'in') {
    const h = hatchFrom(B.pos.x, B.pos.z);
    return arcOf(from, j.dir, h.at, h.out, heightAt);
  }
  const p = clearSpot(B.pos.x + Math.sin(j.dir) * j.len, B.pos.z + Math.cos(j.dir) * j.len, COLLIDERS);
  return arcOf(from, j.dir, { ...p, y: heightAt(p.x, p.z) }, null, heightAt);
}
const judged = (): Judged => judge(B.pos.x, B.pos.z, B.face, kit.reach, kit.aim);

function send(): void {
  const j = judged(), from = fromHand(), n = toss();
  if (!n) return;
  const b: Ball = { n, way: 'fly', at: { ...from }, t: 0, arc: wayOf(j, from), centre: j.centre, hits: j.kind === 'in' };
  balls.push(b);
  run.thrown = true;
  throwHooks.off(b);
}
/** A ball without a grain in it, from his hand into the hatch: the scene at the workbench shows him what a throw is (fx/bench-film.ts). It takes `secs`. */
export function showThrow(secs: number): void {
  const from = fromHand(), h = hatchFrom(B.pos.x, B.pos.z), b: Ball = { n: 0, way: 'fly', at: { ...from }, t: 0, arc: arcOf(from, homeward(B.pos.x, B.pos.z), h.at, h.out, heightAt, secs), centre: false, hits: true };
  balls.push(b);
  throwHooks.off(b);
}
/** It lifts off by itself into the hatch. */
function goHome(b: Ball): void {
  const h = hatchFrom(b.at.x, b.at.z), l = Math.hypot(h.at.x - b.at.x, h.at.z - b.at.z);
  Object.assign(b, { way: 'home', t: 0, hits: true, centre: false, arc: arcOf(b.at, homeward(b.at.x, b.at.z), h.at, h.out, heightAt, l < 6 ? T.hop : 0) });
}

function stepBall(b: Ball, dt: number): boolean {
  b.t += dt;
  if (b.arc && (b.way === 'fly' || b.way === 'home')) {
    const k = Math.min(1, b.t / b.arc.secs);
    along(b.arc, k, b.at);
    if (k < 1) return true;
    if (b.hits) {
      const extra = thanksFor(b.n, b.centre);
      land(b.n, extra);
      throwHooks.arrive(b, extra);
      return false;
    }
    Object.assign(b, { way: 'lie', t: 0, arc: null });
    throwHooks.down(b);
    // more than so many do not lie about: the oldest rolls home
    const on = balls.filter((o) => o.way === 'lie');
    if (on.length > T.lying) goHome(on[0]!);
    if (iron.hits && Math.hypot(b.at.x, b.at.z) >= T.magnet) fellShort();
    return true;
  }
  const d = Math.hypot(b.at.x, b.at.z);
  if (b.way === 'lie') {
    if (b.t > T.rollWait && !iron.hits) goHome(b); // until his first ball is in, every one gets there, late enough that he sees where it had come down
    else if (b.t > T.rollWait && d < T.magnet) Object.assign(b, { way: 'roll', t: 0 });
    else if (b.t > 0.35 && room() >= 1 && !throwing.aiming && !S.carry && !B.carryMesh && !G.holdKind && Math.hypot(b.at.x - B.pos.x, b.at.z - B.pos.z) < T.touch) grab(b);
  } else if (b.way === 'roll') {
    const v = T.roll * Math.min(1, 0.3 + b.t * 0.3) * dt, h = homeward(b.at.x, b.at.z);
    b.at.x += Math.sin(h) * v;
    b.at.z += Math.cos(h) * v;
    for (const c of COLLIDERS) {
      if (!c.x && !c.z) continue;
      const dx = b.at.x - c.x, dz = b.at.z - c.z, w = Math.hypot(dx, dz) || 0.01, m = c.r + 0.25;
      if (w >= m) continue;
      // round it, on the side it is already on
      const s = Math.sign(dx * Math.cos(h) - dz * Math.sin(h)) || 1;
      b.at.x = c.x + (dx / w) * m + Math.cos(h) * s * v;
      b.at.z = c.z + (dz / w) * m - Math.sin(h) * s * v;
    }
    b.at.y = heightAt(b.at.x, b.at.z);
    rollTrack(b.at.x, b.at.z);
    if (d < T.lift) goHome(b);
  } else if (b.way === 'grab' && b.t >= T.grab) {
    // onto his back, as much as there is room for
    const left = b.n - pickUp(b.n);
    if (!left) return false;
    Object.assign(b, { n: left, way: 'lie', t: 0 });
    b.at = { x: B.pos.x, y: heightAt(B.pos.x, B.pos.z), z: B.pos.z };
  }
  return true;
}
/** He takes up what he has room for; the rest stays a smaller ball. */
function grab(b: Ball): void {
  const n = Math.min(b.n, room());
  if (n < b.n) balls.push({ ...b, at: { ...b.at }, n: b.n - n, t: 0 });
  Object.assign(b, { n, way: 'grab', t: 0 });
  throwHooks.grab(b);
}

/** The stick (or A, D and the arrows) turns him while he stands drawn back; the view comes round behind him. Looking round with a finger turns him too, and so does the thumb that holds the button, by sliding. */
function turn(dt: number): void {
  const looked = IN.camManualT !== run.by ? wrap(cam.yaw - run.yaw) : 0;
  let x = joy.x;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  const fine = Math.abs(wrap(B.face - homeward(B.pos.x, B.pos.z))) < (T.fineDeg * Math.PI) / 180, slid = Math.sign(run.slid) * Math.max(0, Math.abs(run.slid) - T.slideDead);
  const by = Math.max(-1, Math.min(1, x)) * (fine ? T.turnFine : T.turn) * dt + (slid - run.turned) * T.slide * (fine ? 0.5 : 1);
  run.turned = slid;
  B.face += looked - by;
  if (!cam.fp) cam.pitch += Math.max(0, T.over - cam.pitch) * Math.min(1, T.behind * dt);
  cam.yaw = cam.fp ? B.face + Math.PI : angLerp(cam.yaw, B.face + Math.PI, Math.min(1, T.behind * dt));
}

/** Once a frame, after the interactions, with real time: a press and a flight last as long on a slow device. */
export function stepThrow(dt: number): void {
  const play = S.phase === 'play';
  if (!canGather() && balls.length) {
    // the story has gone on without them: they are hers
    for (const b of balls.splice(0)) land(b.n);
  }
  if (!play || !canThrow()) {
    if (run.down || run.out || throwing.aiming) {
      run.sent = false;
      cancelThrow();
    }
    throwing.lined = null;
    return;
  }
  if (run.down) {
    if (!readyToThrow()) cancelThrow();
    else {
      run.held += dt;
      if (run.held >= T.tap && !throwing.drawn && B.ground && !run.out) {
        throwing.drawn = true;
        B.throwT = 0;
        throwHooks.begin();
      }
      if (throwing.drawn) {
        B.throwT = Math.min(T.windup, (B.throwT ?? 0) + dt);
        turn(dt);
      }
      run.yaw = cam.yaw;
      run.by = IN.camManualT;
    }
  }
  if (run.out) {
    B.throwT = (B.throwT ?? 0) + dt;
    if (!run.sent && B.throwT >= T.letGo) {
      run.sent = true;
      send();
    }
    if (B.throwT >= T.end) {
      run.out = false;
      B.throwT = null;
    }
  }
  throwing.aiming = run.down || run.out;
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i]!;
    if (!stepBall(b, dt)) balls.splice(balls.indexOf(b), 1);
  }
  const able = readyToThrow() && !(run.out && !run.down);
  throwing.lined = able ? judged() : null;
  throwing.way = throwing.drawn && throwing.lined ? wayOf(throwing.lined, fromHand()) : null;
}
/** Another game or save: nothing is in the air (iron.ts has given what was to the ship). */
export function resetThrow(): void {
  run.sent = run.thrown = false;
  cancelThrow();
  throwing.lined = null;
  balls.length = 0;
}
export function initThrow(): void {
  occupied.push(() => throwing.aiming);
  standStill.push(() => throwing.drawn);
  onIron('set', resetThrow);
}
