// The visit to the dark crater floor, from the rim until sunlight stands in the ice (docs/design/dark-floor.md): what happens, and when.
// The place is world/dark/, what is said is lines.ts, the numbers of finding are find.ts, the ton-ten-kan is raise.ts.
// Two puzzles of the chapter framework carry it, so saves, hints and records are the usual ones:
//   c2-reflectors  down to the floor, his face in the lit mirror, three plates found with the lamp, the fallen mirror raised
//   c2-mirrors     the light led by two mirrors round the great boulder into the ice
import * as THREE from 'three';
import { smooth } from '../../../core/math';
import { V, glowSprite } from '../../../core/three-helpers';
import { B } from '../../../actors/bolt';
import { cam } from '../../../camera/state';
import { releaseCine } from '../../../camera/rig';
import { cueMusic } from '../../../audio/music';
import { LIGHT_NOTES, PING_NOTES, PLATE_NOTES, craterTone, cue, prepareDark } from '../../../audio/sfx';
import { OP, S, SETTINGS, reduced } from '../../../game/state';
import { abilities, progress, puzzleState, registerChapter, solve } from '../../../game/chapters';
import { ask, hintCfg, hintOut } from '../../../game/hints';
import type { HintLine, Vec3Like } from '../../../game/puzzle';
import { saveCur, requestSave } from '../../../game/save';
import { IN, actHooks, joy, keys, standStill, touch } from '../../../input/controls';
import { runSequence, seqState, type SeqCtx } from '../../../story/sequencer';
import { mending } from '../../../story/mending';
import { hideHint, renderGoal, setAction, showHint, wayMarks, type Goal } from '../../../ui/hud';
import { sayLine, voice } from '../../../ui/mira-voice';
import { setSun } from '../../../world/sky';
import { heightAt } from '../../../world/terrain';
import { AIM, ANSWER, apart, normalOf, toward, turned, way, type Turning } from '../../../world/dark/beams';
import { F, FLOOR_Y, ICE, MIRROR, PLATES, SHADOW_ENTRY, START, keepIn, type P2, type P3 } from '../../../world/dark/plan';
import { DARK_TAU, dark, darkSet, enterDark, inDark } from '../../../world/dark/set';
import { U } from '../../../world/dark/shade';
import { noSand, stepSand, toss } from '../../../world/dark/sand';
import { FIND, look, pingGap } from './find';
import { GOAL, HINTS, HOW, MARK, SAY, TITLE } from './lines';
import { raise } from './raise';

export const PLATES_KEY = 'c2-reflectors', MIRRORS_KEY = 'c2-mirrors';
/** m: at the mirror, at the fallen one; s of hesitation before Mira says something by herself, and from one such line to the next. */
const NEAR = { mirror: 2.7, fallen: 4.2, face: 4.2 }, LOST = [28, 34, 40, 45] as const;

/** All that is saved, and beside it what only lasts while one plays. */
const run = {
  /** once said, not said again */
  said: {} as Record<string, boolean>,
  seen: false, plates: 0, up: false,
  /** s without getting on, and how many hints of her own she has given for this step */
  lost: 0, told: 0,
  ping: 1, note: 0, inLight: 0,
  /** s his lamp has lain on the first plate from too far away to tell what it is */
  spied: 0,
  /** the mirror he turns; still: s it has stood right */
  aim: null as Turning | null, still: 0, tick: 0, view: 0,
  /** the light has just passed over its goal; s it has lain on the great boulder */
  passed: false, onRock: 0, sawRock: false,
  /** a throw: s since his arm went back */
  arm: -1, ran: 0,
  /** he has been at the near mirror since the far one stood up */
  left: false,
  /** the light stands in the far mirror (the last scene takes it out of the picture for a breath: that is not to be saved) */
  linked: false,
  busy: false, over: false,
  pin: null as { at: Vec3Like; left: number } | null,
  grains: 0,
};
const fresh = (): void => void Object.assign(run, { said: {}, seen: false, plates: 0, up: false, lost: 0, told: 0, ping: 1, note: 0, inLight: 0, spied: 0, aim: null, still: 0, passed: false, onRock: 0, arm: -1, left: false, linked: false, busy: false, over: false, pin: null });
/** fits: whoever is quick is already elsewhere when her turn comes; what belongs to a place he has left is then not said. */
const once = (key: string, lines: readonly string[], fits?: () => boolean): void => {
  if (run.said[key]) return;
  run.said[key] = true;
  for (const text of lines) void sayLine({ text, prio: 'story', fits });
};
const onFloor = (): boolean => B.pos.y < FLOOR_Y + 1.2;
const dist = (p: P2): number => Math.hypot(B.pos.x - p.x, B.pos.z - p.z);
const mirrorsOn = (): boolean => puzzleState(MIRRORS_KEY) === 'active';

/** It goes on: she need not help. */
function onward(key: string): void {
  run.lost = run.told = 0;
  abilities.ask = false;
  progress(key);
  renderGoal();
}

