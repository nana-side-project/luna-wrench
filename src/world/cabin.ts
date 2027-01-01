// The ship's cabin, the set of the short movies (art/blender/game_cabin.py): a scene of its own with its lamps, its one
// shadow light that follows the lit lamps, the stars outside the porthole and the wall screen. It is drawn instead of the
// Moon (render/stage.ts), never with it. The files come with the later pack 'cabin' (core/packs.ts); nothing here may be
// used before needPack('cabin') has said yes. What happens in the room is told by story/movies.
import * as THREE from 'three';
import { MOVIE } from '../config/tuning';
import { mulberry32, smooth } from '../core/math';
import { getModel, getNode } from '../core/models';
import { onPack, type PackStep } from '../core/packs';
import { V } from '../core/three-helpers';
import { shrinkTextures } from '../render/shrink';
import { tier } from '../render/quality';
import { buildShaders, uploadScene } from '../render/post';
import { getRenderer } from '../render/renderer';
import type { Stage } from '../render/stage';
import { speech } from '../story/speech';
import { reduced } from '../game/state';
import { holeRing, roundThing } from './notch';
import { SCREEN_DARK, buildWiring, isWiring, screenCanvas, wiringAt } from './memory-loss';

/** What the movies switch on and off; everything else always stands there. */
export const PROPS = ['Seed_Box', 'Straps_On', 'Straps_Off', 'Tag', 'Tag_Written', 'Harness_On', 'Harness_Off', 'Core', 'Socket_Cover', 'Scuff', 'Lifeline', 'Charm', 'Door'] as const;
export type Prop = (typeof PROPS)[number];
export const LAMPS = 12;

export interface CabinShot {
  pos: THREE.Vector3;
  at: THREE.Vector3;
  fov: number;
  /** a slow drift towards here over `secs`; with reduced motion the shot stands still */
  toPos?: THREE.Vector3;
  toAt?: THREE.Vector3;
  secs?: number;
  /** the room is thrown about: how far it is tilted (degrees) and how hard it trembles (0..1), at this second of the shot; not with reduced motion */
  sway?: (t: number) => { roll: number; shake: number };
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010204);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 400);
const stars = nightStars();
const key = new THREE.SpotLight(0xffdcb6, 0, 7, 1.15, 0.9, 1.4);
const fill = new THREE.PointLight(0xffc890, 0, 5, 1.5);
const hemi = new THREE.HemisphereLight(0xe8dccb, 0x4a3526, 0);
/** For a set that borrows the room (world/ship-night.ts) and lights it itself, after each update(). */
export const cabinLights = { key, fill, hemi };

const lamps = { now: new Float32Array(LAMPS), want: new Float32Array(LAMPS), rate: 1, tex: null as THREE.DataTexture | null, at: [] as THREE.Vector3[] };
/** The key light by hand (null: it follows the lamps). k: how far it has got there. */
const aim = { pos: V(0, 0, 0), at: V(0, 0, 0), k: 0, want: 0, secs: 1 };
const view = { shot: null as CabinShot | null, t: 0, shake: 0, dip: 0 };
/** Seconds since the blow that damaged Mira's memory (Infinity: long ago; -1: not yet), and whether they run. */
const memory = { t: Infinity, on: false };
/** Turning stars: radians a second now and wanted, and where the sky stands. */
export const spin = { v: 0, want: 0, ease: 1.2, angle: 0 };
const charm = { q: new THREE.Quaternion(), a: 0, v: 0, want: 0 };
const exposure = { from: 1, to: 1, t: 0, secs: 0 };
let time = 0;

/** The set for render/stage.ts. */
export const cabin: Stage = { scene, camera, look: { exposure: 1, amber: 0, bloom: 0.3, bloomThreshold: 1.6 }, update };
export const cabinNode = (name: string): THREE.Object3D => getNode(getModel('cabin'), name);

/** The stars of a set that has a window; each set keeps its own. */
export function nightStars(): THREE.Points {
  const n = 2600, r = mulberry32(5), p = new Float32Array(n * 3), c = new Float32Array(n * 3), v = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(180).toArray(p, i * 3);
    const b = 0.4 + 2.6 * r() ** 5;
    c.set([b, b * 0.95, b * 0.9], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true }));
}

/* ---------- getting ready, in steps ---------- */
/**
 * The hole in the pillar with its one notch (world/notch.ts), in place of the plain ring of the model: the triangles of the old one are
 * taken out of the wall, so that nothing of it stands inside the new one. The core that fills it is the same round thing as in his chest.
 */
