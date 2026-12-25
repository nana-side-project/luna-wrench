// The loop itself: comb -> basket -> throw -> ship -> bench, what the dig button does, the hand-written view from above.
import { V as V3 } from '../core/three-helpers';
import { smooth } from '../core/math';
import { B, boltHooks } from '../actors/bolt';
import { cam } from '../camera/state';
import { G, OP, S } from '../game/state';
import { joy, keys } from '../input/controls';
import { dust, emit } from '../fx/particles';
import { addHole, addPrint, resetHoles, resetPrints } from '../fx/ground-marks';
import { tier } from '../render/quality';
import { camera, scene } from '../render/renderer';
import '../world/lamp';
import type * as THREE from 'three';
import { rocket } from '../world/rocket';
import { COLLIDERS } from '../world/props';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { clearSand, clearSub, farHook, hideHint, pingShip, popGain, setAction, setNear, setSand, setThrow, updateSub } from '../ui/hud';
import { D } from '../ui/dom';
import { clearBits, sendBit, updateBits } from './bits';
import { bench, benchDist, benchHooks, buildBench, openBench, resetBench, refreshBench, updateBench, working } from './bench';
import { comb, combHooks, drawMounds, fitComb, mounds, placeComb, resetComb, setTeeth, take, updateComb } from './comb';
import { darkAt, resetField, scoop } from './field';
import { burning, carriedName, digPart, findHooks, installPart, partNear, resetFinds, updateFinds } from './finds';
import { endGlance, updateGlance } from './glance';
import { kickBasket, lampPop, resetGear, swing, tipped, toBasket, updateGear } from './gear';
import { didHint, giveHint, once, resetGuide, updateGuide } from './guide';
import { updateMenu } from './menu';
import { resetSight, stepSight } from './sight';
import { closePanel, lightPort, openPort, panelSpots, portFrom, resetPanels, setAimLamp, updateShip } from './ship';
import { L, V, cap, complete, dist, full, resetL, retarget } from './state';
import { AUTO_WAIT, KEYS, LINES, N, PANEL, PANELS } from './table';
import { balls, canThrow, faceError, hand, hasLoad, judge, outside, resetBalls, source, throwCancel, throwFrom, throwHooks, updateBalls, updateHand } from './throw';

/** Raw grains per second of work (parts being fetched left out), one entry per second: for the report. */
export const trace: { t: number; raw: number; work: number }[] = [];
const aux = { work: 0, sec: 0, raw: 0 };
const tmp = V3(0, 0, 0);
// the phone's budget by the ship: the small things at its foot hardly show their shadows, and from afar not themselves
const small = tier.name === 'phone' ? ['Toolbox', 'ToolMat', 'BatteryCase', 'Lamp_Head'].map((n) => scene.getObjectByName(n)).filter((o) => !!o) : [];
for (const o of small) o.traverse((q) => (q.castShadow = false));
function thinOut(): void {
  for (const o of small) if (o.name !== 'Lamp_Head') o.visible = view.t < 1.2 && Math.hypot(camera.position.x - o.position.x, camera.position.z - o.position.z) < (o.name === 'BatteryCase' ? 11 : 16);
}

