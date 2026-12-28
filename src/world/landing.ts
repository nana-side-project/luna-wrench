// The ship comes down on the plain of the game itself: a set of the movies (render/stage.ts) that is no scene of its own, but the ground,
// rocks, light and shadows the player walks among, as they were before she lay there. The ship is that of the space set (flying-ship.ts).
// Shots and numbers: config/landing.ts; the way over the ground: landing-way.ts, landing-path.ts. Everything in a shot is a function of the shot's own
// time, dust included, so a slow device sees the same movement, a pause holds it, and a picture can be taken of any moment.
// Whoever shows it must leaveLanding() afterwards: that gives the plain back as it was.
import * as THREE from 'three';
import { DOWN, FALL_TAU, LANDING_SHOTS, type LandingShot, type LandingShotName } from '../config/landing';
import { clamp01, mulberry32, rad } from '../core/math';
import { V } from '../core/three-helpers';
import { dust } from '../fx/particles';
import { playNow, reduced } from '../game/state';
import { light } from '../render/lighting';
import { buildShaders } from '../render/post';
import { aimSunAt, scene } from '../render/renderer';
import { stage, type Stage } from '../render/stage';
import { MIDDLE, beacon, beginShip, burn, chipSeed, chips, endShip, jet, lightShip, past, plume, ship, skin, strike, takeShip } from './flying-ship';
import { blowAt, downAt, lying, wingAt } from './landing-path';
import { STOP, alongAt, footAt, hopAt, lineZ } from './landing-way';
import { BOLT_PANE } from './mira-panes';
import { flameLight } from './rocket';
import { OUTER, pol, type Joint } from './ship-stance';
import { gameTau, setSun, sky, sunState } from './sky';
import { spaceNow, spaceReady } from './space';
import { heightAt } from './terrain';
import { showLanded } from './terrain/iron-map';
import { groundFocus } from './terrain/mesh';
import { showTracks } from './terrain/track-map';

const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 4000);
const UP = V(0, 1, 0), v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), s1 = V(1, 1, 1);

/* ---------- rows of numbers over time ---------- */
/** The row at t: a smooth curve through all of them (straight: from one to the next in a line, for what is switched). */
function at(rows: readonly (readonly number[])[], t: number, straight = false): number[] {
  const n = rows.length, w = rows[0]!.length;
  let i = 0;
  while (i < n - 2 && t >= rows[i + 1]![0]!) i++;
  const b = rows[i]!, c = rows[Math.min(n - 1, i + 1)]!, a = rows[i - 1] ?? b, d = rows[i + 2] ?? c, h = c[0]! - b[0]! || 1, u = clamp01((t - b[0]!) / h);
  const out: number[] = [];
  for (let k = 1; k < w; k++) {
    if (straight) {
      out.push(b[k]! + (c[k]! - b[k]!) * u);
      continue;
    }
    const mb = ((c[k]! - a[k]!) / (c[0]! - a[0]! || 1)) * h, mc = ((d[k]! - b[k]!) / (d[0]! - b[0]! || 1)) * h, u2 = u * u, u3 = u2 * u;
    out.push(b[k]! * (2 * u3 - 3 * u2 + 1) + mb * (u3 - 2 * u2 + u) + c[k]! * (3 * u2 - 2 * u3) + mc * (u3 - u2));
  }
  return out;
}

