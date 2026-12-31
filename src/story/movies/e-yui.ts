// The movie of chapter 2 「ユイの工房」: record 0001 of Bolt, how Yui woke him, seen through his own eyes (docs/design/ch2-parts/movie.md).
// Twelve shots in two sets, the workshop (world/workshop.ts) and the neighbour's ship at night (world/ship-night.ts), joined by a blink of
// his eyes. Each shot is an Act: `frame` works the whole picture out from the second of the shot alone, so that a pause holds it, a slow
// device drops frames and nothing else, and __lw.yuiAt(second) can show any moment by itself; `marks` are the sounds. The words are here.
import * as THREE from 'three';
import { poseBolt, returnBolt } from '../../actors/bolt-stage';
import { bolt } from '../../actors/bolt';
import { armEnds, bodyAt, bringHand, bringPinch, handAt, handIs, holdIn, mixBody, noHand, poseBody, soft, type Body, type HandPose, type HandWay } from '../../actors/yui';
import { cue, hush, type CueName } from '../../audio/sfx';
import { pianoNotes } from '../../audio/music';
import { BLINK, EYES, NOTCH_VIEW, SPOT, blinkTwice, curve, radioAt, RADIO, type Curve, type Eye } from '../../config/yui';
import { MOVIE } from '../../config/tuning';
import { needPack, onPack, packPhase } from '../../core/packs';
import { smooth } from '../../core/math';
import { V } from '../../core/three-helpers';
import { playNow, reduced } from '../../game/state';
import { drawNow, stage, type Stage } from '../../render/stage';
import { bars, darkWord, lids, placeRing, soundRing, veil, veilNow } from '../../ui/movie-ui';
import { wakeBlur } from '../../ui/robot-view-timing';
import { D as DOM } from '../../ui/dom';
import { HEADLAMP } from '../../world/headlamp';
import { cabin, cabinNode, resetCabin } from '../../world/cabin';
import { enterShip, STAND, holeAt, leaveShip, shipLook, shipMoment, shipNight, shipStage, WAY } from '../../world/ship-night';
import {
  beam, coreGlow, drawLine, flicker, glow, leaveWorkshop, lineTip, moonAt, part, radioLamp, readyWorkshop, resetWorkshop, rig, shipWindow, showParts, story, wipeSoot, workshopLight, workshopLook, workshopStage,
} from '../../world/workshop';
import type { SeqCtx } from '../sequencer';
import type { Movie } from './index';

/** The warm sheet of a memory over the picture. */
const AMBER = 0.22;
const TITLE = 'BOLT-7 記録 #0001', KNOCK = 'トン';
type N3 = readonly [number, number, number];
interface Act {
  id: string;
  /** its place and length in the movie as planned (s); a line that lasts longer moves what follows */
  at: number;
  secs: number;
  set: Stage;
  exposure?: number;
  /** his lids open in so many seconds, and stay black so long before that */
  open?: number;
  black?: number;
  lines?: readonly (readonly [number, string])[];
  /** what is heard, at its second */
  marks?: readonly (readonly [number, () => void])[];
  begin(): void;
  frame(t: number): void;
}
const RAD = Math.PI / 180, lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const v3 = (a: N3): THREE.Vector3 => V(a[0], a[1], a[2]);
/** A way from 0 to 1 between two seconds, with a soft start and end. For her and his eyes; with reduced motion it is a cut. */
const way = (t: number, a: number, b: number): number => (reduced() ? (t >= (a + b) / 2 ? 1 : 0) : soft((t - a) / (b - a)));

/* ---------- his eyes ---------- */
let drift = 0;
function look(a: Eye, b: Eye = a, k = 0, roll = 0): void {
  const p = v3(a.pos).lerp(v3(b.pos), k), at = v3(a.at).lerp(v3(b.at), k);
  p.y += drift;
  at.y += drift * 0.6;
  workshopLook(p, at, lerp(a.fov, b.fov, k), roll);
}
/** A place and a way in the frame of an eye: to its right, up, and away from it. */
function seenBy(e: Eye): { P: (x: number, y: number, z: number) => N3; Q: (x: number, y: number, z: number) => N3 } {
  const o = v3(e.pos), f = v3(e.at).sub(o).normalize(), r = f.clone().cross(V(0, 1, 0)).normalize(), u = r.clone().cross(f);
  const Q = (x: number, y: number, z: number): N3 => V(0, 0, 0).addScaledVector(r, x).addScaledVector(u, y).addScaledVector(f, z).toArray();
  return { Q, P: (x, y, z) => o.clone().add(V(...Q(x, y, z))).toArray() };
}
let blurred = '';
/** px at a picture 390 high; as in ui/robot-view.ts. */
function blur(px: number): void {
  const f = px < 0.05 ? '' : `blur(${((px * DOM.canvas.clientHeight) / 390).toFixed(2)}px) brightness(${(1 + px * 0.03).toFixed(3)})`;
  if (f !== blurred) DOM.canvas.style.filter = blurred = f;
}