/* ---------- to the ship ---------- */
function bankIn(n: number): void {
  if (n <= 0) return;
  L.bank += n;
  L.delivered += n;
  while (L.panels < PANELS && L.delivered >= PANEL(L.panels + 1)) {
    const i = L.panels++;
    if (i < panelSpots) closePanel(i);
    snd.panelClick();
  }
}
/** Something was handed in: at the port, on the compass, beside the number. */
function welcome(p: THREE.Vector3, n: number): void {
  openPort(p);
  snd.arrive(0, Math.min(1, n / 300));
  pingShip();
}
let pour = 0, rungAt = -99, selfT = 0, inRow = 0, wides = 0, autoN = 0, autoAt = -99, aimT = 0, aimWas = false;
/** The spring arm would throw from here. */
const armReady = (): boolean => L.lv.auto > 1 && L.autoOn && dist() <= V('throw') * V('auto') && dist() > N.home && S.phase === 'play';
combHooks.selfThrow = armReady;
combHooks.filled = () => void (selfT = AUTO_WAIT[L.lv.auto]!);
combHooks.lump = () => giveHint('H5');
source.take = () => {
  const n = L.hand || L.bag;
  if (L.hand) L.hand = 0;
  else {
    L.bag = 0;
    kickBasket();
  }
  return n;
};
throwHooks.left = (caught) => void (caught && didHint('H2'));
throwHooks.arrive = (n, centre, auto, quiet, at) => {
  const far = Math.hypot(B.pos.x - at.x, B.pos.z - at.z);
  if (!quiet && !(auto && autoN % 4 && L.t - autoAt < 8)) {
    pingShip();
    snd.arrive(far, Math.min(1, n / 300));
  }
  if (centre) {
    snd.hullBell(inRow++);
    once('centre', 'まんなか。いい音。すこし、多く入ったよ。');
  }
  else if (!auto) inRow = 0;
  if (!auto) wides = 0;
  bankIn(n * (centre ? N.centrePay : 1));
  if (!quiet) popGain(n * (centre ? N.centrePay : 1), centre);
};
throwHooks.landed = (_b, wide) => {
  inRow = 0;
  if (wide && ++wides >= 2) giveHint('H6');
};
function updateDelivery(dt: number): void {
  if (L.bag > 0 && full() && armReady() && !burning() && !G.benchLook && !hand.down && !(hand.out && !hand.fired) && (selfT -= dt) <= 0) {
    const n = L.bag;
    L.bag = 0;
    kickBasket();
    const b = throwFrom(n, swing(tmp).clone(), B.face, true), quick = L.t - autoAt < 8;
    if (!quick || ++autoN % 4 === 0) snd.throwOff(0.7);
    if (!quick) autoN = 0;
    autoAt = L.t;
    b.r *= 1;
  }
  updateHand(dt);
  updateBalls(dt);
  // the first level of the arm: near the ship or the bench it hands everything in while he walks on; once begun it runs to the end
  const load = L.bag + L.hand;
  if (load > 0 && L.lv.auto > 0 && L.autoOn && !S.carry && !G.holdKind && !hand.down && !hand.out && (pour > 0 || ((dist() < N.home || benchDist() < N.benchPour) && (load >= cap() * 0.25 || comb.quiet > 0.6)))) {
    if (!pour) {
      // combing round the ship brings a few grains at a time: it waits for a handful, and does not ring for each
      const ring = L.t - rungAt > 1.2;
      pour = Math.max(load, 2) / N.pour;
      swing(tmp);
      if (ring) (rungAt = L.t), welcome(portFrom(B.pos.x, B.pos.z, tmp), load);
      popGain(load, false, ring);
    }
    stream(run(pour * dt), dt, 90);
  } else pour = 0;
}
/** Take n grains out, first of his hand, then of the basket, into the ship; returns how many there were. */
function run(n: number): number {
  const load = L.bag + L.hand, m = load - n < 1e-3 ? load : n, h = Math.min(L.hand, m); // the last step takes the whole rest
  L.hand -= h;
  L.bag = Math.max(0, L.bag - (m - h));
  bankIn(m);
  return m;
}
const from = V3(0, 0, 0);
let nth = 0;
/** They are seen on their way: `most` bits a second. byHand: larger, some of them lit, and high over his head, for he is seen from behind. */
function stream(n: number, dt: number, most: number, byHand = false): void {
  const goal = portFrom(B.pos.x, B.pos.z, V3(0, 0, 0)), k = Math.min(1, n * 3) * dt * most;
  toBasket(from);
  for (let i = Math.floor(k + Math.random()); i > 0; i--) sendBit(from.x + (Math.random() - 0.5) * 0.35, from.y, from.z + (Math.random() - 0.5) * 0.35, (o) => o.copy(goal), 0.5 + Math.random() * 0.16, (byHand ? 0.85 : 0.45) + Math.random() * 0.5, byHand ? 0.08 : 0.05, null, byHand && nth++ % 3 === 0);
}
/* ---------- handing in by hand: hold, and it runs, faster and faster ---------- */
const give = { t: 0, whole: 0, out: 0, note: 0, sandT: 0 };
/** 0..1 of what was there when he began. */
const given = (): number => (give.whole ? Math.min(1, give.out / give.whole) : 0);
function beginGive(): void {
  Object.assign(give, { t: 0, whole: L.bag + L.hand, out: 0, note: -1, sandT: 0 });
}
/** One step of it; true when nothing is left. */
function stepGive(dt: number): boolean {
  give.t += dt;
  if (tipped() < 0.45) return false; // first he turns and tips it
  const k0 = given(), size = Math.max(give.whole, cap()), n = run(((0.35 + 2 * k0 + 0.4 * (1 - give.whole / size)) * size * dt) / N.give);
  give.out += n;
  const k = given(), note = Math.floor(k * 10 * Math.min(1, give.whole / size) + 0.001);
  portFrom(B.pos.x, B.pos.z, tmp);
  if (k0 === 0) openPort(tmp);
  lightPort(tmp);
  stream(n, dt, 70 + 170 * k, true);
  popGain(n, false, k0 === 0);
  if (note > give.note) {
    give.note = note;
    snd.pourNote(k);
    lampPop[Math.min(9, Math.max(0, Math.ceil((L.bag / cap()) * 10)))] = 1;
  }
  if ((give.sandT -= dt) < 0) (give.sandT = 0.11 - 0.05 * k), snd.pourSand(k);
  if (L.bag + L.hand > 1e-3) return false;
  L.given++;
  welcome(portFrom(B.pos.x, B.pos.z, tmp), give.whole);
  popGain(0, false, false);
  return true;
}
/** Is he lined up? Judged on his own face, so the lamp teaches the hand. */
function updateAim(rdt: number): void {
  const D0 = dist(), R = V('throw'), able = canThrow() && D0 > N.home - 1.5, v = judge((faceError() * 180) / Math.PI, D0, R, 0), on = able && v.kind === 'in';
  setAimLamp(rdt, on, v.centre, B.pos.x, B.pos.z);
  aimT -= rdt;
  if (on && !aimWas && aimT < 0) {
    aimT = 2;
    snd.aimTick();
  }
  aimWas = on;
  const far = D0 > R + N.hull, load = L.hand > 0 ? 10 : Math.min(10, Math.floor((L.bag / cap()) * 10 + 1e-6));
  setThrow(load, !hasLoad() || S.carry || B.carryMesh ? 'off' : far ? 'out' : load >= 10 ? 'hot' : '', hand.down);
}