function notchedHole(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  const wall = getNode<THREE.Mesh>(model, 'Cabin_Static'), hole = getNode(model, 'Socket');
  if (hole.getObjectByName('Hole_Ring')) return; // made ready again with the same files
  const g = wall.geometry, p = g.attributes.position!, ix = g.index!, keep: number[] = [], m = new THREE.Matrix4().copy(hole.matrixWorld).invert().multiply(wall.matrixWorld);
  const v = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)], far = (q: THREE.Vector3): number => Math.hypot(q.x, q.y);
  for (let i = 0; i < ix.count; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(m));
    const z = (v[0]!.z + v[1]!.z + v[2]!.z) / 3, x = (v[0]!.x + v[1]!.x + v[2]!.x) / 3, y = (v[0]!.y + v[1]!.y + v[2]!.y) / 3;
    if (Math.hypot(x, y) < 0.1 && z > -0.15 && z < 0.02 && Math.max(...v.map(far)) < 0.101) continue;
    keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  }
  g.setIndex(keep);
  hole.add(holeRing());
  const core = getNode(model, 'Core'), now = roundThing().group;
  now.position.copy(core.worldToLocal(hole.localToWorld(V(0, 0, -0.002))));
  now.quaternion.copy(core.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(hole.getWorldQuaternion(new THREE.Quaternion()));
  for (const n of ['Core_Body_Mesh', 'Core_Glow_Mesh']) getNode(model, n).visible = false;
  core.add(now);
}
function build(): void {
  const model = getModel('cabin');
  for (const o of [...scene.children]) if (!isWiring(o)) scene.remove(o); // fetched a second time: what was made from the first goes; the wiring is made once, and stays
  shrinkTextures(model, 1024, 512);
  notchedHole(model);
  scene.add(model, stars, key, key.target, fill, hemi);
  const basic = (name: string, m: THREE.MeshBasicMaterialParameters): void => {
    getNode<THREE.Mesh>(model, name).material = new THREE.MeshBasicMaterial(m);
  };
  model.traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!m.isMesh) return;
    if (m.material.name === 'Glass') m.material.envMapIntensity = 0.2;
    if (m.material.name !== 'Cabin') return;
    m.castShadow = m.receiveShadow = true;
    m.material.shadowSide = THREE.FrontSide;
    for (const t of [m.material.map, m.material.normalMap]) if (t) t.anisotropy = tier.anisotropy;
  });
  lamps.tex = new THREE.DataTexture(new Float32Array(LAMPS * 4), LAMPS, 1, THREE.RGBAFormat, THREE.FloatType);
  basic('Lamps', { map: lamps.tex });
  lamps.at = Array.from({ length: LAMPS }, (_, i) => getNode(model, 'Lamp_' + String(i).padStart(2, '0')).position.clone());
  basic('Lamp_Red_Mesh', { color: new THREE.Color(0.1, 0.01, 0.008) });
  basic('Screen_Mesh', { map: screenCanvas().tex, color: new THREE.Color(1.9, 1.9, 1.9) });
  charm.q.copy(getNode(model, 'Charm').quaternion);
  buildWiring(scene);
  key.castShadow = true;
  key.shadow.mapSize.set(tier.shadow, tier.shadow);
  key.shadow.bias = -0.0035;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 4;
  key.shadow.camera.near = 0.15;
  showProps([]);
  lightLamps(null, 0);
  write([]);
  update(0);
}
let mirrored: THREE.WebGLRenderTarget | null = null;
/** What the room itself throws back: one picture of it with all lamps lit, made once; its strength follows the lamps. */
function reflections(): void {
  const r = getRenderer(), pm = new THREE.PMREMGenerator(r);
  lightLamps(ALL, 0);
  update(0);
  mirrored?.dispose();
  scene.environment = null;
  mirrored = pm.fromScene(scene, 0.02, 0.1, 100, { position: V(-0.3, 1.5, 0.75) });
  scene.environment = mirrored.texture;
  pm.dispose();
  lightLamps(null, 0);
  update(0);
}
/** The room's cast, set by actors/bolt-stage.ts: what else needs its shaders built ahead, and one frame of it all, drawn unseen. */
export const cabinCast = { shaders: [] as THREE.Object3D[], rehearse: (): void => {} };
/** What makes the pack ready once its files are there. May run again after dropPack(). */
export function readyCabin(): PackStep[] {
  const maps = new Set<THREE.Texture>();
  const upload = [0, 1, 2].map((i): PackStep => () => {
    getModel('cabin').traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      for (const t of [m?.map, m?.roughnessMap, m?.normalMap]) if (t && t !== lamps.tex) maps.add(t);
    });
    const t = [...maps][i];
    if (t) getRenderer().initTexture(t);
  });
  return [
    build,
    ...upload,
    () => buildShaders(scene, camera, scene),
    reflections,
    () => buildShaders(scene, camera, scene), // the reflections are part of the shaders
    async () => {
      for (const o of cabinCast.shaders) await buildShaders(o, camera, scene);
    },
    () => uploadScene(scene, camera),
    () => cabinCast.rehearse(), // his shadow's shaders are built only by drawing it
  ];
}
onPack('cabin', readyCabin);