/* ---------- small helps ---------- */
/** Where a place of the set is in the picture (0..1). */
function onScreen(p: THREE.Vector3, set: Stage): { x: number; y: number } {
  const c = set.camera, q = p.clone().project(c);
  return { x: Math.min(0.9, Math.max(0.1, 0.5 + q.x / 2)), y: Math.min(0.78, Math.max(0.16, 0.5 - q.y / 2)) };
}
let ringAt: (() => { x: number; y: number }) | null = null;
function knock(name: CueName, at: () => THREE.Vector3, set: Stage, level = 1): void {
  cue(name, { level });
  ringAt = () => onScreen(at(), set);
  soundRing(KNOCK, ringAt());
}
const fill = (p: N3, color: number, k: number, far = 3): void => {
  rig.fill.position.set(...p);
  rig.fill.color.setHex(color);
  rig.fill.intensity = k;
  rig.fill.distance = far;
};
const hear = (name: CueName, level = 1, pan = 0) => (): void => cue(name, { level, pan });
const piano = (notes: string) => (): void => void pianoNotes(notes);
const CLOTH = 'Cloth_Closed';

/* ---------- the shots ---------- */
/** Her hand shut round something thin that lies across the roots of her fingers. */
const FIST: NonNullable<HandPose['grip']> = { fold: [65, 95, 60], thumb: [[25, -10, 0], [30, -25, 0], [35, -20, 0]] };
/** Y1: a slit of night, low in the heap; a lantern is lifted over it, and somebody knocks on him. */
const heap: Act = {
  id: 'Y1', at: 3, secs: 5.5, set: workshopStage, exposure: 1.8,
  lines: [[2.8, '……いた。']],
  marks: [[1.5, () => knock('tapIron', () => V(-6.1, 1.2, -14), workshopStage)], [1.95, () => knock('tapIron', () => V(-6.1, 1.2, -14), workshopStage, 0.85)]],
  begin() {
    showParts(['Lantern']);
    workshopLight('dark');
  },
  frame(t) {
    look(EYES.heap);
    const k = smooth(0, 1.2, t) * (0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 4.3));
    // her arm comes from below, and at her word the light is held a little nearer to him
    const up = way(t, -0.4, 1.4), near = way(t, 2.5, 4), sway = reduced() ? 0 : Math.sin(t * 2.3) * (0.05 + 0.1 * Math.exp(-0.7 * t)), l = part('Lantern');
    l.position.set(-6.58 + 0.13 * up, 0.24 + 0.42 * up + 0.07 * near, -13.08 + 0.1 * up + 0.12 * near);
    const top = l.position.clone().add(V(0, 0.365, 0));
    l.rotation.set(0, 1, sway, 'YXZ');
    l.position.copy(top).sub(V(0, 0.365, 0).applyQuaternion(l.quaternion)); // it swings from her hand
    handIs({ p: [0, 0, 0], dir: [-0.7, 0.6, 0.2], back: [0.5, 0.8, 0], curl: 0, grip: FIST, elbow: [10, 0, 0] }, t);
    bringHand(top, [0, -0.028, 0.075]);
    glow('Lantern_Glow', 3.2 * k);
    fill([-6.7, 1.2, -13.2], 0xffa050, 3 * k, 7);
    lidsIn(t, 0.46 - 0.1 * smooth(0.8, 2.6, t));
  },
};

/** Y2: the hand that waves. */
const E = EYES.wave;
function waving(t: number): HandPose {
  const s = t - 4.9, w = (u: number): number => (reduced() ? 0 : Math.sin((u * 2 * Math.PI) / 0.92) * smooth(0, 0.7, u) * (1 - smooth(2.1, 2.9, u)));
  const fore = 11 * w(s), hand = 17 * w(s - 0.06), lag = w(s - 0.13), long = 0.24; // the forearm swings about her elbow, the hand further, the fingers last
  return {
    p: [1.3, 1.47 + (Math.cos(fore * RAD) - 1) * long, 0.04 - Math.sin(fore * RAD) * long], dir: [-0.12, Math.cos((hand + 8) * RAD), -Math.sin((hand + 8) * RAD)], back: [-1, -0.1, 0.1],
    curl: [0.1, 0.12 + 0.05 * lag, 0.1 + 0.05 * lag, 0.16 + 0.05 * lag, 0.22 + 0.06 * lag], spread: 1, elbow: [18, 0, 0], wrist: [0, hand - fore, 0],
  };
}
const wave: Act = {
  id: 'Y2', at: 8.5, secs: 7.5, set: workshopStage, open: 1.1,
  lines: [[0.8, '……あ。目、あいた。'], [4.2, '見える？ わたしの手。']],
  marks: [[4.9, hear('sleeve')], [5.9, hear('sleeve', 0.7)]],
  begin() {
    showParts([CLOTH]);
    workshopLight('night');
  },
  frame(t) {
    look(E);
    handIs(waving(t), t);
    fill([1.75, 1.85, 0.45], 0xffe2c8, 1, 2.2);
    blur(4 * (1 - smooth(0.2, 1.5, t)));
  },
};