/* ---------- a view that goes from one place to the next ---------- */
interface Eye { pos: THREE.Vector3; look: THREE.Vector3 }
const eye = (u: number, h: number, v: number, lu: number, lh: number, lv: number): Eye => {
  const a = F.L(u, v), b = F.L(lu, lv);
  return { pos: V(a.x, FLOOR_Y + h, a.z), look: V(b.x, FLOOR_Y + lh, b.z) };
};
const shot = { path: null as Eye[] | null, t: 0, secs: 1 };
const p1 = V(0, 0, 0), l1 = V(0, 0, 0);
const setEye = (pos: THREE.Vector3, at: THREE.Vector3): void => void (OP.cineCam = { pos, look: at, move: { t0: 0, dur: 0, from: pos, fromLook: at } });
/** Along these places in `secs`, softly off and softly in; one place alone is a cut. */
function travel(secs: number, ...path: Eye[]): void {
  Object.assign(shot, { path, t: 0, secs });
  stepShot(0);
}
const spline = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, k: number, o: THREE.Vector3): void => {
  for (const x of ['x', 'y', 'z'] as const) o[x] = 0.5 * (2 * b[x] + (c[x] - a[x]) * k + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * k * k + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * k ** 3);
};
function stepShot(rdt: number): void {
  const p = shot.path;
  if (!p) return;
  shot.t += rdt;
  const x = p.length < 2 || shot.secs <= 0 || reduced() ? 1 : Math.min(1, shot.t / shot.secs), u = x * x * x * (x * (x * 6 - 15) + 10) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(u)), n = (j: number): Eye => p[Math.max(0, Math.min(p.length - 1, j))]!;
  if (p.length < 2) return setEye(p[0]!.pos, p[0]!.look);
  spline(n(i - 1).pos, n(i).pos, n(i + 1).pos, n(i + 2).pos, u - i, p1);
  spline(n(i - 1).look, n(i).look, n(i + 1).look, n(i + 2).look, u - i, l1);
  setEye(p1.clone(), l1.clone());
}
const here = (): Eye => {
  const c = darkSet().camera, d = c.getWorldDirection(V(0, 0, 0));
  return { pos: c.position.clone(), look: c.position.clone().addScaledVector(d, 8) };
};
/** Back behind him, easily. */
function back(ms: number): void {
  shot.path = null;
  releaseCine(reduced() ? 0 : ms);
}