/* ---------- what a movie asks for ---------- */
const ALL = Array.from({ length: LAMPS }, (_, i) => i);
/** The ring of the hole. It is wider than the plate that covers it, so it is away while the plate is on. */
export const showHole = (on: boolean): void => void (cabinNode('Hole_Ring').visible = on);
/** Show exactly these movable things. */
export function showProps(names: readonly Prop[]): void {
  for (const n of PROPS) cabinNode(n).visible = names.includes(n);
  showHole(!names.includes('Socket_Cover'));
}
/** Which ceiling lamps are lit (null = none), and how many seconds one takes to come or go. */
export function lightLamps(list: readonly number[] | null, secs = 0.9): void {
  lamps.rate = secs > 0 ? 1 / secs : Infinity;
  for (let i = 0; i < LAMPS; i++) {
    lamps.want[i] = list?.includes(i) ? 1 : 0;
    if (secs <= 0) lamps.now[i] = lamps.want[i]!;
  }
}
/** What Mira's memory hangs on: whole, struck now, or as it has been since. */
export function memoryIs(how: 'whole' | 'struck' | 'broken'): void {
  Object.assign(memory, { t: how === 'broken' ? Infinity : how === 'whole' ? -1 : 0, on: how === 'struck' });
  wiringAt(memory.t);
}
/** Seconds since the blow, while she loses it; null when all is still. */
export const memoryFails = (): number | null => (memory.on ? memory.t : null);
export const lampsLit = (): number => lamps.want.reduce((a, b) => a + b, 0);
/** The shadow light goes to `pos` and shines at `at` over `secs`; null: back under the lit lamps. */
export function aimKey(to: { pos: THREE.Vector3; at: THREE.Vector3 } | null, secs: number): void {
  if (to) {
    aim.pos.copy(to.pos);
    aim.at.copy(to.at);
  }
  aim.want = to ? 1 : 0;
  aim.secs = secs;
  if (secs <= 0) aim.k = aim.want;
}
/** Cut to a shot. */
export function cabinShot(s: CabinShot): void {
  view.shot = s;
  view.t = 0;
  place(0);
}
/** The hull is knocked: the lamps sink once and come back, and the picture trembles for a moment (not with reduced motion). */
export function shakeCabin(): void {
  view.dip = MOVIE.dip[1];
  if (!reduced()) view.shake = MOVIE.shake;
}
export function exposeCabin(to: number, secs: number): void {
  Object.assign(exposure, { from: cabin.look.exposure, to, t: 0, secs });
  if (secs <= 0) cabin.look.exposure = to;
}
/** The small thing that hangs by the porthole: the angle it floats at. */
export function swingCharm(angle: number, now = false): void {
  charm.want = angle;
  if (now) {
    charm.a = angle;
    charm.v = 0;
  }
}
/** The wall screen: a small line over a large one (none: it glows without words). */
export function write(lines: readonly string[]): void {
  const { g, tex } = screenCanvas(), w = g.canvas.width, h = g.canvas.height;
  g.fillStyle = SCREEN_DARK;
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.fillStyle = '#ffb45c';
  const font = getComputedStyle(document.documentElement).getPropertyValue('--f-voice') || 'monospace';
  if (lines[0]) {
    g.font = `40px ${font}`;
    g.fillText(lines[0], w / 2, 84);
  }
  if (lines[1]) {
    g.font = `96px ${font}`;
    g.fillText(lines[1], w / 2, 200);
  }
  g.fillStyle = 'rgba(0,0,0,.18)';
  for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 2);
  tex.needsUpdate = true;
}
/** The movie is over: its shadow map, the largest thing the room keeps in memory, goes (it is made again when next drawn). */
export function leaveCabin(): void {
  memory.on = false;
  key.shadow.map?.dispose();
  key.shadow.map = null;
}
/** Stars, charm, key and trembling as at the start of a movie. */
export function resetCabin(): void {
  Object.assign(spin, { v: 0, want: 0, ease: 1.2, angle: 0 });
  Object.assign(aim, { k: 0, want: 0 });
  view.shake = view.dip = 0;
  swingCharm(0, true);
  memoryIs('broken');
  cabin.look.amber = 0;
  time = 0;
}

/* ---------- per frame ---------- */
const mid = V(0, 0, 0), from = V(0, 0, 0), to = V(0, 0, 0), Z = V(0, 0, 1), q = new THREE.Quaternion();

