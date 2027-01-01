// Yui's workshop on the Earth, the set of the movie of chapter 2 (art/blender/game_workshop.py): one room of old ships' boards with a
// bench, a window to the heap and the neighbour's ship, and in it Yui and her hand (actors/yui.ts). Like the cabin a scene of its own,
// drawn instead of the Moon (render/stage.ts). The files come with the later pack 'workshop'; readyWorkshop() makes them ready, and may
// do so a second time after the pack was thrown away. What happens in the room is told by story/movies/e-yui.ts.
import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { getModel, getNode } from '../core/models';
import type { PackStep } from '../core/packs';
import { V } from '../core/three-helpers';
import { GLOWS, LIT, SHADOW, type LightKind } from '../config/yui';
import { batchSet, type BatchedSet } from '../render/batch';
import { buildShaders, uploadScene } from '../render/post';
import { getRenderer } from '../render/renderer';
import { shrinkTextures } from '../render/shrink';
import { tier } from '../render/quality';
import type { Stage } from '../render/stage';
import { nightStars, shotFov } from './cabin';
import { roundThing, type RoundThing } from './notch';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 400);
/** The set for render/stage.ts. `beforeDraw`: whoever tells the story moves everything there, once a frame. */
export const workshopStage: Stage = { scene, camera, look: { exposure: 1, amber: 0, bloom: 0.3, bloomThreshold: 1.6 }, update };
export const story = { beforeDraw: null as ((rdt: number) => void) | null };

/** The lights: always the same number of them, so that no shader has to be built during the movie. */
export const rig = {
  /** the ceiling lamp, and the only shadows */
  key: new THREE.SpotLight(0xffffff, 0, 9, 1.32, 0.75, 1.5),
  /** a beam without shadows: the spot of the mirror, his headlight, the moon over the heap */
  beam: new THREE.SpotLight(0xffffff, 0, 9, 0.3, 0.5, 1.6),
  up: new THREE.PointLight(0xffffff, 0, 7, 1.5),
  stove: new THREE.PointLight(0xff6a20, 0, 3.5, 1.7),
  /** for what the hand of a shot needs, and the light of the receiver */
  fill: new THREE.PointLight(0xffd0a0, 0, 3, 1.7),
  radio: new THREE.PointLight(0xff7a28, 0, 1.8, 1.7),
  hemi: new THREE.HemisphereLight(0xffffff, 0x4a3526, 0),
};

interface Kept { o: THREE.Object3D; parent: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }
interface Built {
  root: THREE.Group;
  batch: BatchedSet;
  kept: Kept[];
  nodes: Map<string, THREE.Object3D>;
  core: RoundThing;
  halo: { radio: THREE.Sprite; ship: THREE.Sprite; core: THREE.Sprite };
  moon: THREE.Group;
  dust: THREE.Points;
  soot: { alpha: Float32Array; far: Float32Array; at: THREE.Vector2[]; color: THREE.BufferAttribute };
  line: { mesh: THREE.Mesh; from: Float32Array };
  env: Partial<Record<LightKind, THREE.WebGLRenderTarget>>;
}
let set: Built | null = null;
export const workshopBuilt = (): boolean => !!set;
const built = (): Built => {
  if (!set) throw new Error('the workshop is not ready');
  return set;
};
export const part = (name: string): THREE.Object3D => {
  const o = built().nodes.get(name);
  if (!o) throw new Error(`the workshop has no ${name}`);
  return o;
};
/** What stands there only when a shot says so. */
const OPTIONAL = [
  'Mark_7', 'Mark_Yui_New', 'Mark_7_Again', 'Mark_Mira', 'Mark_Baby', 'Pencil', 'Umbrella', 'Umbrella_Shaft', 'Cloth_Closed', 'Cloth_Open', 'Ice_Kit_Later', 'Wrench', 'Core_Burnt', 'Cup', 'Hand_Mirror',
  'Potato_Half_A', 'Potato_Half_B', 'Rag', 'Lantern', 'Ship_Windows', 'Bolt_Seat', 'Chest', 'Core_Live', 'Batteries_11', 'Battery_12', 'Picture_Six', 'Yui_Arm', 'Old_Arm', 'Yui', 'Reflection', 'Soot', 'Old_Figure', 'Out_Village', 'Day_Slits',
] as const;