/** Y3: from outside, the only time: soot is wiped from his back, and his name is there. */
const STROKES = [0.5, 1.6, 2.7] as const, STROKE = 0.8;
/** The places of the letters, on his back as he wears it: two and two of them. */
const LETTERS: readonly (readonly [number, number])[] = [[0.3, 1.075], [0.1, 1.095], [-0.1, 1.07], [-0.31, 1.09]];
const name: Act = {
  id: 'Y3', at: 16, secs: 5.6, set: workshopStage,
  lines: [[0.25, 'ボ、ル、ト。……はじめまして。わたしは、ユイ。']],
  marks: STROKES.map((s) => [s, hear('palmRub', 0.8)] as const),
  begin() {
    showParts([CLOTH]);
    workshopLight('night');
    poseBolt(workshopStage.scene, { at: V(2.27, 0.074, 0), yaw: -90 * RAD, sit: { thigh: -88, shin: 4, spread: 9 } });
    const s = part('Soot');
    bolt.group.getObjectByName('Bolt_Body')!.add(s);
    s.position.set(0, -0.76, 0);
    s.quaternion.identity();
    s.visible = true;
  },
  frame(t) {
    look(EYES.name);
    fill([3.6, 1.9, 0.6], 0xffc890, 0.7);
    let done = 0; // how far along the letters her hand has come
    for (const [i, s] of STROKES.entries()) if (t > s) done = i + way(t, s, s + STROKE);
    const i = Math.min(2, Math.floor(done)), k = done - i, a = LETTERS[i]!, b = LETTERS[i + 1]!, x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k);
    wipeSoot(done > 0 ? [...LETTERS.slice(0, i + 1), [x, y] as const] : [], 0.085);
    const away = way(t, 3.6, 4.5), come = 1 - way(t, -0.4, 0.5);
    const at = bolt.group.getObjectByName('Bolt_Body')!.localToWorld(V(x, y - 0.76, -0.678));
    handIs({ p: [3, 1.2, 0], dir: [-0.12, 0.42, 0.8], back: [1, 0.12, 0.08], curl: [0.2, 0.16, 0.16, 0.18, 0.22], wrist: [-60, 25, 0], elbow: [45, 0, -60] }, t);
    bringHand(at.add(V(0.12 * (away + come), -0.75 * away - 0.4 * come, -0.75 * away - 0.2 * come)), [0, -0.034, 0.075]);
    holdIn('Rag', [0.004, -0.03, 0.08], [8, 0, 0]);
  },
};

/** Y4: his own open chest, the round thing in it with one notch; her hand shuts the lid. And Y5: the window of the neighbour's ship. */
const LYING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
function lie(): void {
  poseBolt(workshopStage.scene, { at: V(0.95, 0.98, -0.55).add(V(0, -1.03, 0).applyQuaternion(LYING)), turn: LYING, headless: true, L: [0.62, 0.6, 0.1], R: [-0.62, 0.6, 0.1] });
  const c = part('Chest');
  bolt.group.getObjectByName('Bolt_Body')!.add(c);
  c.position.set(0, 1.03 - 0.76, 0.262);
  c.quaternion.identity();
  for (const n of ['Chest', 'Core_Live']) part(n).visible = true;
  part('Chest_Bars').visible = false; // his batteries show nothing yet, and all light here is warm
  part(CLOTH).scale.x = 0.545;
}
const lidAt = (deg: number): void => void (part('Chest_Lid').rotation.y = deg * RAD);
const chest: Act = {
  id: 'Y4', at: 21.6, secs: 6.8, set: workshopStage,
  marks: [[1.4, piano('0 A4.40')], [3.3, hear('sleeve')], [5.05, hear('lidShut')]],
  begin() {
    showParts([CLOTH]);
    workshopLight('night', { key: 0.12, up: 0.45, hemi: 0.9 });
    lie();
  },
  frame(t) {
    const lift = way(t, 5.8, 6.8), near = smooth(0.3, 3.3, t) * (1 - lift);
    look(lift > 0 ? EYES.chest : EYES.chest, lift > 0 ? EYES.window : EYES.chestNear, lift > 0 ? lift : near);
    rig.key.intensity *= 1; // the lamp stays low for his white plates; Y5 has a light of its own
    const breath = reduced() ? 0 : 0.12 * Math.sin(Math.max(0, t - 0.6) * 2.1) * (t < 3.6 ? 1 : 0);
    coreGlow(0.8 * (1 + breath));
    const shut = smooth(0, 1, (t - 3.4) / 1.75), open = -124 * (1 - shut);
    lidAt(open);
    fill([0.95, 1.62, -0.5], 0xff9a3a, 0.35 * (1 - 0.9 * shut), 2);
    if (t < 2.7 || t > 6.4) return noHand();
    // her hand is on the lid's edge wherever the lid is; before, it comes from the right, and after, it goes there
    const { Q } = seenBy(EYES.chest), hold = way(t, 2.7, 3.4), rest = way(t, 5.0, 5.4), off = way(t, 5.75, 6.4);
    const lid = part('Chest_Lid');
    lid.updateWorldMatrix(true, false);
    handIs({ p: [1, 1, 1], dir: Q(-0.7, lerp(0.35, 0.5, rest), 0.45), back: Q(lerp(0.5, 0.1, shut), 0.6, -0.75), curl: lerp(0.26, 0.14, rest), spread: 0.3, elbow: [24, 0, 0] }, t);
    bringHand(lid.localToWorld(V(0.25, 0.03, 0.045)).add(v3(Q(0.55 * (1 - hold) + 0.7 * off, -0.35 * (1 - hold) - 0.5 * off, -0.1 * (1 - hold)))), [0, -0.034, 0.075]);
  },
};
/** The lamp flares twice when the receiver crackles. */
const flares = (t: number): number => Math.max(0, 1 - Math.abs(t - 0.1) / 0.1, 1 - Math.abs(t - 0.42) / 0.16);
const RUSH = 3.1;
const window_: Act = {
  id: 'Y5', at: 28.4, secs: 5.6, set: workshopStage, black: -1,
  lines: [[1.5, 'これはね、となりの船が——ザザ……']],
  marks: [[1.2, piano('0 F#5.40')], [RUSH, hear('receiverStatic', 1, -0.3)]],
  begin() {
    showParts([CLOTH]);
    workshopLight('night', { key: 0.12, up: 0.45, hemi: 0.9 });
    lie();
    lidAt(0);
    part('Out_Ship_Window').scale.setScalar(1.9);
  },
  frame(t) {
    const focus = way(t, 0.2, 1.7), turn = way(t, RUSH, RUSH + 0.5);
    if (turn > 0) look(EYES.windowNear, EYES.radio, turn);
    else look(EYES.window, EYES.windowNear, focus);
    blur(1.6 * smooth(0.1, 0.35, t) * (1 - smooth(0.5, 0.95, t)));
    shipWindow(smooth(1.2, 1.55, t));
    if (t > RUSH && t < RUSH + 0.7) radioLamp(flares(t - RUSH));
  },
};

