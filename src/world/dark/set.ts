// The dark crater as a stage of its own (render/stage.ts): while it is on, the plain is not drawn at all. Bolt, the camera, his
// footprints and the dust he throws up come over into it and go back afterwards. The rest of the game talks to `dark` and to the few
// functions below. In every frame, after the hands and before the picture, light.ts follows the light anew, and all of what it finds
// is written into the shaders at once (shade.ts): no beam here ever has "come so far".
import * as THREE from 'three';
import { DARK_TAU } from '../../config/ch2-dark';
import { angLerp, lerp, smooth } from '../../core/math';
import { V, col, glowSprite } from '../../core/three-helpers';
import { cam } from '../../camera/state';
import { B, bolt, boltRoot } from '../../actors/bolt';
import { OP } from '../../game/state';
import { camera, flash, getRenderer, scene as plain } from '../../render/renderer';
import type { Look } from '../../render/post';
import type { Stage } from '../../render/stage';
import { comeOut, goInto, isIn } from '../into-place';
import { heightAt } from '../terrain';
import { contacts } from '../terrain/mesh-material';
import { sunAt } from '../sky';
import { prepareDark } from '../../audio/sfx';
import { prints } from '../../fx/ground-marks';
import { dust, sparks } from '../../fx/particles';
import { apart as turnBy, normalOf } from './beams';
import { START, at, march, solveLight, type Lit, type LightState } from './light';
import { BLADES, DOWN, ORIGIN, PLAN, RAD, ROCKS, alongWay, azOf, azOfFace, faceOf, flat, fromWorld, goesDown, ROWS, groundAt, warmGround, inIce, isDown, keepByGlass, keepFeet, slips, toWorld, worldGround, type Down, type P3, type Point } from './plan';
import { darkMaterial, groundGeometry } from './ground';
import { freshFrost, horizon, lift, lookRound, sendTrace, trace } from './globe';
import { BEAMS, DEEP, POOLS, STAR, U, groundTile } from './shade';
import { darkSky } from './sky';
import { darkHome, dropHome } from './home';
import { GLOW, HEAP, darkThings, type Mirror, type Things } from './things';
import { oldGroove } from './old-groove';
import { rides, hideLoad } from './on-back';
import { air, darkAir } from './air';

const P = PLAN;

/** Everything about the place that changes. Whoever writes here sees it in the next picture. */
export const dark = {
  /** how the mirrors and the globe stand */
  light: START() as LightState,
  /** what the light does with it (written here) */
  lit: null as Lit | null,
  /** the way the globe's cage is turned (degrees) */
  cage: 20,
  /** 0..1: how much of the snow is gone in which C stands */
  free: 0,
  /** 0..1: light lies on that snow right now, and how strongly */
  warm: 0,
  /** on his back */
  carried: null as 'c' | 'g' | null,
  /** the mirror a hand is on: its light shows more clearly */
  hand: null as 'A' | 'B' | 'C' | 'G' | null,
  /** what a hand on a glass does in every step, before anything is drawn (chapters/ch2/dark/visit.ts); true: he is moved by it */
  work: null as ((dt: number) => boolean) | null,
  /** s that thrown sand or the dust of his boots still flies in the beams */
  burst: 0,
  /** the great light: s since all seven stood lit in the last scene (-1: not yet) */
  great: -1,
  /** his lamp: 0..1 */
  lamp: 0,
  lampWant: 0,
  /** where it points now (written here, rad) */
  beamYaw: 0,
  /** he can see his face in a glass right now (written here); off: no such thing now */
  sees: false,
  noFace: false,
  /** 0..1: while his shadow is looked at the shining glass of the small mirror, which stands before the same wall, is calm */
  calm: 0,
  /** the last scene: he stands in nobody's light */
  aside: false,
  /** all seven have woken and the last scene is over: from then on he puts none of them out by walking there */
  done: false,
  /** C rocks in its frost, s since he pulled (-1: no) */
  pull: -1,
  /** the first time he lifts C: 0 where it stands .. 1 on his back (-1: not) */
  lift: -1,
  /** s since he has come down the dust (written here, no further than 4); his own hand has been on the view since */
  landed: 4,
  ownView: false,
  /** what he stands still at: the view goes aside, so that he does not hide it */
  beside: null as 'C' | 'G' | null,
  /** 0..1: how near the light of the upper mirror lies to the great one, while a hand turns it: that one's glint grows */
  close: 0,
  /** he goes down the dust or the smooth ice */
  down: null as Down | null,
  /** he has tried to go up the smooth ice and slips back */
  slip: false,
  /** how bright the dark is: 0, 1 (as designed), 2 */
  bright: 1 as 0 | 1 | 2,
};
/** The dark in three steps: stars, the deep colour, the light on him, the eye. */
const BRIGHT = [{ star: 0.62, deep: 0.7, on: 0.8, eye: 1.0 }, { star: 1, deep: 1, on: 1, eye: 1.12 }, { star: 1.9, deep: 1.7, on: 1.35, eye: 1.3 }] as const;
/** At once, also while the game stands still: the pause menu shows it behind itself. */
export function setBright(k: 0 | 1 | 2): void {
  const b = BRIGHT[k];
  dark.bright = k;
  U.uStar.value.setRGB(...STAR).multiplyScalar(b.star);
  U.uDeep.value.setRGB(...DEEP).multiplyScalar(b.deep);
  if (set) set.look.exposure = b.eye * eye.k;
}
/** The eye gets used to much light: k over the exposure of the step. */
const eye = { k: 1 };

export interface DarkSet extends Stage {
  glasses(rdt: number): void;
  things: Things;
  /** what is left to do before the first picture (prepareCrater) */
  warm(): Generator<void>;
  air: ReturnType<typeof darkAir>;
}
let set: DarkSet | null = null, work: Generator<void, DarkSet> | null = null;
/** The set; whatever of it is not built yet is built now. */
export function darkSet(): DarkSet {
  while (!set) step();
  return set;
}
/** One step of the building; true: it stands. */
function step(): boolean {
  if (set) return true;
  const r = (work ??= build()).next();
  if (!r.done) return false;
  work = null;
  set = r.value;
  return true;
}
/** The glasses turned at once, before he and the eye go after them. */
export const poseGlasses = (rdt: number): void => darkSet().glasses(rdt);
export const inDark = (): boolean => isIn(set);
/** What goes with him into the set (world/into-place.ts). */
const guests = (): THREE.Object3D[] => [boltRoot, dust.obj, sparks.obj, prints];
/** Bolt in the plan. */
export const him = (): Point => ({ ...fromWorld(B.pos.x, B.pos.z), h: B.pos.y - ORIGIN.y });