/* ---------- soil that flies ---------- */
const GRAINS = 900, grainAt = new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3), grainC = new THREE.BufferAttribute(new Float32Array(GRAINS * 4), 4);
/** Drawn as the game's dust is (fx/particles.ts), but larger, and each grain's place is reckoned from its age. */
const grains = ((): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> => {
  const g = new THREE.BufferGeometry(), from = dust.obj as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>, m = from.material.clone();
  for (const a of [grainAt, grainC]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', grainAt);
  g.setAttribute('aCol', grainC);
  m.uniforms.uLight!.value = light.dust;
  m.uniforms.uSize!.value = 0.8;
  m.uniforms.uOpacity!.value = 0.85;
  const p = new THREE.Points(g, m), size = new THREE.Vector2();
  p.name = 'Landing_Dust';
  p.frustumCulled = false;
  p.renderOrder = 3;
  p.visible = false;
  p.onBeforeRender = (r) => {
    const t = r.getRenderTarget();
    m.uniforms.uH!.value = t ? t.height : r.getDrawingBufferSize(size).y;
  };
  scene.add(p);
  return p;
})();
let grainN = 0;
const G = 1.62;
/** One grain, thrown up from the soil at (x, z) `age` s ago. */
function grain(x: number, z: number, vx: number, vy: number, vz: number, age: number, life: number, k = 1): void {
  if (grainN >= GRAINS || age < 0 || age >= life) return;
  const air = Math.min(age, (2 * vy) / G + 0.05), px = x + vx * air, pz = z + vz * air, y = heightAt(x, z) + 0.12 + vy * air - (G / 2) * air * air, i = grainN++;
  grainAt.setXYZ(i, px, Math.max(y, heightAt(px, pz) + 0.05), pz);
  grainC.setXYZW(i, k, 0.96 * k, 0.89 * k, 1 - age / life);
}
/** What the engine blows away under it: flat, fast, all round. */
function blast(t: number, s: LandingShot): void {
  if (!s.burn || !s.ship) return;
  const RATE = 380, LIFE = 1.6;
  for (let i = Math.max(0, Math.ceil((t - LIFE) * RATE)); i < t * RATE; i++) {
    const te = i / RATE, k = at(s.burn, te, true)[0]!;
    if (k < 0.3) continue;
    const [x, y, z, ex, so] = at(s.ship, te), low = y! - heightAt(x!, z!) + 1, near = clamp01(1 - (low - 2) / 9), r = mulberry32(i * 7 + 3);
    if (r() > near * k) continue;
    const hx = x! - low * Math.tan(rad(ex!)), hz = z! - low * Math.tan(rad(so!)), a = r() * 6.283, v = (4 + 8 * r()) * (0.5 + 0.5 * near);
    grain(hx + Math.cos(a) * 1.3, hz + Math.sin(a) * 1.3, Math.cos(a) * v, 0.25 + 0.95 * r() * r(), Math.sin(a) * v, t - te, 0.8 + 0.7 * r());
  }
}
/** What her feet throw up as they drag; and all at once where she touches and where she is caught. */
function plough(T: number): void {
  const RATE = 200, LIFE = 3.2;
  for (let i = Math.max(0, Math.ceil((T - LIFE) * RATE)); i < Math.min(T, STOP - 0.1) * RATE; i++) {
    const te = i / RATE, r = mulberry32(i * 11 + 5);
    if (hopAt(te) > 0.06) continue;
    const [x, z] = footAt((i % 3) as 0 | 1 | 2, te), v = (alongAt(te + 0.02) - alongAt(te)) / 0.02, a = (r() - 0.5) * 2.6;
    grain(x, z, v * (0.35 + 0.5 * r()) * Math.cos(a), 0.5 + 0.28 * v * r(), v * 0.55 * Math.sin(a), T - te, 1.6 + 1.8 * r());
  }
  for (const [te, n, up, out, seed] of [[0, 90, 1.9, 3.2, 1], [DOWN.hop, 70, 1.5, 2.6, 2], [DOWN.blow, 190, 3.6, 4.2, 3]] as const) {
    const age = T - te, r = mulberry32(seed), x0 = alongAt(te), z0 = lineZ(x0), v = te === DOWN.blow ? 2.4 : DOWN.v0 * 0.45;
    if (age < 0 || age > 6) continue;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = 1.6 + 1.2 * r(), w = out * (0.3 + r());
      grain(x0 + Math.cos(a) * d, z0 + Math.sin(a) * d, Math.cos(a) * w + v * r(), up * (0.25 + r()), Math.sin(a) * w, age - 0.05 * r(), 2.4 + 3.2 * r());
    }
  }
}

