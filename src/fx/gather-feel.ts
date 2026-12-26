// How gathering feels: what is seen and heard when dark sand is scooped up, lies on Bolt's back, runs into the ship, and
// how the ship answers. It only listens to game/iron.ts and never changes an amount; what is seen comes a breath later
// than the numbers, because the specks take their time.
//   scoop: his hand throws it over his shoulder, specks land in the tray, the heap grows, a lamp comes on with its note
//   hand-in: he turns to the ship and tips the tray, the intake opens, the sand runs in faster and faster up a scale;
//   when the last speck is in, the throat of the hatch
//   grows warm and the ship hums once, her windows rise, he looks up, pleased, and the lid closes.
import * as THREE from 'three';
import { IRON, IRON_FEEL as F } from '../config/tuning';
import { B, bolt, turnBolt } from '../actors/bolt';
import { stepGear } from '../actors/bolt-gear';
import { landed, load, overTray, snapLoad, stepLoad } from '../actors/bolt-load';
import { lampNote, pourNote, pourRun, pourSand } from '../audio/gather';
import { cue } from '../audio/sfx';
import { getNode } from '../core/models';
import { V } from '../core/three-helpers';
import { RAKE_FEEL } from '../config/throwing';
import { cam } from '../camera/state';
import { iron, kit, onIron, pour } from '../game/iron';
import { S, reduced } from '../game/state';
import { seqState } from '../story/sequencer';
import { closeIntake, feedIntake, gaugeIntake, openIntake, stepIntake, warmIntake } from '../world/intake';
import { callOut } from '../world/mira-lights';
import { uncomb } from '../world/comb-lines';
import { heightAt } from '../world/terrain';
import { showDug } from '../world/terrain/iron-map';
import { clearGrains, fly, stepGrains, type Goal } from './grains';
import { turnSoil } from './ground-marks';

const handR = getNode(bolt.group, 'Bolt_HandR'), at = V(0, 0, 0), look = V(0, 0, 0);
const toHand: Goal = (o) => void handR.getWorldPosition(o);
/** In first person nothing is seen of him: the sand comes and goes at the lower edge of the picture. */
function toTray(o: THREE.Vector3): void {
  if (bolt.group.visible) overTray(o);
  else o.set(B.pos.x - Math.sin(cam.yaw) * 0.7, B.pos.y + 0.45, B.pos.z - Math.cos(cam.yaw) * 0.7);
}
/** So close to his eyes a speck would be a boulder. */
const near = (size: number): number => (bolt.group.visible ? size : size * 0.5);
const rnd = (w: number): number => (Math.random() - 0.5) * w;

/** What is on its way to his back: s until it lands, grains; rake: a few at a time, off the rake or out of his hand. */
const coming: { t: number; n: number; rake?: boolean }[] = [];
/** Grains a second the rake brings, evened out. */
let rate = 0;
let empty = 9, lamp = 0, spill = 0, steps = 0;
const flow = { sent: 0, all: 0, run: [] as number[], note: 0, sand: 0, whole: 0, done: false };
/** With reduced motion only some of the specks fly. */
const few = (n: number): number => (reduced() ? Math.ceil(n / 3) : n);
/** The ship's answer, t s from now; n 0: none. shut: s until the hatch closes after it (0: nothing to close). */
const answer = { t: 0, n: 0, all: false, first: false, shut: 0 };
/** The sight glasses beside the hatches: all he has ever brought her. */
const showGiven = (): void => gaugeIntake(iron.given / (IRON.cap * F.gauge));

/** What lies in the tray, as it is seen: what is still in the air is not in it yet. */
const inTray = (): number => Math.max(0, iron.back - coming.reduce((a, c) => a + c.n, 0));
const lampsOf = (n: number): number => Math.floor((n / kit.cap) * F.lamps + 1e-6);