const sunDir = V(0, 0, 0), lampAt = V(0, 0, 0), lampDir = V(0, 0, 1), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), Z = V(0, 0, 1), q = new THREE.Quaternion();
let lampYaw = 0, clock = 0, last = '';
/** a way of the light as a direction in the world */
const wayOf = (az: number, slope: number): P3 => {
  const l = Math.hypot(1, slope);
  return { x: Math.sin(az * RAD) / l, y: slope / l, z: -Math.cos(az * RAD) / l };
};
/** What he carries goes with him, and the light sees where he stands. */
function follow(): void {
  const s = dark.light, p = him(), az = azOfFace(B.face);
  s.him = dark.aside || dark.done || dark.hand ? null : p; // with a hand on a glass he keeps out of its light
  s.C.on = dark.carried === 'c';
  s.G.on = dark.carried === 'g';
  if (s.C.on) (s.C.u = p.u), (s.C.v = p.v), (s.C.az = az);
  if (s.G.on) (s.G.u = p.u - Math.sin(az * RAD) * 0.25), (s.G.v = p.v - Math.cos(az * RAD) * 0.25), (s.G.h = p.h + P.G.carried);
}
/** The light as it stands now; worked out only when something has moved. */
export function solve(): Lit {
  follow();
  const s = dark.light, p = him(), n = (x: number): string => x.toFixed(3), key = [s.A.az, s.A.slope, s.B.az, s.C.u, s.C.v, s.C.az, s.G.u, s.G.v, s.G.h, p.u, p.v, p.h, +(dark.aside || dark.done || !!dark.hand)].map(n).join() + dark.carried;
  if (key !== last || !dark.lit) (last = key), (dark.lit = solveLight(s));
  return dark.lit;
}
/** Something was changed from outside (a save, a test). */
export const anew = (): void => void (last = '');