/* ---------- the plain as it was ---------- */
const LAND = /^(Rocks|Pebbles|Gravel|Ridge|Mounds|Wall|Ground|Rabbit|Base|Landing)/;
let away: { o: THREE.Object3D; mask: number }[] | null = null, lit: { l: THREE.Light; was: number }[] = [];
const flame = { in: scene as THREE.Object3D, position: V(0, 0, 0), distance: 0, intensity: 0 };
/** Everything goes that came later than she did, or that belongs to the game: not switched off (a light inside would go, and every material would be built anew), only not drawn. */
function clearPlain(): void {
  if (away) return;
  away = [];
  sunState.of = sunState.tau;
  for (const c of scene.children) {
    if (c === ship || c === sky || (c as THREE.Light).isLight || LAND.test(c.name) || c.children.some((x) => LAND.test(x.name))) continue;
    c.traverse((o) => {
      if ((o as THREE.Light).isLight || !((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite)) return;
      away!.push({ o, mask: o.layers.mask });
      o.layers.mask = 0;
    });
  }
  scene.traverse((o) => {
    const l = o as THREE.PointLight;
    if ((l.isPointLight || (o as THREE.SpotLight).isSpotLight) && l !== flameLight && !ship.getObjectById(l.id)) lit.push({ l, was: l.intensity });
  });
  setSun(FALL_TAU);
  // the light of the test fire is hers here; it is given back to where it belongs
  Object.assign(flame, { in: flameLight.parent!, distance: flameLight.distance, intensity: flameLight.intensity });
  flame.position.copy(flameLight.position);
  scene.add(flameLight);
}
/** The plain is the player's again: the ship that lies there, the bench, the sun, the ground. Safe to call at any time. */
export function leaveLanding(): void {
  if (stage.now === landing) stage.now = null;
  on.name = null;
  if (!away) return;
  for (const { o, mask } of away) o.layers.mask = mask;
  away = null;
  for (const { l, was } of lit.splice(0)) l.intensity = was;
  grains.visible = false;
  ship.removeFromParent();
  past?.rig.home();
  past?.rig.show({ panels: true });
  flameLight.intensity = flame.intensity;
  flameLight.distance = flame.distance;
  flameLight.position.copy(flame.position);
  flame.in.add(flameLight);
  groundFocus.at = null;
  showLanded(1);
  showTracks(STOP);
  setSun(gameTau());
  sunState.of = null;
}

/* ---------- a picture ---------- */
const spinTo = (deg: number): number => OUTER + rad(deg);
/** The ship's own frame, given in the world, taken to the group that turns about her middle. */
function setShip(m: THREE.Matrix4): void {
  m2.copy(m).multiply(m1.makeTranslation(0, MIDDLE, 0)).decompose(ship.position, ship.quaternion, s1);
  ship.updateMatrixWorld(true);
}
function flying(s: LandingShot, t: number): void {
  const [x, y, z, ex, so, turn] = at(s.ship!, t);
  past!.rig.home();
  past!.rig.show({ panels: true });
  v1.set(Math.sin(rad(ex!)), Math.cos(rad(ex!)) * Math.cos(rad(so!)), Math.sin(rad(so!))).normalize();
  q1.setFromUnitVectors(UP, v1);
  m2.compose(v2.set(x!, y!, z!), q1, s1.set(1, 1, 1)).multiply(m1.makeRotationY(spinTo(turn!)));
  setShip(m2.clone());
}
function sliding(T: number): void {
  const rig = past!.rig, d = T >= DOWN.blow + DOWN.falls ? lying() : downAt(T), broken = T > DOWN.blow + 0.05;
  if (rig.shown.panels === broken) rig.show({ panels: !broken });
  rig.home();
  for (const n of ['nose', 'fin222', 'leg', 'foot', 'terminal'] as Joint[]) if (n !== 'cover') d.joints[n].decompose(rig.bones[n].position, rig.bones[n].quaternion, rig.bones[n].scale);
  setShip(d.at);
  const inv = d.at.clone().invert();
  for (const n of ['fin110', 'finL'] as const) wingAt(n, T)?.premultiply(inv).decompose(rig.bones[n].position, rig.bones[n].quaternion, rig.bones[n].scale);
  // plates and splinters leave the side that took the blow
  const a = T - DOWN.blow - 0.05;
  if (a > 0 && a < 5) {
    chips.visible = true;
    const base = pol(96, 1.7, 7.4);
    chipSeed.forEach((c, i) => {
      const w = 1.6 + c.size * 6, up = 0.4 + 1.6 * Math.abs(c.v.y), p = v1.copy(base).applyMatrix4(d.at), u = Math.min(a, 3.2);
      p.x += (0.5 - c.v.z) * w * u;
      p.z += c.v.x * w * 1.6 * u;
      p.y += up * u - (G / 2) * u * u;
      const gy = heightAt(p.x, p.z) + 0.04, lies = p.y < gy;
      if (lies) p.y = gy;
      const k = i < 70 ? c.size * 1.5 : 0;
      chips.setMatrixAt(i, m1.compose(p.applyMatrix4(inv), q1.setFromAxisAngle(c.axis, c.from + c.turn * (lies ? 2 : u) * 2), v2.set(k, k * 0.3, k * 1.4)));
    });
    chips.instanceMatrix.needsUpdate = true;
  }
}
const on = { name: null as LandingShotName | null, t0: 0, at: null as number | null };
/** Every window dark but Bolt's. */
const keptOn = (k: number) => (i: number): number => (i === BOLT_PANE ? k : 0);

function draw(name: LandingShotName, t: number): void {
  const s: LandingShot = LANDING_SHOTS[name], T = s.from === undefined ? -1 : s.from + t;
  clearPlain();
  for (const { l } of lit) l.intensity = 0; // his lamps and hers are not there yet; whoever drives one goes on doing so every frame
  takeShip(scene);
  beginShip();
  grainN = 0;
  strike(true); // the stone has torn her tail open long ago
  if (skin) skin.visible = false;
  if (s.ship) {
    flying(s, t);
    blast(t, s);
  } else {
    sliding(T);
    plough(T);
  }
  if (skin) skin.visible = true;
  showLanded(name === 'L6' ? 1 : 0, 0); // his digging and raking came later
  showTracks(Math.max(0, T));
  // her lights: one window, and the red one at her nose
  const glow = blowAt(T);
  lightShip(keptOn(name === 'L0' ? 0 : glow > 0 && glow < 0.4 ? 0.95 - 0.7 * Math.sin((Math.PI * glow) / 0.4) : 0.95), 0, 2.4);
  beacon.material.opacity = t % 1.1 < 0.45 ? 0.9 : 0.05;
  for (const g of s.gas ?? []) jet(g[2]!, g[3]!, t - g[0]!, g[1]!, g[4]!);
  // her engine, and its light on the soil
  const k = s.burn ? at(s.burn, t, true)[0]! : 0;
  burn.value = k * (1 + 0.06 * Math.sin(t * 43) + 0.05 * Math.sin(t * 71));
  plume.scale.set(0.8, 0.28 + 0.42 * Math.min(1.1, k), 0.8);
  endShip();
  const foot = plume.localToWorld(v1.set(0, -2.4, 0)), high = foot.y - heightAt(foot.x, foot.z);
  flameLight.position.set(foot.x, foot.y - Math.min(3, Math.max(0, high - 1.2)), foot.z);
  flameLight.distance = 26;
  flameLight.intensity = 150 * burn.value;
  // the camera
  const c = at(s.cam, t), shake = s.shake && !reduced() ? at(s.shake, t, true)[0]! : 0;
  const [px, py, pz, lx, ly, lz, angle, roll] = c as [number, number, number, number, number, number, number, number];
  camera.position.set(px, Math.max(py + heightAt(px, pz), heightAt(px, pz) + 0.4), pz);
  camera.position.add(v3.set(Math.sin(t * 47) + 0.6 * Math.sin(t * 83), Math.sin(t * 59 + 1) + 0.6 * Math.sin(t * 97), Math.sin(t * 53 + 2)).multiplyScalar(shake * 0.6));
  camera.up.copy(UP);
  camera.lookAt(v1.set(lx, ly, lz));
  camera.rotateZ(rad(roll));
  const wide = Math.tan(rad(angle / 2)), fov = Math.min(96, THREE.MathUtils.radToDeg(2 * Math.atan(wide * Math.max(1, 1.6 / camera.aspect))));
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld(true);
  sky.position.copy(camera.position);
  groundFocus.at = { x: px + (lx - px) * 0.35, z: pz + (lz - pz) * 0.35 };
  // the shadows round her
  aimSunAt(ship.position.x, heightAt(ship.position.x, ship.position.z), ship.position.z);
  for (const a of [grainAt, grainC]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, grainN * a.itemSize);
    a.needsUpdate = true;
  }
  grains.geometry.setDrawRange(0, grainN);
  grains.visible = grainN > 0;
}

