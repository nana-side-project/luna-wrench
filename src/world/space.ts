// Space, a set of the short movies like the cabin (render/stage.ts): the ship as she was before the fall (world/ship-past.ts),
// the Moon below, the Earth, stars, a stone. Shots and numbers: config/space.ts. Everything in a shot is a function of the
// shot's own time, so a slow device sees the same movement, a pause holds it, and a picture can be taken of any moment.
// It is made ready bit by bit behind the start screen; nothing of it may be used before spaceReady() has said yes.
import * as THREE from 'three';
import { NOSE, SPACE_READY as READY, SPACE_SHOTS, STONE, fallFrom, type SpaceShot, type SpaceShotName } from '../config/space';
import { mulberry32, rad, smooth } from '../core/math';
import { getModel, getNode, getTexture } from '../core/models';
import { V, canvasTex, col } from '../core/three-helpers';
import { playNow, reduced } from '../game/state';
import { buildShaders, uploadScene } from '../render/post';
import { tier } from '../render/quality';
import { getRenderer } from '../render/renderer';
import { stage, type Stage } from '../render/stage';
import { halo } from './halo';
import { PANES, nearest, paneAz } from './mira-panes';
import { moonMap, type MoonJob } from './moon-map';
import { pastShip, type PastShip } from './ship-past';
import { ship as plainShip } from './rocket';
import { earth as plainEarth } from './sky';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0.0011, 0.0032, 0.0085);
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 7000);
/** Where the sun stands: behind the camera's left shoulder in every shot. */
const SUN = V(-0.8, 0.2, 0.56).normalize();
const MOON_R = 3000, MAP = 1024, CAP = rad(44);
/** The ship turns about this height of hers (m over her feet). */
const MIDDLE = 6;
const AT_FAR = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w;';

/* ---------- stars, all round ---------- */
const stars = ((): THREE.Points => {
  const n = 3200, r = mulberry32(4), p = new Float32Array(n * 3), look = new Float32Array(n * 4), v = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(100).toArray(p, i * 3);
    const m = r() ** 9, b = 0.16 + 1.2 * m, warm = r() < 0.3;
    look.set([(warm ? 1 : 0.8) * b, (warm ? 0.85 : 0.9) * b, (warm ? 0.7 : 1) * b, 1.3 + 1.5 * m], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute vec4 look; varying vec3 vC; uniform float uPx; void main(){ vC = look.rgb; gl_PointSize = max(1.5, look.a * uPx); ${AT_FAR} }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .2, d), 0.); }',
  });
  const s = new THREE.Points(g, m), size = new THREE.Vector2();
  s.renderOrder = -9;
  s.onBeforeRender = (r3) => {
    const t = r3.getRenderTarget();
    m.uniforms.uPx!.value = (t ? t.height : r3.getDrawingBufferSize(size).y) / 620;
  };
  return s;
})();

