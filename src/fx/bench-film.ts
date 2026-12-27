// The first of a tool is made at the workbench, as a short scene to watch: his wrench shapes it piece by piece, he takes it up, puts
// it on, and tries it once. This is the runner; what happens is the list in config/craft.ts, the sums are in craft-score.ts, the piece
// is bench-piece.ts, his pose the one in which he mends the ship (actors/bolt-mend.ts). It only shows what already counts: whoever
// leaves has the tool on him at once. fx/bench-work.ts starts it, game/bench.ts takes the page away and gives the view.
import * as THREE from 'three';
import { CRAFT, type Craft, type P3, type Step } from '../config/craft';
import type { ToolId } from '../config/tools';
import { B, palmOf } from '../actors/bolt';
import { seatOf, wear, wornAt } from '../actors/bolt-gear';
import { newMending } from '../actors/bolt-mend';
import { landed, overTray, tuck } from '../actors/bolt-load';
import { inHand, overRake } from '../actors/bolt-rake';
import { cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { IRON_FEEL } from '../config/tuning';
import { THROW } from '../config/throwing';
import { placeRake, rakeable } from '../game/raking';
import { showThrow } from '../game/throwing';
import { iron } from '../game/iron';
import { reduced } from '../game/state';
import { OUT, onBench } from '../world/bench';
import { ironLeft } from '../world/iron-dug';
import { heightAt } from '../world/terrain';
import { dropPiece, hasPiece, shapePiece, takePiece } from './bench-piece';
import { glint } from './bench-glint';
import { fly } from './grains';
import { hammer, isBlow, lengthOf, momentsOf, share, stepOf, viewAt, wayAt } from './craft-score';

interface Film {
  id: ToolId;
  c: Craft;
  at: readonly number[];
  t: number;
  /** steps that have begun */
  n: number;
  /** the wrench's fall was ordered for this blow already */
  ordered: number;
  /** the piece is on him */
  on: boolean;
  /** where he walks: his heading beside straight outwards */
  aside: number;
  mesh: ReturnType<typeof takePiece>;
  /** what the next picture shows of the piece, reckoned with the pose he will have in it */
  next: Pose | null;
  /** its place in his own frame when he took it up, and as he showed it */
  took: Pose | null;
  /** grains owed */
  due: number;
}
interface Pose {
  p: THREE.Vector3;
  q: THREE.Quaternion;
}
let film: Film | null = null;
export const filming = (): ToolId | null => film?.id ?? null;
/** There is a scene for it. */
export const canFilm = (id: ToolId): boolean => !!CRAFT[id] && hasPiece(id);
/** What the tests see. */
export const filmState = (): { id: ToolId; t: number; n: number; on: boolean; of: number } | null => film && { id: film.id, t: film.t, n: film.n, on: film.on, of: lengthOf(film.c) };

const M = { ...newMending(), aside: true };
const v = V(0, 0, 0), w = V(0, 0, 0), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), UP = V(0, 1, 0), ONE = V(1, 1, 1);
const yaw = new THREE.Quaternion(), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), e = new THREE.Euler();
const set = (o: THREE.Vector3, p: P3): THREE.Vector3 => o.set(p[0], p[1], p[2]);
/** A place of the bench's frame, in the world. */
const bench = (p: P3, o: THREE.Vector3): THREE.Vector3 => onBench(set(o, p));