function* build(): Generator<void, DarkSet> {
  const scene = new THREE.Scene();
  sunDir.copy(sunAt(DARK_TAU));
  for (let j = 0; j < ROWS; j += 3) warmGround(j, j + 3), yield;
  U.uTile.value = yield* groundTile();
  U.uSunDir.value.copy(sunDir);
  U.uHorizon.value = horizon;
  U.uTrace.value = trace;
  const middle = toWorld({ ...P.flower, h: DOWN + 2.4 });
  U.uIce.value.set(middle.x, middle.y, middle.z, 0.42);
  const ground = new THREE.Mesh(yield* groundGeometry(sunDir), darkMaterial());
  ground.frustumCulled = false;
  yield;
  const things = yield* darkThings();
  yield;
  const a = darkAir();
  yield;
  const sky = darkSky();
  yield;
  const groove = yield* oldGroove();
  yield;
  const home = yield* darkHome();
  yield;
  scene.add(ground, things.group, sky, home.group, groove, a.motes, a.shafts, a.cone, a.steam);

  // Bolt's own lights: starlight, a cool edge from behind that keeps his outline, what his lamp and the mirrors throw back, a beam he stands in, the globe
  const hemi = new THREE.HemisphereLight(col('#7f8fe0'), col('#2b2a55'), 0.42), edge = new THREE.DirectionalLight(col('#9db4ff'), 1.5);
  const back = new THREE.PointLight(col('#ffb66b'), 0, 16, 1.4), own = new THREE.PointLight(col('#ffcf96'), 0, 5, 1.6), sun = new THREE.DirectionalLight(col('#ffb05c'), 0), ice = new THREE.PointLight(col('#a8dcff'), 0, 30, 1.2), ball = new THREE.PointLight(col('#ffdcae'), 0, 40, 1.3);
  scene.add(hemi, edge, edge.target, back, own, sun, sun.target, ice, ball);
  scene.environmentIntensity = 0.16;
  const lens = glowSprite('#ffdcae', 0.55, 0.9);
  scene.add(lens);
  // glass in the dark still holds a star: from afar what stood in the light can be found again without it
  const star = [glowSprite('#bcd0ff', 1, 0), glowSprite('#bcd0ff', 1, 0), glowSprite('#bcd0ff', 1, 0)];
  scene.add(...star);
  // the snow round C while light lies on it: it glitters
  const melt = Array.from({ length: 5 }, () => ({ s: glowSprite('#ffe6c0', 0.3, 0), t: 1 }));
  scene.add(...melt.map((m) => m.s));

  const look: Look = { exposure: 1.12, amber: 0, bloom: 0.42, bloomThreshold: 0.85 };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  /** no roll: its lower edge stays level. soft: a glass that gets its light all at once does not jerk */
  const turnTo = (m: Mirror, n: P3, soft = 1): void => {
    m.plate.quaternion.slerp(q.setFromEuler(euler.set(-Math.asin(n.y), Math.atan2(n.x, n.z), 0)), soft);
    tmp.set(0, 0, 1).applyQuaternion(m.plate.quaternion);
    m.neck.rotation.y = Math.atan2(tmp.x, tmp.z);
  };
  const toSun = { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z }, face = faceIn(things.B, scene, [hemi, edge, back, own, sun, ice, ball]), faceC = faceIn(things.C, scene, []);
  yield;
  const glow = GLOW.value, blade = BLADES.map(() => 0);
  let vein = 0;

  let posed = false, wasAll = false;
  const m0 = new THREE.Quaternion();
  /** The glasses as they stand to the light. Once a frame: before he moves, while his hand is on one of them. */
  function glasses(rdt: number): void {
    const s = dark.light, lit = solve(), legs = lit.legs, from: Partial<Record<string, P3>> = {}, into: Partial<Record<string, P3>> = {};
    for (const l of legs) (from[l.self] = wayOf(l.az, l.slope)), (into[l.on] = wayOf(l.az, l.slope));
    // ---- the glasses
    turnTo(things.A, normalOf(toSun, wayOf(s.A.az, s.A.slope)));
    things.A.lit.value = 1;
    const soft = 1 - Math.exp(-rdt * 14);
    turnTo(things.B, into.B ? normalOf(into.B, from.B ?? wayOf(s.B.az, 0)) : wayOf(s.B.az, 0), into.B && dark.hand !== 'B' ? 1 : soft);
    things.B.lit.value = lit.on.has('B') ? 1 : 0;
    const c = things.C, onBack = dark.carried === 'c', sC = Math.sin(B.face), cC = Math.cos(B.face), rock = dark.pull >= 0 ? Math.sin(dark.pull * 11) * 0.13 * Math.exp(-dark.pull * 2) : 0;
    // on his back it stands on the rim of his basket, however large that is; the light knows nothing of it
    const behind = 0.46 + rides().out, onHim = B.pos.y + P.C.carried - P.C.h + rides().up;
    if (onBack) c.root.position.set(B.pos.x - sC * behind, onHim, B.pos.z - cC * behind);
    else {
      const w = toWorld(at(s.C, groundAt(s.C.u, s.C.v)));
      c.root.position.set(w.x, w.y, w.z);
    }
    // the snow has pressed it a little aside; as it goes, the mirror comes upright. Held in it, it stands as the light of B will find it
    const lean = 0.12 * (1 - smooth(0.75, 1, dark.free));
    c.root.rotation.set(rock + lean * 0.5, 0, rock * 0.7 + lean);
    if (dark.lift >= 0 && !onBack) {
      // up beside his right shoulder and round behind him, as one slings a heavy thing on
      const k = dark.lift, p = c.root.position, dx = p.x - B.pos.x, dz = p.z - B.pos.z, a0 = turnBy(Math.atan2(dx, dz), B.face), end = -Math.PI, a = B.face + lerp(a0 > 0.6 ? a0 - 2 * Math.PI : a0, end, k), far = lerp(Math.hypot(dx, dz), behind, k) + 0.12 * Math.sin(Math.PI * k);
      p.set(B.pos.x + Math.sin(a) * far, lerp(p.y, onHim, smooth(0, 0.7, k)) + 0.18 * Math.sin(Math.PI * k), B.pos.z + Math.cos(a) * far);
      turnTo(c, wayOf(s.C.az, 0));
      m0.copy(c.plate.quaternion);
      turnTo(c, { x: -sC, y: 0.1, z: -cC });
      c.plate.quaternion.copy(m0.slerp(c.plate.quaternion, smooth(0.15, 0.95, k)));
      tmp.set(0, 0, 1).applyQuaternion(c.plate.quaternion);
      c.neck.rotation.y = Math.atan2(tmp.x, tmp.z);
      return;
    }
    turnTo(c, onBack ? { x: -sC, y: 0.1, z: -cC } : into.C ? normalOf(into.C, from.C ?? wayOf(s.C.az, 0)) : dark.free < 1 ? normalOf(wayOf(azOf(P.B, s.C), 0), wayOf(s.C.az, 0)) : wayOf(s.C.az, 0), onBack ? 1 : soft);
    c.lit.value = lit.on.has('C') ? 1 - 0.7 * dark.calm : 0;
  }
  function light(rdt: number): void {
    const s = dark.light, lit = solve(), legs = lit.legs;
    if (!posed) glasses(rdt);
    posed = false;
    const left = 1 - dark.free;
    things.heap.visible = left > 0.004;
    things.heap.scale.set(0.42 + 0.58 * left ** 0.7, Math.max(0.03, left), 0.42 + 0.58 * left ** 0.7);
    if (dark.warm > 0) lift(things.heap.position.x, things.heap.position.z, 0.9 + 1.1 * dark.free, rdt * (0.4 + 2 * dark.warm));
    for (const m of melt) {
      m.t += rdt / 0.45;
      if (m.t >= 1 && dark.warm > 0 && Math.random() < rdt * (5 + 30 * dark.warm)) {
        const a = Math.random() * 6.283, x = Math.sqrt(Math.random()) * 0.9, k = things.heap.scale;
        m.t = 0;
        m.s.position.copy(things.heap.position).add(tmp.set(Math.sin(a) * x * HEAP.wide * k.x, HEAP.high * (1 - x * x) ** 1.35 * k.y + 0.05, Math.cos(a) * x * HEAP.wide * k.z));
      }
      m.s.visible = m.t < 1;
      m.s.material.opacity = Math.sin(Math.PI * Math.min(1, m.t)) * (0.35 + 0.6 * dark.warm);
      m.s.scale.setScalar(0.16 + 0.24 * dark.warm);
    }
    // ---- the globe: a lamp to all sides. His own lamp on it is light too, a little
    const g = things.G, w = toWorld(s.G), sunlit = lit.on.has('G');
    const slung = dark.carried === 'g' ? rides() : null;
    g.root.position.set(w.x - (slung ? Math.sin(B.face) * slung.out : 0), w.y + (slung?.up ?? 0), w.z - (slung ? Math.cos(B.face) * slung.out : 0));
    g.cage.rotation.y = faceOf(dark.carried !== 'g' ? dark.cage : azOfFace(B.face));
    g.legs.visible = dark.carried !== 'g';
    tmp.set(w.x, w.y, w.z).sub(lampAt);
    const far = tmp.length(), lamplit = dark.lamp * (dark.carried === 'g' ? 0.05 : 0.15 * smooth(0.86, 0.97, tmp.normalize().dot(lampDir)) * (1 - smooth(9, 15, far)));
    const k = sunlit ? 1 : lamplit;
    if (k > 0.001) lookRound(s.G, sunlit ? 0.04 : 0.3); // a glimmer throws no shadow anybody could measure
    U.uGlobe.value.set(w.x, w.y, w.z, k);
    U.uCage.value.set(((-g.cage.rotation.y / (2 * Math.PI)) % 1) + 1, lit.all ? 1 : 0);
    g.halo.material.opacity = (lit.all ? 0.4 : 0.75) * k;
    g.halo.scale.setScalar(1.1 + 2.6 * k);
    ball.position.copy(g.root.position);
    ball.intensity = k * (dark.carried === 'g' ? 1.4 : lit.all ? 7 : 22);
    // his own shadow stands on the walls, but not while the light is over his head
    U.uHim.value.set(B.pos.x, B.pos.y, B.pos.z, dark.carried === 'g' ? 0 : 1);
    U.uHail.value = B.hail;
    // ---- the blades: at once when light comes, and a breath of afterglow in the ice when it goes
    let sum = 0, cu = 0, cv = 0, ch = 0;
    BLADES.forEach((b, i) => {
      const silver = !sunlit && k > 0.01 ? (flat(s.G, P.flower) < 6 ? k * 1.1 : 0) : 0, share = lit.blades.get(i) ?? 0, on = Math.max(share > 0 ? 0.35 + 0.65 * Math.sqrt(share) : 0, silver);
      blade[i] = Math.max(on, blade[i]! * Math.exp(-rdt / 0.09));
      const direct = share > 0 && !sunlit;
      if (on > 0) glow[i]!.set(blade[i]! * (direct && share < 0.93 ? 0.42 : 1), direct && share < 0.93 ? ORIGIN.y + b.top + 0.4 - (P.flower.top[i]! - 0.1) * share : -1e3);
      else glow[i]!.x = blade[i]!;
      const h = Math.min(b.top, DOWN + 5), kk = blade[i]! * (share > 0 && direct && share < 0.4 ? share : 1);
      (sum += kk), (cu += b.m.u * kk), (cv += b.m.v * kk), (ch += (share < 0.4 && direct && i === 3 ? b.top - 2 : (h + DOWN) / 2) * kk);
    });
    if (sum > 0.001) {
      const m = toWorld({ u: cu / sum, v: cv / sum, h: ch / sum });
      U.uIce.value.set(m.x, m.y, m.z, 0.42);
      ice.position.set(m.x, m.y, m.z);
    }
    U.uIceK.value = Math.min(lit.all ? 0.8 : 1.3, sum * 0.62);
    ice.intensity = Math.min(3, sum) * (lit.all ? 3.5 : 6);
    // ---- the vein
    const inIt = lit.on.has('M') || lit.on.has('T') ? 1 : 0;
    vein = Math.max(inIt, vein * Math.exp(-rdt / 0.09));
    const M = toWorld(P.M);
    tmp.set(M.x, M.y, M.z).sub(lampAt);
    const gone = tmp.length();
    U.uVein.value.set(vein, dark.lamp * smooth(0.84, 0.97, tmp.normalize().dot(lampDir)) * (1 - smooth(6, 14, gone)));
    glow[7]!.set(Math.max(vein, U.uVein.value.y * 0.3), -1e3);
    // ---- the ways between them. One place is left for what his lamp throws off a glass
    dark.burst = Math.max(0, dark.burst - rdt);
    const flying = smooth(0, 1.6, dark.burst), pools = U.uPool.value;
    for (let i = 0; i < BEAMS; i++) {
      const f = U.uFrom.value[i]!, w2 = U.uWay.value[i]!, l = legs[i], pool = pools[i]!;
      if (!l) {
        f.w = pool.w = 0;
        air.shown.value[i] = 0;
        U.uSpill.value[i] = 0;
        continue;
      }
      const p = toWorld(l.from), d = wayOf(l.az, l.slope), long = l.t * Math.hypot(1, l.slope);
      f.set(p.x + d.x * 0.12, p.y + d.y * 0.12, p.z + d.z * 0.12, 1);
      w2.set(d.x, d.y, d.z, long - 0.12 + (l.on === 'blade' ? 0.4 : 0));
      // a breath of frost hangs in it; more while a hand is on its glass, all along it at once
      const s2 = (l.self === 'A' ? 0.20 : 0.15 + (l.self === 'B' ? 0.3 * U.uAbove.value : 0)) + (dark.hand === l.self ? 0.32 : 0) + (l.self === 'A' ? 0.25 : 1.1) * flying;
      // a way that was not there stands whole in its first picture
      if (!air.shown.value[i]) air.shown.value[i] = s2;
      air.shown.value[i]! += (s2 - air.shown.value[i]!) * (1 - Math.exp(-rdt * (s2 > air.shown.value[i]! ? 9 : 1.6)));
      U.uSpill.value[i] = l.self === 'A' ? 0 : 0.03 + 0.3 * air.shown.value[i]!;
      // what the end of it throws back into the dark
      const rests = l.on === 'sky' ? 0 : l.on === 'ground' || l.on === 'wall' ? 3.4 : l.on === 'G' || l.on === 'blade' ? 0.9 : l.on === 'M' ? 1 : l.on === 'B' || l.on === 'C' ? 1.5 : 3;
      pool.set(p.x + d.x * (long - 0.8), p.y + d.y * (long - 0.8) + 0.2, p.z + d.z * (long - 0.8), rests);
      if (l.on === 'ground' && l.at) {
        const e = toWorld(l.at);
        lift(e.x, e.z, 1.05, rdt * 3);
      }
    }
    pools[POOLS - 1]!.w = 0;
    if (sunlit && dark.carried !== 'g') lift(w.x, w.z, 2.4, rdt * 0.35);
    sendTrace(rdt);
    offGlass(legs.length);
    // ---- the great light
    air.steam.value = Math.max(0, dark.great - 1.2);
    a.steam.visible = dark.great > 1.2;
    U.uWon.value = lit.all ? 1 : Math.min(0.5, sum * 0.12);
    if (lit.all && !wasAll) eye.k = Math.min(eye.k, 0.86); // pale ice right beside him when they all wake: the eye is half shut already
    wasAll = lit.all;
    eye.k = lit.all ? eye.k + (0.74 - eye.k) * (1 - Math.exp(-rdt * 0.9)) : eye.k + (1 - 0.05 * Math.min(4, sum) - eye.k) * (1 - Math.exp(-rdt * 2.5));
    look.exposure = BRIGHT[dark.bright].eye * eye.k;
    look.bloom = lit.all ? 0.3 : 0.42 - 0.03 * Math.min(4, sum) - 0.17 * vein;
    look.bloomThreshold = lit.all ? 1 : 0.85;
    scene.environmentIntensity = 0.16 + 0.1 * U.uWon.value;
  }

  /** The lamp is light too: off any glass it lies on, it throws a pale spot. */
  function offGlass(used: number): void {
    if (used >= BEAMS || dark.lamp < 0.3) return;
    let best = 0.04, m: Mirror | null = null;
    for (const [n, x] of [['B', things.B], ['C', things.C]] as const) {
      if (x.lit.value > 0 || (n === 'C' && dark.carried === 'c')) continue;
      x.plate.getWorldPosition(tmp).sub(lampAt);
      const d = tmp.length(), k = smooth(0.90, 0.99, tmp.normalize().dot(lampDir)) * (1 - smooth(8, 14, d)) * smooth(0.8, 1.6, d);
      if (k > best) (best = k), (m = x);
    }
    if (!m) return;
    m.plate.getWorldPosition(tmp2);
    tmp.copy(tmp2).sub(lampAt).normalize();
    const n = V(0, 0, 1).applyQuaternion(m.plate.getWorldQuaternion(q)), dot = tmp.dot(n);
    if (dot > -0.05) return; // its back
    tmp.addScaledVector(n, -2 * dot).normalize();
    const p = { ...fromWorld(tmp2.x, tmp2.z), h: tmp2.y - ORIGIN.y }, l = Math.hypot(tmp.x, tmp.z), hit = march(p, azOf({ u: 0, v: 0 }, { u: tmp.x, v: -tmp.z }), tmp.y / l, { max: 14, things: [] }), long = hit.t / l;
    U.uFrom.value[used]!.set(tmp2.x + tmp.x * 0.12, tmp2.y + tmp.y * 0.12, tmp2.z + tmp.z * 0.12, best * dark.lamp * 0.10 * (1 - long / 20));
    U.uWay.value[used]!.set(tmp.x, tmp.y, tmp.z, long);
    air.shown.value[used] = 0.3;
    U.uPool.value[used]!.set(tmp2.x + tmp.x * (long - 0.7), tmp2.y + tmp.y * (long - 0.7), tmp2.z + tmp.z * (long - 0.7), hit.on === 'sky' ? 0 : best * 0.25);
  }

  /** Only from far off, and only where no light is: near by one sees the thing itself. */
  function stars(): void {
    const above = U.uAbove.value;
    ([[things.B.plate, lit0('B')], [things.G.root, lit0('G')], [things.C.plate, lit0('C')]] as const).forEach(([o, on], i) => {
      const s = star[i]!, near = i === 0 ? dark.close : 0, wink = near > 0.5 ? 0 : Math.max(0, Math.sin(clock * (i === 2 ? 0.9 : 1.3) + i)) ** 6;
      o.getWorldPosition(s.position);
      const d = camera.position.distanceTo(s.position);
      s.position.addScaledVector(tmp.copy(camera.position).sub(s.position).normalize(), 1.6); // before the glass, not in it
      // seen from the rim there is one glint down there, that of the great mirror, and with light on it it is a small sun
      s.material.opacity = i === 0 ? (on ? above * 0.9 : smooth(16, 30, d) * (0.7 + 0.3 * wink + 0.3 * near)) : on ? 0 : (1 - above) * (i === 2 ? smooth(7, 13, d) * (0.15 + 0.6 * wink) * (dark.carried === 'c' ? 0 : 1) : 0.8 * smooth(16, 30, d) * (0.8 + 0.2 * wink));
      s.material.color.set(i || !on ? '#bcd0ff' : '#ffd9a0');
      s.scale.setScalar(i ? 0.5 + 0.03 * d : on ? 1 + 0.16 * d * above : (0.5 + 0.03 * d) * (1 + above * (0.9 + 0.8 * wink)) * (1 + 0.9 * near));
      s.visible = s.material.opacity > 0.004 && !(i === 1 && dark.carried === 'g');
    });
  }
  const lit0 = (t: 'B' | 'C' | 'G'): boolean => !!dark.lit?.on.has(t);

  function lamp(rdt: number): void {
    dark.lamp += Math.max(-rdt / 0.6, Math.min(rdt / 0.35, dark.lampWant - dark.lamp));
    let to = B.moveAmt > 0.12 || B.throwT !== null || dark.hand || dark.aside ? B.face : cam.yaw + Math.PI;
    const off = Math.atan2(Math.sin(to - B.face), Math.cos(to - B.face));
    to = B.face + Math.max(-1.35, Math.min(1.35, off));
    lampYaw = angLerp(lampYaw, to, 1 - Math.exp(-rdt * 5));
    dark.beamYaw = lampYaw;
    const s = Math.sin(lampYaw), c = Math.cos(lampYaw);
    lampAt.set(B.pos.x + s * 0.34, B.pos.y + 1.62, B.pos.z + c * 0.34);
    lampDir.set(s, dark.down === 'chute' ? -0.5 : -0.13, c).normalize();
    air.him.value.set(B.pos.x, B.pos.y + 1.05, B.pos.z);
    U.uLampAt.value.copy(lampAt);
    U.uLampDir.value.copy(lampDir);
    U.uLamp.value = dark.lamp;
    a.cone.position.copy(lampAt);
    a.cone.quaternion.copy(q.setFromUnitVectors(Z, lampDir));
    a.cone.visible = dark.lamp > 0.01;
    lens.position.copy(lampAt).addScaledVector(lampDir, 0.03);
    const seen = Math.max(0, tmp.copy(camera.position).sub(lampAt).normalize().dot(lampDir));
    lens.material.opacity = dark.lamp * (0.10 + 0.9 * seen);
    lens.scale.setScalar(0.5 + 1.1 * seen);
    lens.visible = dark.lamp > 0.01;
    own.position.copy(lampAt).addScaledVector(lampDir, 1.2);
    own.position.y = B.pos.y + 0.35;
    own.intensity = Math.min(1, dark.lamp * 1.8) * 1.3;
    if (dark.aside && B.palm.k > 0.01 && dark.lift < 0) (own.position.copy(camera.position).y += 0.3), (own.intensity = 0.7); // near by, his dark hand is to be seen on the dark glass
  }

  function onBolt(): void {
    U.uFoot.value.forEach((f, i) => f.copy(contacts[i]!));
    const on = BRIGHT[dark.bright].on;
    // the edge light stands behind him, seen from the camera, and high
    tmp.copy(B.pos).sub(camera.position).setY(0).normalize();
    edge.position.set(B.pos.x + tmp.x * 6 + tmp.z * 3, B.pos.y + 6, B.pos.z + tmp.z * 6 - tmp.x * 3);
    edge.target.position.copy(B.pos);
    edge.intensity = 1.35 * on;
    // the strongest lit place near him
    let best = 0, at2: THREE.Vector4 = U.uPool.value[0]!;
    for (const p of U.uPool.value) {
      const k = p.w / (3 + tmp.set(p.x, p.y, p.z).distanceToSquared(B.pos));
      if (k > best) (best = k), (at2 = p);
    }
    back.position.set(at2.x, at2.y + 0.3, at2.z);
    back.intensity = at2.w * 4.2;
    // in a beam he is gold from that side
    let gold = 0;
    for (let i = 0; i < BEAMS; i++) {
      const f = U.uFrom.value[i]!, w = U.uWay.value[i]!;
      if (f.w < 0.01) continue;
      tmp.set(w.x, w.y, w.z);
      tmp2.set(B.pos.x - f.x, B.pos.y + 1.0 - f.y, B.pos.z - f.z);
      const along = tmp2.dot(tmp), k = f.w * (1 - smooth(0.55, 1.15, tmp2.addScaledVector(tmp, -along).length())) * smooth(-0.2, 0.4, along) * (along < w.w + 0.6 ? 1 : 0);
      if (k <= gold) continue;
      gold = k;
      sun.position.copy(B.pos).addScaledVector(tmp, -8);
      sun.target.position.copy(B.pos);
    }
    const high = smooth(33.6, 35.6, B.pos.y - ORIGIN.y); // up on the rim the sun has him
    if (high > gold) {
      gold = high;
      sun.position.copy(B.pos).addScaledVector(sunDir, 8);
      sun.target.position.copy(B.pos);
    }
    sun.intensity = gold * 4.2;
    hemi.intensity = lerp(0.36 * on, 0.75, U.uWon.value) + 0.3 * high;
  }

  /** One of its own things after the other, and those that come along with Bolt, so that no picture stops for a shader or a buffer. */
  function* warm(): Generator<void> {
    const r = getRenderer(), small = new THREE.WebGLRenderTarget(64, 36, { type: THREE.HalfFloatType }), eye2 = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400), at2 = toWorld({ u: 8, v: 50, h: 40 });
    const lights = scene.children.filter((o) => (o as THREE.Light).isLight), own = things.group.children, all = scene.children;
    if (flash.visible) lights.push(flash); // it comes along too, and every shader counts the lights
    eye2.position.set(at2.x, at2.y, at2.z);
    eye2.lookAt(ORIGIN.x, ORIGIN.y, ORIGIN.z);
    eye2.updateMatrixWorld();
    scene.environment = plain.environment;
    const each = [...all.filter((o) => !lights.includes(o) && o !== things.group), ...own];
    /** f with nothing in the scene but its lights and this. */
    const alone = (o: THREE.Object3D, f: () => void): void => {
      const was = r.getRenderTarget();
      scene.children = o.parent === scene ? [...lights, o] : lights;
      r.setRenderTarget(small);
      f();
      r.setRenderTarget(was);
      scene.children = all;
    };
    for (const o of [...each, ...guests()]) {
      if (inDark()) return; // he is there already
      let ready = false;
      alone(o, () => void r.compileAsync(o, eye2, scene).catch(() => {}).then(() => (ready = true)));
      for (let i = 0; i < 90 && !ready; i++) yield;
    }
    for (const o of each) {
      if (inDark()) break;
      const shown: [THREE.Object3D, boolean, boolean][] = [];
      o.traverse((x) => { shown.push([x, x.visible, x.frustumCulled]); x.visible = true; x.frustumCulled = false; });
      const was = scene.children, shadows = r.shadowMap.needsUpdate, to = r.getRenderTarget();
      scene.children = [...lights, o];
      r.shadowMap.needsUpdate = false;
      r.setRenderTarget(small);
      r.render(scene, eye2);
      r.setRenderTarget(to);
      r.shadowMap.needsUpdate = shadows;
      scene.children = was;
      for (const [x, v, c] of shown) (x.visible = v), (x.frustumCulled = c);
      yield;
    }
    small.dispose();
    face.ready();
    faceC.ready();
    yield;
  }

  return {
    scene, camera, look, things, air: a, warm,
    glasses: (rdt) => { glasses(rdt); posed = true; },
    update(rdt) {
      clock += rdt;
      U.uT.value = clock;
      U.uAbove.value = smooth(20, 34, camera.position.y - ORIGIN.y);
      scene.environment = plain.environment;
      if (dark.pull >= 0 && (dark.pull += rdt) > 1.4) dark.pull = -1;
      dark.landed = dark.down === 'chute' ? 0 : dark.down ? 4 : Math.min(4, dark.landed + rdt);
      stepView(rdt);
      lamp(rdt);
      light(rdt);
      stars();
      onBolt();
      air.at.value.copy(B.pos).addScaledVector(tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)), 5);
      outOfRock(camera);
      camera.updateMatrixWorld();
      home.update();
      const b = face.step(rdt), c = faceC.step(rdt);
      dark.sees = b || c;
      peerOn(rdt);
    },
  };
}

