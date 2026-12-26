// The sums behind story/mending.ts: a list of beats (config/mend.ts) and a clock that says when each of them is; from both, for
// any second, how she stands, where Bolt is, how high his wrench is raised and where the camera stands. No scene, no memory:
// a moment looks the same whether it was played to or jumped to (tests/unit/mending.test.ts).
import * as THREE from 'three';
import { BLOW, LEAVE, WIDE, type Aim, type Beat, type Deed, type Score, type Shot, type Spot, type Value } from '../config/mend';
import { DUST, type ShipStage } from '../config/ship';
import { lerp, smooth } from '../core/math';
import { OUTER, hurtAt, pol, stance, type Hurt } from '../world/ship-stance';
import { heightAt } from '../world/terrain';

export type Values = Record<Value, number>;
/** When each beat is. at: its moment, from: when he sets out for it (infinite: it is not decided yet); quick: a tap has called it. */
export interface Clock {
  at: number[];
  from: number[];
  quick: boolean[];
  /** the player left at this second: what is left comes home by itself */
  left: number;
}
export interface Play {
  n: 1 | 2 | 3 | 4;
  score: Score;
  /** what she has come to after beat i (the first: before all of them) */
  after: Values[];
  /** where he stands from beat i on (the first: where he comes from), in the world */
  spots: THREE.Vector3[];
}

export const isBlow = (d: Deed): boolean => d !== 'set' && d !== 'go';
/** How the numbers of a part stand before it: only what this part mends is 1. */
export function valuesAt(stage: ShipStage, part: number): Values {
  const h = hurtAt(stage);
  return { lean: h.lean, terminal: h.terminal, nose: h.nose, loose: h.loose, fin110: h.fin110, finL: h.finL, dust: DUST.at[stage], part };
}
/** From the numbers to the pose of her joints. */
export const hurtOf = ({ lean, terminal, nose, loose, fin110, finL }: Values): Hurt => ({ lean, terminal, nose, loose, fin110, finL, upright: 0 });

const ground = new THREE.Matrix4();
/** From the ship's `outer` frame to the world (as rocket.ts sets it). */
const outer = (): THREE.Matrix4 => ground.makeRotationY(OUTER).setPosition(0, heightAt(0, 0), 0);
/** A point of her in the world, in this pose. */
export function onShip(at: readonly [number, number, number], joint: Aim['joint'], v: Values): THREE.Vector3 {
  const s = stance(hurtOf(v)), p = pol(...at);
  if (joint) p.applyMatrix4(s.joints[joint]);
  return p.applyMatrix4(s.inner).applyMatrix4(outer());
}
/** A place [az, r] and a height above the soil under her middle, in the world. */
export const place = (az: number, r: number, h = 0): THREE.Vector3 => pol(az, r, h).applyMatrix4(outer());

function stand(spot: Spot, v: Values): THREE.Vector3 {
  let p: THREE.Vector3;
  if ('on' in spot) p = place(...spot.on);
  else {
    p = onShip(spot.of.at, spot.of.joint, v);
    const k = Math.hypot(p.x, p.z), ux = p.x / k, uz = p.z / k, side = spot.side ?? 0;
    p.set(p.x + ux * spot.out + uz * side, 0, p.z + uz * spot.out - ux * side);
  }
  return p.setY(heightAt(p.x, p.z) + (spot.off ?? 0));
}

/** Puts a list together: every beat goes on from where the one before has left her. */
export function prepare(n: Play['n'], score: Score): Play {
  const after = [valuesAt((n - 1) as ShipStage, 1)], spots = [stand(score.from, after[0]!)];
  for (const b of score.beats) {
    spots.push(b.spot ? stand(b.spot, after.at(-1)!) : spots.at(-1)!);
    after.push({ ...after.at(-1)!, ...b.to });
  }
  return { n, score, after, spots };
}
/** When he sets out for beat i, if its moment is at `at` and the one before was at `was`. */
export function setsOut(b: Beat, at: number, was: number): number {
  if (!b.way) return at;
  return isBlow(b.do) ? was + BLOW.step : at - (b.way.early ?? 0) - b.way.secs;
}
/** The clock of somebody who holds the button all the time. */
export function heldClock({ score }: Play): Clock {
  const c: Clock = { at: [], from: [], quick: [], left: Infinity };
  let t = 0;
  for (const b of score.beats) {
    const was = t;
    c.at.push((t += b.gap));
    c.from.push(setsOut(b, t, was));
    c.quick.push(false);
  }
  return c;
}
/** The scene is over so long after its last beat (or after the player has left). */
export const tail = (p: Play, still: boolean): number => (!p.score.wide ? WIDE.after : still ? WIDE.still : WIDE.after + WIDE.secs + WIDE.rest);
export const heldSecs = (p: Play): number => heldClock(p).at.at(-1)! + tail(p, false);