/* ---------- three moments he only watches ---------- */
/** Up on the rim: the light goes over the edge and down, and the view after it. */
async function arrive(): Promise<void> {
  const b = START, m = MIRROR.rim;
  await runSequence({ id: 'c2-dark-in', skipFirst: true }, async (q) => {
    dark.shown[0] = 1.0;
    travel(7.5, { pos: V(m.x - 3.2, m.y + 2.4, m.z - 5.2), look: V(m.x, m.y - 0.6, m.z) }, { pos: V(m.x - 2.2, m.y + 1.9, m.z - 2.6), look: V(m.x + 0.4, m.y - 6.5, m.z + 10) }, { pos: V(m.x - 2.0, m.y + 1.5, m.z + 0.4), look: V(MIRROR.near.x - 1, MIRROR.near.y + 1.2, MIRROR.near.z) });
    await q.hold(3400);
    void q.say(SAY.start[0]).catch(() => {});
    await q.hold(5200);
  });
  cam.yaw = toward(b, F.L(-14, 9)) + Math.PI;
  B.face = cam.yaw - Math.PI;
  back(1500);
}
/** The nearest place before the lit mirror from which he sees himself. */
function face(): Promise<unknown> {
  const m = MIRROR.near, n = normalOf(way(MIRROR.rim, m), { x: Math.sin(dark.turn.near), y: 0, z: Math.cos(dark.turn.near) }), l = Math.hypot(n.x, n.z), nx = n.x / l, nz = n.z / l;
  const at = (out: number, side: number, h: number): THREE.Vector3 => V(m.x + nx * out - nz * side, FLOOR_Y + h, m.z + nz * out + nx * side);
  run.seen = true;
  run.busy = true;
  return runSequence({ id: 'c2-dark-face', skipFirst: true }, async (q) => {
    const to = at(FACE.out, FACE.side, 0), t0 = here(), close = faceView();
    travel(2.6, t0, { pos: at(4.6, 1.9, 2.9), look: at(0, 0, 1.2) }, close);
    step.to = to;
    await q.hold(1500);
    step.face = { from: 0, to: 1, t: 0, secs: 1.6 };
    dark.lampWant = 0;
    await q.hold(1100);
    await q.say(SAY.face[0]);
    B.tilt = 1;
    await q.say(SAY.face[1]);
    await q.hold(500);
    B.gladT = 1.6;
    await q.say(SAY.face[2]);
    await q.hold(700);
  }).finally(() => {
    step.to = null;
    step.face = { from: dark.face, to: 0, t: 0, secs: 0.8 };
    dark.lampWant = 1;
    cue('lampClick', { level: 0.7 });
    // he turns to the dark: there it was, in the picture but beside his lamp
    cam.yaw = toward(B.pos, PLATES[0]!) + 0.42 + Math.PI;
    B.face = cam.yaw - Math.PI;
    back(1500);
    run.busy = false;
    onward(PLATES_KEY);
    once('glint', SAY.glint, () => run.plates < 1);
    step.glint = GLINT;
  });
}
/** Where he stands before the glass (m out, m aside), and how far behind him the view does. */
const FACE = { out: 1.5, side: -0.62, eyes: 1.62, back: 3.1 } as const, GLINT = 3.4;
/** From where his face stands in the middle of the glass: on the line from its image behind the mirror through the middle, and on. */
function faceView(): Eye {
  const m = MIRROR.near, w = { x: Math.sin(dark.turn.near), y: 0, z: Math.cos(dark.turn.near) }, n0 = normalOf(way(MIRROR.rim, m), w), n = V(n0.x, n0.y, n0.z), l = Math.hypot(n.x, n.z), ux = n.x / l, uz = n.z / l;
  const mid = V(m.x, m.y, m.z), f = V(m.x + ux * FACE.out - uz * FACE.side, FLOOR_Y + FACE.eyes, m.z + uz * FACE.out + ux * FACE.side), image = f.clone().addScaledVector(n, -2 * f.clone().sub(mid).dot(n));
  const d = mid.clone().sub(image).normalize(), pos = mid.clone().addScaledVector(d, FACE.back);
  return { pos, look: mid.clone().lerp(f, 0.3) };
}
/** s of one way of the light, from mirror to mirror; and when each of them begins in the last scene. */
const RUN = { rim: 2.6, near: 1.7, far: 2.1 } as const;
/** What moves by itself, once a frame. */
const step = {
  to: null as THREE.Vector3 | null,
  face: null as { from: number; to: number; t: number; secs: number } | null,
  glint: 0,
  /** s the view still rests where the light has just been caught */
  rest: 0,
  light: [null, null, null] as ({ t: number; secs: number } | null)[],
  shown: null as [number, number, number] | null,
  ice: false,
};
const send = (i: 0 | 1 | 2, secs: number): void => {
  dark.on[i] = 1;
  dark.front[i] = 0;
  step.light[i] = { t: 0, secs: reduced() ? 0.01 : secs };
};
/** The light goes the whole way once more, and the view with it: down from the rim, round the boulder, into the ice. */
async function finale(): Promise<void> {
  run.busy = true;
  const m = MIRROR.rim;
  Object.assign(dark.turn, ANSWER);
  const settle = (): void => {
    for (const i of [0, 1, 2] as const) (dark.on[i] = 1), (dark.front[i] = 1), (step.light[i] = null);
    step.shown = [0.55, 0.55, 0.65];
    if (dark.ice < 0) dark.ice = 0;
    dark.want = 1;
  };
  await runSequence({ id: 'c2-dark-light', skipFirst: true, onSkip: settle }, async (q: SeqCtx) => {
    await q.hold(900);
    // the floor grows dark for a breath, and he puts out his lamp
    step.shown = [0, 0, 0];
    dark.on = [0, 0, 0];
    dark.lampWant = 0;
    cue('lampClick', { level: 0.5 });
    craterTone(0.25, 1.2);
    travel(2.2, here(), { pos: V(m.x - 2.6, m.y + 1.5, m.z - 3.4), look: V(m.x + 0.1, m.y - 0.1, m.z) });
    await q.hold(2300);
    B.pos.copy(standBy());
    B.face = toward(B.pos, ICE);
    // down from the rim, over the boulder: from there the light goes across the whole picture, from the mirror into the ice
    step.shown = [1.25, 1.3, 1.35];
    cue('lightOn', { hz: LIGHT_NOTES[0] });
    send(0, RUN.rim);
    travel(RUN.rim + RUN.near + RUN.far + 1.2, here(),
      { pos: V(m.x - 3.4, m.y + 0.8, m.z + 3.8), look: V(m.x - 0.6, m.y - 5.5, m.z + 13) },
      eye(-0.5, 7.4, 8, 4.6, 1, -3),
      eye(0, 5.6, -0.4, 0.4, 1, -11.5),
      eye(-6.2, 2.9, -3.6, -5.2, 1.3, -12));
    await q.hold(RUN.rim * 1000);
    cue('lightOn', { hz: LIGHT_NOTES[1] });
    send(1, RUN.near);
    dark.want = 0.42;
    await q.hold(RUN.near * 1000);
    cue('lightOn', { hz: LIGHT_NOTES[2] });
    send(2, RUN.far);
    dark.want = 0.5;
    await q.hold(RUN.far * 1000);
    // the ice
    dark.ice = 0;
    step.shown = [1.1, 1.1, 0.7]; // the ice is what shines now
    cue('iceWake');
    cueMusic('light');
    craterTone(0.8, 5);
    dark.want = 1;
    await q.hold(1700);
    // round to where he stands beside it, with the way of the light behind both
    travel(15, here(), eye(-9.6, 2.1, -4.9, -5.2, 1.7, -11), eye(-12, 1.8, -6.8, -3, 2.0, -10));
    await q.say(SAY.ice[0]);
    await q.hold(1200);
    await q.say(SAY.ice[1]);
    await q.hold(900);
    await q.say(SAY.grains[0]);
    // up with the grains: from the bottom of the well, past the light, to the rim and the stars
    travel(12, here(), eye(-12.2, 1.3, -9.2, -2, 3.6, -7.5), eye(-12.3, 0.9, -11.2, -1, 6.4, -4.2));
    await q.hold(3200);
    await q.say(SAY.grains[1]);
    await q.hold(5200);
  });
  settle();
  step.shown = [0.4, 0.4, 0.5];
  B.pos.copy(standBy());
  B.face = toward(B.pos, ICE);
  cam.yaw = B.face + Math.PI;
  back(2600);
  run.busy = false;
  run.over = true;
  solve(MIRRORS_KEY);
  renderGoal();
}
/** Beside the ice, clear of the light. */
const standBy = (): THREE.Vector3 => {
  const p = F.L(-4.6, -6.9);
  return V(p.x, heightAt(p.x, p.z), p.z);
};

