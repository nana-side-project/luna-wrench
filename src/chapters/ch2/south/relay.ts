// Puzzle 1 of the south: her voice goes in straight lines, and he has a mast on his back that hears three things: her, the valley, and the
// far end behind the valley. Three lamps tell at every step which of them it hears just there; the button stands it up exactly there, with
// exactly those lines. Docs: docs/design/ch2-parts/south.md 5. The rule itself is game/relay-sees.ts.
import * as THREE from 'three';
import { cue } from '../../../audio/sfx';
import { RELAY_NOTES } from '../../../audio/cues/south';
import { hushMusic, pianoNotes } from '../../../audio/music';
import { B, bolt } from '../../../actors/bolt';
import { cam } from '../../../camera/state';
import { cineShot, releaseCine, zoomCam } from '../../../camera/rig';
import { RELAY } from '../../../config/relay';
import { CAMERA } from '../../../config/tuning';
import { getNode } from '../../../core/models';
import { lerp, smooth } from '../../../core/math';
import { V } from '../../../core/three-helpers';
import { dust, emit, sparks } from '../../../fx/particles';
import { progress, solve } from '../../../game/chapters';
import { allThree, newSees, relaySees, target, type Sees } from '../../../game/relay-sees';
import { S } from '../../../game/state';
import { steering } from '../../../input/controls';
import { runSequence } from '../../../story/sequencer';
import { setAction } from '../../../ui/hud';
import { mline } from '../../../ui/text';
import { callOut, resetWindows } from '../../../world/mira-lights';
import { mirrorAModel } from '../../../world/dark/rim-mirror';
import { GLINT, lampAt, makeMast, type Mast } from '../../../world/relay-mast';
import { camera, scene } from '../../../render/renderer';
import { tier } from '../../../render/quality';
import { heightAt } from '../../../world/terrain';
import { onHisWay, putHim, sendHim } from './body';
import { blinkLamp, photoOut, showLamps, showReady } from './card';
import { kept, type Stand } from './kept';
import { ACT, REACHED } from './lines';

export const KEY = 'c2-relay';
/** Where it leans against the ship's south leg until he takes it (world), and how. */
export const LEG = { x: 0.82, z: 2.95, lean: -0.2 } as const;
/** The old mirror at the valley's end: where it stands, and where the middle of its glass is. */
export const MIRROR = { x: -19, z: 239.2, glass: 4 } as const;
type State = 'away' | 'leg' | 'taken' | 'back' | 'try' | 'right' | 'stood';
const T = RELAY.try, ON = new THREE.Color(RELAY.color.line), LOW = new THREE.Color(0x2c4a55), END = new THREE.Color(RELAY.color.blocked), SUNNY = new THREE.Color(0xffe6b0);
export const relay = {
  is: 'away' as State,
  mast: null as Mast | null,
  /** what it sees where he stands now (the lamps show this), and what the button's word was made from: the act takes this one */
  sees: newSees(),
  offer: null as Sees | null,
  /** a try: s since the press, where it stands, how far each line has run and is seen, whether it has rung */
  t: 0,
  stand: { x: 0, z: 0, yaw: 0 } as Stand,
  taken: 0,
  /** he has come out of a jump's light once: for her help */
  view: 0,
  tried: newSees(),
};
const lit = [0, 0, 0], ran = [0, 0, 0], shown = [0, 0, 0], ends = [0, 0, 0], rung = [false, false, false], ended = [false, false, false];
const body = getNode(bolt.group, 'Bolt_Body'), aim = RELAY.see.map((_, i) => V(0, 0, 0)), a = V(0, 0, 0), b = V(0, 0, 0), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), scl = V(1, 1, 1);
const ONBACK = new THREE.Matrix4().compose(V(0, 0, 0), new THREE.Quaternion(), V(1, 1, 1));
let mirror: THREE.Group | null = null, sinceSeen = 9, wasOn = -1, over = 0;

