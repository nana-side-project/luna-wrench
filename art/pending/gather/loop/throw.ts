// Balls of grains: thrown by hand along the way he faces, caught by the port's magnet, or lying on the ground until they are
// picked up, thrown on, or roll home. No throw is ever lost.
import * as THREE from 'three';
import { smooth } from '../core/math';
import { V as V3, canvasTex } from '../core/three-helpers';
import { B, bolt, boltRoot } from '../actors/bolt';
import { G, S } from '../game/state';
import { dust, emit, sparks } from '../fx/particles';
import { addHole } from '../fx/ground-marks';
import { camera, scene } from '../render/renderer';
import { COLLIDERS } from '../world/props';
import { heightAt } from '../world/terrain';
import * as snd from '../audio/sfx';
import { sendBit } from './bits';
import { rollMark } from './field';
import { toBasket } from './gear';
import { endGlance } from './glance';
import { openPort, portFrom } from './ship';
import { L, V, dist } from './state';
import { N } from './table';

type Way = 'fly' | 'home' | 'lie' | 'roll' | 'hop';
export interface Ball {
  n: number; way: Way; p: THREE.Vector3; t: number; r: number;
  T: number; from: THREE.Vector3; dir: number; len: number; vy: number; caught: boolean; centre: boolean; auto: boolean; to: THREE.Vector3; bend: number; quiet: boolean; heat: number;
}
export const balls: Ball[] = [];
const MAX = 32, HOT = 6;
const geo = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.12 * Math.sin(p.getX(i) * 9 + p.getY(i) * 7) * Math.sin(p.getZ(i) * 8 + p.getY(i) * 3);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.setAttribute('normal', p.clone()); // round, not faceted
  g.normalizeNormals();
  return g;
})();
/** Dark iron; rubbed warm in the throw (aHeat), for it has to be followed against a black sky. */
const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.05, 0.042, 0.04), roughness: 0.5, metalness: 0.5 });
const heat = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
geo.setAttribute('aHeat', heat);
mat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeat;').replace('#include <emissivemap_fragment>', 'diffuseColor.rgb += vec3(.07, .035, .015) * vHeat;\ntotalEmissiveRadiance += vec3(.62, .33, .11) * vHeat;');
};
const mesh = new THREE.InstancedMesh(geo, mat, MAX);
mesh.name = 'Balls';
mesh.castShadow = mesh.receiveShadow = true;
mesh.frustumCulled = false;
mesh.count = 0;
/** The warm haze round those in the air: one cloud of points. */
const hazeAt = new THREE.BufferAttribute(new Float32Array(HOT * 3), 3);
const haze = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', hazeAt), new THREE.PointsMaterial({
  map: canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,190,110,${(Math.exp(-i / 2.4) * (1 - i / 10)).toFixed(3)})`);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }), color: new THREE.Color(1, 0.7, 0.36), size: 2, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
}));
haze.frustumCulled = false;
scene.add(mesh, haze);

export const throwHooks = {
  /** Grains have come in; centre: thrown on the very middle by his own hand. */
  arrive: (_n: number, _centre: boolean, _auto: boolean, _quiet: boolean, _at: THREE.Vector3): void => {},
  /** A ball lies on the ground: thrown short, or wide. */
  landed: (_b: Ball, _wide: boolean): void => {},
  /** A ball has left his hand. */
  left: (_caught: boolean): void => {},
};
const radius = (n: number): number => 0.13 + 0.17 * Math.min(1, Math.log10(1 + n) / 3.1);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** How far he is from facing the ship (rad, signed). */
export const faceError = (face = B.face): number => wrap(face - Math.atan2(-B.pos.x, -B.pos.z));

export interface Verdict { kind: 'in' | 'wide' | 'short'; centre: boolean; /** degrees left after the aid */ e: number; len: number }
/** What a throw from D metres will do. err: his own error in degrees; reach: the level's range; aid: degrees the aid corrects. */
export function judge(err: number, D: number, reach: number, aid: number): Verdict {
  const own = Math.abs(err), e = Math.max(0, own - aid), len = Math.min(reach, D), rad = Math.PI / 180;
  if (D > reach + N.hull) return { kind: 'short', centre: false, e, len };
  const lat = e > 90 ? Infinity : D * Math.sin(e * rad), centre = own < N.centreDeg || (own < 90 && D * Math.sin(own * rad) < N.centreM);
  return { kind: lat <= N.catch ? 'in' : 'wide', centre: centre && lat <= N.catch, e, len };
}
/** The palm of his right hand (world). */
export function palm(o: THREE.Vector3): THREE.Vector3 {
  const h = bolt.anim.joints.HandR;
  return o.set(0, -0.13, 0.02).applyQuaternion(h.q).add(h.p).applyMatrix4(boltRoot.matrix);
}
function clearSpot(p: THREE.Vector3): void {
  for (let i = 0; i < 4; i++)
    for (const c of COLLIDERS) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 0.01, m = c.r + 0.75;
      if (d < m) (p.x = c.x + (dx / d) * m), (p.z = c.z + (dz / d) * m);
    }
  const d = Math.hypot(p.x, p.z);
  if (d > 85) (p.x *= 85 / d), (p.z *= 85 / d);
}
function launch(b: Ball, to: THREE.Vector3): void {
  // gravity stays the Moon's; if the land cuts the arc it goes higher and takes longer
  for (b.T = N.fly(b.len); b.T < 6; b.T += 0.4) {
    b.vy = (to.y - b.from.y) / b.T + (N.g * b.T) / 2;
    let ok = true;
    for (let k = 0.06; k < 0.94 && ok; k += 0.055) ok = b.from.y + b.vy * k * b.T - (N.g * (k * b.T) ** 2) / 2 > heightAt(b.from.x + (to.x - b.from.x) * k, b.from.z + (to.z - b.from.z) * k) + 0.35;
    if (ok) break;
  }
  b.vy = (to.y - b.from.y) / b.T + (N.g * b.T) / 2;
}
/** n grains leave from `from` along `face`. auto: the spring arm, always true. */
export function throwFrom(n: number, from: THREE.Vector3, face: number, auto = false): Ball {
  const D = dist(), err = (faceError(face) * 180) / Math.PI, v = auto ? { kind: 'in' as const, centre: false, e: 0, len: Math.min(D, V('throw')) } : judge(err, D, V('throw'), L.aimOn ? V('aim') : 0);
  const home = Math.atan2(-B.pos.x, -B.pos.z), dir = home + ((Math.sign(err) || 1) * v.e * Math.PI) / 180;
  const b: Ball = { n, way: 'fly', p: from.clone(), t: 0, r: radius(n), T: 3, from: from.clone(), dir, len: v.len, vy: 0, caught: v.kind === 'in', centre: v.centre, auto, to: V3(0, 0, 0), bend: 0, quiet: false, heat: 1 };
  if (b.caught) portFrom(B.pos.x, B.pos.z, b.to);
  else {
    b.to.set(B.pos.x + Math.sin(dir) * v.len, 0, B.pos.z + Math.cos(dir) * v.len);
    clearSpot(b.to);
    b.to.y = heightAt(b.to.x, b.to.z) + b.r * 0.7;
  }
  launch(b, b.to);
  // only if it would pass through the viewer does it swing round him
  const cx = camera.position.x - from.x, cz = camera.position.z - from.z, dx = Math.sin(dir), dz = Math.cos(dir), al = cx * dx + cz * dz, off = cx * dz - cz * dx;
  if (al > -1 && al < v.len && Math.abs(off) < 3.2) {
    const k = al / v.len, y = from.y + b.vy * k * b.T - (N.g * (k * b.T) ** 2) / 2;
    if (Math.abs(y - camera.position.y) < 3.2) b.bend = off > 0 ? -3.4 : 3.4;
  }
  balls.push(b);
  L.throws++;
  if (auto) L.autos++;
  else if (v.kind === 'in') L.hits++;
  else if (v.kind === 'wide') L.wides++;
  else L.shorts++;
  if (v.centre) L.centres++;
  return b;
}
export const lying = (): Ball[] => balls.filter((b) => b.way === 'lie' || b.way === 'roll');
/** One of his throws has come down beside the ship. */
export const missed = (): boolean => balls.some((b) => b.way === 'lie' || (b.way === 'home' && !b.quiet));
/** Grains that are under way or on the ground (what he holds is L.hand). */
export const outside = (): number => balls.reduce((s, b) => s + b.n, 0);
function sendHome(b: Ball, quiet: boolean): void {
  b.quiet = quiet;
  b.way = 'home';
  b.t = 0;
  b.from.copy(b.p);
  portFrom(b.p.x, b.p.z, b.to);
  b.len = Math.hypot(b.to.x - b.p.x, b.to.z - b.p.z);
  b.dir = Math.atan2(b.to.x - b.p.x, b.to.z - b.p.z);
  if (b.len < 6) {
    b.T = 0.7;
    b.vy = (b.to.y - b.from.y) / b.T + (N.g * b.T) / 2;
  } else launch(b, b.to);
}
/** The burn is coming: what lies in the ring goes home first. */
export function clearRing(r: number): void {
  for (const b of balls) if ((b.way === 'lie' || b.way === 'roll') && Math.hypot(b.p.x, b.p.z) < r) sendHome(b, true);
}
export function resetBalls(): void {
  balls.length = 0;
  mesh.count = 0;
}

let squeeze = 0;
const toBasket3 = (): [number, number, number] => (toBasket(o), [o.x, o.y, o.z]);
const o = V3(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V3(1, 1, 1);
export function updateBalls(dt: number): void {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i]!;
    b.t += dt;
    if (b.way === 'fly' || b.way === 'home') {
      const k = Math.min(1, b.t / b.T), y = b.from.y + b.vy * b.t - (N.g * b.t * b.t) / 2;
      if (b.way === 'home') b.p.set(b.from.x + (b.to.x - b.from.x) * k, y, b.from.z + (b.to.z - b.from.z) * k);
      else {
        // straight on along the throw; in the last quarter the port's magnet draws it in
        const l = b.caught ? b.len : Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z), a = b.caught ? b.dir : Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z), s = Math.sin(a), c = Math.cos(a), w = b.bend * Math.sin(Math.PI * Math.min(1, k * 1.33)), u = b.caught ? smooth(0.7, 1, k) : 0;
        const x = b.from.x + s * l * k + c * w, z = b.from.z + c * l * k - s * w;
        b.p.set(x + (b.to.x - x) * u, y, z + (b.to.z - z) * u);
      }
      const near = smooth(2.4, 4.6, camera.position.distanceTo(b.p));
      if (!b.quiet && Math.random() < dt * 36 * near) emit(sparks, b.p.x, b.p.y, b.p.z, (Math.random() - 0.5) * 0.3, 0.15, (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.7, 1.2, 0.62, 0.22);
      if (k < 1) continue;
      if (b.way === 'home' || b.caught) {
        balls.splice(i, 1);
        openPort(b.to);
        throwHooks.arrive(b.n, b.centre, b.auto, b.quiet, b.to);
        continue;
      }
      // down on the soil: a ring of dust, a dent, a small bounce
      b.way = 'lie';
      b.t = 0;
      b.p.copy(b.to);
      addHole(b.p.x, b.p.z, 0.62);
      for (let n = 0; n < 16; n++) {
        const a = (n / 16) * 6.283;
        emit(dust, b.p.x, b.p.y, b.p.z, Math.cos(a) * 1.3, 0.35 + Math.random() * 0.3, Math.sin(a) * 1.3, 1 + Math.random() * 0.4, 0.68, 0.64, 0.58);
      }
      snd.pos(Math.hypot(b.p.x - B.pos.x, b.p.z - B.pos.z));
      const on = lying();
      if (on.length > N.lying) {
        const old = on.filter((x) => x.way === 'lie')[0];
        if (old) (old.way = 'roll'), (old.quiet = true);
      }
      throwHooks.landed(b, b.to.lengthSq() > 0 && dist() <= V('throw') + N.hull);
    } else if (b.way === 'lie') {
      const g = heightAt(b.p.x, b.p.z) + b.r * 0.7;
      b.heat = Math.max(0, b.heat - dt * 1.4);
      b.p.y = g + 0.22 * Math.max(0, Math.sin(Math.min(1, b.t / 0.55) * Math.PI));
      if (b.t > N.rollWait && !L.hits && !b.auto) sendHome(b, false); // until his first throw has gone in, every ball gets there: it lifts off by itself, late, so that he sees where it had come down
      else if (b.t > N.rollWait && Math.hypot(b.p.x, b.p.z) < N.magnet) b.way = 'roll';
      else if (b.t > 0.35 && !L.hand && !S.carry && !B.carryMesh && !G.aiming && B.throwT == null && Math.hypot(b.p.x - B.pos.x, b.p.z - B.pos.z) < N.touch) {
        b.way = 'hop';
        b.t = 0;
        b.from.copy(b.p);
        snd.pickUp();
      }
    } else if (b.way === 'roll') {
      const d = Math.hypot(b.p.x, b.p.z), v = N.roll * Math.min(1, 0.3 + b.t * 0.3), h = Math.atan2(-b.p.x, -b.p.z);
      b.heat = Math.max(0, b.heat - dt);
      b.p.x += Math.sin(h) * v * dt;
      b.p.z += Math.cos(h) * v * dt;
      for (const c of COLLIDERS) {
        if (!c.x && !c.z) continue;
        const dx = b.p.x - c.x, dz = b.p.z - c.z, w = Math.hypot(dx, dz) || 0.01, m = c.r + b.r;
        if (w < m) {
          // round it, on the side it is already on
          const s = Math.sign(dx * Math.cos(h) - dz * Math.sin(h)) || 1;
          b.p.x = c.x + (dx / w) * m + Math.cos(h) * s * v * dt;
          b.p.z = c.z + (dz / w) * m - Math.sin(h) * s * v * dt;
        }
      }
      b.p.y = heightAt(b.p.x, b.p.z) + b.r * 0.8;
      rollMark(b.p.x, b.p.z);
      if (d < 3.7) sendHome(b, b.quiet);
    } else {
      const k = Math.min(1, b.t / 0.26);
      palm(o);
      b.p.lerpVectors(b.from, o, k).y += 0.5 * Math.sin(Math.PI * k);
      if (k >= 1) {
        balls.splice(i, 1);
        L.hand += b.n;
      }
    }
  }
  /* --- what is seen --- */
  let n = 0, hot = 0;
  for (const b of balls) {
    if (n >= MAX - 1) break;
    const fly = b.way === 'fly' || b.way === 'home', near = fly ? smooth(2.4, 4.6, camera.position.distanceTo(b.p)) : 1, s = b.r * near * (fly ? 1 + 0.022 * camera.position.distanceTo(b.p) : 1) * Math.min(1, fly && b.way === 'fly' ? 0.4 + b.t / 0.15 : 1) * (fly ? 1 - 0.6 * smooth(0.93, 1, b.t / b.T) : 1);
    if (s < 0.01) continue;
    const roll = b.way === 'roll' ? b.t * 4 : fly ? b.t * 1.7 : 0;
    mesh.setMatrixAt(n, m4.compose(b.p, q.setFromEuler(e.set(roll, b.way === 'roll' ? Math.atan2(-b.p.x, -b.p.z) : b.t * (fly ? 1.1 : 0), 0, 'YXZ')), sc.setScalar(s)));
    heat.setX(n++, b.heat);
    if (fly && !b.quiet && hot < HOT && near > 0.5) hazeAt.setXYZ(hot++, b.p.x, b.p.y, b.p.z);
  }
  // in his palm: a ball he has picked up, or the one he presses together out of the basket as he winds up
  const press = (hand.down || (hand.out && !hand.fired)) && hasLoad();
  if (press && !squeeze) for (let i = 0; i < 6; i++) sendBit(...toBasket3(), palm, 0.16 + i * 0.03, 0.35, 0.05);
  squeeze = press ? Math.min(1, squeeze + dt / 0.12) : L.hand > 0 ? 1 : 0;
  if (squeeze > 0) {
    palm(o);
    mesh.setMatrixAt(n, m4.compose(o, q.identity(), sc.setScalar(Math.max(0.17, radius(L.hand || L.bag)) * (L.hand ? 1 : 0.25 + 0.75 * squeeze))));
    heat.setX(n++, press ? 0.45 * squeeze : 0.1);
  }
  mesh.count = n;
  mesh.visible = n > 0;
  haze.visible = hot > 0;
  haze.geometry.setDrawRange(0, hot);
  mesh.instanceMatrix.needsUpdate = heat.needsUpdate = hazeAt.needsUpdate = true;
}

/* ---------- the button ---------- */
export const hand = { down: false, t: 0, out: false, dir: 0, fired: true };
export const hasLoad = (): boolean => L.hand > 0 || L.bag >= 1;
export const canThrow = (): boolean => hasLoad() && !S.carry && !B.carryMesh && !G.holdKind && !G.benchLook && S.phase === 'play';
/** Where the grains come from: `take` empties hand or basket and returns how many there were. */
export const source = { take: (): number => 0 };
export function throwPress(): void {
  endGlance();
  if (!canThrow() || hand.down || (hand.out && !hand.fired)) return;
  hand.down = true;
  hand.t = 0;
  hand.dir = B.face;
}
export function throwRelease(): void {
  if (!hand.down) return;
  hand.down = false;
  const held = G.aiming;
  G.aiming = false;
  if (!canThrow()) return void (B.throwT = null);
  hand.dir = B.face;
  hand.out = true;
  hand.fired = false;
  B.throwT = held ? Math.max(N.windup, B.throwT ?? 0) : 0;
}
export function throwCancel(): void {
  if (!hand.down) return;
  hand.down = G.aiming = false;
  if (!hand.out) B.throwT = null;
}
export function updateHand(dt: number): void {
  G.fine = Math.abs(faceError()) < (N.fineDeg * Math.PI) / 180;
  if (hand.down) {
    if (!canThrow()) return throwCancel();
    hand.t += dt;
    if (hand.t >= N.tap && !G.aiming && B.ground) {
      G.aiming = true;
      hand.out = false;
      B.throwT = 0;
    }
    if (G.aiming) B.throwT = Math.min(N.windup, (B.throwT ?? 0) + dt);
  }
  if (!hand.out) return;
  B.throwT = (B.throwT ?? 0) + dt;
  if (!hand.fired && B.throwT >= N.letGo) {
    hand.fired = true;
    const n = source.take();
    if (n > 0) {
      const b = throwFrom(n, palm(V3(0, 0, 0)), hand.dir);
      snd.throwOff();
      for (let i = 0; i < 7; i++) emit(dust, b.p.x, b.p.y, b.p.z, (Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9, 0.8, 0.5, 0.47, 0.43);
      throwHooks.left(b.caught);
    }
  }
  if (B.throwT >= N.throwEnd) {
    hand.out = false;
    B.throwT = null;
  }
}