/* ---------- finding ---------- */
const PLATE_FITS = [() => run.plates < 3, () => run.plates === 2, () => !run.said.fallen && !run.busy];
const eyes = (): P2 => ({ x: B.pos.x + Math.sin(dark.beamYaw) * 0.3, z: B.pos.z + Math.cos(dark.beamYaw) * 0.3 });
function find(rdt: number): void {
  const things = darkSet().things, from = eyes(), n = run.plates;
  step.glint = Math.max(0, step.glint - rdt);
  // whatever is found goes on answering whenever his lamp passes over it
  things.plates.forEach((p, i) => {
    const at = PLATES[i]!, l = look(from, dark.beamYaw, at), on = l.lit && dark.lamp > 0.5 && i <= n ? smooth(0.33, 0.1, Math.abs(l.off)) : 0;
    const want = i === n && i === 0 && step.glint > 0 ? 1.5 * Math.sin((step.glint / GLINT) * Math.PI) * (0.6 + 0.4 * Math.sin(step.glint * 9)) : i < n ? on * 1.6 : on * (0.75 + 0.35 * Math.sin(U.uT.value * 7));
    p.shine.value += (want - p.shine.value) * (1 - Math.exp(-rdt * (p.shine.value > want ? 2.6 : 9)));
    p.kept.value += ((i < n ? 1 : 0) - p.kept.value) * (1 - Math.exp(-rdt * 1.6));
  });
  if (n >= PLATES.length || !run.seen || run.busy || puzzleState(PLATES_KEY) !== 'active') return;
  const l = look(from, dark.beamYaw, PLATES[n]!), gap = pingGap(l);
  run.inLight = l.lit && l.near && dark.lamp > 0.5 ? run.inLight + rdt : 0;
  if (!n && l.lit && !l.near && dark.lamp > 0.5) {
    const was = run.spied;
    run.spied += rdt;
    if (was <= 1 && run.spied > 1) renderGoal(); // he has it: now the way there counts
  }
  if (run.inLight > FIND.see) {
    run.plates++;
    run.ping = 1.6;
    things.plates[n]!.shine.value = 3.2;
    cue('plateShine', { hz: PLATE_NOTES[n], pan: Math.max(-0.8, Math.min(0.8, -l.off * 1.4)) });
    dark.want = Math.max(dark.want, 0.06 * run.plates);
    once('plate' + n, SAY.plates[n]!, PLATE_FITS[n]);
    onward(PLATES_KEY);
    return;
  }
  run.ping -= rdt;
  if (gap === null || run.ping > gap) return;
  if (run.ping > 0) return;
  run.ping = gap;
  // the dark answers: with a note, and for whoever plays without sound with a glimmer in the same moment
  const k = 1 - Math.abs(l.off) / ((FIND.from * Math.PI) / 180);
  cue('darkPing', { hz: PING_NOTES[Math.min(3, Math.floor(k * 4))], level: 0.55 + 0.45 * k, pan: Math.max(-0.9, Math.min(0.9, -l.off * 1.2)) });
  if (l.clear) things.plates[n]!.shine.value = Math.max(things.plates[n]!.shine.value, 0.55 + 0.5 * k);
}