/* ---------- the Moon: a cap of a great sphere ---------- */
const moonSun = { value: SUN.clone() };
let moon: THREE.Mesh | null = null, ground: THREE.DataTexture | null = null;
/** Its shader can be built before there is a map (setMap). */
function makeMoon(): void {
  const t = (ground = new THREE.DataTexture(new Uint8Array(4), 1, 1)), detail = getTexture('regolithMid').clone();
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = tier.anisotropy;
  t.needsUpdate = true;
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.colorSpace = THREE.NoColorSpace;
  detail.anisotropy = tier.anisotropy;
  const N = 72, n = (N + 1) ** 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), index = new Uint16Array(N * N * 6), v = V(0, 0, 0);
  for (let j = 0, i = 0, w = 0; j <= N; j++) {
    for (let k = 0; k <= N; k++, i++) {
      const x = (k / N) * 2 - 1, z = (j / N) * 2 - 1, d = Math.hypot(x, z), a = d * CAP, s = d ? Math.sin(a) / d : 0;
      v.set(x * s, Math.cos(a), z * s).toArray(nor, i * 3);
      v.multiplyScalar(MOON_R).toArray(pos, i * 3);
      uv.set([k / N, j / N], i * 2);
      if (j < N && k < N) for (const q of [i, i + N + 1, i + 1, i + 1, i + N + 1, i + N + 2]) index[w++] = q;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  moon = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uMap: { value: t }, uDetail: { value: detail }, uSun: moonSun },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN; uniform sampler2D uMap, uDetail; uniform vec3 uSun;
      void main(){
        vec4 q = texture2D(uMap, vUv);
        vec2 e = q.rg * 2. - 1.004, g = e * abs(e) * 3.15;
        vec3 n0 = normalize(vN), tx = normalize(cross(vec3(0., 0., 1.), n0)), tz = cross(tx, n0);
        vec3 n = normalize(n0 + tx * g.x - tz * g.y);
        float a = dot(n, uSun), b = dot(n0, uSun), lit = smoothstep(-.04, .30, b) * smoothstep(-.02, .42, a);
        float fine = .35 + .65 * (texture2D(uDetail, vUv * 22.).g + texture2D(uDetail, vUv * 61. + .3).g);
        vec3 c = mix(vec3(1., .80, .60), vec3(1., .93, .84), smoothstep(.0, .4, b)) * pow(q.b * 1.5, 1.3) * lit * .29 * fine;
        gl_FragColor = vec4(c + vec3(.0022, .0034, .0062) * q.b, 1.);
      }`,
  }));
  moon.frustumCulled = false;
  scene.add(moon);
}
function setMap(map: Uint8Array<ArrayBuffer>): void {
  ground!.dispose(); // of another size
  ground!.image = { data: map, width: MAP, height: MAP };
  ground!.needsUpdate = true;
}

/* ---------- the Earth: the plain's own, on a quad ---------- */
const EARTH_AT = 5000;
const earth = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), (plainEarth.material as THREE.ShaderMaterial).clone());
{
  const from = (plainEarth.material as THREE.ShaderMaterial).uniforms, u = (earth.material as THREE.ShaderMaterial).uniforms;
  u.uMap!.value = from.uMap!.value;
  u.uClouds!.value = from.uClouds!.value;
  (u.uL!.value as THREE.Vector3).set(0.75, 0.3, 0.6).normalize();
  (u.uView!.value as THREE.Vector3).set(2.2, 0.16, 0);
  earth.renderOrder = -8;
  earth.frustumCulled = false;
}

/* ---------- the ship ---------- */
/** Turns about her middle; `body` is her own frame, feet at y = 0. */
const ship = new THREE.Group(), body = new THREE.Group();
body.position.y = -MIDDLE;
ship.add(body);
let past: PastShip | null = null, screen: THREE.Object3D | null = null;
/** Her windows, as world/mira-lights.ts draws them, but with no voice behind them. */
const RING = { y: 8.44, r: 1.258, off: 0.056, glowOff: 0.09, tilt: rad(14.2) };
const AMBER = col('#FFA64D').multiplyScalar(2.6), GLOW = col('#FF8A2E').multiplyScalar(0.6), tint = new THREE.Color();
const softTex = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(Math.exp(-2.2 * (i / 12)) * (1 - i / 12) ** 1.3).toFixed(4)})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
const quad = new THREE.PlaneGeometry(1, 1);
const ring = (material: THREE.MeshBasicMaterial, off: number, w: number, h: number): THREE.InstancedMesh => {
  const m = new THREE.InstancedMesh(quad, material, PANES);
  for (let i = 0; i < PANES; i++) {
    const az = paneAz(i), r = RING.r + off, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-RING.tilt, az, 0, 'YXZ'));
    m.setMatrixAt(i, new THREE.Matrix4().compose(V(Math.sin(az) * r, RING.y, Math.cos(az) * r), q, V(w, h, 1)));
    m.setColorAt(i, tint.setScalar(0));
  }
  m.frustumCulled = false;
  body.add(m);
  return m;
};
const panes = ring(new THREE.MeshBasicMaterial({ color: AMBER }), RING.off, 0.24, 0.32);
const glows = ring(new THREE.MeshBasicMaterial({ color: GLOW, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), RING.glowOff, 1.3, 1.5);
const port = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), new THREE.MeshBasicMaterial());
port.position.set(0, 7, 1.55);
/** The small red light at her nose: the one thing that is alive in the fall, and what Bolt sees first from far away. */
const beacon = halo('#ff3b2f', 1.5, 0);
beacon.position.set(0, 12, 0);
body.add(port, beacon);

/** Exhaust: two soft shells in the frame of the bell, thin as gas is where there is no air. */
const burn = { value: 0 }, plume = new THREE.Group();
{
  const shell = (p: [number, number][], f: string): THREE.Mesh => new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve(p.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(20), 40),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uK: burn },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vUv; varying float vF; uniform float uK; void main(){ ${f} }`,
    }),
  );
  plume.add(
    shell([[0.5, 0.2], [1, -1.2], [2, -4.5], [3.4, -10], [4.6, -16]], 'gl_FragColor = vec4(vec3(1., .62, .32) * .5 * uK * pow(vF, 1.6) * pow(1. - vUv.y, 2.2) * smoothstep(0., .05, vUv.y), 0.);'),
    shell([[0.34, 0.3], [0.5, -0.6], [0.6, -2.2], [0.5, -4.5], [0.2, -6.5]], 'gl_FragColor = vec4(vec3(2.6, 1.7, .95) * uK * pow(vF, 2.) * pow(1. - vUv.y, 1.5), 0.);'),
  );
  plume.position.set(-0.24, 1, -0.04);
  body.add(plume);
}