/* ---------- the dig button ---------- */
type Act = 'dig' | 'install' | 'build' | 'bench' | 'give' | null;
export const act = { down: false, dug: false, t: 0, used: false, finish: false, kind: null as Act, /** something is buried before him */ find: false };
function findAct(): Act {
  act.find = false;
  if (S.phase !== 'play' || (B.carryMesh && !S.carry) || G.benchLook) return null;
  if (S.carry) return dist() < N.reach ? 'install' : null;
  const fx = B.pos.x + Math.sin(B.face) * 0.8, fz = B.pos.z + Math.cos(B.face) * 0.8;
  act.find = partNear(fx, fz, 2.4) >= 0 || mounds.some((m) => Math.hypot(m.x - fx, m.z - fz) < 1.6);
  if (act.find) return 'dig';
  const load = L.bag + L.hand, arm = L.lv.auto > 0 && L.autoOn, near = dist() < N.giveR && load >= 1 && B.throwT == null && !arm; // with the arm on there is nothing left to do by hand
  // where the two places overlap: a well filled basket first, unless something can be made
  if (near && L.benchUp && !bench.lit && load >= cap() * 0.5) return 'give';
  if (!burning() && benchDist() < N.benchR) {
    if (L.benchUp) return 'bench';
    if (L.delivered >= 12 - 1e-3 || L.gift) return 'build';
  }
  if (near) return 'give';
  return dist() > 3.4 ? 'dig' : null;
}
/** When the hand-in was last on offer. */
let gaveAt = -9;
export function press(): void {
  if (S.phase !== 'play' || G.benchLook) return;
  endGlance();
  if (act.finish) return void (act.finish = false); // tapping on: the scoop under way goes on
  act.kind = findAct();
  // running past, he pressed what stood there a moment ago
  if (act.kind === 'dig' && !act.find && L.t - gaveAt < 0.3 && L.bag + L.hand >= 1) act.kind = 'give';
  if (act.kind === 'bench') return openBench();
  if (act.kind === 'build') {
    return buildBench();
  }
  if (act.kind === 'give') beginGive();
  act.down = true;
  act.dug = act.used = act.finish = false;
  act.t = 0;
}
/** Let go without acting: focus lost, menu, the finger slid off. */
export function cancel(): void {
  act.down = act.finish = false;
  act.t = 0;
  G.holdKind = null;
}
/** s: so long it runs even if he only taps. */
const TASTE = 0.4;
/** No press goes unanswered: let go before the scoop is done, it is finished all the same. */
export function release(): void {
  if (act.down && !act.used && !act.dug && S.phase === 'play' && !act.finish && (act.kind === 'dig' || (act.kind === 'give' && act.t < TASTE))) {
    act.finish = true;
    return;
  }
  cancel();
}
let siftT = 0;
const LABEL: Record<NonNullable<Act>, string> = { dig: '長押しで掘る', install: '長押しで取付', build: 'つくる', bench: '作業台', give: '砂をわたす' };
/** Over his head, when there is something to do just here. */
const HERE: Record<NonNullable<Act>, string> = { dig: '長押しで掘り出す', install: '長押しで取り付ける', build: '作業台をつくる', bench: '作業台を開く', give: '長押しで砂をわたす' };
/** Done a few times, he knows that it is held. */
const hereText = (k: NonNullable<Act>): string => ((k === 'give' && L.given >= 5) || (k === 'dig' && L.lumps + L.parts.length > 2) ? HERE[k].replace('長押しで', '') : HERE[k]);
const told = { text: '', t: 0 };
function updateAct(rdt: number): void {
  // what he pressed it stays: handing in to the last grain, also when he coasts on past the ship, digging even when the scoop
  // beside the ship fills his basket
  if (act.down && !act.used && act.kind === 'give' && (dist() > N.giveR + 2 || hand.down || B.throwT != null)) cancel();
  const next = findAct(), kept = act.down && !act.used && (act.kind === 'give' || (act.kind === 'dig' && next === 'give'));
  if (!kept) act.kind = next;
  if (next === 'give') gaveAt = L.t;
  if (act.finish && act.kind !== 'dig' && (act.kind !== 'give' || act.t >= TASTE)) cancel();
  let k = act.kind;
  let hold = 0;
  if (act.down && !act.used && k === 'give') {
    act.t += rdt;
    if (act.t >= N.ringAt && B.ground) {
      G.holdKind = 'give';
      if (stepGive(rdt)) {
        act.used = true;
        G.holdKind = null;
      }
      hold = given();
    }
  } else if (act.down && !act.used && (k === 'dig' || k === 'install')) {
    act.t += rdt;
    const need = k === 'dig' ? N.digPeriod : N.install;
    if (act.t > N.ringAt) hold = act.t / need;
    if (act.t >= N.ringAt && (k !== 'dig' || B.ground)) G.holdKind = k;
    if (G.holdKind) {
      siftT -= rdt;
      if (siftT <= 0) {
        siftT = 0.11;
        if (k === 'dig') snd.digSift();
        else snd.workTick();
      }
    }
    if (act.t >= need && (k !== 'dig' || B.ground)) {
      if (k === 'dig') {
        act.dug = true;
        finishDig();
        act.t = B.carryMesh ? 0 : -0.06; // keep holding and he keeps digging
        act.used = !!B.carryMesh;
        if (act.finish) cancel();
        if (act.used) G.holdKind = null;
      } else {
        act.used = true;
        G.holdKind = null;
        told.t = 0;
        installPart();
        k = act.kind = findAct();
      }
    }
  } else {
    if (act.down) act.t += rdt;
    G.holdKind = null;
  }
  told.t -= rdt;
  const here = !!k && (k !== 'dig' || act.find) && !(act.down && act.used) && !hand.down && view.t < 0;
  if (told.t > 0) setNear(told.text, 0, false);
  else setNear(here ? hereText(k!) : '', hold);
  setAction(k ? LABEL[k] : '…', k === 'install' || k === 'build' || k === 'give' || (k === 'bench' && bench.lit > 0), act.used ? 0 : Math.max(0, hold));
}
function finishDig(): void {
  const fx = Math.sin(B.face), fz = Math.cos(B.face), hx = B.pos.x + fx * 0.8, hz = B.pos.z + fz * 0.8, gy = heightAt(hx, hz);
  L.digs++;
  addHole(hx, hz);
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.28, v = 0.4 + Math.random() * 1.4;
    emit(dust, hx, gy + 0.1, hz, Math.cos(a) * v, 0.8 + Math.random() * 1.7, Math.sin(a) * v, 1.5 + Math.random() * 1.2, 0.75, 0.72, 0.66);
  }
  const p = partNear(hx, hz, 2.4);
  if (p >= 0) {
    digPart(p, hx, hz);
    Object.assign(told, { text: carriedName(), t: 2.6 }); // now it is known what it is
    snd.digDone(true);
    return;
  }
  const li = mounds.findIndex((k) => Math.hypot(k.x - hx, k.z - hz) < 2), C = cap(), room = C - L.bag;
  let n = 0;
  if (li >= 0) {
    mounds.splice(li, 1);
    n = Math.min(room, C * N.lumpShare);
    L.lumps++;
    for (let i = 0; i < 16; i++) sendBit(hx + (Math.random() - 0.5) * 0.5, gy + 0.1, hz + (Math.random() - 0.5) * 0.5, toBasket, 0.6 + i * 0.035, 1.3 + Math.random() * 0.5, 0.075);
    didHint('H5');
  } else {
    const rich = scoop(hx, hz, 0.55);
    if (rich) L.darkDigs++;
    const want = !L.benchUp && L.gift && L.bag + L.hand + L.bank < 12 ? 12 - L.bag - L.hand - L.bank : rich ? N.digYield : N.digEmpty;
    n = Math.max(0, Math.min(room, want));
    for (let i = 0; i < Math.ceil(n) * 2; i++) sendBit(hx + (Math.random() - 0.5) * 0.4, gy + 0.08, hz + (Math.random() - 0.5) * 0.4, toBasket, 0.55 + i * 0.05, 0.9 + Math.random() * 0.4, 0.062);
  }
  L.dug += n;
  snd.digDone(n > 2);
  if (n) take(n);
}