/* ---------- turning a mirror ---------- */
const stick = (): number => {
  const k = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  return Math.max(-1, Math.min(1, joy.x + k));
};
standStill.push(() => run.aim !== null || step.rest > 0 || run.arm >= 0 || run.busy);
function begin(which: Turning): void {
  run.aim = which;
  run.still = run.view = run.onRock = 0;
  run.sawRock = false;
  run.lost = Math.min(run.lost, 10);
  B.face = toward(B.pos, MIRROR[which]);
  shot.path = null;
  view.from = here();
  view.yaw = dark.turn[which];
  if (!run.said.how) showHint(touch.mode ? HOW.aim : HOW.aimKeys);
  cue('mirrorTick');
}
const view = { from: null as Eye | null, yaw: 0 };
function letGo(reply = true): void {
  const w = run.aim;
  if (!w) return;
  run.aim = null;
  hideHint();
  cam.yaw = dark.turn[w] + Math.PI;
  back(900);
  requestSave();
  if (!reply) return;
  const off = Math.abs(apart(dark.turn[w], ANSWER[w])), hit = dark.hit[w];
  const lines = off < 0.2 ? SAY.close : hit.on === 0 ? (run.sawRock ? null : SAY.rock) : hit.on === 'ground' ? SAY.wall : null;
  if (lines === SAY.rock) run.said.rock = true;
  if (lines) void sayLine({ text: lines[0], prio: 'wrong', kind: 'c2-light' });
}
function turn(rdt: number): void {
  const w = run.aim;
  if (!w) return;
  const s = stick(), was = dark.turn[w], now = turned(w, was, -s, rdt);
  dark.turn[w] = now;
  if (Math.abs(s) > 0.2 && !run.said.how) run.said.how = true;
  run.tick += Math.abs(now - was);
  if (run.tick > 0.11) {
    run.tick = 0;
    cue('mirrorTick', { level: 0.7 });
  }
  // the view stands behind the mirror and looks where the light goes
  run.view = Math.min(1, run.view + rdt / 1.1);
  view.yaw += apart(now, view.yaw) * (1 - Math.exp(-rdt * 4));
  const m = MIRROR[w], dx = Math.sin(view.yaw), dz = Math.cos(view.yaw), e = run.view * run.view * (3 - 2 * run.view);
  const want = { pos: V(m.x - dx * 4.3 + dz * 1.5, m.y + 2.5, m.z - dz * 4.3 - dx * 1.5), look: V(m.x + dx * 6, m.y - 0.3, m.z + dz * 6) };
  want.pos.y = Math.max(want.pos.y, heightAt(want.pos.x, want.pos.z) + 0.6);
  setEye(view.from!.pos.clone().lerp(want.pos, reduced() ? 1 : e), view.from!.look.clone().lerp(want.look, reduced() ? 1 : e));
  // he stands behind it, out of the light, and goes round with it
  const by = V(m.x - dx * 1.25 - dz * 1.05, 0, m.z - dz * 1.25 + dx * 1.05), round = toward(m, B.pos), short = apart(toward(m, by), round), step1 = round + Math.max(-0.7, Math.min(0.7, short));
  walk(rdt, { x: m.x + Math.sin(step1) * 1.63, z: m.z + Math.cos(step1) * 1.63 }, view.yaw - 0.35, 4.5);
  // the straight way ends at the great boulder: she sees it with him, and from then on it is the other mirror that counts
  run.onRock = w === 'near' && dark.hit.near.on === 0 ? run.onRock + rdt : 0;
  if (run.onRock > 0.8 && !run.said.rock) run.sawRock = true;
  if (run.onRock > 0.8) once('rock', SAY.rock, () => run.aim === 'near');
  // passing over what it has to reach it answers, but only a hand that stops there makes it stay: turning on and on finds nothing
  const on = Math.abs(apart(now, ANSWER[w])) < AIM.catch;
  if (on && !run.passed) cue('darkPing', { hz: PING_NOTES[3] });
  run.passed = on;
  run.still = on && Math.abs(s) < 0.15 ? run.still + rdt : 0;
  if (run.still < 0.3) return;
  dark.turn[w] = ANSWER[w];
  caught(w);
}
function caught(w: Turning): void {
  run.aim = null;
  hideHint();
  if (w === 'near') {
    run.linked = true;
    dark.want = Math.max(dark.want, 0.32);
    cue('lightOn', { hz: LIGHT_NOTES[1] });
    dark.shown[1] = 1.3;
    dark.burst = 4;
    send(2, 1.4);
    cam.yaw = Math.PI; // down the light, to the next mirror
    step.rest = 1.5;
    once('first', SAY.first, () => run.aim !== 'far' && !run.busy);
    onward(MIRRORS_KEY);
    requestSave();
    return;
  }
  cue('lightOn', { hz: LIGHT_NOTES[2] });
  dark.shown[2] = 1.3;
  requestSave(); // whoever closes the page now sees the scene when he comes back (enter)
  void finale();
}