const dot = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'), g = (c.width = c.height = 64, c.getContext('2d')!), q = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  for (const [at, a] of [[0, 0.8], [0.3, 0.28], [1, 0]] as const) q.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};
let dotTex: THREE.CanvasTexture | null = null;
/** A soft round glow. */
export function haloSprite(size: number, r: number, g: number, b: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (dotTex ??= dot()), color: new THREE.Color(r, g, b), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}
/** The warmth that the round thing in his chest throws around itself. */
export function coreHalo(): THREE.Sprite {
  const s = haloSprite(0.42, 0.5, 0.17, 0.03);
  s.position.z = 0.03;
  return s;
}
/** The mirror in her hand throws light, so its face has it: no lamp, a pale sheen and a glint. */
function glint(): THREE.Group {
  const g = new THREE.Group(), face = new THREE.Mesh(new THREE.CircleGeometry(0.05, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.2, 0.1) })), shine = haloSprite(0.12, 0.75, 0.55, 0.3);
  shine.material.depthTest = false; // it lies on the face, whichever way that is turned
  face.position.z = 0.0075;
  shine.position.set(-0.012, 0.014, 0.012);
  g.add(face, shine);
  return g;
}
/** The half moon that stands in the gap of the cloth. */
function moonBall(): THREE.Group {
  // her sun stands square to the eye, wherever that is: the line between light and dark goes through her middle
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms: { s: { value: V(0.9, 0.32, 0.3) } },
    vertexShader: 'varying vec3 n, sun; uniform vec3 s; void main(){ n = normal; vec3 eye = normalize(cameraPosition - modelMatrix[3].xyz); sun = normalize(normalize(s - eye * dot(s, eye)) + eye * .1); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 n, sun;
      void main(){ vec3 k = normalize(n); float l = smoothstep(-.02, .3, dot(k, normalize(sun))), q = .5 + .5 * sin(k.x * 5. + k.y * 3.) * sin(k.y * 6. - k.x * 2.);
        gl_FragColor = vec4(vec3(.80, .78, .70) * (1. - .35 * q) * 1.6 * (l + .012), 1.); }`,
  }));
  const halo = haloSprite(11, 0.12, 0.14, 0.19);
  halo.position.z = -0.4;
  g.add(m, halo);
  g.visible = false;
  return g;
}
/** Grains in the light of his lamp: they hang in the cone of rig.beam. */
function grains(): THREE.Points {
  const n = 90, r = mulberry32(7), p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = 0.3 + 0.62 * Math.sqrt(r()), w = r() * 6.283, d = Math.sqrt(r()) * t * 0.9, b = 0.12 + 0.6 * r() ** 3;
    p.set([Math.cos(w) * d, Math.sin(w) * d, -t], i * 3);
    c.set([b, b * 0.9, b * 0.74], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.006, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  o.visible = false;
  o.frustumCulled = false;
  return o;
}

/* ---------- getting ready, in steps ---------- */
function build(): void {
  const root = getModel('workshop'), stars = nightStars();
  scene.clear();
  scene.background = new THREE.Color().setRGB(0.01, 0.02, 0.042);
  shrinkTextures(root, 1024, 512);
  scene.add(root, stars, rig.key, rig.key.target, rig.beam, rig.beam.target, rig.up, rig.stove, rig.fill, rig.radio, rig.hemi);
  root.traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!m.isMesh) return;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    if (m.material.name === 'Glass') m.material.depthWrite = false;
    if (m.material.name !== 'Workshop') return;
    m.castShadow = m.receiveShadow = true;
    m.material.shadowSide = THREE.DoubleSide;
    for (const t of [m.material.map, m.material.normalMap]) if (t) t.anisotropy = tier.anisotropy;
  });
  const { key } = rig;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow, SHADOW);
  key.shadow.camera.near = 0.2;

  root.updateMatrixWorld(true);
  // the round thing in his chest is the one that fits the hole in the ship
  const live = getNode(root, 'Core_Live'), core = roundThing(true), warm = coreHalo();
  for (const n of ['Core_Live_Mesh', 'Core_Live_Glow']) getNode(root, n).visible = false;
  core.group.rotation.z = Math.PI;
  core.group.position.z = 0.058 - live.position.z;
  core.group.add(warm);
  live.add(core.group);

  // the line on the post is drawn before our eyes, so it is a shape of its own
  const line = getNode<THREE.Mesh>(root, 'Mark_7_Mesh'), p = line.geometry.attributes.position!;
  const from = new Float32Array(p.count * 3), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).toArray(from, i * 3);
  line.geometry = line.geometry.clone();
  line.geometry.setAttribute('position', new THREE.BufferAttribute(from.slice(), 3));
  line.frustumCulled = false;
  line.castShadow = false;

  // of the neighbour's ship one window is lit, and nothing beside it
  getNode(root, 'Out_Ship_Window').traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry>;
    if (!m.isMesh) return;
    const at = m.geometry.attributes.position!, ix = m.geometry.index!, keep: number[] = [], w = m.getWorldPosition(V(0, 0, 0)).z, d = (i: number): number => v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).z;
    for (let i = 0; i < ix.count; i += 3) if (Math.abs(d(ix.getX(i)) - w) < 2) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
    m.geometry = m.geometry.clone();
    m.geometry.setIndex(keep);
  });

  const soot = getNode<THREE.Mesh<THREE.BufferGeometry>>(root, 'Soot_Mesh'), sp = soot.geometry.attributes.position!, c0 = soot.geometry.attributes.color!, alpha = new Float32Array(sp.count);
  soot.updateMatrix();
  const color = new THREE.BufferAttribute(new Float32Array(sp.count * 4), 4), at: THREE.Vector2[] = [];
  for (let i = 0; i < sp.count; i++) {
    alpha[i] = c0.getW(i);
    color.setXYZW(i, c0.getX(i), c0.getY(i), c0.getZ(i), alpha[i]!);
    v.fromBufferAttribute(sp, i).applyMatrix4(soot.matrix);
    at.push(new THREE.Vector2(v.x, v.y));
  }
  soot.geometry = soot.geometry.clone();
  soot.geometry.setAttribute('color', color);

  const batch = batchSet(root, 'Workshop', Object.keys(GLOWS), ['Mark_7']);
  scene.add(batch.solid, batch.glow);
  const kept: Kept[] = [], nodes = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    kept.push({ o, parent: o.parent!, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
    if (o.name) nodes.set(o.name, o);
  });
  const halo = { radio: haloSprite(0.17, 1, 0.35, 0.09), ship: haloSprite(2.4, 0.3, 0.16, 0.06), core: warm }, moon = moonBall(), dust = grains();
  getNode(root, 'Radio_Lamp').add(halo.radio);
  halo.radio.position.z = 0.02;
  getNode(root, 'Hand_Mirror').add(glint());
  scene.add(halo.ship, moon, dust);
  halo.ship.position.copy(getNode(root, 'Out_Ship_Window').getWorldPosition(V(0, 0, 0))).add(V(0, 0, 0.5));
  set?.batch.dispose();
  set = { root, batch, kept, nodes, core, halo, moon, dust, soot: { alpha, far: new Float32Array(alpha.length), at, color }, line: { mesh: line, from }, env: {} };
  // thrown away with its files: the copies in the batches go too, and nobody may use the set until it is built again
  const gone = (): void => {
    line.geometry.removeEventListener('dispose', gone);
    if (set?.root !== root) return;
    leaveWorkshop();
    for (const e of Object.values(set.env)) e?.dispose();
    batch.dispose();
    // these hang on the scene, not on the model, and are made anew with it (the square of a sprite belongs to three.js)
    for (const own of [stars, halo.ship, moon, dust]) own.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (!(o as THREE.Object3D as THREE.Sprite).isSprite) m.geometry?.dispose();
      m.material?.dispose();
    });
    scene.clear();
    scene.environment = null;
    set = null;
  };
  line.geometry.addEventListener('dispose', gone);
  resetWorkshop();
}
/** What the room itself throws back, once by lamp light and once in the dark. */
function reflections(kind: LightKind): void {
  const s = built(), pm = new THREE.PMREMGenerator(getRenderer());
  resetWorkshop();
  workshopLight(kind);
  s.batch.sync();
  scene.environment = null;
  s.env[kind]?.dispose();
  s.env[kind] = pm.fromScene(scene, 0.02, 0.1, 100, { position: V(0.3, 1.5, 0.3) });
  pm.dispose();
}
/** The room's cast, set by actors/bolt-stage.ts and actors/yui.ts: what is prepared with the room, and one frame of it all, drawn unseen. */
export const workshopCast = { built: [] as (() => void)[], shaders: [] as THREE.Object3D[], rehearse: (): void => {} };
/** What makes the pack ready once its files are there: for onPack('workshop', …). May run again after dropPack(). */
export function readyWorkshop(): PackStep[] {
  const maps = new Set<THREE.Texture>();
  return [
    () => {
      build();
      for (const f of workshopCast.built) f();
    },
    ...[0, 1, 2].map((i): PackStep => () => {
      built().root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.name === 'Workshop') for (const t of [m.map, m.roughnessMap, m.normalMap]) if (t) maps.add(t);
      });
      const t = [...maps][i];
      if (t) getRenderer().initTexture(t);
    }),
    () => reflections('night'),
    () => reflections('dark'),
    () => {
      workshopLight('night');
      return buildShaders(scene, camera, scene);
    },
    async () => {
      for (const o of workshopCast.shaders) await buildShaders(o, camera, scene);
    },
    () => uploadScene(scene, camera),
    () => workshopCast.rehearse(),
    () => resetWorkshop(),
  ];
}

/* ---------- what the movie asks for ---------- */
/** Everything back in its place, and only what always stands there to be seen. */
export function resetWorkshop(): void {
  if (!set) return;
  for (const { o, parent, p, q, s } of set.kept) {
    if (o.parent !== parent) parent.add(o);
    o.position.copy(p);
    o.quaternion.copy(q);
    o.scale.copy(s);
  }
  showParts([]);
  coreGlow(1);
  set.moon.visible = set.dust.visible = false;
  set.halo.ship.visible = false;
  drawLine(1, 1);
  wipeSoot([], 0);
}
/** Of what does not always stand there, exactly these are to be seen. */
export function showParts(names: readonly string[]): void {
  for (const n of OPTIONAL) part(n).visible = names.includes(n);
}
export function hidePart(name: string): void {
  part(name).visible = false;
}
let hearth = 0;
/** The fire in the stove lives, so that no picture of the room ever stands quite still. */
export function flicker(t: number): void {
  rig.stove.intensity = hearth * (1 + 0.13 * Math.sin(t * 5.1) * Math.sin(t * 1.7) + 0.09 * Math.sin(t * 8.3 + 2 * Math.sin(t * 0.9)));
}
const c = new THREE.Color();
/** How strongly a thing glows (0: as it looks when it is off). */
export function glow(name: keyof typeof GLOWS, k: number): void {
  const [r, g, b] = GLOWS[name];
  if (k > 0) c.setRGB(r * k, g * k, b * k);
  else if (name.startsWith('Radio')) c.setRGB(0.05, 0.03, 0.015);
  else if (name === 'Out_Ship_Window' || name === 'Stove_Glow') c.setRGB(0.01, 0.008, 0.006);
  else c.setRGB(0.16, 0.145, 0.12);
  built().batch.color(name, c);
}
export interface LightOver { key?: number; up?: number; hemi?: number; env?: number; stove?: number }
/** The light of a shot: the ceiling lamp burns, or it is dark. The numbers multiply what is usual. */
export function workshopLight(kind: LightKind, over: LightOver = {}): void {
  const L = LIT[kind], lamp = part('Light_Ceiling').position, { key, beam, up, stove, fill, radio, hemi } = rig;
  key.color.setHex(L.key[1]);
  key.intensity = L.key[0] * (over.key ?? 1);
  key.position.copy(lamp);
  key.target.position.set(lamp.x, 0, lamp.z);
  up.color.setHex(L.up[1]);
  up.intensity = L.up[0] * (over.up ?? 1);
  up.position.set(lamp.x, 1.75, lamp.z);
  hemi.color.setHex(L.hemi[1]);
  hemi.groundColor.setHex(L.hemi[2]);
  hemi.intensity = L.hemi[0] * (over.hemi ?? 1);
  stove.position.copy(part('Light_Stove').position);
  hearth = stove.intensity = L.stove * (over.stove ?? 1);
  radio.position.set(-2.72, 1, -2.3);
  beam.intensity = fill.intensity = radio.intensity = 0;
  beam.decay = 1.6;
  beam.distance = 9;
  for (const n of Object.keys(GLOWS) as (keyof typeof GLOWS)[]) glow(n, L.glow[n] ?? 0);
  scene.environment = built().env[kind]?.texture ?? null;
  scene.environmentIntensity = over.env ?? 1;
}
/** The small lamp of the receiver and what it lights, 0..1. */
export function radioLamp(k: number): void {
  glow('Radio_Lamp', 0.5 + 4.5 * k);
  rig.radio.intensity = 0.08 + 0.5 * k;
  const h = built().halo.radio;
  h.material.color.setRGB(1.25 * k, 0.42 * k, 0.1 * k);
  h.visible = k > 0.01;
}
/** The one window of the neighbour's ship, 0..1. */
export function shipWindow(k: number): void {
  glow('Out_Ship_Window', 9 * k);
  const h = built().halo.ship;
  h.visible = k > 0.01;
  h.material.color.setRGB(0.42 * k, 0.21 * k, 0.07 * k);
}
export function coreGlow(k: number): void {
  built().core.glow(k);
  built().halo.core.material.opacity = Math.min(1, k);
}
export function moonAt(p: THREE.Vector3 | null, r = 1): void {
  const m = built().moon;
  m.visible = !!p;
  if (!p) return;
  m.position.copy(p);
  m.scale.setScalar(r);
}
/** A beam from here to there; dust: with grains hanging in it. */
export function beam(p: THREE.Vector3, at: THREE.Vector3, color: number, k: number, angle: number, soft: number, dust = 0): void {
  const b = rig.beam;
  b.position.copy(p);
  b.target.position.copy(at);
  b.color.setHex(color);
  b.intensity = k;
  b.angle = angle;
  b.penumbra = soft;
  const d = built().dust;
  d.visible = dust > 0;
  if (!dust) return;
  const L = p.distanceTo(at), w = Math.tan(angle) * L;
  d.position.copy(p);
  d.lookAt(at.clone().multiplyScalar(-1).addScaledVector(p, 2)); // its cone opens to -z
  d.scale.set(w, w, L);
  (d.material as THREE.PointsMaterial).opacity = dust;
}
/** The line on the post drawn so far (0..1, left to right) and the figure over it (first its bar, then its leg). */
export function drawLine(line: number, seven: number): void {
  const { mesh, from } = built().line, p = mesh.geometry.attributes.position as THREE.BufferAttribute;
  const bar = Math.min(1, seven / 0.4), leg = Math.max(0, (seven - 0.4) / 0.6), front = -1 + 2 * line;
  const SEVEN = { left: 0.22, right: 0.41, top: 0.29, bar: 0.18, foot: 0.01, lean: 0.62 }; // where it stands, in the shape's own measure
  for (let i = 0; i < p.count; i++) {
    let x = from[i * 3]!, y = from[i * 3 + 1]!;
    if (y < -0.2) {
      x = Math.min(x, front);
      if (line <= 0) y = from[1]!;
    } else if (seven <= 0) (x = SEVEN.left), (y = SEVEN.top);
    else {
      const low = SEVEN.bar + (SEVEN.foot - SEVEN.bar) * leg;
      if (y < low) (x += (low - y) * SEVEN.lean), (y = low);
      x = Math.min(x, SEVEN.left + (SEVEN.right - SEVEN.left) * bar);
    }
    p.setXY(i, x, y);
  }
  p.needsUpdate = true;
}
/** Where the pencil's tip is, in the world: along the line (0..1), or along the figure. */
export function lineTip(line: number, seven: number): THREE.Vector3 {
  const m = built().line.mesh;
  let x = -1 + 2 * line, y = -0.27;
  if (seven > 0) {
    const bar = Math.min(1, seven / 0.4), leg = Math.max(0, (seven - 0.4) / 0.6);
    x = leg > 0 ? 0.38 - 0.13 * leg : 0.22 + 0.17 * bar;
    y = leg > 0 ? 0.26 - 0.24 * leg : 0.24 + 0.03 * bar;
  }
  m.updateWorldMatrix(true, false);
  return m.localToWorld(V(x, y, 0.02));
}
/** The soot on his back, wiped along this way (places on his back, x to the right as he wears it, y up) by a hand of this reach. */
export function wipeSoot(way: readonly (readonly [number, number])[], reach: number): void {
  const { alpha, at, color } = built().soot;
  for (let i = 0; i < at.length; i++) {
    let d = 9;
    for (let k = 0; k < way.length; k++) {
      const a = way[Math.max(0, k - 1)]!, b = way[k]!, ex = b[0] - a[0], ey = b[1] - a[1], l = ex * ex + ey * ey;
      const t = l > 0 ? Math.max(0, Math.min(1, ((at[i]!.x - a[0]) * ex + (at[i]!.y - a[1]) * ey) / l)) : 0;
      d = Math.min(d, Math.hypot(at[i]!.x - a[0] - ex * t, at[i]!.y - a[1] - ey * t));
    }
    color.setW(i, alpha[i]! * Math.min(1, Math.max(0, (d - reach) / 0.06)));
  }
  color.needsUpdate = true;
}
/** The camera of the room. */
export function workshopLook(pos: THREE.Vector3, at: THREE.Vector3, fov: number, roll = 0): void {
  camera.position.copy(pos);
  camera.lookAt(at);
  if (roll) camera.rotateZ(roll);
  const f = shotFov(fov, camera.aspect);
  if (Math.abs(camera.fov - f) < 0.005) return;
  camera.fov = f;
  camera.updateProjectionMatrix();
}
/** The movie is over: the room's shadow map goes (it is made again when next drawn). */
export function leaveWorkshop(): void {
  rig.key.shadow.map?.dispose();
  rig.key.shadow.map = null;
}
function update(rdt: number): void {
  if (!set) return;
  story.beforeDraw?.(rdt);
  set.batch.sync();
}
