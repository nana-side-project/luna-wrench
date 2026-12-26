// The holes in the ship and the iron plates Bolt's sand becomes (numbers: config/ship.ts). How many are closed is a matter of
// the game's rules; which one comes next, how it flies there and how it looks is a matter of this file.
import * as THREE from 'three';
import { HOLES, PLATES, PLATE_ORDER, TEAR } from '../config/ship';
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
import { heatPiece, movePiece, plateAt, showPieces } from './ship-mend';

/** The plates that are on her: bit n for plate n (config/ship.ts, PLATES). Read it for the save; do not write it. */
export const plates = { bits: 0 };

const has = (n: number, bits = plates.bits): boolean => ((bits >> n) & 1) === 1;
const ofHole = (hole: number): number[] => Array.from({ length: PLATES.each }, (_, i) => hole * PLATES.each + i);
/** Plates on their way (t: seconds since they left, below 0 still waiting; from: the hatch) and those that still cool. */
const flying = new Map<number, { t: number; from: number }>(), cooling = new Map<number, number>();
const seated = (n: number): boolean => has(n) && !flying.has(n);
/** Nothing of hole 0 is open any more, to the eye. */
const tearShut = (): boolean => ofHole(0).every(seated);
function show(): void {
  const on: Record<string, boolean> = {};
  for (let n = 0; n < PLATES.all; n++) {
    on[`plate${n}`] = has(n) && (flying.get(n)?.t ?? 0) >= 0;
    on[`bolts${n}`] = seated(n);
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
  flying.clear();
  cooling.clear();
  Object.assign(tear, { t: 9, soft: 0, rise: 0, light: 0 });
  heatPiece('ends', 0);
  heatPiece('hole0', 0);
  for (let n = 0; n < PLATES.all; n++) {
    movePiece(`plate${n}`, null);
    movePiece(`bolts${n}`, null);
    heatPiece(`plate${n}`, 0);
  }
  show();
}
/**
 * One more plate: it leaves the hatch, climbs up and seats itself. Several on end queue by themselves. It counts from the call on
 * (`plates.bits`), so that a save made meanwhile has it. hole: only on this one; without it the open hole best seen.
 * Returns the plate's number, or -1 when there is nothing left to close.
 */
export function closePlate(hole = bestHole()): number {
  const n = hole < 0 ? undefined : ofHole(hole).find((x) => !has(x));
  if (n === undefined) return -1;
  plates.bits |= 1 << n;
  const last = Math.min(PLATES.gap, ...[...flying.values()].map((f) => f.t));
  flying.set(n, { t: last - PLATES.gap, from: hatchAz() });
  show();
  return n;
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

const M = (): THREE.Matrix4 => new THREE.Matrix4(), HATCH = 4.54;
/** Where plate n is t seconds after it left: out of the hatch, up along the hull rib by rib, onto its place. */
function onItsWay(n: number, t: number, from: number): THREE.Matrix4 {
  const { az, y } = plateAt[n]!, k = t / PLATES.fly, up = Math.max(0, Math.min(1, (k - 0.14) / 0.62));
  const rung = up * 4, i = Math.floor(rung), climbed = Math.min(1, (i + smooth(0, 0.72, rung - i)) / 4); // four pulls, a short hold after each
  const a = from + turn(az - from) * smooth(0, 1, up), h = HATCH + (y - HATCH) * climbed;
  const out = 0.1 + 0.16 * smooth(0, 0.14, k) + 0.05 * Math.abs(Math.sin(Math.PI * rung)) - 0.26 * smooth(0.8, 1, k) ** 2, size = 0.35 + 0.65 * smooth(0, 0.3, k);
  const R = (d: number): THREE.Matrix4 => M().makeRotationY(THREE.MathUtils.degToRad(d)), home = pol(az, hullR(y), y);
  return M().makeTranslation(pol(a, hullR(h) + out, h)).multiply(R(a)).multiply(M().makeRotationX(0.5 * (1 - smooth(0.7, 1, k)) * Math.sin(3 + 2.2 * rung) * 0.4))
    .multiply(M().makeScale(size, size, size)).multiply(R(-az)).multiply(M().makeTranslation(-home.x, -home.y, -home.z));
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
  flying.delete(n);
  movePiece(`plate${n}`, null);
  cooling.set(n, 0);
  show();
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
    const waits = f.t < 0;
    f.t += rdt;
    if (f.t < 0) continue;
    heatPiece(`plate${n}`, HOT);
    if (f.t >= PLATES.fly || (reduced() && f.t >= 0)) {
      seat(n);
      continue;
    }
    movePiece(`plate${n}`, onItsWay(n, f.t, f.from));
    if (waits) show();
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