/* ---------- looking down on one's own lines ---------- */
const view = { t: -1, from: V3(0, 0, 0) };
export function lookDown(): void {
  endGlance();
  view.t = 0;
  view.from.copy(camera.position);
  cam.fp = false;
}
/** He stands still while the camera rises: the shadows of the first second serve. */
export const stillView = (): boolean => view.t > 1;
export function endLook(): boolean {
  if (view.t < 0.5) return false;
  view.t = -1;
  OP.cineCam = null;
  farShip(false);
  return true;
}
/** From above on the phone: the simple ship, without its small things (the whole plain is in the picture then). */
let forced = false;
const lod = rocket.inner.children.find((o) => (o as THREE.LOD).isLOD) as THREE.LOD | undefined;
function farShip(on: boolean): void {
  if (tier.name !== 'phone' || !lod || on === forced) return;
  forced = on;
  lod.autoUpdate = !on;
  if (on) lod.levels.forEach((l, i) => (l.object.visible = i === 1));
}
const WASD = ['w', 'a', 's', 'd'], ARROWS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
function updateView(dt: number): void {
  D.stage.classList.toggle('above', view.t >= 0);
  if (view.t < 0) return;
  view.t += dt;
  if (view.t > 1.2) farShip(true);
  const k = smooth(0, 6, view.t), cx = B.pos.x * (1 - 0.65 * k), cz = B.pos.z * (1 - 0.65 * k);
  tmp.set(cx, 74, cz + 34);
  OP.cineCam = { pos: V3(view.from.x + (tmp.x - view.from.x) * k, view.from.y + (tmp.y - view.from.y) * k * k, view.from.z + (tmp.z - view.from.z) * k), look: V3(cx, 0, cz) };
  // the stick is not listened to up there; pushing it brings him back
  if (view.t > 11 || Math.hypot(joy.x, joy.y) > 0.3 || [...WASD, ...ARROWS].some((q) => keys.has(q))) endLook();
}