/** Out along the darkest way: at the first tool the sand lies there untouched, or he has dug here and there. */
function darkest(far: number): number {
  let best = 0, most = -1;
  for (const a of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4]) {
    let n = 0;
    for (let d = 1.6; d < 1.5 + far + 0.6; d += 0.3) for (const s of [-0.25, 0.25]) {
      const h = OUT.a + a, o = bench([0, 0, 1.5], w), x = o.x + Math.sin(h) * (d - 1.2) + Math.cos(h) * s, z = o.z + Math.cos(h) * (d - 1.2) - Math.sin(h) * s;
      if (ironLeft(x, z) && rakeable(x, z)) n++;
    }
    if (n > most + 0.5) (most = n), (best = a);
  }
  return best;
}
export function startFilm(id: ToolId): void {
  const c = CRAFT[id]!, walk = stepOf(c, 'walk');
  film = { id, c, at: momentsOf(c), t: 0, n: 0, ordered: -1, on: false, aside: walk ? darkest(walk.s.far!) : 0, mesh: takePiece(id), next: null, took: null, due: 0 };
  B.proud = false;
  Object.assign(M, { work: 0, raise: 1, grip: 0, twist: 0, crouch: 0, high: 0, dip: 0, cut: false, look: [0.3, 0] });
  M.palm = V(0, 0, 0);
  tuck.on = id === 'basket';
  shapePiece(c, film.at, 0, 0);
  lies(film, { p: film.mesh.position, q: film.mesh.quaternion });
}
/** Where the grains for it come down. */
export const filmAt = (id: ToolId, o: THREE.Vector3): THREE.Vector3 => bench(CRAFT[id]!.lie.at, o);
/** Where it is seen from as it begins. */
export function firstView(id: ToolId, view: { pos: THREE.Vector3; look: THREE.Vector3 }): void {
  bench(CRAFT[id]!.view.eye, view.pos);
  bench(CRAFT[id]!.view.look, view.look);
}
/** On the table. */
const benchQ = new THREE.Quaternion().setFromAxisAngle(UP, OUT.a);
function lies(f: Film, o: Pose): Pose {
  const { at, yaw: a, flip, mid } = f.c.lie;
  bench(at, o.p);
  o.q.setFromEuler(e.set(0, a, flip ? Math.PI : 0, 'YXZ')).premultiply(benchQ);
  if (mid) o.p.sub(set(Z, mid).applyQuaternion(o.q));
  return o;
}

/* ---------- its moments ---------- */
function sounds(s: Step, at: number): void {
  const hz = note(s.note ?? 'D5');
  if (s.do === 'ton') (cue('tonk', { level: 0.32, at }), cue('tapIron', { hz, level: 0.95, at }));
  if (s.do === 'ten') cue('tapIron', { hz, level: 1.15, at });
  if (s.do === 'kan') (cue('tapIron', { hz, level: 1.3, at }), cue('snapOn', { level: 0.7, at: at + 0.02 }));
}
/** A point of the piece as it lies on the table, in the world. */
const onPiece = (f: Film, p: P3, o: THREE.Vector3): THREE.Vector3 => f.mesh.localToWorld(set(o, p));
function begins(f: Film, s: Step): void {
  if (isBlow(s.do)) {
    glint(onPiece(f, s.aim!, v), s.do === 'kan' ? 11 : s.do === 'ton' ? 8 : 5, s.do === 'kan' ? 0.35 : 0.2);
    return;
  }
  if (s.do === 'lift') cue('ratchet', { at: 0.12 }), cue('toolDone', { at: 0.62 });
  if (s.do === 'hop') cue('toolDone', { at: 0.1 });
  if (s.do === 'toss') cue('throwDraw'), cue('toolDone', { at: 1.6 });
  if (s.do === 'draw') cue('ironSift');
}
/** What goes on for a while: k 0..1 of it, was: with the picture before. */
function goesOn(f: Film, s: Step, u: number, was: number, dt: number): void {
  const k = u / s.secs!, before = was / s.secs!;
  if (s.do === 'hop' && k < 1.6) {
    // the lamps on it run through once
    const n = IRON_FEEL.lamps, i = Math.floor(k * n);
    if (i !== Math.floor(before * n) && i < n) landed(i, 0.3);
    if (iron.back >= 1 && was < 0.05) for (let i = 0; i < 10; i++) fly({ from: v.copy(B.pos).setY(B.pos.y + 1.6 + 0.3 * Math.random()), to: (o) => void overTray(o), secs: 0.3 + 0.03 * i, arc: 0.45, size: 0.05 });
    if (!reduced()) B.pos.y += 0.2 * 4 * Math.max(0, Math.min(1, k)) * (1 - Math.min(1, k));
  }
  if (s.do === 'toss') {
    B.throwT = u < THROW.end ? u : null;
    if (u >= THROW.letGo && was < THROW.letGo) showThrow(s.secs! - THROW.letGo);
  }
  if (s.do === 'draw' && k < 1) {
    const n = reduced() ? 8 : 26;
    for (f.due += dt * n; f.due >= 1; f.due--) {
      const side = Math.random() < 0.5 ? 1 : -1, a = OUT.a + f.aside, d = 0.3 + 1.1 * Math.random(), l = side * (0.75 + 0.75 * Math.random()), x = B.pos.x + Math.sin(a) * (d - 1.4) + Math.cos(a) * l, z = B.pos.z + Math.cos(a) * (d - 1.4) - Math.sin(a) * l;
      fly({ from: v.set(x, heightAt(x, z) + 0.03, z), to: (o) => void (overRake(o).y -= 0.15), secs: 0.45 + 0.2 * Math.random(), arc: 0.3, size: 0.065, lit: 0.9 });
    }
  }
}
/** It is on him from now on. */
function putOn(f: Film, quiet: boolean): void {
  if (f.on) return;
  f.on = true;
  f.next = null;
  dropPiece();
  inHand.on = false;
  if (f.id === 'width') placeRake();
  tuck.on = false;
  wear(f.id, !quiet, true);
  if (quiet) return;
  cue('snapOn');
  if (f.id === 'width') cue('rakeOpen', { level: 0.7, at: 0.03 });
  if (f.id === 'basket') landed(-1, 1);
  glint(wornAt(f.id, v), 10, 0.2);
}