/* ---------- small things: gas and dust, chips, the stone, the panel that is torn off ---------- */
const SOFT = 90;
const softAt = new THREE.InstancedBufferAttribute(new Float32Array(SOFT * 4), 4), softC = new THREE.InstancedBufferAttribute(new Float32Array(SOFT * 3), 3);
/** Soft light in the ship's own frame, one draw call: place and size, colour. */
const soft = ((): THREE.Mesh => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('aP', softAt);
  g.setAttribute('aC', softC);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy * 2.; vC = aC; vec4 p = modelViewMatrix * vec4(aP.xyz, 1.); p.xy += position.xy * aP.w; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float t = min(1., length(vQ)); gl_FragColor = vec4(vC * exp(-2.2 * t) * pow(1. - t, 1.3), 0.); }',
  }));
  m.frustumCulled = false;
  body.add(m);
  return m;
})();
let softN = 0;
const puffAt = (p: THREE.Vector3, size: number, r: number, g: number, b: number): void => {
  if (softN >= SOFT) return;
  softAt.setXYZW(softN, p.x, p.y, p.z, size);
  softC.setXYZ(softN++, r, g, b);
};
const CHIPS = 150;
const chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }), CHIPS);
chips.frustumCulled = false;
body.add(chips);
const chipSeed = ((): { v: THREE.Vector3; axis: THREE.Vector3; turn: number; from: number; size: number }[] => {
  const r = mulberry32(3), pal = ['#ff7a24', '#e9dfcc', '#e9dfcc', '#8c8880'].map(col);
  return Array.from({ length: CHIPS }, (_, i) => {
    chips.setColorAt(i, pal[Math.floor(r() * 4)]!);
    return {
      // most of them straight out of the hole, each at its own pace, so that the cloud opens slowly and stays open
      v: V(r() - 0.5, r() - 0.5, 0).multiplyScalar(1.7).add(V(0, 0, -0.35 - 1.1 * r())).multiplyScalar(0.25 + 0.95 * r()),
      axis: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), turn: 0.5 + 2.5 * r(), from: r() * 6.28, size: 0.018 + 0.075 * r() ** 3,
    };
  });
})();
let stone: THREE.Mesh | null = null, stoneK = 1, skin: THREE.Object3D | null = null;
/** The hole in her tail, in her own frame, and the way out of it. */
const HOLE = V(0, 1.45, -2.03);

/** How dull the paint of her tail is, next to the clean one above the windows. */
const TAIL = new THREE.Color(0.58, 0.57, 0.55);

/**
 * The plate of the tail as it was before the hole: a piece of a cylinder that wears the paint of one of her whole panels
 * (its map is looked up through the panel's own triangles). Used while pastShip() brings none of its own (`skin`).
 */