/* ---------- start, step ---------- */
benchHooks.fitted = (k) => {
  if (k === 'width' && L.lv.width === 1) {
    placeComb();
    giveHint('H4');
  }
};
benchHooks.stood = () => {
  // the first time, and only then, the menu opens by itself
  if (!bench.first) {
    bench.first = true;
    openBench();
  }
};
findHooks.installed = () => refreshBench();
farHook.tell = () => giveHint('far');
/** At the edge of the first streak, facing it, so that his very first scoop comes out of the black; the ship to his left. */
const START = { x: 2.15, z: -11.2 };
export function reset(): void {
  resetL();
  Object.assign(aux, { work: 0, sec: 0, raw: 0 });
  trace.length = 0;
  resetBench();
  bench.first = false;
  resetBalls();
  resetFinds();
  resetField(COLLIDERS);
  resetComb();
  resetGear();
  resetPanels();
  resetHoles();
  resetPrints();
  resetGuide();
  clearBits();
  resetSight();
  clearSand();
  told.t = 0;
  gaveAt = -9;
  clearSub();
  hideHint();
  pour = selfT = inRow = wides = autoN = aimT = 0;
  autoAt = rungAt = -99;
  view.t = -1;
  farShip(false);
  endGlance();
  OP.cineCam = null;
  OP.snap = true;
  Object.assign(hand, { down: false, out: false, fired: true, t: 0 });
  G.aiming = false;
  B.throwT = null;
  act.down = act.used = act.finish = false;
  G.holdKind = null;
  keys.clear();
  joy.x = joy.y = 0;
  const x = START.x, z = START.z;
  B.pos.set(x, heightAt(x, z), z);
  B.vel.set(0, 0, 0);
  B.ground = true;
  B.vy = 0;
  B.face = -1.75; // towards the first streak, the ship to his left
  Object.assign(cam, { yaw: B.face + Math.PI, pitch: 0.24, dist: 7.5, fp: false });
  placeComb();
  retarget();
}
/** Every line at its highest and every part in: for checks and budgets. */
export function setAll(): void {
  for (const k of KEYS) L.lv[k] = LINES[k].cost.length;
  L.bought = 26;
  L.benchUp = L.used = bench.first = true;
  setTeeth();
  resetGear();
  fitComb(false);
  refreshBench();
  placeComb();
}
let stepI = 0;
boltHooks.onStep = (x, z, yaw) => {
  addPrint(x, z, yaw, darkAt(x, z) ? 0.3 : 1); // in black sand the print is black
  if (stepI++ % 2 === 0) snd.softStep();
};