/* ---------- the button ---------- */
type Deed = 'raise' | 'aimNear' | 'aimFar' | 'leave' | 'throw' | null;
function deed(): Deed {
  if (S.phase !== 'play' || seqState.id || run.busy || step.rest > 0 || !inDark()) return null;
  if (run.aim) return 'leave';
  if (!onFloor()) return null;
  if (puzzleState(PLATES_KEY) === 'active') return run.plates >= PLATES.length && dist(MIRROR.far) < NEAR.fallen ? 'raise' : null;
  if (mirrorsOn()) {
    // once it stands right it stays: it is not to be lost again by a press too many
    if (!dark.on[2] && dist(MIRROR.near) < NEAR.mirror) return 'aimNear';
    if (dark.on[2] > 0 && dist(MIRROR.far) < NEAR.mirror) return 'aimFar';
  }
  return 'throw';
}
const VERB = { raise: { verb: 'raise', what: '鏡' }, aimNear: { verb: 'aim', what: '鏡' }, aimFar: { verb: 'aim', what: '鏡' }, leave: { verb: 'leave', quiet: true }, throw: { verb: 'throw', quiet: true } } as const;
function press(): boolean {
  if (!inDark()) return false;
  switch (deed()) {
    case 'raise': return void lift(), true;
    case 'aimNear': return begin('near'), true;
    case 'aimFar': return begin('far'), true;
    case 'leave': return letGo(), true;
    case 'throw':
      if (run.arm < 0) run.arm = 0;
      return true;
    default: return true; // nothing of chapter 1 answers down here
  }
}
async function lift(): Promise<void> {
  run.busy = true;
  hideHint();
  dark.lampWant = 0.45; // so near the wall it would outshine him
  const whole = await raise(() => {
    run.up = true;
    requestSave();
  });
  run.busy = false;
  dark.lampWant = 1;
  if (!whole) return;
  S.phase = 'play';
  dark.up = 1;
  dark.want = Math.max(dark.want, 0.24);
  cam.yaw = toward(B.pos, ICE) + 0.5 + Math.PI;
  solve(PLATES_KEY);
  run.lost = run.told = 0;
  abilities.ask = false;
  once('raised', SAY.raised);
  once('aim', SAY.aim, () => !dark.on[2]);
  renderGoal();
}
function throwing(rdt: number): void {
  if (run.arm < 0) return;
  const was = run.arm;
  run.arm += rdt;
  B.throwT = run.arm;
  if (was < 0.24 && run.arm >= 0.24) {
    const s = Math.sin(B.face), c = Math.cos(B.face);
    cue('scoop', { level: 0.6 });
    toss(V(B.pos.x + s * 0.7 - c * 0.35, B.pos.y + 1.5, B.pos.z + c * 0.7 + s * 0.35), B.face, (beam) => {
      cue('sandBurst');
      if (beam < 0) return;
      cue('sandGold');
      once('sand', SAY.sand, () => dark.burst > 0);
    });
  }
  if (run.arm < 0.62) return;
  run.arm = -1;
  B.throwT = null;
}