function scooped(e: { x: number; z: number; got: number; full: boolean }): void {
  uncomb(e.x, e.z, IRON.reach);
  turnSoil(e.x, e.z, IRON.reach);
  const y = heightAt(e.x, e.z);
  if (!e.got) {
    if (!e.full) return;
    // no room: what he throws up runs down over the heap and back to the ground
    B.heaveT = 0;
    landed(-1, 0.7);
    cue('ironSpill');
    toTray(at);
    for (let i = 0; i < 9; i++) drip(0.14 + 0.05 * i, i % 2 ? 1 : -1);
    return;
  }
  B.heaveT = 0;
  const n = few(Math.min(F.atMost, e.got * F.perGrain));
  for (let i = 0; i < n; i++)
    fly({ from: look.set(e.x + rnd(0.5), y + 0.05, e.z + rnd(0.5)), via: bolt.group.visible ? toHand : undefined, to: toTray, secs: F.flight * (0.9 + 0.2 * Math.random()), wait: (0.16 * i) / n, arc: 0.22 + Math.random() * 0.3, size: near(0.056) });
  // not all of it finds the way: a little falls back beside him
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * 6.28, x = e.x + Math.cos(a) * 0.6, z = e.z + Math.sin(a) * 0.6;
    fly({ from: look.set(e.x + rnd(0.3), y + 0.1, e.z + rnd(0.3)), to: (o) => o.set(x, y, z), secs: 0.7, arc: 0.5 + Math.random() * 0.4, size: near(0.034) });
  }
  coming.push({ t: F.flight + 0.04, n: e.got });
}
/** One speck slides off the full tray to the ground. */
function drip(wait: number, side: number): void {
  toTray(at);
  const c = Math.cos(B.face), s = Math.sin(B.face), x = at.x + side * c * 0.3 - s * 0.1 + rnd(0.2), z = at.z - side * s * 0.3 - c * 0.1 + rnd(0.2), y = heightAt(x, z);
  fly({ from: at, to: (o) => o.set(x, y, z), secs: 0.75, wait, arc: 0.12, size: near(0.03) });
}
/** soft: only what the rake brings: it sounds by itself (fx/rake-feel.ts), here only the lamps do. */
function arrived(soft: boolean): void {
  const l = lampsOf(inTray()), full = iron.back >= kit.cap && !coming.length;
  if (!soft || l > lamp) landed(l > lamp ? l - 1 : -1, soft ? 0.4 : 1);
  if (!soft) cue('ironLand');
  if (full && lamp < F.lamps) cue('trayFull');
  else if (l > lamp && !(soft && kit.cap < rate * RAKE_FEEL.quick)) lampNote(l);
  else if (l >= 5 && lamp < 5) lampNote(5); // his back fills in a moment: not a run of notes each time
  lamp = l;
}
/** A ball leaves his back. */
function tossed(): void {
  coming.length = lamp = 0;
  landed(-1, 1);
}
/** Sand he has picked up again goes over his shoulder. */
function pickedUp(e: { n: number }): void {
  handR.getWorldPosition(at);
  for (let i = 0; i < few(10); i++) fly({ from: at, to: toTray, secs: 0.4, wait: 0.02 * i, arc: 0.25, size: near(0.055) });
  coming.push({ t: 0.42, n: e.n });
}

function pourBegins(e: { whole: number }): void {
  coming.length = 0; // whatever was in the air counts as landed
  const share = e.whole / kit.cap, [least, most] = F.stream;
  answer.n = answer.shut = 0;
  Object.assign(flow, { sent: 0, all: few(Math.round(least + (most - least) * Math.min(1, share))), run: pourRun(share), note: 0, sand: 0, whole: e.whole, done: false });
  const p = openIntake(B.pos.x, B.pos.z);
  turnBolt(Math.atan2(p.x - B.pos.x, p.z - B.pos.z));
  cue('intakeOpen');
}
function pours(e: { n: number; k: number }, rdt: number): void {
  const mouth = openIntake(B.pos.x, B.pos.z), n = Math.max(0, Math.round(flow.all * e.k) - flow.sent);
  flow.sent += n;
  feedIntake();
  showGiven();
  toTray(at);
  for (let i = 0; i < n; i++)
    fly({ from: look.set(at.x + rnd(0.32), at.y, at.z + rnd(0.32)), to: (o) => o.set(mouth.x, mouth.y, mouth.z), secs: F.run * (0.92 + 0.2 * Math.random()), wait: (rdt * i) / n, arc: 0.4 + Math.random() * 0.75, size: near(0.068), lit: 1 });
  // the notes come closer as it runs faster; one at a time, also when a slow frame passes two of them
  const to = Math.min(flow.run.length, Math.floor(e.k * flow.run.length + 1e-6) + 1);
  if (to > flow.note) {
    flow.note = to;
    pourNote(flow.run, to - 1);
  }
}
function pourEnds(e: { n: number; all: boolean; first: boolean }): void {
  lamp = lampsOf(iron.back);
  if (e.n) Object.assign(answer, { t: F.run + 0.06, n: e.n, all: e.all, first: e.first });
  else closeIntake();
}
function shut(): void {
  closeIntake();
  cue('intakeShut', { at: 0.1 });
}
function shipAnswers(): void {
  if (!answer.all) {
    shut(); // he let go: the lid only falls to
    return void callOut(0.2);
  }
  answer.shut = F.thanks;
  const share = Math.min(1, answer.n / kit.cap);
  cue('shipHum', { level: 0.75 + 0.25 * share, at: 0.16 });
  warmIntake(0.8 + 0.2 * share); // on a phone her windows are over the edge of the picture: this is where he looks
  callOut(answer.first ? 0.9 : 0.35 + 0.25 * share);
  B.gladT = F.look;
}