/** One step of the loop, after Bolt has moved. */
export function updateLoop(dt: number, rdt: number): void {
  L.t += dt;
  if (!L.gift && !L.benchUp && L.digs === 0 && L.t > N.giveAfter) L.gift = true;
  updateComb(dt, pour > 0 || G.holdKind === 'give' || G.benchLook);
  updateDelivery(dt);
  updateFinds(dt);
  updateAct(rdt);
  updateBench(dt);
  updateMenu(rdt, Math.hypot(joy.x, joy.y) > 0.35 || WASD.some((k) => keys.has(k)));
  updateGear(dt);
  updateAim(rdt);
  drawMounds(L.t);
  updateBits(dt);
  updateShip(dt);
  thinOut();
  updateSub(rdt, G.benchLook, hand.down);
  setSand(rdt, L.bag, L.hand, cap(), L.bank, full());
  updateGuide(rdt);
  updateGlance(rdt);
  updateView(rdt);
  stepSight(rdt);
  if (bench.open) L.benchT += dt;
  if (B.moveAmt < 0.12) L.stillT += dt;
  else if (full() && B.vel.x * B.pos.x + B.vel.z * B.pos.z < 0) L.homeT += dt;
  if (!L.done && complete()) L.done = true;
  if (L.done) L.freeT += dt;
  if (!S.carry && L.lv.width > 0) aux.work += dt;
  aux.sec += dt;
  if (aux.sec >= 1) {
    aux.sec -= 1;
    trace.push({ t: L.t, raw: L.raw, work: aux.work });
    // what he gathers a second, over the last minute or so
    if (!S.carry && !G.benchLook) L.flow += (L.raw - aux.raw - L.flow) / 45;
    aux.raw = L.raw;
  }
}
/** Everything held is let go without acting on it. */
export function letGo(): void {
  cancel();
  throwCancel();
}
/** Grains neither lost nor made: what was delivered equals the bank plus the prices paid. */
export const balance = (): number => L.delivered - L.bank - L.spent;
export { L, balls, comb, outside, working };