function wholePlate(hull: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>): THREE.Object3D {
  const g = hull.geometry, pos = g.getAttribute('position'), uv = g.getAttribute('uv'), bone = g.getAttribute('skinIndex'), index = g.index!, sk = hull.skeleton;
  hull.updateWorldMatrix(true, false);
  const undo = hull.matrixWorld.clone().invert(), m = sk.bones.map((b, i) => (b.updateWorldMatrix(true, false), undo.clone().multiply(b.matrixWorld).multiply(sk.boneInverses[i]!)));
  // the panel it is taken from: whole, painted white, seen by nobody at the same time (azimuth and height): above the windows
  const A = [3, 70], Y = [8.88, 9.84], tris: number[][] = [], p = V(0, 0, 0), q = V(0, 0, 0), r = V(0, 0, 0);
  for (let t = 0; t < index.count; t += 3) {
    const c: number[] = [], at = [p, q, r];
    for (let k = 0; k < 3; k++) {
      const i = index.getX(t + k);
      at[k]!.fromBufferAttribute(pos, i).applyMatrix4(m[bone.getX(i)]!);
      c.push(THREE.MathUtils.radToDeg(Math.atan2(at[k]!.x, at[k]!.z)), at[k]!.y, uv.getX(i), uv.getY(i), Math.hypot(at[k]!.x, at[k]!.z));
    }
    if (Math.max(c[0]!, c[5]!, c[10]!) - Math.min(c[0]!, c[5]!, c[10]!) > 60) continue; // one inside her, or over the seam at the back
    if (Math.max(c[0]!, c[5]!, c[10]!) < A[0]! || Math.min(c[0]!, c[5]!, c[10]!) > A[1]! || Math.max(c[1]!, c[6]!, c[11]!) < Y[0]! || Math.min(c[1]!, c[6]!, c[11]!) > Y[1]!) continue;
    tris.push(c);
  }
  const uvAt = (a: number, y: number): [number, number] => {
    let best: [number, number] = [0, 0], far = -1;
    for (const c of tris) {
      const d = (c[5]! - c[0]!) * (c[11]! - c[1]!) - (c[10]! - c[0]!) * (c[6]! - c[1]!);
      if (Math.abs(d) < 1e-6) continue;
      const u = ((a - c[0]!) * (c[11]! - c[1]!) - (c[10]! - c[0]!) * (y - c[1]!)) / d, v = ((c[5]! - c[0]!) * (y - c[1]!) - (a - c[0]!) * (c[6]! - c[1]!)) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const w = 1 - u - v, rr = c[4]! * w + c[9]! * u + c[14]! * v;
      if (rr > far) (far = rr), (best = [c[2]! * w + c[7]! * u + c[12]! * v, c[3]! * w + c[8]! * u + c[13]! * v]); // the outermost face there
    }
    return best;
  };
  const NA = 10, NY = 5, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const a = 160.4 + (39.2 * i) / NA, y = 0.93 + (1.03 * j) / NY, R = 2.075 + (1.96 - y) * 0.095, s = Math.sin(rad(a)), c = Math.cos(rad(a));
    P.push(s * R, y, c * R);
    N.push(s * 0.996, 0.09, c * 0.996);
    U.push(...uvAt(A[0]! + ((A[1]! - A[0]!) * i) / NA, Y[0]! + ((Y[1]! - Y[0]!) * j) / NY));
    if (i < NA && j < NY) {
      const k = j * (NA + 1) + i;
      I.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3).applyMatrix4(new THREE.Matrix4().makeTranslation(-HOLE.x, -HOLE.y, -HOLE.z)));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  out.setIndex(I);
  const paint = (hull.material as THREE.MeshStandardMaterial).clone();
  paint.defines = { ...paint.defines };
  delete paint.defines.RIGID;
  paint.side = THREE.FrontSide;
  paint.color.multiply(TAIL); // the panel it is taken from is a clean one
  const plate = new THREE.Mesh(out, paint), inside = new THREE.Mesh(out, new THREE.MeshStandardMaterial({ color: 0x2b2621, roughness: 0.75, metalness: 0.35, side: THREE.BackSide })), holder = new THREE.Group();
  plate.castShadow = plate.receiveShadow = true;
  plate.add(inside);
  holder.position.copy(HOLE);
  holder.add(plate);
  return holder;
}

/* ---------- light ---------- */
const sun = new THREE.DirectionalLight(0xfff0dc, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
sun.shadow.bias = -0.001;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target, new THREE.HemisphereLight(0x3a4a6c, 0x8d7f70, 0.75), stars, earth, ship);
function reflections(): void {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(getRenderer());
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 vD; void main(){ gl_FragColor = vec4(mix(vec3(.55, .5, .44), vec3(.02, .03, .05), smoothstep(-.35, .1, normalize(vD).y)), 1.); }',
  })));
  scene.environment = pm.fromScene(s).texture;
  scene.environmentIntensity = 0.55;
}