/* ---------- every frame ---------- */
let pinSprite: THREE.Sprite | null = null;
function pin(rdt: number): void {
  const p = run.pin;
  if (!pinSprite) {
    if (!p) return;
    pinSprite = glowSprite('#9fd4ff', 1.5, 0.5);
    darkSet().scene.add(pinSprite);
  }
  if (p && (p.left -= rdt) <= 0) run.pin = null;
  pinSprite.visible = !!p;
  if (!p) return;
  pinSprite.position.set(p.at.x, (p.at.y ?? heightAt(p.at.x, p.at.z)) + 1.5, p.at.z);
  pinSprite.material.opacity = 0.55 * smooth(0, 1.5, p.left) * (0.6 + 0.4 * Math.sin(p.left * 3));
  pinSprite.scale.setScalar(1.3 + 0.04 * Math.hypot(p.at.x - B.pos.x, p.at.z - B.pos.z));
}
/** He runs through a beam: the dust of his boots shows it for a moment. */
function stir(rdt: number): void {
  if (!B.ground || B.moveAmt < 0.5) return void (run.ran = 0);
  for (const w of ['near', 'far'] as const) {
    if (!dark.on[w === 'near' ? 1 : 2]) continue;
    const m = MIRROR[w], a = dark.turn[w], dx = B.pos.x - m.x, dz = B.pos.z - m.z, along = dx * Math.sin(a) + dz * Math.cos(a), side = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
    if (along < 0.6 || along > dark.hit[w].len || side > 1) continue;
    run.ran += rdt;
    dark.burst = Math.max(dark.burst, 2.2);
    if (run.ran > 0.1 && mirrorsOn()) once('sand', SAY.sand, () => dark.burst > 0);
  }
}
/** Somebody stands still in the dark: first one line, then the button to ask her; each step forward takes both away. */
function help(rdt: number, playing: boolean): void {
  if (!playing || run.over || voice.busy || run.busy) return;
  run.lost += rdt * (run.aim ? 0.6 : 1);
  const speed = SETTINGS.hintSpeed === 'soon' ? 0.5 : 1;
  if (run.lost < LOST[Math.min(run.told, LOST.length - 1)]! * speed || !run.seen) return;
  run.lost = 0;
  run.told++;
  abilities.ask = hintCfg.enabled = true;
  if (SETTINGS.hintSpeed !== 'off') ask();
}
/** He goes there by himself, and stands turned to `face`. */
function walk(rdt: number, to: P2, face: number, most: number): void {
  const dx = to.x - B.pos.x, dz = to.z - B.pos.z, d = Math.hypot(dx, dz), v = Math.min(most, d * 3.5);
  if (d > 0.05) B.vel.set((dx / d) * v, 0, (dz / d) * v);
  B.face += apart(d > 0.6 ? Math.atan2(dx, dz) : face, B.face) * (1 - Math.exp(-rdt * 7));
}
const mean: [number, number, number] = [0.26, 0.1, 0.1];
function update(rdt: number): void {
  if (!inDark()) return;
  const playing = S.phase === 'play' && !seqState.id;
  stepShot(rdt);
  if (step.face) {
    const f = step.face, k = Math.min(1, (f.t += rdt) / f.secs);
    dark.face = f.from + (f.to - f.from) * smooth(0, 1, k);
    if (k >= 1) step.face = null;
  }
  if (step.to) walk(rdt, step.to, toward(B.pos, MIRROR.near), 3.2);
  step.light.forEach((l, i) => {
    if (!l) return;
    const k = Math.min(1, (l.t += rdt) / l.secs);
    dark.front[i] = k * (0.55 + 0.45 * k);
    if (k >= 1) (dark.front[i] = 1), (step.light[i] = null);
  });
  if (step.rest > 0 && (step.rest -= rdt) <= 0 && !run.aim && !run.busy) back(1300);
  // how much of the ways hangs in the air: a breath; more while a mirror turns
  const want = step.shown ?? mean, turning = run.aim ? (run.aim === 'near' ? 1 : 2) as number : 9;
  for (let i = 0; i < 3; i++) dark.shown[i]! += ((i === turning ? Math.max(want[i]!, 0.6) : want[i]!) - dark.shown[i]!) * (1 - Math.exp(-rdt * (step.shown && want[i] === 0 ? 3 : 0.9)));
  if (dark.ice >= 0) {
    dark.ice += rdt;
    run.grains -= rdt;
    if (dark.ice > 2.4 && run.grains <= 0) {
      run.grains = 0.35 + 0.9 * Math.random();
      cue('iceGrain', { level: 0.35 + 0.5 * Math.random(), pan: (Math.random() - 0.5) * 0.8 });
    }
  }
  // the lamp comes on where the sun ends
  const below = B.pos.y < SHADOW_ENTRY.y - 0.15;
  if (!run.busy && !mending.on) {
    if (below && dark.lampWant === 0 && playing) {
      dark.lampWant = 1;
      cue('lampClick');
      if (!run.said.down) (craterTone(1, 9), (run.said.down = true));
    } else if (!below && dark.lampWant > 0 && B.pos.y > SHADOW_ENTRY.y + 0.5) dark.lampWant = 0;
  }
  if (playing) {
    if (B.pos.y < FLOOR_Y + 8) once('frost', SAY.frost, () => !run.seen);
    if (onFloor()) once('floor', SAY.floor, () => !run.seen);
    if (onFloor() && B.pos.x > F.L(-13, 0).x) once('up', SAY.lookUp, () => !run.seen);
    if (!run.seen && onFloor() && dist(MIRROR.near) < NEAR.face) void face();
    if (run.plates >= PLATES.length && puzzleState(PLATES_KEY) === 'active' && !run.said.fallen) {
      const l = look(eyes(), dark.beamYaw, MIRROR.far);
      if (l.dist < 6 || (l.lit && l.dist < 11 && Math.abs(l.off) < 0.3)) {
        once('fallen', SAY.fallen, () => !run.busy && !run.up);
        onward(PLATES_KEY);
      }
    }
    if (mirrorsOn() && !dark.on[2]) {
      // from the near mirror he comes back to the other one: no light there yet
      if (dist(MIRROR.near) < 5) run.left = true;
      if (run.left && dist(MIRROR.far) < NEAR.mirror) once('dry', SAY.dry);
    }
    turn(rdt);
    throwing(rdt);
    stir(rdt);
  } else if (run.aim) letGo(false);
  find(rdt);
  stepSand(rdt);
  pin(rdt);
  help(rdt, playing);
  const d = deed();
  setAction(d ? VERB[d] : { verb: null });
}

/* ---------- the chapter ---------- */
function goal(): Goal {
  if (run.over || puzzleState(MIRRORS_KEY) === 'solved') return GOAL.done;
  if (mirrorsOn()) return dark.on[2] > 0 ? GOAL.far : GOAL.near;
  if (!run.seen) return onFloor() ? GOAL.mirror : GOAL.down;
  if (run.plates < PLATES.length) return run.plates ? GOAL.follow(run.plates) : run.spied > 1 ? GOAL.go : GOAL.find;
  return run.said.fallen ? GOAL.raise : GOAL.fallen;
}
/** Where the strip under the sky shows the way to; while he looks for the plates there is only the lit mirror to go by, without a word. */
function toGo(): Turning | 'ice' | null {
  if (!inDark() || seqState.id) return null;
  if (run.over) return 'ice';
  if (mirrorsOn()) {
    if (run.aim === 'near') return run.said.rock ? 'far' : 'ice'; // straight to the ice, until he has seen what stands between
    return run.aim === 'far' ? 'ice' : dark.on[2] > 0 ? 'far' : 'near';
  }
  if (!run.seen) return 'near';
  return run.said.fallen ? 'far' : null;
}
const marker = (): P3 => {
  if (mirrorsOn()) return dark.on[2] > 0 ? MIRROR.far : MIRROR.near;
  if (!run.seen) return MIRROR.near;
  return PLATES[run.plates] ?? MIRROR.far;
};
const third = (): string => (run.plates >= PLATES.length ? HINTS.plates.fallen : HINTS.plates.lines[2]);
const plateLines: [HintLine, HintLine, HintLine] = [() => (run.plates >= PLATES.length ? third() : HINTS.plates.lines[0]), () => (run.plates >= PLATES.length ? third() : HINTS.plates.lines[1]), third];