/** Y6: the post with the children's names, and a line for him. */
const WRITING: NonNullable<HandPose['grip']> = { fold: [[50, 45, 25], [60, 55, 30], [70, 70, 40], [75, 80, 45]], thumb: [[0, -15, -20], [0, -25, 0], [0, -20, 0]] };
const LINE = { from: 2, to: 3.3, seven: 3.6, done: 4.6 } as const;
const post: Act = {
  id: 'Y6', at: 34, secs: 8.6, set: workshopStage,
  lines: [[1.9, 'この村で生まれた子は、6人。……だから、あなたは、7番目の子。']],
  marks: [[LINE.from, hear('pencil')], [LINE.seven, hear('pencil', 0.9)]],
  begin() {
    showParts([CLOTH, 'Mark_7', 'Pencil']);
    workshopLight('night');
  },
  frame(t) {
    look(EYES.post, EYES.postHigh, way(t, 0.3, 1.9));
    fill([0.9, 2.1, 1.5], 0xffcf9c, 1.2);
    // the receiver is not in this picture; its light is, on the boards at the edge
    const line = smooth(0, 1, (t - LINE.from) / (LINE.to - LINE.from)), seven = Math.min(1, Math.max(0, (t - LINE.seven) / (LINE.done - LINE.seven)));
    drawLine(line, seven);
    const off = way(t, 4.75, 5.7), come = 1 - way(t, 1.1, LINE.from), up = seven > 0 ? 0 : 0.02 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - LINE.to) / (LINE.seven - LINE.to))));
    if (off >= 1 || t < 1.1) {
      noHand();
      part('Pencil').visible = false;
      return;
    }
    const u = V(-0.2, 0.7, -0.7).normalize(), tip = lineTip(line, t < LINE.to ? 0 : seven || 1e-3).add(V(-0.25 * off - 0.2 * come, -0.4 * off - 0.35 * come, -0.18 * off - 0.12 * come)).addScaledVector(u, up);
    handIs({ p: [0, 2, 2], dir: [0.65, 0.05, 0.7], back: [-0.5, 0.75, -0.2], curl: 0, grip: WRITING, elbow: [30, 0, -10] }, t);
    bringPinch(tip.clone().addScaledVector(u, 0.04));
    const p = part('Pencil');
    p.visible = true;
    p.position.copy(tip);
    p.quaternion.setFromUnitVectors(V(1, 0, 0), u);
  },
};