export const landing: Stage = {
  scene, camera, look: { plain: true, exposure: 1, amber: 0, bloom: 0, bloomThreshold: 1 }, shadows: true,
  update() {
    if (!on.name) return;
    const s: LandingShot = LANDING_SHOTS[on.name];
    draw(on.name, on.at ?? (reduced() ? s.still : Math.min(s.secs, (playNow() - on.t0) / 1000)));
  },
};

/* ---------- getting ready, and showing ---------- */
const ready = { state: 'no' as 'no' | 'making' | 'ready' | 'broken' };
/** Build what the plain does not know yet: the ship's shaders under its light. In the background; the space set must be there. Never rejects. */
async function prepare(): Promise<void> {
  ready.state = 'making';
  try {
    // she stands in the plain for the moment it takes to begin
    const was = ship.parent, seen = grains.visible;
    scene.add(ship);
    grains.visible = true;
    const built = Promise.all([buildShaders(ship, camera, scene), buildShaders(grains, camera, scene)]);
    if (was) was.add(ship);
    else ship.removeFromParent();
    grains.visible = seen;
    await built;
    ready.state = 'ready';
  } catch (e) {
    console.error(e);
    ready.state = 'broken';
  }
}
/** Once a frame: when the space set stands and the moment is calm, the plain's share is made ready too. */
export function tickLanding(calm: boolean): void {
  if (calm && ready.state === 'no' && past && spaceNow().state === 'ready') void prepare();
}
/** Can the ship come down now? Starts getting ready when nobody has yet; waits up to `most` ms of play for it. */
export async function landingReady(most = 0, stop: () => boolean = () => false): Promise<boolean> {
  const t0 = playNow();
  if (!(await spaceReady(stop)) || !past) return false;
  if (ready.state === 'no') void prepare();
  while (ready.state === 'making' && !stop() && playNow() - t0 < most) await new Promise((r) => setTimeout(r, 20));
  return ready.state === 'ready';
}
/** Cut to a shot. Only after landingReady(). amber: how far it is a memory. */
export function landingShot(name: LandingShotName, amber = 0): void {
  Object.assign(on, { name, t0: playNow(), at: null });
  landing.look.amber = amber;
  landing.look.exposure = (LANDING_SHOTS[name] as LandingShot).open ?? 1;
  stage.now = landing;
  landing.update(0);
}
export function holdLanding(name: LandingShotName, t: number, amber = 0): void {
  landingShot(name, amber);
  on.at = t;
  landing.update(0);
}
export const landingNow = (): { shot: LandingShotName | null; state: string } => ({ shot: stage.now === landing ? on.name : null, state: ready.state });