let frame = 0, dugT = 0;
export function initGatherFeel(): void {
  onIron('scoop', scooped);
  onIron('pourStart', pourBegins);
  onIron('pour', (e) => pours(e, frame));
  onIron('pourEnd', pourEnds);
  onIron('comb', (e) => {
    rate += e.n; // of this second: it fades below
    coming.push({ t: 0.7, n: e.n, rake: true });
  });
  onIron('toss', tossed);
  onIron('back', pickedUp);
  onIron('land', showGiven);
  onIron('set', () => {
    clearGrains();
    rate = 0;
    coming.length = answer.n = answer.shut = 0;
    closeIntake();
    showGiven();
    lamp = lampsOf(iron.back);
    Object.assign(load, { share: Math.min(1, iron.back / kit.cap), tip: false, out: iron.back > 0 });
    B.heaveT = null;
    B.gladT = 0;
    snapLoad();
  });
}
/** His boot came down (boltHooks.onStep): a heavy load is heard, a little. */
export function loadStep(): void {
  if (S.phase !== 'play' || iron.back < kit.cap * F.heavy) {
    steps = 0;
    return;
  }
  if (steps++ % 2 === 0) cue('loadSway', { level: Math.max(0.35, 0.9 ** steps) });
}

/** The movies, the opening and the test fire know him without gear. */
export const geared = (): boolean => S.phase !== 'op' && S.phase !== 'cold' && S.phase !== 'cine' && !seqState.movie;
/** Once a frame, with the frame's real time (not while the game is paused). */
export function stepGatherFeel(rdt: number): void {
  frame = rdt;
  if ((dugT -= rdt) <= 0 && showDug()) dugT = 0.1; // the rake changes it in every frame
  let hit = false, soft = true;
  rate *= Math.exp(-rdt);
  for (let i = coming.length - 1; i >= 0; i--)
    if ((coming[i]!.t -= rdt) <= 0) {
      soft &&= !!coming.splice(i, 1)[0]!.rake;
      hit = true;
    }
  if (hit) arrived(soft);
  const full = iron.back >= kit.cap;
  if (pour.on && pour.t > IRON.pourLead && (flow.sand -= rdt) <= 0) {
    const k = pour.out / Math.max(1, pour.whole);
    flow.sand = 0.12 - 0.05 * k;
    pourSand(k);
  }
  if (answer.shut > 0 && (answer.shut -= rdt) <= 0) shut();
  if (answer.n && !pour.on && (answer.t -= rdt) <= 0) {
    shipAnswers();
    answer.n = 0;
  }
  // running with a full tray he loses a speck now and then (it was more than full)
  if (full && B.moveAmt > 0.4 && (spill -= rdt) <= 0) {
    spill = 0.5 + Math.random() * 0.7;
    drip(0, Math.random() < 0.5 ? 1 : -1);
  }
  const n = inTray();
  empty = n > 0 || coming.length || pour.on ? 0 : empty + rdt;
  load.share = Math.min(1, n / kit.cap);
  load.tip = pour.on;
  load.out = empty < F.rest;
  const g = geared();
  stepLoad(rdt, g);
  stepGear(rdt, g);
  stepGrains(rdt);
  stepIntake(rdt);
}
