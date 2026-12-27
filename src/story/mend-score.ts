// The sums behind story/mending.ts: a list of beats (config/mend.ts) and a clock that says when each of them is; from both, for
// any second, how she stands, where Bolt is, how high his wrench is raised and where the camera stands. No scene, no memory:
// a moment looks the same whether it was played to or jumped to (tests/unit/mending.test.ts).
import * as THREE from 'three';
import { BLOW, LEAVE, WIDE, type Aim, type Beat, type Deed, type Move, type Score, type Shot, type Spot, type Value } from '../config/mend';
import { DUST, type ShipStage } from '../config/ship';
import { lerp, smooth } from '../core/math';
import { OUTER, hullR, hurtAt, pol, stance, type Hurt } from '../world/ship-stance';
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
  /** ... and how he is turned where he hangs on her (null: upright) */
  turns: (THREE.Quaternion | null)[];
  /** how high above the soil he floats there (0: he stands, or hangs) */
  floats: number[];
  /** where he comes down after the last blow */
  low: THREE.Vector3 | null;
}

/** Waits for the finger. */
export const isBlow = (d: Deed): boolean => d !== 'set' && d !== 'go';
/** The wrench stays where it is and moves what it holds, with an even hand. */
export const isPull = (d: Deed): boolean => d === 'turn' || d === 'heave';
/** The shortest time from one beat to a blow. */
export const leastGap = (before: Deed, next: Deed): number => (before === 'turn' ? (next === 'turn' ? BLOW.turned.least : BLOW.turned.tap) : before === 'heave' ? BLOW.turned.least : isBlow(before) ? BLOW.least : next === 'turn' ? 0.36 : BLOW.first[before as 'set' | 'go']);
/** How the numbers of a part stand before it: only what this part mends is 1. What is left of the dust after the last part waits for the test fire. */
export function valuesAt(stage: ShipStage, part: number): Values {
  const h = hurtAt(stage);
  return { lean: h.lean, terminal: h.terminal, nose: h.nose, loose: h.loose, fin110: h.fin110, finL: h.finL, ajar110: h.fin110, ajarL: h.finL, cover: stage < 4 ? 1 : 0, dust: stage < 4 ? DUST.at[stage] : DUST.at[3], part, sleep: part };
}
/** From the numbers to the pose of her joints. */
export const hurtOf = ({ lean, terminal, nose, loose, fin110, finL, ajar110, ajarL, cover }: Values): Hurt => ({ lean, terminal, nose, loose, fin110, finL, ajar110, ajarL, cover, upright: 0 });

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

/** On her hull: how far his hips are from it, and how high up his feet's origin the point of the hull is he hangs before. */
export const CLING = { wall: 0.6, up: 0.95 } as const;
/** He hangs before the point [az, y] of her hull: his place and his whole turn. */
export function hang([az, y]: readonly [number, number], v: Values): { at: THREE.Vector3; q: THREE.Quaternion } {
  const on = (h: number, r = hullR(h)): THREE.Vector3 => onShip([az, r, h], undefined, v), skin = on(y), up = on(y + 0.6).sub(on(y - 0.6)).normalize(), out = skin.clone().sub(on(y, hullR(y) - 1)).normalize();
  const z = out.clone().negate().addScaledVector(up, out.dot(up)).normalize(), x = new THREE.Vector3().crossVectors(up, z);
  return { at: skin.addScaledVector(z, -CLING.wall).addScaledVector(up, -CLING.up), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)) };
}
function stand(spot: Spot, v: Values): THREE.Vector3 {
  let p: THREE.Vector3;
  if ('on' in spot) p = place(...spot.on);
  else if ('cling' in spot) return hang(spot.cling, v).at;
  else {
    p = onShip(spot.of.at, spot.of.joint, v);
    const k = Math.hypot(p.x, p.z), ux = p.x / k, uz = p.z / k, side = spot.side ?? 0;
    p.set(p.x + ux * spot.out + uz * side, 0, p.z + uz * spot.out - ux * side);
  }
  return p.setY(heightAt(p.x, p.z) + (spot.off ?? 0));
}