/* ---------- getting ready, in steps ---------- */
type Work = () => void | Promise<void>;
const job: MoonJob = { enough: false };
const ready = { state: 'making' as 'making' | 'ready' | 'broken', busy: false, map: moonMap(MAP, job) as ReturnType<typeof moonMap> | null, mapMs: 0 };
/** One a frame; the last of them builds the shaders in the background, while the map of the Moon is made. */
const steps: Work[] = [
  makeMoon,
  () => {
    past = pastShip();
    body.add(past.root);
    past.root.visible = true;
    const hull = past.rig.meshes.hull;
    for (const m of Object.values(past.rig.meshes)) m.frustumCulled = false;
    skin = (past as PastShip & { skin?: THREE.Object3D }).skin ?? null; // when the ship's builder brings the plate, that one is used
    if (skin) return;
    past.rig.show({ rep4: false }); // his later cover would lie over the plate
    body.add((skin = wholePlate(hull)));
  },
  () => {
    const src = getNode<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(getModel('rocks'), 'Rock_0');
    stone = new THREE.Mesh(src.geometry, src.material.clone());
    stone.geometry.computeBoundingSphere();
    stoneK = STONE.size / stone.geometry.boundingSphere!.radius;
    stone.castShadow = true;
    scene.add(stone);
    // the core's screen, on while she is awake: the one of the ship on the plain, where it hangs there
    const from = plainShip.bones.rep3.getObjectByName('Repair_3_Screen');
    if (from?.parent) {
      screen = from.clone();
      screen.position.copy(from.parent.position);
      past!.rig.bones.rep3.add(screen);
    }
  },
  reflections,
  () => buildShaders(scene, camera, scene),
];
/** With the shaders and the map there: everything once to the GPU. */
function upload(): void {
  draw('B2', STONE.still);
  uploadScene(scene, camera);
  draw('O1', 0);
}

/** Up to `ms` of the work that is left; true when nothing is. */
function work(ms: number): boolean {
  if (ready.state !== 'making') return true;
  const t0 = performance.now(), f = steps.shift();
  try {
    if (f) {
      const p = f();
      if (p) {
        ready.busy = true;
        p.then(() => (ready.busy = false), broke);
      }
      return false;
    }
    if (ready.map) {
      while (ready.map && performance.now() - t0 < ms) {
        const r = ready.map.next();
        if (!r.done) continue;
        setMap(r.value);
        ready.map = null;
      }
      ready.mapMs += performance.now() - t0;
      return false;
    }
    if (ready.busy) return false;
    upload();
    ready.state = 'ready';
  } catch (e) {
    broke(e);
  }
  return ready.state !== 'making';
}
/** This device cannot: the movies go on with what they have. */
function broke(e: unknown): void {
  console.error(e);
  ready.state = 'broken';
  ready.busy = false;
}
/** Once a frame. calm: a short piece of work would not be noticed now. */
export function tickSpace(calm: boolean): void {
  if (calm && ready.state === 'making') work(READY.slice);
}
/**
 * The story needs the set now, behind a dark picture: do what is left at full speed, and draw nothing meanwhile. The map of the
 * Moon gets a little time (READY.map) and then goes on with the craters it has. False when the set cannot be had, or `stop` says that nobody
 * waits for it any more (skipped): the rest is then left to quiet moments. A pause does not count. Never rejects.
 */
export async function spaceReady(stop: () => boolean = () => false): Promise<boolean> {
  const t0 = playNow();
  if (ready.state === 'making' && !stage.now) stage.now = nothing;
  while (ready.state === 'making' && !stop()) {
    const t = playNow() - t0;
    if (t > READY.map && !ready.busy) job.enough = true; // while the shaders are built its time costs nothing
    if (t > READY.late) break;
    for (const until = performance.now() + 100; ready.state === 'making' && performance.now() < until && (ready.map || !ready.busy); ) work(40);
    await new Promise((r) => setTimeout(r, ready.busy && !ready.map ? 10 : 0));
  }
  if (stage.now === nothing) stage.now = null;
  return ready.state === 'ready';
}
/** What stands behind the dark picture while it waits: drawing the plain would only take time from the work. */
const nothing: Stage = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), look: { exposure: 1, amber: 0, bloom: 0, bloomThreshold: 1 }, update: () => {} };