/* ---------- what is seen ---------- */
/** From the world into his own frame, as he will stand in the next picture. */
const own = (): THREE.Matrix4 => inv.copy(m4.compose(B.pos, yaw.setFromAxisAngle(UP, B.face), ONE)).invert();
/** How the piece is held: its head beyond his hand, its flat side as level as it can be. */
function heldPose(s: Step, turn: number): Pose {
  const { at, along, roll = 0 } = s.held!;
  set(Z, along).normalize();
  Y.copy(UP).addScaledVector(Z, -Z.y).normalize();
  X.crossVectors(Y, Z);
  const q = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(X, Y, Z)).multiply(new THREE.Quaternion().setFromAxisAngle(v.set(0, 0, 1), roll + turn));
  return { p: set(V(0, 0, 0), at), q };
}
const HANDLE = 0.92, HOOK = V(0, 0.34, 0.02);
/** The rake: from the table into his hand, over his shoulder, and down to the ground behind him. */
function rakeWay(f: Film, t: number): void {
  const lift = stepOf(f.c, 'lift')!, hang = stepOf(f.c, 'hang')!, k = smooth(0, 1, share(lift, t)), h = share(hang, t);
  if (t < lift.at) return;
  const I = own();
  if (!f.took) {
    const o = lies(f, { p: V(0, 0, 0), q: new THREE.Quaternion() });
    f.took = { p: o.p.applyMatrix4(I), q: o.q.premultiply(yaw.clone().invert()) };
  }
  // he shows it, turning it a little in the light
  const after = Math.max(0, t - lift.at - lift.s.secs!), show = heldPose(lift.s, 0.3 * Math.sin(1.7 * Math.min(after, 1.2)) * (1 - h)), len = 0.12 + (HANDLE - 0.12) * smooth(0.25, 0.8, share(lift, t));
  // what is held is the end of its handle: the head lies beyond it
  const palm = show.p, head = v.copy(HOOK).setZ(HOOK.z + len).applyQuaternion(show.q).negate().add(palm).clone();
  const p = f.took.p.clone().lerp(head, k), q = f.took.q.clone().slerp(show.q, k);
  p.y += 0.25 * Math.sin(Math.PI * k);
  p.x -= 0.8 * Math.sin(Math.PI * k); // past his face, not before it
  if (h > 0) {
    const u = smooth(0, 1, h), over = V(-0.3, 2.75, -0.35), end = V(0, heightAt(B.pos.x - Math.sin(B.face) * 1.15, B.pos.z - Math.cos(B.face) * 1.15) - B.pos.y, -1.15), i = 1 - u;
    p.multiplyScalar(i * i).addScaledVector(over, 2 * i * u).addScaledVector(end, u * u);
    q.slerp(new THREE.Quaternion(), smooth(0.1, 1, u));
  }
  f.next = { p: p.applyMatrix4(inv.invert()), q: q.premultiply(yaw), };
  // his hand goes along the handle, and lets go when it is over his shoulder
  const grip = v.copy(HOOK).setZ(HOOK.z + len * 0.93).applyQuaternion(f.next.q).add(f.next.p).applyMatrix4(own());
  M.palm!.lerp(grip, t < lift.at + 0.2 ? smooth(0, 0.2, t - lift.at) : 1);
  M.grip = 1 - smooth(0.5, 0.8, h);
  M.palmDir.set(-0.1, 0.9, 0.35);
  inHand.on = share(lift, t) > 0.2;
}
/** All the others: from the table straight to their place on him, over a small arc. This is for the picture he stands in now. */
const seat: Pose = { p: V(0, 0, 0), q: new THREE.Quaternion() };
function fit(f: Film): void {
  const hang = stepOf(f.c, 'hang'), k = share(hang, f.t);
  if (!hang || f.id === 'width' || f.t < hang.at) return;
  own();
  if (!f.took) f.took = { p: f.mesh.position.clone().applyMatrix4(inv), q: f.mesh.quaternion.clone().premultiply(yaw.clone().invert()) };
  seatOf(f.id, seat.p, seat.q);
  const u = smooth(0, 1, k), u2 = smooth(0.1, 0.9, k);
  f.mesh.position.copy(f.took.p).applyMatrix4(m4).lerp(seat.p, u).y += (hang.s.far ?? 0) * Math.sin(Math.PI * u);
  f.mesh.quaternion.copy(f.took.q).premultiply(yaw).slerp(seat.q, u2);
  f.mesh.updateMatrixWorld();
  const { grab, arm } = hang.s;
  if (arm) M.palm!.lerp(set(v, arm), 0.3), M.palmDir.set(0, 0.1, 1);
  if (grab) M.palm!.copy(f.mesh.localToWorld(set(v, grab)).applyMatrix4(inv)), (M.grip = 1 - smooth(0.35, 0.7, k));
}
/** Shows what was reckoned with the last picture: he has come to that pose with this one. */
function apply(f: Film): void {
  if (f.on) return;
  fit(f);
  const n = f.next;
  if (!n) return;
  f.mesh.position.copy(n.p);
  f.mesh.quaternion.copy(n.q);
  if (!inHand.on) return;
  inHand.from.copy(HOOK).applyQuaternion(n.q).add(n.p);
  const hang = share(stepOf(f.c, 'hang'), f.t);
  palmOf(inHand.to);
  wornAt('width', w).y -= 0.1;
  inHand.to.lerp(w, smooth(0.35, 0.75, hang));
}
/** One frame. True when it is over. view: where it is seen from. */
export function stepFilm(dt: number, view: { pos: THREE.Vector3; look: THREE.Vector3 }): boolean {
  const f = film;
  if (!f) return true;
  apply(f);
  const { c, at } = f, still = reduced();
  f.t += dt;
  const t = f.t;
  for (; f.n < c.steps.length && at[f.n]! <= t; f.n++) begins(f, c.steps[f.n]!);
  // the sounds are ordered while the wrench falls, so that they meet the blow
  for (let i = Math.max(f.n, f.ordered + 1); i < c.steps.length && at[i]! - t < 0.12; i++) (f.ordered = i), sounds(c.steps[i]!, Math.max(0, at[i]! - t));
  if (f.ordered < f.n - 1) for (let i = f.ordered + 1; i < f.n; i++) (f.ordered = i), sounds(c.steps[i]!, 0);
  // where he is
  const way = wayAt(c, at, t), h = OUT.a + f.aside, from = bench([0, 0, 1.5], w), x = B.pos.x, z = B.pos.z;
  B.pos.set(from.x + Math.sin(h) * way.out, 0, from.z + Math.cos(h) * way.out);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  c.steps.forEach((s, i) => s.secs && t >= at[i]! && goesOn(f, s, t - at[i]!, t - dt - at[i]!, dt));
  if (way.out > 0) B.vel.set((B.pos.x - x) / Math.max(dt, 1e-3), 0, (B.pos.z - z) / Math.max(dt, 1e-3)).clampLength(0, 4);
  else B.vel.set(0, 0, 0);
  B.moveAmt = Math.min(1, Math.hypot(B.vel.x, B.vel.z) / 7);
  B.face = OUT.a + way.turned + f.aside * smooth(Math.PI, 0, Math.abs(way.turned));
  // the wrench on the piece
  const k = hammer(c, at, t), I = own();
  if (!f.on) shapePiece(c, at, t, smooth(0.1, 0.55, t));
  onPiece(f, c.steps[k.next]!.aim ?? [0, 0, 0], v).applyMatrix4(I);
  M.aim.lerp(v, dt > 0.1 || k.raise > 0.98 || k.n === 0 ? 1 : 1 - Math.exp(-22 * dt));
  M.dir.set(-0.35, -0.42, 1);
  M.work = k.work;
  M.raise = k.raise;
  M.grip = smooth(0.1, 0.4, t);
  bench(c.palm, v).applyMatrix4(I);
  if (!f.took) M.palm!.copy(v), M.palmDir.set(0.1, -0.35, 1);
  if (!f.on && f.id === 'width') rakeWay(f, t);
  if (f.on) M.grip = Math.max(0, M.grip - dt / 0.2);
  // his eyes: on what he does, on what he has made, and then where he goes
  const see = f.on ? null : f.next ? v.copy(f.next.p) : onPiece(f, [0, 0.2, 0], v), hang = stepOf(c, 'hang');
  if (see && share(hang, t) < 0.3) {
    see.applyMatrix4(own());
    M.look = [Math.max(-0.55, Math.min(0.5, -Math.atan2(see.y - 1.55, Math.hypot(see.x, see.z)))), Math.max(-0.9, Math.min(0.9, Math.atan2(see.x, see.z)))];
  } else M.look = [0.05, 0];
  B.mend = M;
  B.work = null;
  B.proud = k.work < 0.1 && f.next !== null && share(hang, t) < 0.2;
  if (hang && t >= hang.at + hang.s.secs!) putOn(f, false);
  // the view
  const s = viewAt(c, at, t, still);
  bench(s.eye, view.pos);
  view.pos.y = Math.max(view.pos.y, heightAt(view.pos.x, view.pos.z) + 0.35);
  bench(s.look, view.look);
  return t >= lengthOf(c);
}
/** It is over, or he has been called away: the tool is on him, nothing of the scene stays. */
export function endFilm(): void {
  const f = film;
  if (!f) return;
  film = null;
  putOn(f, true);
  inHand.on = false;
  dropPiece();
  if (B.mend === M) B.mend = null;
  M.grip = M.work = 0;
  B.proud = false;
  B.throwT = null;
  B.vel.set(0, 0, 0);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
}