/** Puts a list together: every beat goes on from where the one before has left her. */
export function prepare(n: Play['n'], score: Score): Play {
  const after = [valuesAt((n - 1) as ShipStage, 1)], spots = [stand(score.from, after[0]!)], turns: Play['turns'] = [null], floats = [0];
  for (const b of score.beats) {
    const was = after.at(-1)!, is = { ...was, ...b.to }, spot = b.drive ?? b.spot;
    Object.assign(is, b.jolt);
    after.push(is);
    spots.push(spot ? stand(spot, b.drive || b.ride ? is : was) : spots.at(-1)!);
    turns.push(!spot ? turns.at(-1)! : 'cling' in spot ? hang(spot.cling, is).q : null);
    floats.push(spot ? (spot.off ?? 0) : floats.at(-1)!);
  }
  return { n, score, after, spots, turns, floats, low: score.down ? stand(score.down.spot, after.at(-1)!) : null };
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
export const tail = (p: Play, still: boolean): number => (!p.score.wide ? WIDE.after : still ? WIDE.still : viewOf(p).after + viewOf(p).secs + viewOf(p).rest);
/** The times of its wide picture. */
export const viewOf = (p: Play): { after: number; secs: number; rest: number } => p.score.view ?? WIDE;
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
/** A pull: the wrench goes round evenly, a little too far, and what hangs on it sinks back. */
export const pulled = (s: number, secs: number, over: number): number => (1 + over) * smooth(0, secs, s) - over * smooth(secs, secs + 0.26, s);
/** How long a way takes when a tap may have hurried it. */
function onWay(b: Beat, at: number, from: number): number {
  const w = b.way!;
  return isBlow(b.do) ? w.secs : ((at - from) * w.secs) / (w.secs + (w.early ?? 0));
}
/** Off softly, then evenly: the path of a wing (ship-stance.ts) floats in by itself. */
const softly = (u: number): number => (u < 0.08 ? (u * u) / 0.16 : u - 0.04) / 0.96;
/** Something loose that swings on after a stop, and comes to rest. */
const swing = (s: number): number => (s <= 0 ? 0 : Math.sin(s * 8.5) * Math.exp(-s * 2.6) * (1 - smooth(1.6, 2.4, s)));
/**
 * How far each plate he drives still stands off at t (1: it hangs loose .. 0), how many of its six bolts are in, and how long ago he struck
 * it (infinite: not yet).
 */
export function platesOf(p: Play, c: Clock, t: number, still = false): Map<number, { k: number; bolts: number; since: number }> {
  const out = new Map((p.score.plates ?? []).map((n) => [n, { k: 1, bolts: 0, since: Infinity }]));
  p.score.beats.forEach(({ plate, secs }, i) => {
    const s = t - c.at[i]!, x = plate && out.get(plate.n);
    if (!plate || !x || !(s > 0)) return;
    // to her hull it goes in one clap; before that it springs a little
    x.k += (plate.to - x.k) * (still ? smooth(0, 0.2, s) : plate.to ? struck(s, secs ?? 0.15, 0.12) : smooth(0, PLATE_CLAP, s));
    x.bolts = plate.to ? (plate.to > 0.5 ? 2 : 4) : 6;
    x.since = s;
  });
  const home = 1 - smooth(0, still ? 0.2 : LEAVE.ease, t - c.left);
  for (const x of out.values()) x.k *= home;
  return out;
}
/** So long after the last blow on it a plate is home (s). */
export const PLATE_CLAP = 0.06;
const beat = (s: number, at: number): number => Math.exp(-(((s - at) / 0.1) ** 2));
/** Seconds after the moment of her two heartbeats. */
export const HEART = [0.22, 0.66] as const;

/** How she stands at t. still: reduced motion, no overshoot and nothing that swings. */
export function valuesOf(p: Play, c: Clock, t: number, still = false): Values {
  const out = { ...p.after[0]! }, to = p.after.at(-1)!;
  let hang = 0;
  p.score.beats.forEach((b, i) => {
    let s = t - c.at[i]!, k: number;
    if (b.ride) {
      // it flies while he is on his way beside it
      if (!(t > c.from[i]!)) return;
      k = still ? 1 : softly(Math.min(1, (t - c.from[i]!) / onWay(b, c.at[i]!, c.from[i]!)));
      s = 0;
    } else if (!(s > 0)) return;
    else k = still ? smooth(0, 0.2, s) : isPull(b.do) ? pulled(s, b.secs ?? BLOW.turned.secs, b.over ?? 0.06) : struck(s, b.secs ?? 0.3, b.over ?? 0.04);
    for (const key of Object.keys(b.to ?? {}) as Value[]) out[key] += (p.after[i + 1]![key] - p.after[i]![key]) * (key === 'dust' || key === 'terminal' ? Math.min(1, k) : k);
    if (b.jolt) for (const [key, to] of Object.entries(b.jolt) as [Value, number][]) out[key] += (to - p.after[i]![key]) * (still ? k : smooth(b.shut ?? 0, (b.shut ?? 0) + 0.75, s));
    if (still) return;
    hang += (b.shake ?? 0) * swing(s);
    if (b.tremble) out[b.tremble] += 0.012 * Math.sin(s * 41) * smooth(0, 0.12, s) * (1 - smooth(0, 0.1, t - (c.at[i + 1] ?? t)));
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
  /** he hangs on her: 0..1, and how he is turned then */
  cling: number;
  turn: THREE.Quaternion | null;
  /** 0..1: how deep he crouches before a leap, or while he takes up a load */
  dip: number;
  /** he lets go of her and sinks to the ground */
  sinks: boolean;
  /** 0..1 through a way, -1: he stands */
  way: number;
  /** 0..1: his right palm lies on what he flies along with */
  grip: number;
  /** the beats whose aim his eyes, his body and the wrench are turned to: his eyes go ahead, his body follows with his feet */
  i: number;
  body: number;
  hand: number;
  /** 0 the wrench on the metal .. 1 raised, a little more before a blow in his rhythm */
  raise: number;
  /** 0..1: how far a pull at the nut has come */
  pull: number;
  /** 0..1: how much of him works (0: he walks, leaps, looks) */
  work: number;
  /** 0..1: how far he has brought the part from over his head to its place */
  bring: number;
}
/** Up from the metal again: a small rebound, then he lifts it. */
function lifted(s: number, d: Deed): number {
  const rest = BLOW.rest[d];
  if (s < rest) return 0;
  return 0.07 * Math.sin(Math.PI * smooth(rest, rest + 0.1, s)) * (1 - smooth(rest + 0.05, rest + 0.12, s)) + smooth(rest + 0.05, Math.max(BLOW.up, rest + 0.36), s);
}
/** How high it is at t, between the beat before (at `was`) and a blow at `at`. */
function raised(t: number, was: number, before: Deed, at: number, quick: boolean): number {
  const up = isBlow(before) ? lifted(t - was, before) : smooth(before === 'go' ? -0.4 : 0.02, before === 'go' ? 0 : 0.28, t - was);
  const back = quick || at - was < 0.44 ? 0 : 0.16 * smooth(at - BLOW.fall - 0.17, at - BLOW.fall - 0.03, t);
  return up + back;
}
/** He floats: he still rises a little, and sinks again. */
const float = (s: number): number => 0.045 * Math.sin(Math.max(0, s) * 1.25);
/** A blow in the air pushes him back, his own weight in the leap brings him in again. */
const recoil = (s: number): number => (s <= 0 ? 0 : 0.09 * (s / 0.13) * Math.exp(1 - s / 0.13));
const high = (p: THREE.Vector3): number => p.y - heightAt(p.x, p.z);
/** From a to b round her, `out` m wider in the middle. */
function round(a: THREE.Vector3, b: THREE.Vector3, k: number, to: THREE.Vector3): THREE.Vector3 {
  const a0 = Math.atan2(a.x, a.z), a1 = Math.atan2(b.x, b.z), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  const r = lerp(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z), k) + 0.3 * Math.min(1, Math.abs(d)) * Math.sin(Math.PI * k), w = a0 + d * k;
  return to.set(Math.sin(w) * r, 0, Math.cos(w) * r);
}
export function boltAt(p: Play, c: Clock, t: number, still = false): Bolt {
  if (p.score.plates && p.low && t > c.left) {
    // the player has left him: from wherever he is he sinks to the ground
    const b = boltAt(p, { ...c, left: Infinity }, c.left, still), u = still ? 1 : Math.min(1, (t - c.left) / LEAVE.ease / 1.7);
    return { ...b, ...sinking(b, p.low, u), work: b.work * (1 - smooth(0, 0.3, t - c.left)), raise: 1, dip: 0, way: -1 };
  }
  const { beats } = p.score, last = beats.length - 1;
  let n = 0; // the first beat that is still to come
  while (n <= last && c.at[n]! <= t) n++;
  const gone = t >= c.left, i = Math.min(n, last), b = beats[i]!, was = n ? c.at[n - 1]! : 0, at = n > last ? Infinity : c.at[n]!, from = n > last ? Infinity : c.from[n]!, since = t - was, prior = n ? beats[n - 1]! : null;
  // where he is
  const to = n > last ? p.spots[last + 1]! : p.spots[n + 1]!, a = p.spots[n]!;
  let pos = (t < from ? a : to).clone();
  const q0 = p.turns[n] ?? null, q1 = n > last ? q0 : (p.turns[n + 1] ?? null);
  let way = -1, sinks = false, air = p.floats[n]! > 0, cling = q0 ? 1 : 0, turn = q0, dip = 0, grip = 0;
  if (t < from && prior?.drive && !still) pos.lerpVectors(p.spots[n - 1]!, a, smooth(0, 0.38, since)); // he goes in with what he has struck
  if (n <= last && b.way && t >= from) {
    const secs = onWay(b, at, from), all = still ? 1 : Math.min(1, (t - from) / secs), d0 = (b.way.dip ?? 0) / b.way.secs, u = Math.max(0, (all - d0) / (1 - d0));
    dip = d0 && all < 1 ? smooth(0, d0 * 0.75, all) * (1 - smooth(d0 * 0.9, d0 + 0.12, all)) : 0;
    air = p.floats[n + 1]! > 0;
    cling = q1 ? 1 : 0;
    turn = q1;
    if (all < 1) {
      way = all;
      if (b.ride) {
        // beside it, wherever it is
        const spot = b.spot as Extract<Spot, { out: number }>, now = valuesOf(p, c, t, still), { at: point, joint } = spot.of;
        const deep = onShip(point, joint, p.after[n + 1]!).y - to.y, q = stand({ ...spot, off: 0 }, now), y = Math.max(q.y, onShip(point, joint, now).y - deep);
        // he sets off with it from where he stood, and comes to its side little by little
        const q0 = stand({ ...spot, off: 0 }, p.after[n]!), y0 = Math.max(q0.y, onShip(point, joint, p.after[n]!).y - deep), left = 1 - smooth(0, 0.64, u);
        const r = Math.hypot(q.x, q.z) + (Math.hypot(a.x, a.z) - Math.hypot(q0.x, q0.z)) * left, d = Math.atan2(a.x, a.z) - Math.atan2(q0.x, q0.z), w = Math.atan2(q.x, q.z) + Math.atan2(Math.sin(d), Math.cos(d)) * left;
        pos.set(Math.sin(w) * r, 0, Math.cos(w) * r);
        const g = heightAt(pos.x, pos.z), h = Math.max(0, y + (a.y - y0) * left - g);
        pos.y = g + (h > 1.6 ? 1.6 + 0.65 * (1 - Math.exp((1.6 - h) / 0.65)) : h); // never higher than a leap of his
        grip = smooth(0.12, 0.28, u) * (1 - smooth(0.88, 1, u));
        air = high(pos) > 0.03;
      } else if (q1) {
        // a bound up her side: hard off, then he floats in to her
        const k = lerp(1 - (1 - u) ** 2, smooth(0, 1, u), 0.35), out = new THREE.Vector3(to.x, 0, to.z).normalize();
        pos.lerpVectors(a, to, k).addScaledVector(out, (q0 ? 0.32 : 0.75) * Math.sin(Math.PI * k));
        air = u > 0;
        turn = q0 ? q0.clone().slerp(q1, smooth(0, 1, k)) : q1;
        cling = q0 ? 1 - smooth(0, 0.18, u) * (1 - smooth(0.62, 1, u)) : smooth(0.45, 1, u);
      } else {
        const f0 = p.floats[n]!, f1 = p.floats[n + 1]!, leap = f1 > f0 + 0.3, h = b.way.high ?? 0;
        // he pushes off and lands: in the air his way is even
        const k = h || leap ? lerp(u, smooth(0, 1, u), 0.45) : smooth(0, 1, u);
        round(a, to, k, pos);
        const fly = Math.max(0, Math.min(1, (u - 0.08) / 0.84)), y0 = high(a), y1 = high(to);
        pos.y = heightAt(pos.x, pos.z) + (leap ? lerp(y0, y1, 1 - (1 - u) ** 2) : lerp(y0, y1, k) + 4 * h * fly * (1 - fly));
        air = leap ? high(pos) > 0.13 : h > 0 && fly > 0 && fly < 1;
      }
    }
  }
  // in the air he is never quite still
  if (n && p.floats[n]! > 0 && !still) {
    const go = (1 - smooth(0, 0.35, t - from)) * (prior!.cut ? smooth(0, 0.5, since) : 1);
    pos.y += float(t - floatsFrom(p, c, n)) * go;
    if (isBlow(prior!.do)) {
      const w = recoil(since) * go / Math.max(1, Math.hypot(pos.x, pos.z));
      pos.x += pos.x * w;
      pos.z += pos.z * w;
    }
  }
  if (n > last && p.low && !still) {
    const { after, secs } = p.score.down!, u = Math.min(1, Math.max(0, (since - after) / secs));
    if (u > 0 && q0) {
      const s = sinking({ at: pos, air, cling, turn, sinks }, p.low, u);
      (pos = s.at), (air = s.air), (cling = s.cling), (turn = s.turn), (sinks = s.sinks);
    }
    if (u > 0 && !q0) {
      const y = pos.y;
      round(pos.clone(), p.low, smooth(0, 1, u), pos);
      pos.y = lerp(y, p.low.y, u * lerp(1, u, 0.75));
      air = u < 1;
    }
  }
  // his hands
  const before: Deed = prior ? prior.do : 'go', fall = at - BLOW.fall, pulls = (d: Deed): boolean => isPull(d);
  let raise = 1, pull = 0;
  if (n <= last && pulls(b.do)) raise = before === 'turn' ? 0 : 1 - smooth(-0.1, 0.26, since); // the jaws go onto the nut, or under the edge, and stay there
  else if (before === 'turn' && n <= last) raise = 0.55 * smooth(BLOW.turned.secs + 0.12, BLOW.turned.secs + 0.45, since) * (t < fall ? 1 : 1 - ((t - fall) / BLOW.fall) ** 1.7);
  else if (n <= last && isBlow(b.do)) raise = t < fall ? raised(t, was, before, at, c.quick[n]!) : raised(fall, was, before, at, c.quick[n]!) * (1 - ((t - fall) / BLOW.fall) ** 1.7);
  else if (n && isBlow(before)) raise = lifted(since, before);
  else if (b.do === 'set') raise = 0; // both hands are at the part, the wrench goes up from there
  if (n <= last && isPull(b.do)) dip = Math.max(dip, 0.55 * smooth(fall, at, t));
  if (prior && isPull(before)) {
    const { secs, back } = BLOW.turned, s = prior.secs ?? secs;
    dip = Math.max(dip, 0.55 * (1 - smooth(0, s, since)));
    if (before === 'turn') pull = smooth(0, s, since) * (b.do === 'turn' ? 1 - smooth(s + 0.02, s + 0.02 + back, since) : 1);
  }
  let work = n <= last && isBlow(b.do) ? 1 : 0;
  if (n && isBlow(before) && !work) work = 1 - (isPull(before) ? smooth(0.6, 0.95, since) : smooth(0.4, 0.75, since)); // on his way, or done
  if (n <= last && b.do === 'go' && isBlow(beats[n + 1]?.do ?? 'go')) work = Math.max(work, smooth(at - 0.38, at - 0.06, t));
  if (gone) work *= 1 - smooth(0, 0.3, t - c.left);
  const bring = b.do === 'set' && n <= last ? smooth(at - 0.36, at - 0.02, t) : 0;
  const prev = Math.max(0, n - 1), struck0 = prior && isBlow(before) ? since : 9;
  return { at: pos, air, cling, turn, sinks, dip, way, grip, i: struck0 < 0.16 ? prev : i, body: n && b.way && t < from ? prev : i, hand: struck0 < (isPull(before) ? 0.56 : 0.3) ? prev : i, raise, pull, work, bring };
}
/** u 0..1 of his way down from her hull to `low`: he pushes himself off, turns upright and comes down on his feet. */
type Hangs = Pick<Bolt, 'at' | 'air' | 'cling' | 'turn' | 'sinks'>;
function sinking(b: Hangs, low: THREE.Vector3, u: number): Hangs {
  if (u <= 0) return { at: b.at, air: b.air, cling: b.cling, turn: b.turn, sinks: b.sinks };
  const at = round(b.at, low, lerp(u, smooth(0, 1, u), 0.5), new THREE.Vector3());
  at.y = lerp(b.at.y, low.y, u * lerp(1, u, 0.75));
  return { at, air: u < 1, cling: b.cling * (1 - smooth(0, 0.3, u)), turn: u < 0.3 ? b.turn : null, sinks: true };
}
/** Since when he has floated without a stop, before beat n. */
function floatsFrom(p: Play, c: Clock, n: number): number {
  let i = n;
  while (i > 1 && p.floats[i - 1]! > 0) i--;
  return c.at[i - 1]!;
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
  const v: Seen = seen(p.score.cam), last = c.at.at(-1)!;
  const go = (to: Shot, from: number, secs: number): void => {
    if (!(t > from)) return;
    const k = still ? 1 : ease((t - from) / secs), s = seen(to);
    v.az += (s.az - v.az) * k;
    v.r += (s.r - v.r) * k;
    v.h += (s.h - v.h) * k;
    v.look.lerp(s.look, k);
  };
  p.score.beats.forEach((b, i) => {
    const own = b.way && !isBlow(b.do); // with his way, however fast it goes
    const fast = own ? (c.at[i]! - c.from[i]!) / (b.way!.secs + (b.way!.early ?? 0)) : 1;
    for (const m of ([] as Move[]).concat(b.cam ?? [])) {
      if (still && m.moving) continue;
      if (b.cut) {
        if (t >= c.at[i]!) Object.assign(v, seen(m.to));
      } else go(m.to, own ? c.from[i]! - (m.early ?? 0) * fast : c.at[i]!, m.secs * fast);
    }
  });
  if ((c.left === Infinity || (p.score.plates && c.left > last)) && p.score.wide) go(p.score.wide, last + (still ? 0.35 : viewOf(p).after), viewOf(p).secs);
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
  const least = was + leastGap(before, b.do);
  if (c.quick[o.n]) return false; // called already; one more tap is kept for the next one
  let at = Infinity, quick = false;
  if (f.taps) {
    f.taps = 0;
    at = t + fall;
    quick = true;
    o.alone = false;
  } else if (f.held || p.score.plates) (at = was + b.gap), (o.alone = false);
  else at = o.alone ? was + (isBlow(before) ? Math.max(BLOW.alone, b.gap) : b.gap) : Math.max(was, f.let) + BLOW.wait;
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