/** Y7: another night, inside the neighbour's ship. A window is fitted; the hole in the pillar; his own chest; and the window answers. */
const HOLE = { from: 3, there: 4.8, chest: 6.8, back: 9.2, up: 10.1 } as const, TAP = [10.4, 10.85] as const, ANSWER = 11.8;
/** The same distance and height before the hole and before the round thing: both lie at one place of the picture. */
function before(at: THREE.Vector3, out: THREE.Vector3, up: THREE.Vector3, k: number): THREE.Vector3 {
  return at.clone().addScaledVector(out, NOTCH_VIEW.out * k).addScaledVector(up, NOTCH_VIEW.up * k);
}
const LANTERN = ((): THREE.Vector3 => {
  const e = v3(EYES.ship.pos), d = v3(EYES.ship.at).sub(e).normalize(), r = d.clone().cross(V(0, 1, 0)).normalize();
  return e.addScaledVector(d, 0.72).addScaledVector(r, 0.42).add(V(0, -0.02, 0));
})();
const FITTING: Body = { ArmL: [-104, 0, 5], ArmR: [-104, 0, -5], ForearmL: [-10, 0, 0], ForearmR: [-10, 0, 0], Head: [4, 0, 0] };
const RESTING: Body = { ...FITTING, ArmR: [-12, 0, -6], ForearmR: [-18, 0, 0], Head: [-2, 0, 0] };
const TO_SHIP = Math.atan2(EYES.ship.at[0] - EYES.ship.pos[0], EYES.ship.at[2] - EYES.ship.pos[2]);
const ship: Act = {
  id: 'Y7', at: 42.6, secs: 15.4, set: shipStage, black: 0.6, exposure: 1.75,
  marks: [
    [2, hear('tonk', 0.8, -0.2)], [5, piano('0 A3.38')], [7, piano('0 A4.40')],
    ...TAP.map((s, i) => [s, () => knock('tapWood', () => V(-1.2, 1.5, 0.15), shipStage, 1 - 0.15 * i)] as const),
    [ANSWER, piano('0 E5.34')], [ANSWER + 1.85, piano('0 B4.36')],
  ],
  begin() {
    enterShip();
    const n = shipNight(), yaw = TO_SHIP, at = V(EYES.ship.pos[0], 0, EYES.ship.pos[2]).add(V(0.1, 0.1, -0.14).applyAxisAngle(V(0, 1, 0), yaw));
    const hand = LANTERN.clone().sub(at).applyAxisAngle(V(0, 1, 0), -yaw);
    poseBolt(cabin.scene, { at, yaw, headless: true, L: [0.5, 0.5, 0.1, 0.4], R: [hand.x, hand.y, hand.z, 0.3] });
    bolt.group.getObjectByName('Bolt_Body')!.add(n.chest);
    n.chest.position.set(0, 1.03 - 0.76, 0.262);
    n.chest.quaternion.identity();
    n.chest.visible = true;
  },
  frame(t) {
    const n = shipNight(), press = way(t, 0.6, 1.9), sink = way(t, 2.4, 3.3), tap = (s: number): number => (reduced() ? 0 : Math.max(0, 1 - Math.abs(t - s) / 0.13)), taps = Math.max(tap(TAP[0]), tap(TAP[1]));
    const pose = mixBody(FITTING, RESTING, sink), arm = pose.ArmL!, fore = pose.ForearmL!;
    n.yui.position.copy(WAY).multiplyScalar(STAND + 0.03 * press).setY(0.22);
    n.yui.rotation.set(0, Math.atan2(WAY.x, WAY.z), 0);
    poseBody(n.yui, { ...pose, ArmL: [arm[0], arm[1], arm[2] + 5 * sink], ForearmL: [fore[0] - 9 * taps, fore[1], fore[2]] }, t);
    shipMoment({ lantern: LANTERN.clone().add(V(0, -0.37, 0)), ring: 20 * press, near: press, glow: t < ANSWER ? 0 : curve(blinkTwice, t - ANSWER), far: 1 - smooth(HOLE.from, HOLE.from + 0.9, t) + smooth(HOLE.up - 0.4, HOLE.up, t) });
    n.lid.rotation.y = -124 * RAD;
    n.chest.visible = t >= HOLE.chest && t < HOLE.back;
    const from = { p: v3(EYES.ship.pos), at: v3(EYES.ship.at), fov: EYES.ship.fov };
    from.p.y += drift;
    if (n.chest.visible) { // his own chest, as he sees it: his feet are at the top of the picture
      const c = n.chest, m = c.localToWorld(V(0, 0, 0.066)), o = c.getWorldPosition(V(0, 0, 0)), out = c.localToWorld(V(0, 0, 1)).sub(o), feet = c.localToWorld(V(0, -1, 0)).sub(o);
      const cam = cabin.camera;
      cam.up.copy(feet);
      shipLook(before(m, out, feet, NOTCH_VIEW.chest), m, NOTCH_VIEW.fov);
      return;
    }
    cabin.camera.up.set(0, 1, 0);
    const h = holeAt(), eye = before(h.at, h.out, V(0, 1, 0), 1), k = t < HOLE.back ? way(t, HOLE.from, HOLE.there) : 1 - way(t, HOLE.back, HOLE.up);
    shipLook(from.p.lerp(eye, k), from.at.lerp(h.at, k), lerp(from.fov, NOTCH_VIEW.fov, k));
  },
};

/** Y8: she points at the half moon; the receiver answers from there. */
const moon: Act = {
  id: 'Y8', at: 58, secs: 7, set: workshopStage,
  lines: [[1.7, 'この音ね、月から届くの。……だれか、いるのかな。']],
  begin() {
    showParts([CLOTH]);
    workshopLight('night', { key: 0.55 });
    const c = part(CLOTH);
    c.scale.x = 0.4;
    c.position.x = 0.36;
    c.position.z -= 0.03; // off the plant on the sill
    moonAt(V(-10.4, 9, -22), 0.95);
  },
  frame(t) {
    look(EYES.moon);
    const up = way(t, 0.3, 1.6), sink = way(t, 4.1, 5.5); // her hand goes up to the moon, stays there, and sinks to the sill
    bodyAt([0.62, 0, -2.3], 180, { ArmL: [-104 - 48 * up + 56 * sink, 0, 32 - 8 * up + 6 * sink], ForearmL: [-14 + 12 * up - 16 * sink, 0, 0], ArmR: [4, 0, -5], ForearmR: [-10, 0, 0], Head: [-12 - 4 * up, -24, 0] }, t);
  },
};

/** Y9: a mirror in her hand, and a spot of light that runs over the floor. */
const RUNS: Curve = [[0.5, 0], [1.6, 1], [2, 1], [3.1, 0.12], [3.45, 0.12], [4.4, 1]];
function spotAt(t: number): THREE.Vector3 {
  const k = curve(RUNS, t), p = V(-1.6, 0, 0.4).lerp(V(0.6, 0, -0.8), t < 3.45 ? k : 0);
  if (t < 3.45) return p;
  const hop = (a: number): number => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (t - a) / 0.3)))), go = smooth(3.55, 4.4, t); // it stops short, hops twice, and runs up the box
  return V(-1.6, 0, 0.4).lerp(V(0.6, 0, -0.8), 0.12).lerp(V(-1.36, 0.36, -1.82), go).add(V(0.12 * hop(3.5) - 0.1 * hop(3.85), 0, 0.1 * hop(3.5)));
}
const spot: Act = {
  id: 'Y9', at: 65, secs: 5.5, set: workshopStage,
  marks: [[0.4, hear('sleeve')], [3.7, hear('yuiLaugh')]],
  begin() {
    showParts([CLOTH, 'Hand_Mirror']);
    workshopLight('night', { key: 0.32, up: 0.6 });
    glow('Desk_Lamp_Glow', 3);
  },
  frame(t) {
    const at = reduced() ? V(-0.45, 0, -0.25) : spotAt(t), late = reduced() ? at : spotAt(Math.max(0, t - 0.25)), base = EYES.spot;
    const eye: Eye = { ...base, at: v3(base.at).lerp(late, 0.25).toArray() }, { P, Q } = seenBy(base);
    look(eye);
    beam(v3(SPOT.from), at, SPOT.color, SPOT.k, SPOT.angle, SPOT.soft);
    const tilt = Math.max(-1, Math.min(1, (at.x + 0.5) / 1.1));
    handIs({ p: P(0.33, -0.17, 0.6), dir: Q(-0.85, 0.12 - 0.1 * tilt, 0.35), back: Q(0.35, 0.1 + 0.14 * tilt, 0.85), curl: 0, grip: FIST, elbow: [10, 0, 0] }, t);
    holdIn('Hand_Mirror', [0.105, -0.03, 0.075], [60, 0, -90]);
  },
};