/** He stands still before a glass and looks into it: the view comes to his shoulder, so that his face is seen too. A hand on the view, or a step, ends it. */
const peer = { k: 0, on: false, still: 0, yaw: 0, off: false, at: V(0, 0, 0), n: V(0, 0, 1) };
function peerOn(rdt: number): void {
  peer.still = peer.on && B.moveAmt < 0.05 ? peer.still + rdt : 0;
  if (!peer.still) peer.off = false;
  if (peer.still <= 0.5) peer.yaw = cam.yaw;
  else if (Math.abs(cam.yaw - peer.yaw) > 0.12) peer.off = true;
  peer.k += ((peer.still > 0.5 && !peer.off ? 1 : 0) - peer.k) * Math.min(1, rdt * 2.2);
  peer.on = false;
}
/** His face in a mirror: the same place seen from behind the glass, with only him in it. Drawn only while he stands before it; true while he can see himself. */
function faceIn(m: Mirror, scene: THREE.Scene, lights: THREE.Object3D[]): { step(rdt: number): boolean; ready(): void } {
  const LAYER = 5, eye2 = new THREE.PerspectiveCamera(), n = V(0, 0, 1), at2 = V(0, 0, 0), p = V(0, 0, 0), dir = V(0, 0, 0), clear = new THREE.Color();
  let map: THREE.WebGLRenderTarget | null = null, k = 0, old = 9;
  eye2.layers.set(LAYER);
  for (const l of lights) l.layers.enable(LAYER);
  const ready = (): THREE.WebGLRenderTarget => {
    if (map) return map;
    map = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, samples: 2 });
    m.face.map.value = map.texture;
    getRenderer().initRenderTarget(map);
    return map;
  };
  const step = (rdt: number): boolean => {
    m.plate.updateWorldMatrix(true, false);
    at2.setFromMatrixPosition(m.plate.matrixWorld);
    n.set(0, 0, 1).transformDirection(m.plate.matrixWorld);
    // does the line from the camera to his image behind the glass go through the glass?
    dir.set(B.pos.x, B.pos.y + 1.5, B.pos.z).sub(at2);
    const out = dir.dot(n), cam2 = p.copy(camera.position).sub(at2).dot(n), size = m.half;
    let on = false;
    if (!dark.noFace && !dark.hand && !dark.carried && out > 0.8 && out < 2.8 && dir.lengthSq() - out * out < 0.7 && Math.sin(B.face) * n.x + Math.cos(B.face) * n.z < -0.75) {
      peer.on = true;
      peer.at.copy(at2);
      peer.n.copy(n);
    }
    if (!dark.noFace && !dark.hand && !dark.carried && out > 0.5 && out < 4 && cam2 > 0.4 && dir.length() < 4.2) {
      dir.addScaledVector(n, -2 * out); // his image, from the middle of the glass
      const t = cam2 / (cam2 + out);
      p.lerp(dir, t); // where the line meets the glass
      on = Math.abs(p.y) < size && Math.hypot(p.x, p.z) < size;
    }
    k += Math.max(-rdt / 0.5, Math.min(rdt / 0.5, (on ? 1 : 0) - k));
    m.face.k.value = k;
    if (k <= 0.001) return false;
    // while he stands and looks, 30 pictures a second of him are enough
    old += rdt;
    if (on && k >= 1 && B.moveAmt < 0.05 && old < 1 / 31) return true;
    old = 0;
    const to = ready();
    // his eyes are put back on their usual layer in every frame (actors/bolt.ts); what nobody is to see stays unseen here too
    bolt.group.traverse((o) => { if (o.layers.mask !== 1 << 30) o.layers.enable(LAYER); });
    p.copy(camera.position).sub(at2);
    p.addScaledVector(n, -2 * p.dot(n)).add(at2);
    camera.getWorldDirection(dir);
    dir.addScaledVector(n, -2 * dir.dot(n)).add(p);
    eye2.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye2.up.addScaledVector(n, -2 * eye2.up.dot(n));
    eye2.position.copy(p);
    eye2.lookAt(dir);
    eye2.projectionMatrix.copy(camera.projectionMatrix);
    eye2.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    eye2.updateMatrixWorld();
    m.face.m.value.multiplyMatrices(eye2.projectionMatrix, eye2.matrixWorldInverse);
    const r = getRenderer(), was = r.getClearAlpha(), shadows = r.shadowMap.needsUpdate;
    r.getClearColor(clear);
    r.setClearColor(0, 0);
    r.shadowMap.needsUpdate = false;
    r.setRenderTarget(to);
    r.clear();
    r.render(scene, eye2);
    r.setRenderTarget(null);
    r.setClearColor(clear, was);
    r.shadowMap.needsUpdate = shadows;
    return on && k > 0.6;
  };
  return { step, ready: () => void ready() };
}