export function registerDark(): void {
  registerChapter({
    id: 2,
    title: TITLE.chapter,
    order: 'linear',
    puzzles: [
      {
        key: PLATES_KEY, title: TITLE.plates, goal, hints: { lines: plateLines, marker, profile: 'normal' },
        progress: () => run.plates / 3,
        save: () => ({ seen: run.seen, plates: run.plates, up: run.up, said: Object.keys(run.said) }),
        load: (d) => {
          const v = (d ?? {}) as { seen?: boolean; plates?: number; up?: boolean; said?: string[] };
          fresh();
          Object.assign(run, { seen: !!v.seen, plates: Math.max(0, Math.min(PLATES.length, Math.floor(Number(v.plates) || 0))), up: !!v.up });
          for (const k of Array.isArray(v.said) ? v.said : []) run.said[String(k)] = true;
        },
      },
      {
        key: MIRRORS_KEY, title: TITLE.mirrors, goal, hints: { lines: [HINTS.mirrors.lines[0], HINTS.mirrors.lines[1], () => (dark.on[2] > 0 ? HINTS.mirrors.far : HINTS.mirrors.near)], marker, profile: 'normal' },
        progress: () => dark.on[2] / 2,
        save: () => ({ near: dark.turn.near, far: dark.turn.far, linked: run.linked }),
        load: (d) => {
          const v = (d ?? {}) as { near?: number; far?: number; linked?: boolean };
          if (Number.isFinite(v.near)) dark.turn.near = v.near!;
          if (Number.isFinite(v.far)) dark.turn.far = v.far!;
          run.linked = !!v.linked;
        },
      },
    ],
    goal,
    begin: () => {},
    resume: (s) => enter(!s.puzzles[PLATES_KEY]),
    hint: () => null,
    update,
  });
  actHooks.down = press;
  hintOut.showPin = (at, secs) => (run.pin = { at, left: secs });
  // one place at a time, the one he is on his way to; it stays at the edge of the strip while he looks elsewhere
  wayMarks.push(
    { name: () => MARK.near, clamps: true, at: () => (toGo() === 'near' ? MIRROR.near : null) },
    { name: () => MARK.far, clamps: true, at: () => (toGo() === 'far' ? MIRROR.far : null) },
    { name: () => MARK.ice, clamps: true, at: () => (toGo() === 'ice' ? ICE : null) },
  );
}
/** Into the place, as far as one had come. first: from the very beginning. */
function enter(first: boolean): Promise<void> {
  const solved = puzzleState(MIRRORS_KEY) === 'solved', mine = puzzleState(PLATES_KEY) === 'solved';
  if (first) fresh();
  Object.assign(step, { to: null, face: null, glint: 0, rest: 0, light: [null, null, null], shown: solved ? [0.4, 0.4, 0.5] : null });
  setSun(DARK_TAU);
  prepareDark();
  enterDark();
  noSand();
  if (mine) Object.assign(run, { up: true, seen: true, plates: PLATES.length });
  if (first) Object.assign(dark.turn, { near: -1.3, far: 2.4 });
  if (solved || run.linked) dark.turn.near = ANSWER.near;
  if (solved) dark.turn.far = ANSWER.far;
  const won = solved ? 1 : run.linked ? 0.32 : run.up ? 0.24 : 0.06 * run.plates;
  Object.assign(dark, { up: run.up ? 1 : 0, on: [1, 1, solved || run.linked ? 1 : 0], front: [1, 1, 1], shown: [...mean], burst: 0, ice: solved ? 60 : -1, won, want: won, lamp: 0, lampWant: 0, lampTo: null, face: 0 });
  run.over = solved;
  abilities.ask = false;
  const p = first ? START : keepIn(saveCur.save?.bolt.x ?? START.x, saveCur.save?.bolt.z ?? START.z);
  B.pos.set(p.x, heightAt(p.x, p.z), p.z);
  if (first) B.face = START.face;
  B.vel.set(0, 0, 0);
  Object.assign(cam, { fp: false, yaw: B.face + Math.PI, pitch: 0.13, dist: 7.2 });
  OP.cineCam = null;
  OP.snap = true;
  if (!first && B.pos.y < SHADOW_ENTRY.y) craterTone(1, 6);
  IN.camManualT = 0;
  S.phase = 'play';
  if (run.up && !mine) solve(PLATES_KEY); // the page was closed in the breath between the last blow and its reward
  renderGoal();
  if (first) return arrive();
  return !solved && run.linked && Math.abs(apart(dark.turn.far, ANSWER.far)) < 1e-6 ? finale() : Promise.resolve();
}
/** For the tests and the films. */
export const visit = { run, step, finale, face, begin, letGo, press, deed, goal, lift };