/** Y10: her charm, the old wrench. */
const BENCH = [2.8, 3.25] as const;
const charm: Act = {
  id: 'Y10', at: 70.5, secs: 6.9, set: workshopStage,
  lines: [[0.25, 'これは、わたしのお守り。困ったら、たたいてごらん。……だいたい、直るから。']],
  marks: BENCH.map((s, i) => [s, () => knock('tonk', () => part('Wrench').getWorldPosition(V(0, 0, 0)), workshopStage, 1 - 0.15 * i)] as const),
  begin() {
    showParts([CLOTH, 'Wrench']);
    workshopLight('night', { key: 0.45 });
    fill([1.7, 1.75, 0.5], 0xffd0a0, 0.6);
  },
  frame(t) {
    look(EYES.charm);
    const come = way(t, -0.3, 1.3), idle = reduced() ? 0 : 1, hit = (s: number): number => (reduced() ? 0 : Math.max(0, 1 - Math.abs(t - s) / (t < s ? 0.2 : 0.16))), down = Math.max(hit(BENCH[0]), hit(BENCH[1]));
    const w = part('Wrench');
    w.position.set(1.25 - 0.1 * (1 - come), 1.19 + 0.42 * (1 - come) - 0.03 * down + 0.003 * idle * Math.sin(t * 1.1), -0.15);
    w.quaternion.setFromUnitVectors(V(0, 0, 1), V(-0.22, 0.24 - 0.13 * down - 0.2 * (1 - come) + 0.006 * idle * Math.sin(t * 0.8 + 1), 0.9).normalize());
    w.updateMatrixWorld(true);
    // she holds it from above: her palm on the flat of the shaft, the fingers down its near side and under it, the thumb against them
    const across = V(1, 0, 0).applyQuaternion(w.quaternion), flat = V(0, 1, 0).applyQuaternion(w.quaternion);
    handIs({ p: [1, 1, 1], dir: across.toArray(), back: flat.toArray(), curl: 0, grip: { fold: [74, 80, 50], thumb: [[10, 5, 0], [15, 0, 0], [45, 0, 0]] }, wrist: [-50, 0, 0], elbow: [-14, 0, 0] }, 0);
    bringHand(w.localToWorld(V(0, 0, 0.24)), [0, -0.036, 0.06]);
  },
};

/** Y11: the lamp goes out, and the light on his forehead comes on for the first time. */
const LIT_AT = 3.9; // the dark is long enough to be felt, and no longer
const headlight = (t: number): number => (t < LIT_AT ? 0 : t < LIT_AT + 0.08 ? 0.3 : t < LIT_AT + 0.3 ? 0 : smooth(LIT_AT + 0.3, LIT_AT + 0.8, t));
const HEAD = { from: V(1.8, 1.95, 0), floor: V(-0.35, 0, -0.1), door: V(-1.7, 0.25, 2.2) } as const;
const OUT = 0.25;
let isDark = false;
function darkness(on: boolean): void {
  if (on !== isDark) workshopLight(on ? 'dark' : 'night');
  isDark = on;
}
const dark: Act = {
  id: 'Y11', at: 77.4, secs: 9.6, set: workshopStage,
  lines: [[0.6, '暗いところは、こわい？'], [5.1, 'これで、暗くても、ちゃんと帰ってこられる。']],
  marks: [[0.3, hear('lampClick')], [LIT_AT, () => cue('lightOn', { level: 0.5, hz: 293.66 })], [5.3, piano('0 D3.34 0.7 A3.36')]],
  begin() {
    showParts([CLOTH]);
    isDark = true;
    darkness(false);
  },
  frame(t) {
    const go = way(t, 4.9, 6.6) - way(t, 7.3, 8.9), k = headlight(t);
    const at = HEAD.floor.clone().lerp(HEAD.door, 0.62 * go);
    look({ ...EYES.dark, at: v3(EYES.dark.at).lerp(V(-1.3, 0.75, 1.6), 0.5 * go).toArray() });
    darkness(t > 0.3 + OUT * 0.6);
    if (!isDark && t > 0.3) {
      const l = 1 - 0.85 * smooth(0.3, 0.3 + OUT * 0.6, t);
      workshopLight('night', { key: l, up: l, hemi: l, env: l });
      glow('Lamp_Ceiling_Glow', 3.4 * l);
    }
    workshopStage.look.exposure = isDark ? 1.5 : 1;
    beam(HEAD.from, at, HEADLAMP.color, 60 * k, 0.36, 0.5, 0.8 * k);
  },
};