/** Struck iron: it leaps, goes a little too far, and sits. s: seconds since, secs: until it is home, over: share it goes too far. */
export function struck(s: number, secs: number, over: number): number {
  if (s <= 0) return 0;
  const u = s / secs;
  if (u >= 1.6) return 1;
  const d = -Math.log(Math.max(1e-3, over)), z = d / Math.hypot(d, Math.PI), w = Math.PI / Math.sqrt(1 - z * z); // the first peak lies at u = 1
  const x = Math.exp(-z * w * u) * (Math.cos(Math.PI * u) + (z / Math.sqrt(1 - z * z)) * Math.sin(Math.PI * u));
  return 1 - x * (1 - smooth(1.05, 1.6, u));
}
/** Something loose that swings on after a stop, and comes to rest. */
const swing = (s: number): number => (s <= 0 ? 0 : Math.sin(s * 8.5) * Math.exp(-s * 2.6) * (1 - smooth(1.6, 2.4, s)));
const beat = (s: number, at: number): number => Math.exp(-(((s - at) / 0.1) ** 2));
/** Seconds after the moment of her two heartbeats. */
export const HEART = [0.22, 0.66] as const;

/** How she stands at t. still: reduced motion, no overshoot and nothing that swings. */
export function valuesOf(p: Play, c: Clock, t: number, still = false): Values {
  const out = { ...p.after[0]! }, to = p.after.at(-1)!;
  let hang = 0;
  p.score.beats.forEach((b, i) => {
    const s = t - c.at[i]!;
    if (!(s > 0)) return;
    const k = still ? smooth(0, 0.2, s) : struck(s, b.secs ?? 0.3, b.over ?? 0.04);
    for (const key of Object.keys(b.to ?? {}) as Value[]) out[key] += (p.after[i + 1]![key] - p.after[i]![key]) * (key === 'dust' || key === 'terminal' ? Math.min(1, k) : k);
    if (still) return;
    hang += (b.shake ?? 0) * swing(s);
    if (b.beats) out.lean -= 0.02 * (beat(s, HEART[0]) + beat(s, HEART[1])) * smooth(0, 0.05, s) * (1 - smooth(1, 1.1, s));
  });
  const home = smooth(0, still ? 0.2 : LEAVE.ease, t - c.left);
  for (const key of Object.keys(out) as Value[]) out[key] = lerp(out[key], to[key], home);
  // what hangs on her comes after her: her head and the loose wing
  if (out.nose > 0.5) out.nose += hang * (1 - home);
  if (out.loose > 0.5) out.loose += 1.6 * hang * (1 - home);
  return out;
}