/* ---------- the shots ---------- */
const UP = V(0, 1, 0), nose = V(...NOSE).normalize(), q1 = new THREE.Quaternion(), v1 = V(0, 0, 0), v2 = V(0, 0, 0), m1 = new THREE.Matrix4();
/** She points along `dir`, turned about her own axis. */
function point(dir: THREE.Vector3, spin: number): void {
  ship.quaternion.setFromUnitVectors(UP, dir).multiply(q1.setFromAxisAngle(UP, rad(spin)));
}
/** Turned as the picture sees it: clockwise by so many degrees. */
function turnOnScreen(s: SpaceShot, deg: number): void {
  v1.set(...s.look).sub(v2.set(...s.pos)).normalize();
  ship.quaternion.premultiply(q1.setFromAxisAngle(v1, rad(deg)));
}
/** The Moon under her: its nearest ground so far below in that direction, rolled back by her way (degrees). */
function overMoon(x: number, y: number, z: number, way: number, along: THREE.Vector3 = nose): void {
  if (!moon) return;
  moon.position.set(x, y, z);
  v1.set(-x, -y, -z).normalize();
  moon.quaternion.setFromAxisAngle(v2.crossVectors(along, v1).normalize(), rad(way));
  moonSun.value.copy(SUN).applyQuaternion(q1.copy(moon.quaternion).invert());
}
/** Which windows are lit, each 0..1, and with them the porthole and the core's screen. */
function lightShip(of: (i: number) => number, rest = 1, haze = 1): void {
  for (let i = 0; i < PANES; i++) {
    const k = of(i);
    panes.setColorAt(i, tint.setRGB(0.012 + k, 0.011 + k, 0.014 + k)); // dark glass, not a hole
    glows.setColorAt(i, tint.setScalar(k * haze));
  }
  panes.instanceColor!.needsUpdate = glows.instanceColor!.needsUpdate = true;
  port.material.color.setRGB(1.6, 0.72, 0.17).multiplyScalar(rest).addScalar(0.006);
  if (screen) screen.visible = rest > 0.3;
  if (past) past.rig.meshes.lamps.visible = rest > 0.3;
}
/** One breath of cold gas from a small thruster, `t` s ago (her own frame). */
function gas(from: THREE.Vector3, dir: THREE.Vector3, t: number, strength = 1): void {
  const r = mulberry32(9);
  for (let i = 0; i < 14; i++) {
    const age = t - i * 0.022, x = r() - 0.5, y = r() - 0.5, z = r() - 0.5;
    if (age <= 0 || age > 1.6) continue;
    const way = (2.6 + 1.6 * r()) * (1 - Math.exp(-1.9 * age)), a = 0.2 * strength * (1 - age / 1.6) ** 1.6;
    v1.copy(from).addScaledVector(dir, 0.15 + way).add(v2.set(x, y, z).multiplyScalar(way * 0.34));
    puffAt(v1, 0.26 + way * 0.36, 0.62 * a, 0.72 * a, a);
  }
}
const THRUSTER = V(0.95, 7.2, 1.3), OUT = V(0.75, 0.1, 0.66).normalize();