/** Y12: good night. */
const NIGHT = seenBy(EYES.dark);
const laid = (up: number, near: number, x = 0.13): HandPose => ({ p: NIGHT.P(x, -0.46 + up, 0.36 - near), dir: NIGHT.Q(-0.35, 0.9, 0.05), back: NIGHT.Q(0, 0, 1), curl: 0.12, spread: 0.3, elbow: [12, 0, 0] });
const CARESS: HandWay = [[0.5, laid(0, 0)], [2, laid(0.3, 0)], [3.4, laid(0.45, 0.08, 0.04)], [5, laid(0.46, 0.08, 0.05)], [6.6, laid(0, 0)]];
const night: Act = {
  id: 'Y12', at: 87, secs: 9, set: workshopStage, black: -1, exposure: 1.6,
  lines: [[0.7, '……おやすみ、ボルト。'], [4.4, '次に目がさめたときも、ちゃんと、だれかいるからね。']],
  marks: [[0.7, hear('sleeve')], [5, piano('0 D3.30 1.1 A3.30 2.2 A4.32 3.4 F#5.28')]],
  begin() {
    showParts([CLOTH]);
    workshopLight('dark');
  },
  frame(t) {
    look(EYES.dark);
    workshopStage.look.exposure = lerp(1.5, 1.6, smooth(0, 1, t));
    const k = 1 - smooth(0, 1.2, t);
    beam(HEAD.from, HEAD.floor, HEADLAMP.color, 60 * k, 0.36, 0.5, 0.8 * k);
    fill(NIGHT.P(0, 0.1, 0.05), 0xffb070, 0.12, 1.5);
    if (t > 0.5 && t < 6.6) handAt(CARESS, t);
    else noHand();
    lidsIn(1, 0.3 * smooth(2, 3.8, t) + 0.7 * smooth(5, 8.9, t));
  },
};
const ACTS: readonly Act[] = [heap, wave, name, chest, window_, post, ship, moon, spot, charm, dark, night];

/* ---------- how they follow each other ---------- */
const run = {
  act: null as Act | null,
  /** when the shot began, when the movie began, when his lids began to fall (ms of play time) */
  t0: 0,
  first: 0,
  closing: 0,
  last: -1,
  /** one moment standing still (__lw.yuiAt), in seconds of the movie */
  pin: null as number | null,
  /** how far his lids are shut by what the shot tells, beside the blinks */
  slit: 0,
  ticks: 0,
  room: 0,
  loud: true,
};
/** Within a shot: his lids are that far shut. */
function lidsIn(_t: number, k: number): void {
  run.slit = k;
}
function onAct(a: Act, t0: number): void {
  if (run.act?.set === shipStage && a.set !== shipStage) {
    returnBolt();
    leaveShip();
  }
  resetWorkshop();
  noHand();
  returnBolt();
  blur(0);
  ringAt = null;
  Object.assign(run, { act: a, t0, closing: 0, last: -1e-6, slit: 0 });
  stage.now = a.set;
  workshopStage.look.amber = shipStage.look.amber = AMBER;
  workshopStage.shadows = true;
  if (a.set === workshopStage) workshopStage.look.exposure = a.exposure ?? 1;
  a.begin();
}
/** Once a frame, before the set is drawn. */
function tell(): void {
  const a = run.act;
  if (!a) return;
  const now = playNow(), t = run.pin !== null ? run.pin - a.at : (now - run.t0) / 1000, ms = run.pin !== null ? run.pin * 1000 : now - run.first;
  drift = reduced() || run.pin !== null ? 0 : 0.004 * Math.sin(((now - run.first) / 5000) * 2 * Math.PI);
  if (a.set === workshopStage) {
    radioLamp(radioAt(ms));
    if (!reduced()) flicker(ms / 1000);
  }
  a.frame(t);
  if (ringAt) placeRing(ringAt());
  let shut = run.slit; // a blink: shut before the shot's end, open after its begin
  const open = a.open ?? BLINK.open;
  if (!(a.black !== undefined && a.black < 0)) shut = Math.max(shut, 1 - smooth(0, 1, t / open));
  if (run.closing) shut = Math.max(shut, smooth(0, 1, (now - run.closing) / 1000 / BLINK.shut));
  lids(shut);
  if (run.pin !== null) return;
  for (const [at, f] of a.marks ?? []) if (at > run.last && at <= t) f();
  run.last = t;
  hearRoom(now);
}
/** The receiver, once in two seconds through the whole movie, and the night around it. */
function hearRoom(now: number): void {
  const n = Math.floor((now - run.first) / RADIO.every), a = run.act;
  if (n !== run.ticks) {
    run.ticks = n;
    if (a !== heap) cue('receiver', { level: a === chest || a === ship || a === post ? 0.6 : 1, pan: a === ship ? -0.2 : 0.25 });
  }
  if (now - run.room < 2100 || !run.loud) return;
  run.room = now;
  cue(a === ship ? 'hullNight' : 'planks', { level: a === chest ? 0.7 : 1 });
}

/** Everything as it was: called at the end, and when it is left in the middle. */
function putBack(): void {
  story.beforeDraw = null;
  run.act = null;
  run.pin = null;
  returnBolt();
  leaveShip();
  cabin.camera.up.set(0, 1, 0);
  if (cabin.scene.children.length) resetCabin();
  resetWorkshop();
  leaveWorkshop();
  workshopStage.look.amber = shipStage.look.amber = 0;
  blur(0);
  lids(null);
  darkWord(null);
  if (stage.now === workshopStage || stage.now === shipStage) stage.now = null;
}
const frame = (): Promise<void> => new Promise((r) => setTimeout(r, 16));
/** The workshop is there, or it is not in this build or did not come in time. */
async function ready(ms: number): Promise<boolean> {
  if (packPhase('workshop') === 'none') onPack('workshop', readyWorkshop);
  return needPack('workshop', ms, frame);
}