export interface Bolt {
  at: THREE.Vector3;
  /** he is in the air */
  air: boolean;
  /** 0..1 through a way, -1: he stands */
  way: number;
  /** the beats whose aim his eyes, his body and the wrench are turned to: his eyes go ahead, his body follows with his feet */
  i: number;
  body: number;
  hand: number;
  /** 0 the wrench on the metal .. 1 raised, a little more before a blow in his rhythm */
  raise: number;
  /** 0..1: how much of him works (0: he walks, leaps, looks) */
  work: number;
  /** 0..1: how far he has brought the part from over his head to its place */
  bring: number;
}
/** Up from the metal again: a small rebound, then he lifts it. */
function lifted(s: number, d: Deed): number {
  const rest = BLOW.rest[d];
  if (s < rest) return 0;
  return 0.07 * Math.sin(Math.PI * smooth(rest, rest + 0.1, s)) * (1 - smooth(rest + 0.05, rest + 0.12, s)) + smooth(rest + 0.05, BLOW.up, s);
}
/** How high it is at t, between the beat before (at `was`) and a blow at `at`. */
function raised(t: number, was: number, before: Deed, at: number, quick: boolean): number {
  const up = isBlow(before) ? lifted(t - was, before) : smooth(before === 'go' ? -0.4 : 0.02, before === 'go' ? 0 : 0.28, t - was);
  const back = quick || at - was < 0.44 ? 0 : 0.16 * smooth(at - BLOW.fall - 0.17, at - BLOW.fall - 0.03, t);
  return up + back;
}
export function boltAt(p: Play, c: Clock, t: number, still = false): Bolt {
  const { beats } = p.score, last = beats.length - 1;
  let n = 0; // the first beat that is still to come
  while (n <= last && c.at[n]! <= t) n++;
  const gone = t >= c.left, i = Math.min(n, last), b = beats[i]!, was = n ? c.at[n - 1]! : 0, at = n > last ? Infinity : c.at[n]!, from = n > last ? Infinity : c.from[n]!;
  // where he is
  const to = n > last ? p.spots[last + 1]! : p.spots[n + 1]!, a = p.spots[n]!, pos = (t < from ? a : to).clone();
  let way = -1, air = false;
  if (n <= last && b.way && t >= from) {
    const secs = isBlow(b.do) ? b.way.secs : at - (b.way.early ?? 0) * ((at - from) / (b.way.secs + (b.way.early ?? 0))) - from, u = still ? 1 : Math.min(1, (t - from) / secs), high = b.way.high ?? 0;
    if (u < 1) {
      way = u;
      // he pushes off and lands: in the air his way is even
      const k = high ? lerp(u, smooth(0, 1, u), 0.45) : smooth(0, 1, u), a0 = Math.atan2(a.x, a.z), a1 = Math.atan2(to.x, to.z), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      const r = lerp(Math.hypot(a.x, a.z), Math.hypot(to.x, to.z), k) + 0.3 * Math.min(1, Math.abs(d)) * Math.sin(Math.PI * k), w = a0 + d * k;
      const ground0 = a.y - heightAt(a.x, a.z), ground1 = to.y - heightAt(to.x, to.z);
      pos.set(Math.sin(w) * r, 0, Math.cos(w) * r);
      const fly = Math.max(0, Math.min(1, (u - 0.08) / 0.84));
      pos.y = heightAt(pos.x, pos.z) + lerp(ground0, ground1, k) + 4 * high * fly * (1 - fly);
      air = high > 0 && fly > 0 && fly < 1;
    }
  }
  // his hands
  const before: Deed = n ? beats[n - 1]!.do : 'go', fall = at - BLOW.fall;
  let raise = 1;
  if (n <= last && isBlow(b.do)) raise = t < fall ? raised(t, was, before, at, c.quick[n]!) : raised(fall, was, before, at, c.quick[n]!) * (1 - ((t - fall) / BLOW.fall) ** 1.7);
  else if (n && isBlow(before)) raise = lifted(t - was, before);
  else if (b.do === 'set') raise = 0; // both hands are at the part, the wrench goes up from there
  let work = n <= last && isBlow(b.do) ? 1 : 0;
  if (n && isBlow(before) && !work) work = 1 - smooth(0.4, 0.75, t - was); // on his way, or done
  if (n <= last && b.do === 'go') work = Math.max(work, smooth(at - 0.38, at - 0.06, t));
  if (gone) work *= 1 - smooth(0, 0.3, t - c.left);
  const bring = b.do === 'set' && n <= last ? smooth(at - 0.36, at - 0.02, t) : 0;
  const prev = Math.max(0, n - 1), since = n && isBlow(before) ? t - was : 9;
  return { at: pos, air, way, i: since < 0.16 ? prev : i, body: n && b.way && t < from ? prev : i, hand: since < 0.3 ? prev : i, raise, work, bring };
}