type Draw = (t: number, s: SpaceShot) => void;
/** O2 and B7: nothing holds her any more. She turns, slowly and not by herself, and sinks towards the dark ground. */
const fall: Draw = (t, s) => {
  point(v1.set(0.45, 0.8, 0.4).normalize(), 6 * t);
  turnOnScreen(s, 24 - 6 * t);
  ship.position.set(0.25 * t, 3.4 - 0.7 * t - 0.05 * t * t, 0);
  overMoon(-350, -3160 + 9 * t + 1.2 * t * t, -900, 0.06 * t);
  lightShip(() => 0, 0);
  beacon.material.opacity = t % 1.1 < 0.45 ? 0.9 : 0.05;
};
const DRAW: Record<SpaceShotName, Draw> = {
  /** On her way: twelve lit windows, and the last soft burn ends. */
  O1(t, s) {
    point(nose, s.spin!);
    ship.position.copy(nose).multiplyScalar(-1.8 + 0.7 * t);
    overMoon(120, -3290, -500, 0.22 * t);
    lightShip(() => 1, 1, 1.7);
    const k = 1 - smooth(1.6, 3.6, t);
    burn.value = k * (1 + 0.05 * Math.sin(t * 23) + 0.04 * Math.sin(t * 37));
    plume.scale.set(0.75, 0.32 + 0.18 * k, 0.75);
  },
  O2: fall,
  B0(t, s) {
    point(nose, s.spin!);
    ship.position.copy(nose).multiplyScalar(-1.2 + 0.6 * t);
    overMoon(120, -3300, -500, 0.22 * t);
    lightShip(() => 1, 1, 1.5);
    earth.visible = true;
  },
  /** A small stone comes slowly nearer and touches her tail. No light, no fire: the plate leaves, wires and chips come out. */
  B2(t, s) {
    const a = Math.max(0, t - STONE.touch);
    point(nose, s.spin! + 2.2 * a);
    ship.quaternion.premultiply(q1.setFromAxisAngle(v1.set(0.1, 0.35, 1).normalize(), rad(1.5 * a)));
    overMoon(120, -3290, -500, 0.22 * t);
    lightShip(() => 1);
    ship.updateMatrixWorld(true);
    const w = body.localToWorld(v1.copy(HOLE)), hit = t >= STONE.touch;
    if (past && past.rig.shown.torn !== hit) past.rig.show({ torn: hit });
    if (stone) {
      stone.visible = true;
      if (hit) stone.position.copy(w).add(v2.set(-0.2 + 0.42 * a, 0.1 - 0.62 * a, 0.3 + 0.75 * a));
      else stone.position.copy(w).add(v2.set(-0.2, 0.1, 0.3)).addScaledVector(v2.set(-1.35, 0.62, 0.75), STONE.touch - t);
      stone.rotation.set(1 + 0.5 * t, 2 + 0.3 * t, 0.5);
      stone.scale.setScalar(stoneK);
    }
    if (!hit) return;
    if (skin) {
      const way = 0.4 * (1 - Math.exp(-1.6 * a)) + 0.34 * a;
      skin.position.copy(HOLE).add(v2.set(0.25 * way, 0.55 * way, -way));
      skin.quaternion.setFromAxisAngle(v2.set(0.9, 0.35, 0.2).normalize(), -0.85 * a);
    }
    chips.visible = true;
    const way = 0.95 * (1 - Math.exp(-1.4 * a)) + 0.18 * a;
    chipSeed.forEach((c, i) => chips.setMatrixAt(i, m1.compose(v1.copy(HOLE).addScaledVector(c.v, way), q1.setFromAxisAngle(c.axis, c.from + c.turn * a), v2.set(c.size, c.size * 0.35, c.size * 1.4))));
    chips.instanceMatrix.needsUpdate = true;
    const r = mulberry32(8);
    for (let i = 0; i < 22; i++) {
      v1.copy(HOLE).add(v2.set(r() - 0.5, r() - 0.5, -0.3 - r()).multiplyScalar(way * 1.5));
      const k = (0.03 * smooth(0, 0.25, a)) / (0.6 + a);
      puffAt(v1, 0.5 + way * (0.9 + r()), k, 0.86 * k, 0.7 * k);
    }
  },
  /** She gives her light away: with every window that goes dark, a breath of gas slows her turning. */
  B5(t, s) {
    point(v1.set(-0.25, 0.93, 0.3).normalize(), s.spin!);
    turnOnScreen(s, 15 * t - 2.6 * t * t - 14);
    overMoon(120, -3240, -500, 0.22 * t);
    ship.updateMatrixWorld(true);
    const eye = body.worldToLocal(v1.set(...s.pos)), seen = nearest(Math.atan2(eye.x, eye.z)).slice(0, 6), out = [seen[4], seen[2], seen[3], seen[1]], AT = [0.2, 0.76, 1.32, 1.88];
    lightShip((i) => {
      if (i === seen[5]) return 0;
      const n = out.indexOf(i);
      return n < 0 ? (seen.includes(i) ? 1 : 0) : 1 - smooth(0, 0.3, t - AT[n]!);
    }, 0.25);
    gas(THRUSTER, OUT, t + 0.36);
    for (const at of AT) gas(THRUSTER, OUT, t - at);
  },
  B7: (t, s) => fall(t + fallFrom, s),
};