/** Everything a shot needs is on the graphics chip before the first word: one picture of it, drawn behind the black. */
async function rehearse(a: Act): Promise<void> {
  onAct(a, playNow());
  if (a.set === workshopStage) for (const n of ['Yui', 'Yui_Arm', 'Mark_7', 'Pencil', 'Rag', 'Wrench', 'Chest', 'Core_Live']) part(n).visible = true;
  a.set.update(0);
  drawNow(true);
  await frame();
}
async function play(a: Act, q: SeqCtx, next: Act | undefined): Promise<void> {
  const T = (): number => (playNow() - run.t0) / 1000, cut = next?.black !== undefined && next.black < 0;
  for (const [at, text] of a.lines ?? []) {
    await q.until(() => T() >= at);
    await q.say(text, { who: 'yui' });
  }
  if (cut) return q.until(() => T() >= a.secs);
  await q.until(() => T() >= a.secs - BLINK.shut - BLINK.black / 2);
  run.closing = playNow();
  await q.until(() => playNow() - run.closing >= (BLINK.shut + (next?.black ?? BLINK.black)) * 1000);
}
async function body(q: SeqCtx): Promise<void> {
  veil(1, 0);
  try {
    const t0 = performance.now(), black = 8000;
    if (!(await ready(black))) return;
    const inShip = await needPack('cabin', Math.max(1500, black - (performance.now() - t0)), frame);
    for (const a of inShip ? [name, spot, ship] : [name, spot]) await rehearse(a);
    putBack();
    run.loud = true;
    Object.assign(run, { first: playNow(), ticks: 0, room: -1e9, pin: null });
    await q.hold(200);
    darkWord(TITLE);
    await q.hold(1900);
    run.room = playNow();
    cue('planks');
    await q.hold(300);
    darkWord(null);
    await q.hold(1150); // it has gone out before the first picture (styles/main.css, .mv-word)
    bars(MOVIE.bars, 0);
    story.beforeDraw = tell;
    const acts = ACTS.filter((a) => inShip || a !== ship);
    for (const [i, a] of acts.entries()) {
      onAct(a, playNow());
      lids(a.black !== undefined && a.black < 0 ? 0 : 1);
      if (i === 0) veil(0, 0);
      await play(a, q, acts[i + 1]);
    }
    // black; the receiver once more, and nothing
    veil(1, 0);
    run.loud = false;
    const n = run.ticks;
    await q.until(() => run.ticks > n);
    await q.hold(500); // the rest of the silence is the black before the tap (chapters/ch2/ship/wake.ts)
    run.act = null;
  } finally {
    putBack(); // no veil here: movies/index.ts draws it, but not over a new game that was begun meanwhile
    hush();
  }
}
export const yui: Movie = { id: 'c2-yui', chapter: 2, after: 0, title: 'ユイの工房', body };

/* ---------- for tests and pictures ---------- */
/** One moment of the movie, standing still, without a sound; null: away with it. Tells which shot it is. */
export async function yuiAt(s: number | null): Promise<string> {
  if (s === null) {
    putBack();
    bars(0, 0);
    return '';
  }
  if (!(await ready(200000))) return 'no workshop: ' + packPhase('workshop');
  const a = [...ACTS].reverse().find((x) => s >= x.at) ?? heap;
  if (a === ship && !(await needPack('cabin', 200000, frame))) return 'no cabin: ' + packPhase('cabin');
  run.pin = s;
  if (run.act !== a) onAct(a, 0);
  story.beforeDraw = tell;
  veil(0, 0);
  bars(MOVIE.bars, 0);
  return a.id;
}
/** Where the round thing (or the hole for it) lies in the picture: its middle, how wide it and its notch are (px). */
function roundSeen(): Record<string, number> | null {
  const t = (run.pin ?? 0) - ship.at, c = cabin.camera, w = DOM.canvas.clientWidth, h = DOM.canvas.clientHeight;
  if (run.act !== ship || t < HOLE.there || t >= HOLE.back) return null;
  const inChest = t >= HOLE.chest, o = inChest ? shipNight().chest : cabinNode('Socket'), z = inChest ? 0.066 : 0.01, r = inChest ? 0.0756 : 0.08, notch = inChest ? 232 : 52;
  c.updateMatrixWorld();
  const px = (deg: number, r: number): THREE.Vector2 => {
    const p = o.localToWorld(V(r * Math.sin(deg * RAD), r * Math.cos(deg * RAD), z)).project(c);
    return new THREE.Vector2((p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h);
  };
  const m = px(0, 0), n = px(notch, r);
  return { x: m.x, y: m.y, wide: px(90, r).distanceTo(px(270, r)), notch: px(notch - 15, r).distanceTo(px(notch + 15, r)), at: Math.atan2(n.x - m.x, m.y - n.y) / RAD };
}
/** What the tests look at. */
export function yuiState(): Record<string, unknown> {
  const set = run.act?.set;
  return {
    act: run.act?.id ?? null, at: run.act?.at ?? 0, t: run.act ? (playNow() - run.t0) / 1000 : 0, ticks: run.ticks, veil: veilNow(), round: roundSeen(), window: run.act === ship ? curve(blinkTwice, (playNow() - run.t0) / 1000 - ANSWER) : 0, lines: ACTS.flatMap((a) => (a.lines ?? []).map((l) => l[1])), secs: ACTS.map((a) => [a.id, a.at, a.secs]),
    arm: set === workshopStage ? armEnds().map((p) => p.project(set.camera).toArray()) : [],
  };
}