function light(rdt: number): void {
  const d = lamps.tex!.image.data as Float32Array, on = MOVIE.lampOn, off = MOVIE.lampOff;
  let k = 0;
  view.dip = Math.max(0, view.dip - rdt);
  const power = 1 - MOVIE.dip[0] * Math.sin((Math.PI * view.dip) / MOVIE.dip[1]);
  mid.set(0, 0, 0);
  for (let i = 0; i < LAMPS; i++) {
    const w = lamps.want[i]! - lamps.now[i]!, most = Number.isFinite(lamps.rate) ? rdt * lamps.rate : 1;
    lamps.now[i]! += Math.max(-most, Math.min(most, w));
    const a = smooth(0, 1, lamps.now[i]!);
    // while Mira speaks the lit lamps lift a little, one after another round the ring
    const s = 1 + MOVIE.speak * speech.level * (reduced() ? 1 : 0.6 + 0.4 * Math.sin(time * 5 - (i * Math.PI) / 3));
    for (let c = 0; c < 3; c++) d[i * 4 + c] = off[c]! + on[c]! * a * s * power;
    d[i * 4 + 3] = 1;
    k += a;
    mid.addScaledVector(lamps.at[i]!, a);
  }
  lamps.tex!.needsUpdate = true;
  if (k > 0) mid.multiplyScalar(1 / k);
  k /= LAMPS;
  const lift = (1 + 0.5 * MOVIE.speak * speech.level) * power;
  aim.k += Math.max(-rdt / aim.secs, Math.min(rdt / aim.secs, aim.want - aim.k)) || 0;
  const e = smooth(0, 1, aim.k);
  key.position.set(mid.x * 0.75, 3, mid.z * 0.75);
  key.target.position.set(key.position.x * 0.3, 0.6, key.position.z * 0.3);
  key.position.lerp(aim.pos, e);
  key.target.position.lerp(aim.at, e);
  key.intensity = 17 * Math.min(1, k * LAMPS) * (0.25 + 0.75 * k) * lift;
  fill.position.set(mid.x * 0.8, 2.55, mid.z * 0.8);
  fill.intensity = 2.6 * k * lift;
  hemi.intensity = 0.05 + 0.42 * k * lift;
  scene.environmentIntensity = 0.04 + 0.96 * k * lift;
}

/** The shots are composed for a wide picture: a narrow one keeps their width. */
export const shotFov = (fov: number, aspect: number): number => Math.min(96, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, 1.5 / aspect))));
function place(rdt: number): void {
  const s = view.shot;
  if (!s) return;
  view.t += rdt;
  view.shake = Math.max(0, view.shake - rdt);
  // it starts and stops softly, so that no shot ever jerks
  const k = s.secs && !reduced() ? smooth(0, 1, Math.min(1, view.t / s.secs)) : 0;
  from.copy(s.pos).lerp(s.toPos ?? s.pos, k);
  to.copy(s.at).lerp(s.toAt ?? s.at, k);
  if (view.shake > 0) {
    const a = (view.shake / MOVIE.shake) ** 2 * 0.012;
    from.x += Math.sin(time * 41) * a;
    from.y += Math.sin(time * 53 + 1) * a;
    to.y += Math.sin(time * 37 + 2) * a;
  }
  const sway = s.sway && !reduced() ? s.sway(view.t) : null;
  if (sway) {
    const a = sway.shake * 0.02;
    from.x += Math.sin(time * 43) * a;
    from.y += Math.sin(time * 57 + 1) * a;
    to.y += Math.sin(time * 39 + 2) * a;
  }
  camera.position.copy(from);
  camera.lookAt(to);
  if (sway) camera.rotateZ(THREE.MathUtils.degToRad(sway.roll));
  const fov = shotFov(s.fov, camera.aspect);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

function update(rdt: number): void {
  time += rdt;
  light(rdt);
  if (memory.on) wiringAt((memory.t += rdt));
  if (exposure.t < exposure.secs) {
    exposure.t += rdt;
    cabin.look.exposure = exposure.from + (exposure.to - exposure.from) * smooth(0, 1, exposure.t / exposure.secs);
  }
  spin.v += (spin.want - spin.v) * (1 - Math.exp(-rdt / spin.ease));
  spin.angle += spin.v * rdt;
  // with reduced motion the sky does not turn: it stands in one of a few places (three stills)
  stars.rotation.z = reduced() ? Math.round(spin.angle / 0.6) * 0.6 : spin.angle;
  // the charm floats on its string like something in water
  for (let n = 0; n < 4; n++) {
    charm.v += ((charm.want - charm.a) * 9 - charm.v * 1.6) * (rdt / 4);
    charm.a += charm.v * (rdt / 4);
  }
  cabinNode('Charm').quaternion.copy(charm.q).multiply(q.setFromAxisAngle(Z, (reduced() ? charm.want : charm.a) + (reduced() ? 0 : 0.03 * Math.sin(time * 0.9))));
  place(rdt);
}
/** For pictures and tests. */
export const cabinState = (): { lamps: number; spin: number; angle: number; exposure: number } => ({ lamps: lampsLit(), spin: spin.v, angle: spin.angle, exposure: cabin.look.exposure });