/** What stands in the picture: the shot, when it began, and what else must go on meanwhile (the cabin, whose lamps go out). */
const on = { name: null as SpaceShotName | null, t0: 0, at: null as number | null, behind: null as Stage | null };
/** Set the picture for a moment of a shot. */
function draw(name: SpaceShotName, t: number): void {
  const s: SpaceShot = SPACE_SHOTS[name], k = smooth(0, 1, Math.min(1, t / s.secs));
  softN = 0;
  ship.position.set(0, 0, 0);
  chips.visible = earth.visible = false;
  if (stone) stone.visible = false;
  burn.value = 0;
  beacon.material.opacity = 0;
  if (skin) {
    skin.position.copy(HOLE);
    skin.quaternion.identity();
  }
  if (past?.rig.shown.torn && name !== 'B2') past.rig.show({ torn: false });
  DRAW[name](t, s);
  (soft.geometry as THREE.InstancedBufferGeometry).instanceCount = softN;
  softAt.needsUpdate = softC.needsUpdate = true;
  soft.visible = softN > 0;
  plume.visible = burn.value > 0.004;
  beacon.visible = beacon.material.opacity > 0;
  ship.updateMatrixWorld(true);
  // the camera
  camera.up.set(Math.sin(rad(s.roll)), Math.cos(rad(s.roll)), 0);
  camera.position.set(...s.pos);
  if (s.posTo) camera.position.lerp(v1.set(...s.posTo), k);
  v1.set(...s.look);
  if (s.lookTo) v1.lerp(v2.set(...s.lookTo), k);
  camera.lookAt(v1);
  // the shots are composed for a wide picture: a narrow one keeps their width
  const wide = Math.tan(rad(s.fov / 2)), fov = Math.min(96, THREE.MathUtils.radToDeg(2 * Math.atan(wide * Math.max(1, 1.6 / camera.aspect))));
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld(true);
  stars.position.copy(camera.position);
  if (earth.visible) {
    earth.position.copy(camera.position).addScaledVector(earthDir, EARTH_AT);
    earth.scale.setScalar((0.075 * EARTH_AT * 2) / 0.8);
    earth.quaternion.copy(camera.quaternion);
  }
  sun.target.position.copy(ship.position);
  sun.position.copy(ship.position).addScaledVector(SUN, 30);
}
/** Where the Earth stands: ahead of her in B0, right in the picture. */
const earthDir = ((): THREE.Vector3 => {
  const s = SPACE_SHOTS.B0, c = new THREE.PerspectiveCamera(s.fov, 2.164, 0.5, 100);
  c.up.set(Math.sin(rad(s.roll)), Math.cos(rad(s.roll)), 0);
  c.position.set(...s.pos);
  c.lookAt(...s.look);
  c.updateMatrixWorld(true);
  return V(0.52, -0.02, 0.5).unproject(c).sub(c.position).normalize();
})();

/** The set for render/stage.ts. */
export const space: Stage = {
  scene, camera, look: { exposure: 1, amber: 0, bloom: 0.4, bloomThreshold: 1.2 }, shadows: true,
  update(rdt) {
    on.behind?.update(rdt);
    if (!on.name) return;
    const s: SpaceShot = SPACE_SHOTS[on.name], t = (playNow() - on.t0) / 1000;
    // with reduced motion a shot is a still of the same length; the stone is told in two
    draw(on.name, on.at ?? (!reduced() ? t : on.name === 'B2' && t >= STONE.touch ? STONE.still : s.still));
  },
};
/** Cut to a shot: the set takes the Moon's (or the cabin's) place until somebody else does. Only after spaceReady(). amber: how far it is a memory. */
export function spaceShot(name: SpaceShotName, o: { amber?: number; behind?: Stage } = {}): void {
  Object.assign(on, { name, t0: playNow(), at: null, behind: o.behind ?? null });
  space.look.amber = o.amber ?? 0;
  stage.now = space;
  space.update(0);
}
/** A place of the ship's tail in the world, for the ring of the knock. */
export const spaceHole = (): THREE.Vector3 => body.localToWorld(HOLE.clone());
/** The set is not needed for a while: its shadow map goes (made again when next drawn), and nothing in it runs. */
export function leaveSpace(): void {
  Object.assign(on, { name: null, at: null, behind: null });
  if (stage.now === space || stage.now === nothing) stage.now = null;
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
}
/** Which shot is on, for the debug hooks. */
export const spaceNow = (): { shot: SpaceShotName | null; state: string; mapMs: number } => ({ shot: stage.now === space ? on.name : null, state: ready.state, mapMs: ready.mapMs });
/** One moment of a shot, held (pictures and tests). */
export function holdSpace(name: SpaceShotName, t: number, amber = 0): void {
  spaceShot(name, { amber });
  on.at = t;
  space.update(0);
}

/**
 * Show one shot from start to end: the set takes the Moon's place (stage.now), and gives it back when no other shot of it follows
 * at once. False, at once, when the set is not to be had. It never rejects.
 */
export async function playSpace(name: SpaceShotName): Promise<boolean> {
  if (!(await spaceReady())) return false;
  spaceShot(name);
  const t0 = on.t0, secs = SPACE_SHOTS[name].secs * 1000;
  while (stage.now === space && on.t0 === t0 && playNow() - t0 < secs) await new Promise((r) => setTimeout(r, 30));
  if (stage.now === space && on.t0 === t0) leaveSpace();
  return true;
}