/* ---------- going there and back ---------- */
/** What one cannot walk through; C and the globe go where they go. */
const solidC = { x: 0, z: 0, r: 0.42 }, solidG = { x: 0, z: 0, r: 0.4 };
const solids = [
  ...ROCKS.map((r) => { const w = toWorld({ ...r, h: r.foot }); return { x: w.x, z: w.z, r: r.r, h: r.top - r.foot + 1 }; }),
  ...[P.A, P.B, P.M].map((m) => { const w = toWorld(m); return { x: w.x, z: w.z, r: m === P.M ? 0.72 : 0.5 }; }),
  solidC, solidG,
];
function putSolids(): void {
  const s = dark.light;
  for (const [o, p, on] of [[solidC, s.C, dark.carried === 'c'], [solidG, s.G, dark.carried === 'g']] as const) {
    o.x = on ? 1e5 : ORIGIN.x + p.u;
    o.z = ORIGIN.z - p.v;
  }
}
/** Down the dust or the smooth ice, on both feet: how fast. In the air over the dust he is held to a speed that lets him land where he sees something. */
const SPEED = { dust: [3.4, 5.6], leap: 6, ice: [6, 8.6], slip: 11 } as const;
/** The dust runs out over the floor with him on it: s, and m/s at its end. So the wall is not at his back when he looks up. */
const RUNOUT = { secs: 1, to: 2 } as const;
function carryDown(x: number, z: number, ground: boolean, mx: number, mz: number): { vx: number; vz: number } | null {
  // a hand on a glass or on the globe: he stands by it, whatever is behind his heels. Taken for a step over the lip, nothing would let go of the glass again
  if (dark.hand) {
    dark.down = null;
    dark.slip = false;
    return null;
  }
  const { u, v } = fromWorld(x, z);
  if (dark.down && isDown(u, v, dark.down) && (ground || dark.down === 'slide')) dark.down = null;
  dark.down ??= goesDown(u, v);
  dark.slip = !dark.down && ground && slips(u, v, dark.slip);
  if (dark.slip) {
    const a = P.slide.pts[0]!, b = P.slide.pts[1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { vx: ((b[0] - a[0]) / l) * SPEED.slip, vz: (-(b[1] - a[1]) / l) * SPEED.slip };
  }
  if (!dark.down) {
    if (dark.landed >= RUNOUT.secs || !ground || groundAt(u, v) > 2) return null;
    const [a, b] = P.chute.pts, l = Math.hypot(b![0] - a![0], b![1] - a![1]), k = lerp(SPEED.dust[1], RUNOUT.to, dark.landed / RUNOUT.secs), wx = (b![0] - a![0]) / l, wz = -(b![1] - a![1]) / l, side = (mx * -wz + mz * wx) * 2.6;
    return { vx: wx * k - wz * side, vz: wz * k + wx * side };
  }
  const w = dark.down === 'chute' ? P.chute : P.slide, a = w.pts[0]!, b = w.pts[1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), wx = (b[0] - a[0]) / l, wz = -(b[1] - a[1]) / l, t = alongWay(w, u, v).t / l;
  const k = dark.down === 'slide' ? lerp(SPEED.ice[0], SPEED.ice[1], Math.min(1, t * 2)) : ground ? lerp(SPEED.dust[0], SPEED.dust[1], Math.min(1, t * 1.6)) : SPEED.leap, side = (mx * -wz + mz * wx) * (dark.down === 'slide' ? 1.6 : 2.6);
  return { vx: wx * k - wz * side, vz: wz * k + wx * side };
}
/** The band on the rim ends in sand like any other: going on that way he slows down softly, before he stands. */
function toEdge(): number {
  const { v } = fromWorld(B.pos.x, B.pos.z);
  return B.pos.y > ORIGIN.y + 30 && v > EDGE_FROM && Math.cos(B.face) < -0.3 ? lerp(1, 0.25, smooth(EDGE_FROM, P.rimBand.v1, v)) : 1;
}
const EDGE_FROM = 48.2;
export function enterDark(): DarkSet {
  const s = darkSet();
  if (inDark()) return s;
  setBright(dark.bright);
  dark.landed = 4;
  freshFrost();
  // whoever sat beside the globe left a hollow in the frost
  const c = toWorld({ ...P.G, h: 0 });
  for (const [x, z, r] of [[1.5, 0.9, 0.62], [1.62, 0.35, 0.42], [1.42, 1.5, 0.34], [1.85, 1.55, 0.3]] as const) lift(c.x + x, c.z + z, r, 1);
  goInto(s, {
    get colliders() {
      putSolids();
      return solids;
    },
    ground: worldGround,
    keep: (x, z) => {
      const { u, v } = fromWorld(x, z), [a, b] = dark.hand ? keepByGlass(u, v) : keepFeet(u, v, dark.down), dx = a - u, dz = v - b, d = Math.hypot(dx, dz);
      // along a wall he goes on along it, and the view with him: held against it he would look at nothing but dark rock
      if (d > 1e-3 && !dark.hand) {
        const into = (B.vel.x * dx + B.vel.z * dz) / d;
        if (into < 0) (B.vel.x -= (dx / d) * into), (B.vel.z -= (dz / d) * into);
      }
      return { x: ORIGIN.x + a, z: ORIGIN.z - b };
    },
    carry: carryDown,
    hand: (dt) => dark.work?.(dt) ?? false,
    load: () => (dark.carried ? P.load : 1) * toEdge(),
    pitch: 0.13,
    lookAbove: 1.45,
    view: clearView,
    gaze: ahead,
    step: (x, z) => (ORIGIN.z - z < P.frost + 3 && heightAt(x, z) < ORIGIN.y + 2 ? 'stepFrost' : null),
    music: () => (dark.great >= 0 ? 'lit' : 'well'),
    cold: coldAt,
    dust: [0.2, 0.21, 0.34],
  });
  hideLoad(true);
  return s;
}
export function leaveDark(): void {
  hideLoad(false);
  if (inDark()) comeOut();
  dropHome();
}
/** From the evening sun on the rim down to the ice; it never warms there. */
function coldAt(x: number, z: number): number {
  const y = heightAt(x, z) - ORIGIN.y;
  return Math.round(y > 0 ? lerp(-214, -58, smooth(6, 35, y)) : lerp(-238, -214, smooth(-11, 0, y)));
}
/** How far he is in the fall or on the slide, 0..1, softly: the view leans out over the edge. */
const lean = { k: 0 };
/** After the leap he and the view look out over the floor, level, with the wall close behind the eye: what he has lit up there stands in the first picture down here. */
const OUT = { back: 4.6, left: 1.25, least: 3, eye: 2.1, far: 12, look: 1, near: 9, wide: 60, over: 0.3 } as const;
const out = { k: 0, on: false };
/** Beside what he stands at: how far round him the eye goes (radians) and up (m), the share of the way to it the look goes. */
const ASIDE = { by: 0.75, up: 0.35, look: 0.55 } as const;
const side = { k: 0, way: 1, of: null as 'C' | 'G' | null };
function lookingOut(): boolean {
  if (dark.down || dark.hand || dark.ownView || dark.carried || cam.fp) return false;
  if (dark.landed < 4) return true;
  const foot = P.chute.pts[1]!, p = him();
  return p.h < 2 && Math.hypot(p.u - foot[0], p.v - foot[1]) < OUT.near && Math.abs(turnBy(cam.yaw + Math.PI, faceOf(180))) < OUT.wide * RAD;
}
function stepView(rdt: number): void {
  out.on = lookingOut();
  out.k += ((out.on ? 1 : 0) - out.k) * (1 - Math.exp(-rdt * 5));
  const s = dark.light, at2 = dark.beside && !out.on && B.moveAmt < 0.05 && peer.k < 0.2 ? dark.beside : null;
  if (at2 && side.k < 0.05) {
    side.of = at2;
    // to the side with more room
    const free = (w: number): number => { let n = 0; for (let k = 1; k <= 4; k++) { const x = B.pos.x + (Math.sin(cam.yaw) * 1.4 + Math.cos(cam.yaw) * w * 1.3) * k, z = B.pos.z + (Math.cos(cam.yaw) * 1.4 - Math.sin(cam.yaw) * w * 1.3) * k; if (heightAt(x, z) < B.pos.y + 1.4) n++; } return n; };
    side.way = free(1) >= free(-1) ? 1 : -1;
  }
  side.k += ((at2 && at2 === side.of ? 1 : 0) - side.k) * (1 - Math.exp(-rdt * 6));
  sideAt.copy(B.pos);
  if (side.of) { const w = toWorld(at(s[side.of], groundAt(s[side.of].u, s[side.of].v))); sideAt.set(w.x, w.y, w.z); }
}
const sideAt = V(0, 0, 0);
/** Going down, the view looks out over the floor to where he will come to stand; with something on his back it stands a little higher. */
function ahead(at2: THREE.Vector3): void {
  if (peer.k > 0.002) at2.lerp(tmp.copy(peer.at).setY(peer.at.y - 0.45), peer.k);
  if (side.k > 0.002) (at2.x += (sideAt.x - at2.x) * ASIDE.look * side.k), (at2.z += (sideAt.z - at2.z) * ASIDE.look * side.k), (at2.y += (B.pos.y + 1.15 - at2.y) * ASIDE.look * side.k);
  if (out.k > 0.002) at2.lerp(tmp.set(B.pos.x - Math.sin(cam.yaw) * OUT.far, B.pos.y + OUT.look, B.pos.z - Math.cos(cam.yaw) * OUT.far), out.k);
  lean.k += ((dark.down ? 1 : 0) - lean.k) * 0.06;
  if (lean.k < 0.01) return;
  const w = dark.down === 'slide' ? P.slide : P.chute, a = w.pts[0]!, b = w.pts[1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  at2.x += ((b[0] - a[0]) / l) * 6 * lean.k;
  at2.z -= ((b[1] - a[1]) / l) * 6 * lean.k;
  at2.y -= (w === P.slide ? 2.2 : 3.4) * lean.k;
}
/** On its way round to where it wants to be the eye would cut through a corner of rock, and see the stars from inside it: it goes round nearer to him. */
function outOfRock(c: THREE.PerspectiveCamera): void {
  if (cam.fp || dark.hand || OP.cineCam) return;
  const at2 = tmp.set(B.pos.x, B.pos.y + 1.9, B.pos.z);
  for (let i = 0; i < 14 && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([x, z]) => heightAt(c.position.x + x!, c.position.z + z!) > c.position.y - 0.15); i++) c.position.lerp(at2, 0.1);
}
/** The camera stays inside the walls: where one stands behind him it comes nearer instead of climbing it. */
function clearView(want: THREE.Vector3, at2: THREE.Vector3): void {
  if (dark.carried) {
    const d = tmp.copy(want).sub(at2).setY(0).normalize();
    want.addScaledVector(d, 1).setY(want.y + 0.8);
  }
  if (dark.down) {
    // what rises behind him is the way itself: over that it goes, and does not come nearer than he can be seen from
    want.lerpVectors(at2, want, 0.72);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 1.4);
    return;
  }
  if (out.on) {
    const dx = Math.sin(cam.yaw), dz = Math.cos(cam.yaw), y = B.pos.y + OUT.eye;
    let d: number = OUT.back;
    while (d > OUT.least && heightAt(B.pos.x + dx * d, B.pos.z + dz * d) > y - OUT.over) d -= 0.1;
    return void want.set(B.pos.x + dx * d - dz * OUT.left, y, B.pos.z + dz * d + dx * OUT.left); // over his shoulder: he does not stand before it
  }
  if (side.k > 0.002) {
    const a = side.way * ASIDE.by * side.k, x = want.x - B.pos.x, z = want.z - B.pos.z, c = Math.cos(a), n = Math.sin(a);
    want.set(B.pos.x + x * c + z * n, want.y + ASIDE.up * side.k, B.pos.z + z * c - x * n);
  }
  if (peer.k > 0.002) want.lerp(tmp.set(B.pos.x + peer.n.x * 2 + peer.n.z * 1.4, B.pos.y + 1.7, B.pos.z + peer.n.z * 2 - peer.n.x * 1.4), peer.k);
  // a rock or the ice of the ring between him and the eye: before it, a little higher
  let free = 1;
  for (let k = 0.2; k < 1.08 && free === 1; k += 0.05) {
    const p = fromWorld(lerp(at2.x, want.x, k), lerp(at2.z, want.z, k)), h = lerp(at2.y, want.y, k) - ORIGIN.y;
    if (inIce(p.u, p.v, h) || ROCKS.some((r) => h < r.top + 0.3 && h > r.foot - 1 && Math.hypot(p.u - r.u, p.v - r.v) < r.r + 0.35)) free = Math.max(0.28, k - 0.1);
  }
  for (let k = free; k > 0.27; k -= 0.06) {
    const x = lerp(at2.x, want.x, k), z = lerp(at2.z, want.z, k);
    if (heightAt(x, z) < Math.max(want.y, at2.y) - 0.4 && heightAt(x, z) < at2.y + 0.5) {
      if (k < 1) {
        want.x = x;
        want.z = z;
        want.y = at2.y + (want.y - at2.y) * k + (1 - k) * 0.9;
      }
      return;
    }
  }
  // his back is against the wall: close over his shoulder, not up on top of it
  want.x = lerp(at2.x, want.x, 0.32);
  want.z = lerp(at2.z, want.z, 0.32);
  want.y = Math.max(at2.y + 1.1, heightAt(want.x, want.z) + 0.5);
}
/** Over the upper floor and off it: where the light of day has no more to say. */
export const onFloor = (): boolean => B.pos.y < ORIGIN.y + 2;
export const inBowl = (): boolean => B.pos.y < ORIGIN.y - 8;
/** The set, built a little at a time while he walks elsewhere: each step a few milliseconds. darkSet() does what is left of it at once. */
export function* prepareCrater(): Generator<void> {
  prepareDark();
  while (!step()) yield;
  if (!inDark()) yield* darkSet().warm();
}
