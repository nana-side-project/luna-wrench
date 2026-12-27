// The holes in the ship and the iron plates Bolt's sand becomes (numbers: config/ship.ts). How many are closed is a matter of
// the game's rules; which one comes next, how it flies there and how it looks is a matter of this file.
import * as THREE from 'three';
import { HOLES, LOOSE, PLATES, PLATE_ORDER, TEAR, TEAR_ORDER } from '../config/ship';
import { cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { smooth } from '../core/math';
import { emit, sparks } from '../fx/particles';
import { playNow, reduced } from '../game/state';
import { camera } from '../render/renderer';
import { hatchAz } from './intake';
import { callOut, stutterWindows } from './mira-lights';
import { rocket } from './rocket';
import { hullR, pol } from './ship-stance';
import { plateAt } from './plate-grid';
import { heatPiece, movePiece, partPiece, showPieces } from './ship-mend';

/** bits: the plates that are on her, bit n for plate n (config/ship.ts, PLATES); read it for the save, do not write it. sets: how often setPlates() has put all of them there at once. */
export const plates = { bits: 0, sets: 0 };

const has = (n: number, bits = plates.bits): boolean => ((bits >> n) & 1) === 1;
const ofHole = (hole: number): number[] => Array.from({ length: PLATES.each }, (_, i) => hole * PLATES.each + i);
/** On its way. t: seconds since it left, below 0 still waiting; from: the hatch; stays: it stops loose before its place and waits for his hammer; rate: times as fast. */
interface Flight {
  t: number;
  from: number;
  stays: boolean;
  rate: number;
}
/** Plates on their way, those that hang loose (t: s since; home: s since he let it be; held: story/mending.ts moves it) and those that still cool. */
const flying = new Map<number, Flight>(), loose = new Map<number, { t: number; home: number; held: boolean }>(), cooling = new Map<number, number>();
const seated = (n: number): boolean => has(n) && !flying.has(n) && !loose.has(n);
/** Nothing of hole 0 is open any more, to the eye. */
const tearShut = (): boolean => ofHole(0).every(seated);
function show(): void {
  const on: Record<string, boolean> = {};
  for (let n = 0; n < PLATES.all; n++) {
    on[`plate${n}`] = has(n) && (flying.get(n)?.t ?? 0) >= 0;
    on[`bolts${n}`] = seated(n) || !!loose.get(n)?.held;
  }
  HOLES.forEach((_, i) => (on[`hole${i}`] = !ofHole(i).every(seated)));
  on.line = on.ends = !tearShut();
  on.arc = false;
  showPieces(on);
}

/** The first n plates in the order an old save, which knows only how much iron she has had, is taken to have them. */
export const platesFor = (n: number): number => PLATE_ORDER.slice(0, n).reduce<number>((a, p) => a | (1 << p), 0);

/** Exactly these plates are on her, at once and without a sound (a loaded game, a restart). */
export function setPlates(bits: number): void {
  plates.bits = bits & (2 ** PLATES.all - 1);
  plates.sets++;
  flying.clear();
  loose.clear();
  cooling.clear();
  Object.assign(tear, { t: 9, soft: 0, rise: 0, light: 0 });
  heatPiece('ends', 0);
  heatPiece('hole0', 0);
  for (let n = 0; n < PLATES.all; n++) {
    movePiece(`plate${n}`, null);
    movePiece(`bolts${n}`, null);
    heatPiece(`plate${n}`, 0);
    partPiece(`bolts${n}`, 1);
  }
  show();
}
/**
 * One more plate: it leaves the hatch, climbs up and seats itself. Several on end queue by themselves. It counts from the call on
 * (`plates.bits`), so that a save made meanwhile has it. hole: only on this one; without it the open hole best seen. stays: up
 * there it hangs loose until Bolt has driven it home (drivePlate, seatPlate), or lets it be (letPlate).
 * Returns the plate's number, or -1 when there is nothing left to close.
 */
export function closePlate(hole = bestHole(), stays: (n: number) => boolean = () => false): number {
  const n = hole < 0 ? undefined : (hole ? ofHole(hole) : TEAR_ORDER).find((x) => !has(x));
  if (n === undefined) return -1;
  plates.bits |= 1 << n;
  const last = Math.min(PLATES.gap, ...[...flying.values()].map((f) => f.t));
  flying.set(n, { t: last - PLATES.gap, from: hatchAz(), stays: stays(n), rate: 1 });
  show();
  return n;
}
/** He lets plate n be: it seats itself, now or when it is up there. */
export function letPlate(n: number): void {
  const f = flying.get(n), l = loose.get(n);
  if (f) f.stays = false;
  if (l) l.home = Math.max(0, l.home);
}
/** Plate n shall hang before its place in so many seconds: it climbs faster, if it has to. */
export function hastenPlate(n: number, secs: number): void {
  const f = flying.get(n);
  if (f) f.rate = Math.max(1, (LOOSE.fly - f.t) / Math.max(1e-3, secs));
}
/** It hangs there now, whatever was missing of its way. */
function arrive(n: number): void {
  if (!flying.delete(n)) return;
  loose.set(n, { t: 0, home: -1, held: false });
  heatPiece(`plate${n}`, HOT);
  movePiece(`plate${n}`, before(n, 1));
  show();
}
/** Bolt's hammer has plate n: it stands off by k (1 loose .. 0 on her hull), `bolts` of its six are in, and it glows by `more`. */
export function drivePlate(n: number, k: number, bolts: number, more: number): void {
  arrive(n);
  const l = loose.get(n);
  if (!l) return;
  const first = !l.held, m = before(n, k);
  l.held = true;
  if (first) show();
  partPiece(`bolts${n}`, bolts / 6);
  movePiece(`plate${n}`, m);
  movePiece(`bolts${n}`, m);
  heatPiece(`plate${n}`, HOT + more);
}
/** Plate n is home: it cools from now on. */
export function seatPlate(n: number): void {
  if (!has(n) || seated(n)) return;
  flying.delete(n);
  loose.delete(n);
  seat(n);
}
const eye = new THREE.Vector3(), at = new THREE.Vector3(), turn = (a: number): number => a - 360 * Math.round(a / 360);
/** The open hole that faces the camera and the hatch he stands at; one that is begun goes first. */
function bestHole(): number {
  rocket.inner.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
  const seen = THREE.MathUtils.radToDeg(Math.atan2(eye.x, eye.z)), side = hatchAz();
  let best = -1, most = -Infinity;
  HOLES.forEach(([a0, a1], i) => {
    const open = ofHole(i).filter((n) => !has(n)).length, az = (a0 + a1) / 2;
    const s = Math.cos(THREE.MathUtils.degToRad(turn(az - seen))) + 0.5 * Math.cos(THREE.MathUtils.degToRad(turn(az - side))) + (open < PLATES.each ? 0.3 : 0);
    if (open && s > most) (most = s), (best = i);
  });
  return best;
}

const M = (): THREE.Matrix4 => new THREE.Matrix4(), HATCH = 4.54, UP = new THREE.Vector3(0, 1, 0);
/** Plate n standing off its place by k: out, turned askew in its own plane, the edge he strikes farther out; from half the way on only out. sway: degrees it rocks. */
function before(n: number, k: number, sway = 0): THREE.Matrix4 {
  const { az, y } = plateAt[n]!, rad = THREE.MathUtils.degToRad, s = k > 0 ? smooth(0.5, 1, k) : 0, c = pol(az, hullR(y), y), out = pol(az, 1, 0);
  return M().makeTranslation(c.clone().addScaledVector(out, LOOSE.out * k)).multiply(M().makeRotationAxis(out, rad((n % 2 ? 1 : -1) * LOOSE.askew * s + sway)))
    .multiply(M().makeRotationAxis(UP, rad(-LOOSE.tip * k))).multiply(M().makeTranslation(-c.x, -c.y, -c.z));
}
/** Where plate n is t seconds after it left: out of the hatch, up along the hull rib by rib, onto its place. */
function onItsWay(n: number, t: number, from: number, fly: number = PLATES.fly): THREE.Matrix4 {
  const { az, y } = plateAt[n]!, k = t / fly, up = Math.max(0, Math.min(1, (k - 0.14) / 0.62));
  const rung = up * 4, i = Math.floor(rung), climbed = Math.min(1, (i + smooth(0, 0.72, rung - i)) / 4); // four pulls, a short hold after each
  const a = from + turn(az - from) * smooth(0, 1, up), h = HATCH + (y - HATCH) * climbed;
  const out = 0.1 + 0.16 * smooth(0, 0.14, k) + 0.05 * Math.abs(Math.sin(Math.PI * rung)) - 0.26 * smooth(0.8, 1, k) ** 2, size = 0.35 + 0.65 * smooth(0, 0.3, k);
  const R = (d: number): THREE.Matrix4 => M().makeRotationY(THREE.MathUtils.degToRad(d)), home = pol(az, hullR(y), y);
  return M().makeTranslation(pol(a, hullR(h) + out, h)).multiply(R(a)).multiply(M().makeRotationX(0.5 * (1 - smooth(0.7, 1, k)) * Math.sin(3 + 2.2 * rung) * 0.4))
    .multiply(M().makeScale(size, size, size)).multiply(R(-az)).multiply(M().makeTranslation(-home.x, -home.y, -home.z));
}
/** Where each plate is now, for the debug hooks. */
export const platesNow = (): { flying: number[]; loose: number[]; seated: number[] } => ({ flying: [...flying.keys()], loose: [...loose.keys()], seated: Array.from({ length: PLATES.all }, (_, n) => n).filter(seated) });
/** For the debug hooks: plate n hangs loose, at once. */
export function hangPlate(n: number): void {
  plates.bits |= 1 << n;
  flying.set(n, { t: 0, from: 0, stays: true, rate: 1 });
  arrive(n);
}
/** For the debug hooks: plate n stands where it is t seconds after it left the hatch. */
export function plateInFlight(n: number, t: number): void {
  setPlates(plates.bits | (1 << n));
  movePiece(`plate${n}`, onItsWay(n, t, hatchAz()));
  heatPiece(`plate${n}`, HOT);
}
/** How hot a plate comes out of the hatch: dark orange, its bolts and edges still to be seen. */
const HOT = 0.42;
/** Sparks from a place on the hull, outward and down: n of them. */
function spray(az: number, y: number, n: number): void {
  rocket.inner.localToWorld(at.copy(pol(az, hullR(y) + 0.12, y)));
  const out = pol(az + rocket.outer.rotation.y * 57.3, 1, 0);
  for (let i = 0; i < n; i++) emit(sparks, at.x, at.y, at.z, out.x * (0.4 + Math.random()) + (Math.random() - 0.5) * 1.4, Math.random() * 1.1, out.z * (0.4 + Math.random()) + (Math.random() - 0.5) * 1.4, 0.45 + Math.random() * 0.5, 1.7, 1, 0.45);
}
function seat(n: number): void {
  movePiece(`plate${n}`, null);
  movePiece(`bolts${n}`, null);
  partPiece(`bolts${n}`, 1);
  cooling.set(n, 0);
  show();
}
/** It has seated itself: a few sparks, and its note. */
function seatsItself(n: number): void {
  seatPlate(n);
  const { az, y } = plateAt[n]!;
  if (!reduced()) for (const side of [-1, 1]) spray(az + 9 * side, y - 0.3, 5);
  cue('tapIron', { hz: note(['D5', 'E5', 'F#5', 'A5'][ofHole(Math.floor(n / PLATES.each)).filter(seated).length - 1] ?? 'D5'), level: 0.8 });
}

/* ---------- the torn line ---------- */
/** t: seconds into the attempt to speak; soft: how strongly; rise: how much its light stays up; light: what it shows now. */
const tear = { t: 9, soft: 0, rise: 0, light: 0 }, SPARKS = [0.45, 0.62, 0.95, 1.2];
/**
 * The torn line in hole 0. call: her windows swell as if to speak, sparks jump, the nearest three stutter, no word comes.
 * again: the same, softly. rise: its light grows, for whoever does not know what to do. Nothing happens once the tear is closed.
 */
export function tearSpeak(how: 'call' | 'again' | 'rise'): void {
  if (ofHole(0).every((n) => has(n))) return;
  if (how === 'rise') return void (tear.rise = 1);
  tear.t = 0;
  tear.soft = how === 'call' ? 1 : 0.55;
  callOut(0.9 * tear.soft);
}
function stepTear(rdt: number): void {
  if (tear.t >= 9 && !tear.rise && tear.light < 0.01) return;
  if (tearShut()) return void (heatPiece('hole0', 0), Object.assign(tear, { t: 9, rise: 0, light: 0 }));
  const was = tear.t;
  tear.t = Math.min(9, tear.t + rdt);
  tear.light = Math.max(0, tear.light - rdt * 5, tear.rise * (2 + 0.6 * Math.sin(playNow() / 700)));
  for (const s of SPARKS) {
    if (was > s || tear.t <= s) continue;
    if (s === SPARKS[0]) {
      cue('spark', { level: tear.soft });
      if (!reduced()) stutterWindows(TEAR.at[0], tear.soft);
    }
    if (reduced()) {
      tear.light = 0.7 * tear.soft; // a light, and no flicker
      continue;
    }
    tear.light = 1.6 * tear.soft;
    spray(TEAR.at[0], TEAR.at[1] - 0.05, Math.round(20 * tear.soft));
  }
  heatPiece('ends', tear.light);
  heatPiece('hole0', 0.11 * tear.light); // its light on the ribs behind
  heatPiece('arc', 3);
  showPieces({ arc: tear.light > 1 && tear.t < 1.4 && !reduced() });
}

/** Once a frame (stepShip). */
export function stepPlates(rdt: number): void {
  for (const [n, f] of [...flying]) {
    const waits = f.t < 0, fly = f.stays ? LOOSE.fly : PLATES.fly;
    f.t += rdt * f.rate;
    if (f.t < 0) continue;
    heatPiece(`plate${n}`, HOT);
    if (f.t >= fly || reduced()) {
      if (f.stays) (arrive(n), cue('snapOn', { level: 0.3 }));
      else seatsItself(n);
      continue;
    }
    const m = onItsWay(n, f.t, f.from, fly);
    movePiece(`plate${n}`, f.stays ? m.premultiply(before(n, smooth(0.66, 1, f.t / fly))) : m);
    if (waits) show();
  }
  for (const [n, l] of [...loose]) {
    l.t += rdt;
    if (l.home >= 0) {
      if ((l.home += rdt) >= LOOSE.home || reduced()) seatsItself(n);
      else movePiece(`plate${n}`, before(n, 1 - smooth(0, LOOSE.home, l.home)));
    } else if (!l.held && !reduced()) movePiece(`plate${n}`, before(n, 1, 1.3 * Math.sin(l.t * 2.6) * smooth(0, 0.4, l.t))); // it hangs by a corner and rocks
  }
  for (const [n, t0] of [...cooling]) {
    const t = t0 + rdt, k = Math.max(0, 1 - t / PLATES.cool);
    heatPiece(`plate${n}`, HOT * k * k);
    if (k > 0) cooling.set(n, t);
    else cooling.delete(n);
  }
  stepTear(rdt);
}

/** The middle of a hole on the hull, in the world as she stands now: for a look at it. */
export function holeAt(hole: number, out = new THREE.Vector3()): THREE.Vector3 {
  const [a0, a1, y0, y1] = HOLES[hole]!, y = (y0 + y1) / 2;
  rocket.outer.updateMatrixWorld(true);
  return rocket.inner.localToWorld(out.copy(pol((a0 + a1) / 2, hullR(y), y)));
}