/** A view in numbers that can be mixed: the eye round her axis, what it looks at straight. */
interface Seen {
  az: number;
  r: number;
  h: number;
  look: THREE.Vector3;
}
const seen = (s: Shot): Seen => ({ az: s.eye[0], r: s.eye[1], h: s.eye[2], look: place(...s.look) });
const ease = (x: number): number => { const u = Math.max(0, Math.min(1, x)); return u * u * u * (u * (u * 6 - 15) + 10); };
/** Where the camera stands at t: it only ever goes on from one view to the next. still: cuts. */
export function viewAt(p: Play, c: Clock, t: number, still = false): { pos: THREE.Vector3; look: THREE.Vector3 } {
  const v = seen(p.score.cam), last = c.at.at(-1)!;
  const go = (to: Shot, from: number, secs: number): void => {
    if (!(t > from)) return;
    const k = still ? 1 : ease((t - from) / secs), s = seen(to);
    v.az += (s.az - v.az) * k;
    v.r += (s.r - v.r) * k;
    v.h += (s.h - v.h) * k;
    v.look.lerp(s.look, k);
  };
  p.score.beats.forEach((b, i) => {
    if (!b.cam) return;
    const own = b.way && !isBlow(b.do); // with his way, however fast it goes
    const fast = own ? (c.at[i]! - c.from[i]!) / (b.way!.secs + (b.way!.early ?? 0)) : 1;
    go(b.cam.to, own ? c.from[i]! - (b.cam.early ?? 0) * fast : c.at[i]!, b.cam.secs * fast);
  });
  if (c.left === Infinity && p.score.wide) go(p.score.wide, last + (still ? 0.35 : WIDE.after), WIDE.secs);
  const pos = place(v.az, v.r, v.h);
  pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 0.5);
  return { pos, look: v.look };
}

/* ---------- when: the finger ---------- */

/** What the player does. held: a finger or E is down; taps: presses not yet used (never more than one is kept); let: when he let go. */
export interface Finger {
  held: boolean;
  taps: number;
  let: number;
}
/** What he has decided so far. n: the next beat, alone: he works on by himself, hurried: beat n has been sped up. */
export interface Course {
  n: number;
  alone: boolean;
  hurried: number;
}
export const newClock = (p: Play): Clock => ({ at: p.score.beats.map(() => Infinity), from: p.score.beats.map(() => Infinity), quick: p.score.beats.map(() => false), left: Infinity });

/**
 * Decides at second t when the next beat is. A blow whose wrench falls already stays as it is. Returns true in the frame in which
 * a blow (or the setting of the part) is certain and its sound may be ordered: at most BLOW.fall before it lands.
 */
export function decide(p: Play, c: Clock, o: Course, f: Finger, t: number): boolean {
  const { beats } = p.score, b = beats[o.n];
  if (!b || c.left < Infinity) return false;
  const was = o.n ? c.at[o.n - 1]! : 0, before = o.n ? beats[o.n - 1]!.do : 'go', { fall } = BLOW;
  if (f.taps > 1) f.taps = 1;
  if (!isBlow(b.do)) {
    if (c.at[o.n] === Infinity) (c.at[o.n] = was + b.gap), (c.from[o.n] = setsOut(b, was + b.gap, was));
    if (f.taps && o.hurried !== o.n && t < c.at[o.n]!) {
      // faster from here on, without a jump; after a blow he takes the wrench off the metal first
      const quick = (x: number): number => t + (x - t) / BLOW.hurry;
      o.hurried = o.n;
      const from = quick(c.from[o.n]!), late = Math.max(0, was + 0.24 - from) * (c.from[o.n]! > t && isBlow(before) ? 1 : 0);
      c.at[o.n] = quick(c.at[o.n]!) + late;
      c.from[o.n] = from + late;
    }
    return t >= c.at[o.n]! - fall;
  }
  if (t >= c.at[o.n]! - fall) return true;
  const least = was + (isBlow(before) ? BLOW.least : BLOW.first[before as 'set' | 'go']);
  if (c.quick[o.n]) return false; // called already; one more tap is kept for the next one
  let at = Infinity, quick = false;
  if (f.taps) {
    f.taps = 0;
    at = t + fall;
    quick = true;
    o.alone = false;
  } else if (f.held) (at = was + b.gap), (o.alone = false);
  else at = o.alone ? was + (isBlow(before) ? BLOW.alone : b.gap) : Math.max(was, f.let) + BLOW.wait;
  c.at[o.n] = Math.max(at, t + (quick || at > t + fall ? 0 : fall), least);
  c.quick[o.n] = quick;
  c.from[o.n] = setsOut(b, c.at[o.n]!, was);
  return t >= c.at[o.n]! - fall;
}
/** Beat n has come: on to the next. */
export function passed(p: Play, c: Clock, o: Course, f: Finger): void {
  if (!f.held && !c.quick[o.n] && isBlow(p.score.beats[o.n]!.do)) o.alone = true;
  o.n++;
}