/** What has to be there while the south is on. */
export function buildRelay(): void {
  if (relay.mast) return;
  relay.mast = makeMast();
  RELAY.see.forEach((_, i) => { const t = target(i); aim[i]!.set(t.x, t.y, t.z); });
  mirror = mirrorAModel();
  mirror.position.set(MIRROR.x, heightAt(MIRROR.x, MIRROR.z), MIRROR.z);
  scene.add(mirror);
  wasOn = -1;
}
/** The mirror on the rim, which the crater has as its own. */
export const rimMirror = (): THREE.Group | null => mirror;
export function dropRelay(): void {
  relay.mast?.dispose();
  relay.mast = null;
  relay.is = 'away';
  relay.offer = null;
  showReady(false);
  if (mirror) {
    mirror.removeFromParent();
    mirror.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const t of m.material ? [m.material].flat() : []) t.dispose();
    });
  }
  mirror = null;
  for (const l of [lit, ran, shown, ends]) l.fill(0);
}

/* ---------- where the mast is ---------- */
const hangs = (p: THREE.Vector3, r: THREE.Quaternion): void => {
  body.updateWorldMatrix(true, false);
  m4.multiplyMatrices(body.matrixWorld, ONBACK).decompose(p, r, scl);
};
/** On his back: beside the basket, its ears over his shoulder. x, y, z in his own frame as he stands, and its lean. */
export const HANG = { x: 0.52, y: 0.5, z: -0.46, back: 0.07, side: -0.07 };
bolt.group.updateMatrixWorld(true);
/** His body in his own frame, before he has ever moved. */
const REST = new THREE.Matrix4().copy(bolt.group.matrixWorld).invert().multiply(body.matrixWorld).invert();
export function setHang(): void {
  ONBACK.compose(V(HANG.x, HANG.y, HANG.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(HANG.back, 0, HANG.side)), V(1, 1, 1)).premultiply(REST);
}
const stands = (s: Stand, p: THREE.Vector3, r: THREE.Quaternion): void => {
  p.set(s.x, heightAt(s.x, s.z) - 0.01, s.z);
  r.setFromAxisAngle(V(0, 1, 0), s.yaw);
};
const p1 = V(0, 0, 0), p2 = V(0, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
/** Between his back (0) and its feet on the ground (1), in a small arc over his shoulder. */
function carryOver(k: number): void {
  const m = relay.mast!.root;
  hangs(p1, q1);
  stands(relay.stand, p2, q2);
  const e = smooth(0, 1, k);
  m.position.lerpVectors(p1, p2, e);
  m.position.y += 0.7 * 4 * e * (1 - e) * 0.35;
  m.quaternion.slerpQuaternions(q1, q2, e);
}
export function leanAtLeg(): void {
  relay.is = 'leg';
  const m = relay.mast!;
  m.root.castShadow = tier.name !== 'phone'; // there it leans in her own shade
  m.open(0);
  m.root.position.set(LEG.x, heightAt(LEG.x, LEG.z) + 0.02, LEG.z);
  m.root.rotation.set(LEG.lean, 0, 0.05);
}
/** Before the south has begun: it stands there already, for whoever looks. */
export function leanMast(): void {
  buildRelay();
  leanAtLeg();
}
/** He takes it from there. */
export function takeIt(at = 0): void {
  setHang();
  relay.is = 'taken';
  relay.mast!.root.castShadow = true;
  relay.taken = at;
  p2.copy(relay.mast!.root.position);
  q2.copy(relay.mast!.root.quaternion);
  from.p.copy(p2);
  from.q.copy(q2);
}
const from = { p: V(0, 0, 0), q: new THREE.Quaternion() };
export function onBack(): void {
  setHang();
  relay.is = 'back';
  relay.mast!.open(0);
  kept.mast = true;
  sinceSeen = 9;
}
export function standThere(s: Stand): void {
  relay.is = 'stood';
  relay.stand = { ...s };
  relay.mast!.open(1);
  stands(s, relay.mast!.root.position, relay.mast!.root.quaternion);
  relaySees(s.x, s.z, 0, relay.sees);
  lit.fill(1);
  shown.fill(0);
}

/* ---------- the button ---------- */
/** May he stand it up here? In the air there is no offer, but the lamps go on telling. */
export const mayStand = (): boolean => relay.is === 'back' && S.phase === 'play' && B.ground && !onHisWay();
/** What the press does is what the word on the button was made from. True: it is his turn. */
export function pressStand(right: () => void): boolean {
  if (relay.is === 'try') return true;
  const o = relay.offer;
  if (!o || !mayStand()) return false;
  relay.offer = null;
  setAction(null);
  relay.stand = { x: o.x, z: o.z, yaw: B.face };
  Object.assign(relay.tried, { ...o, hit: o.hit.map((h) => ({ ...h })) });
  relay.t = 0;
  for (const l of [ran, shown, ends]) l.fill(0);
  rung.fill(false);
  ended.fill(false);
  cue('mastStand', { at: 0.3 });
  sendHim(o.x - Math.sin(B.face) * RELAY.back, o.z - Math.cos(B.face) * RELAY.back, B.face, 0.62);
  if (allThree(o)) {
    relay.is = 'right';
    right();
    return true;
  }
  relay.is = 'try';
  over = 0;
  kept.tries++;
  const kind = o.hit.reduce((n, h, i) => n | (h.clear ? 1 << i : 0), 0);
  if (!kept.kinds.includes(kind) || o.n > kept.best) progress(KEY);
  if (!kept.kinds.includes(kind)) kept.kinds.push(kind);
  kept.best = Math.max(kept.best, o.n);
  return true;
}
/** The end of a line: its aim, or the rock that stops it. */
const lineEnd = (s: Sees, i: number, o: THREE.Vector3): THREE.Vector3 => {
  const h = s.hit[i]!;
  if (i === 2 && relay.is !== 'try' && relay.is !== 'back') return o.set(MIRROR.x, MIRROR.glass, MIRROR.z); // the picture leads on to what stands there
  return h.clear ? o.copy(aim[i]!) : o.set(h.x, Math.max(h.y, heightAt(h.x, h.z)) + 0.15, h.z);
};
/** The line of one ear runs out: k 0..1 of its way. Then it rings, or it ends in a few sparks. */
function runLine(i: number, k: number): void {
  const s = relay.tried, h = s.hit[i]!;
  ran[i] = k;
  if (k > 0 && !shown[i]) cue('lineOut');
  if (k > 0 && !shown[i]) shown[i] = 1;
  if (k < 1 || rung[i] || ended[i]) return;
  if (h.clear) {
    rung[i] = true;
    cue('lineRing', { hz: RELAY_NOTES[i]! });
    blinkLamp(i);
    if (i === 0 && relay.is === 'try') callOut(0.8); // when all three get there, the scene lets her answer: once the eye is near enough
  } else {
    ended[i] = true;
    ends[i] = 1;
    lineEnd(s, i, a);
    const d = a.distanceTo(camera.position);
    cue('lineEnds', { level: Math.max(0.35, 1 - d / 160) });
    if (d < 70) for (let n = 0; n < 16; n++) emit(sparks, a.x, a.y, a.z, (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.6, 1.5, 0.95, 0.5);
    if (d < 70) for (let n = 0; n < 8; n++) emit(dust, a.x, a.y, a.z, (Math.random() - 0.5) * 1.6, 0.4 + Math.random(), (Math.random() - 0.5) * 1.6, 1.2 + Math.random(), 0.78, 0.74, 0.68);
  }
}
function stepTry(rdt: number): void {
  relay.t += rdt;
  const m = relay.mast!, up = Math.min(1, relay.t / T.up);
  // he walks off: it comes along
  if (!over && relay.t > 0.75 && steering() && Math.hypot(B.pos.x - relay.stand.x, B.pos.z - relay.stand.z) > RELAY.back + 0.75) over = relay.t;
  const t1 = over && over < T.fold ? over : T.fold, fold = Math.min(1, Math.max(0, (relay.t - t1) / (T.end - T.fold)));
  if (fold > 0 && fold - rdt / (T.end - T.fold) <= 0) cue('mastFold');
  carryOver(fold > 0 ? 1 - fold : up);
  m.open(fold > 0 ? 1 - smooth(0, 0.55, fold) : smooth(0.45, 1, up));
  for (let i = 0; i < 3; i++) {
    if (fold <= 0) runLine(i, Math.min(1, Math.max(0, (relay.t - T.first - i * T.gap) / T.run)));
    if (ran[i]! > 0) shown[i] = Math.max(0.001, (relay.tried.hit[i]!.clear ? 1 : 1 - 0.55 * Math.min(1, Math.max(0, relay.t - T.first - i * T.gap - T.run) / 0.5)) * (1 - fold));
  }
  if (fold < 1) return;
  shown.fill(0);
  relay.is = 'back';
  sinceSeen = 9;
}

/* ---------- once a frame ---------- */
const lift = (h: { clear: boolean; minClear: number }): number => (h.clear ? Math.max(0, 0.35 - h.minClear) : 0);
export function stepRelay(rdt: number, now: number): void {
  const m = relay.mast;
  if (!m || relay.is === 'away') return;
  if (relay.is === 'taken') {
    relay.taken = Math.min(1, relay.taken + rdt / 0.55);
    hangs(p1, q1);
    const e = smooth(0, 1, relay.taken);
    m.root.position.lerpVectors(from.p, p1, e);
    m.root.position.y += 0.5 * 4 * e * (1 - e);
    m.root.quaternion.slerpQuaternions(from.q, q1, e);
    if (relay.taken >= 1) onBack();
  }
  if (relay.is === 'back') hangs(m.root.position, m.root.quaternion);
  if (relay.is === 'try') stepTry(rdt);
  relay.view += ((relay.is === 'try' && relay.t < T.fold - 0.2 ? 1 : 0) - relay.view) * Math.min(1, 3.2 * rdt);
  const s = relay.sees, back = relay.is === 'back';
  if (back) {
    // asked anew only where he has moved: on the ground every 15 cm, in the air every 15 cm of height too
    const up = B.ground ? 0 : Math.max(0, B.pos.y - heightAt(B.pos.x, B.pos.z));
    sinceSeen += rdt;
    if (Math.hypot(B.pos.x - s.x, B.pos.z - s.z) > 0.15 || Math.abs(up - s.up) > 0.15 || (up === 0) !== (s.up === 0) || sinceSeen > 2) {
      relaySees(B.pos.x, B.pos.z, up, s);
      sinceSeen = 0;
    }
    if (up > 0.4 && s.n > 1 && !kept.jumped) kept.jumped = true;
  }
  const bits = s.hit.reduce((n, h, i) => n | (h.clear ? 1 << i : 0), 0);
  const on = relay.is === 'leg' || relay.is === 'taken' ? 0 : relay.is === 'try' ? rung.reduce((n, r, i) => n | (r ? 1 << i : 0), 0) : relay.is === 'right' ? rung.reduce((n, r, i) => n | (r ? 1 << i : 0), 0) : bits;
  if (back && wasOn >= 0) for (let i = 0; i < 3; i++) if ((on ^ wasOn) & (1 << i)) cue(on & (1 << i) ? 'mastLamp' : 'mastDim', { hz: RELAY_NOTES[i]!, level: B.ground ? 1 : 0.7 });
  wasOn = back ? on : relay.is === 'try' ? bits : -1;
  showLamps(relay.is === 'try' ? bits : on);
  // each ear turns to what it listens for, its lamp tells whether it hears it
  for (let i = 0; i < 3; i++) {
    m.aim(i, aim[i]!, relay.is === 'leg' ? 0 : Math.min(1, 6 * rdt));
    lit[i]! += ((on & (1 << i) ? 1 : 0) - lit[i]!) * Math.min(1, 14 * rdt);
    lampAt(m, i, a);
    const k = lit[i]!, ring = shown[i]! > 0 && rung[i] ? 0.4 : 0;
    m.mote(i, a, lerp(0.05, 0.17 + 0.1 * ring, k), k > 0.02 ? ON : LOW, relay.is === 'leg' ? 0 : lerp(0.35, 1, k), relay.is === 'stood' ? 0.0045 : 0);
    lineEnd(relay.tried, i, b);
    m.line(i, b, ran[i]!, shown[i]! * (relay.is === 'try' || relay.is === 'right' || relay.is === 'stood' ? 1 : 0), lift(relay.tried.hit[i]!));
    if (ends[i]! > 0) ends[i] = Math.max(0, ends[i]! - rdt / 1.1);
    m.mote(4 + i, b, 0.6, END, Math.min(1, ends[i]! * 1.6), 0.028, 0.02);
  }
  a.set(0, 2.02, 0);
  m.root.localToWorld(a);
  m.mote(3, a, 0.13, ON, relay.is === 'stood' || relay.is === 'right' ? 0.55 + 0.35 * Math.sin(now * 0.0021) : 0, relay.is === 'stood' ? 0.006 : 0);
  // the glint at the far end: once it has been reached it answers the sun every few seconds
  if (relay.is === 'stood') glint.t += rdt;
  const g = relay.is === 'stood' ? Math.max(0, 1 - Math.abs((glint.t % RELAY.glint.every) - 0.5) / 0.5) ** 1.5 * smooth(RELAY.glint.from * 0.6, RELAY.glint.from, camera.position.z < MIRROR.z ? camera.position.distanceTo(a.set(MIRROR.x, MIRROR.glass, MIRROR.z)) : 0) : glint.k;
  m.mote(GLINT, a.set(MIRROR.x, MIRROR.glass, MIRROR.z), 0.5, SUNNY, g, relay.is === 'stood' ? 0.045 : 0.075, 0.02);
  m.step(now / 1000);
  showReady(back && bits === 7);
  if (back && mayStand()) {
    relay.offer = s;
    setAction({ verb: 'stand', say: allThree(s) ? ACT.set : ACT.try, quiet: true });
  } else if (relay.is !== 'stood') {
    relay.offer = null;
    setAction(null);
  }
}
const glint = { t: 0, k: 0 };

/* ---------- it is reached ---------- */
/** From a relay there: between the mouth, where he goes next, and the glint behind it. */
export const facesSouth = (s: { x: number; z: number }): number => Math.atan2(-14 - s.x, 172 - s.z);
/** Beside the mast, on its right as one looks that way, a step back: he and it stand next to each other in the picture. */
function beside(look: number, side = 1): void {
  const st = relay.stand;
  putHim(st.x - Math.cos(look) * 1.15 * side - Math.sin(look) * 0.35, st.z + Math.sin(look) * 1.15 * side - Math.cos(look) * 0.35, look);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
}
/**
 * Watched, about nine seconds. unsaid(): what she has still to say about why they go there; it is said over the picture of him standing
 * the mast up. Then the line goes home and her windows answer; then the others go down to the mouth, along the valley, to a glint.
 */
export async function reach(unsaid: () => Promise<void>, mine: () => boolean): Promise<void> {
  const st = relay.stand, y = heightAt(st.x, st.z), f = V(Math.sin(st.yaw), 0, Math.cos(st.yaw));
  photoOut();
  const finish = (): void => {
    if (!mine()) return;
    kept.relay = { ...st };
    kept.spot = 'hill';
    solve(KEY);
    standThere(st);
    glint.k = 0;
    glint.t = RELAY.glint.every - 0.6;
    resetWindows();
    zoomCam(null, 900);
    const look = facesSouth(st);
    beside(look);
    Object.assign(cam, { yaw: look + Math.PI, pitch: 0.2, fp: false });
  };
  const ended = await runSequence({ id: 'c2-relay-set', skipFirst: true, checkpoint: false, onSkip: () => (finish(), releaseCine(0)) }, async (q0) => {
    const m = relay.mast!;
    relay.tried.n = 3;
    hushMusic(1.2);
    // he stands it up: seen from the side, a little below
    const side = V(f.z, 0, -f.x), eye = V(st.x, y + 1.5, st.z).addScaledVector(side, 3.6).addScaledVector(f, 1.6);
    eye.y = Math.max(eye.y, heightAt(eye.x, eye.z) + 0.8);
    cineShot(eye, V(st.x - f.x * 0.35, y + 1.15, st.z - f.z * 0.35), 700);
    const t0 = performance.now();
    await q0.until(() => {
      const k = Math.min(1, (performance.now() - t0) / 1000 / RELAY.right.up);
      return k >= 1;
    });
    m.open(1);
    await unsaid();
    await q0.hold(250);
    photoOut();
    // A: home over the plain
    const n = V(-st.x, 0, -st.z).normalize(), d = V(MIRROR.x - st.x, 0, MIRROR.z - st.z).normalize();
    beside(Math.atan2(n.x, n.z), -1);
    q0.shot({ x: st.x - n.x * 5.4 - n.z * 1.7, y: y + 2.55, z: st.z - n.z * 5.4 + n.x * 1.7 }, { x: 0, y: 5.5, z: 0 }, { cut: true });
    await q0.hold(350);
    line.go(0, 0.85);
    zoomCam(13, 1500);
    await q0.until(() => rung[0]!);
    await q0.hold(650 + 500); // the eye has come close, and rests; then her light
    callOut(0.8);
    await q0.hold(1500);
    // B: over the mast to the south; the picture goes along with the line
    beside(Math.atan2(d.x, d.z), -1);
    shown[0] = 0.4;
    zoomCam(CAMERA.fov, 0);
    q0.shot({ x: st.x - d.x * 5.2 - d.z * 1.5, y: y + 2.7, z: st.z - d.z * 5.2 + d.x * 1.5 }, { x: lerp(st.x, MIRROR.x, 0.6), y: lerp(y + 1.5, MIRROR.glass, 0.6) + 0.4, z: lerp(st.z, MIRROR.z, 0.6) }, { cut: true });
    await q0.hold(450);
    line.go(1, 0.7);
    await q0.until(() => rung[1]!);
    await q0.hold(150);
    line.go(2, 0.9);
    zoomCam(36, 2600);
    await q0.until(() => rung[2]!);
    glint.k = 1;
    pianoNotes('0 D3.38 0 A3.36 0.03 F#4.36 0.06 D5.34');
    await q0.hold(900);
    await q0.say(REACHED);
    await q0.hold(500);
  });
  if (ended === 'done' && mine()) {
    finish();
    releaseCine(1100, true);
  }
}
/** Lines that a scene sends out one by one. */
const line = {
  run: [] as { i: number; t: number; secs: number }[],
  go(i: number, secs: number): void {
    this.run.push({ i, t: 0, secs });
  },
};
export function stepReach(rdt: number): void {
  if (relay.is !== 'right') {
    line.run.length = 0;
    return;
  }
  relay.t += rdt;
  const k = Math.min(1, relay.t / RELAY.right.up);
  carryOver(k);
  relay.mast!.open(smooth(0.4, 1, k));
  for (const l of line.run) runLine(l.i, Math.min(1, (l.t += rdt) / l.secs));
  if (glint.k > 0) glint.k = Math.max(0.0001, glint.k - rdt * 0.5);
}
/** He is at the edge of her voice: the lamp that is hers answers in the same moment. */
export const edgeLamp = (): void => blinkLamp(0, 'edge');
/** She has not finished a sentence. */
export const speaks = (): boolean => mline.busy;
