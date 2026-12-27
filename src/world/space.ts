// Space, a set of the short movies like the cabin (render/stage.ts): the ship as she was before the fall (world/ship-past.ts),
// the Moon below, the Earth, stars, a stone. Shots and numbers: config/space.ts. Everything in a shot is a function of the
// shot's own time, so a slow device sees the same movement, a pause holds it, and a picture can be taken of any moment.
// It is made ready bit by bit behind the start screen; nothing of it may be used before spaceReady() has said yes.
import * as THREE from 'three';
import { NOSE, SPACE_READY as READY, SPACE_SHOTS, STONE, BRAKE, type SpaceShot, type SpaceShotName } from '../config/space';
import { mulberry32, rad, smooth } from '../core/math';
import { getModel, getNode, getTexture } from '../core/models';
import { V } from '../core/three-helpers';
import { playNow, reduced } from '../game/state';
import { buildShaders, uploadScene } from '../render/post';
import { tier } from '../render/quality';
import { getRenderer } from '../render/renderer';
import { stage, type Stage } from '../render/stage';
import { HOLE, beacon, beginShip, body, buildScreen, buildShip, burn, chipSeed, chips, endShip, jet, lightShip, plume, point, puffAt, ship, skin, strike, takeShip } from './flying-ship';
import { BOLT_PANE, nearest } from './mira-panes';
import { moonMap, type MoonJob } from './moon-map';
import { earth as plainEarth } from './sky';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0.0011, 0.0032, 0.0085);
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 7000);
/** Where the sun stands: behind the camera's left shoulder in every shot. */
const SUN = V(-0.8, 0.2, 0.56).normalize();
const MOON_R = 3000, MAP = 1024, CAP = rad(44);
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
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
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
    // the one map three times, each finer and turned: near by its craters would be a blur, and a sharper picture would have to be fetched
    fragmentShader: `varying vec2 vUv; varying vec3 vN; uniform sampler2D uMap, uDetail; uniform vec3 uSun;
      vec2 slope(vec4 q){ vec2 e = q.rg * 2. - 1.004; return e * abs(e) * 3.15; }
      vec3 finer(float k, vec2 off, mat2 R){ // tiles are mirrored, and the slopes turn over with them
        vec2 p = R * vUv * k + off; vec4 q = texture2D(uMap, p);
        return vec3((slope(q) * (1. - 2. * mod(floor(p), 2.))) * R, q.b);
      }
      void main(){
        vec4 q = texture2D(uMap, vUv);
        vec3 a1 = finer(5.3, vec2(.13, .41), mat2(.8, .6, -.6, .8)), a2 = finer(19., vec2(.7, .2), mat2(.28, -.96, .96, .28));
        vec2 g = slope(q) + a1.xy * .62 + a2.xy * .42;
        vec3 n0 = normalize(vN), tx = normalize(cross(vec3(0., 0., 1.), n0)), tz = cross(tx, n0);
        vec3 n = normalize(n0 + tx * g.x - tz * g.y);
        float a = dot(n, uSun), b = dot(n0, uSun), lit = smoothstep(-.04, .30, b) * smoothstep(-.01, .40, a);
        float fine = .35 + .65 * (texture2D(uDetail, vUv * 61. + .3).g + texture2D(uDetail, vUv * 190.).g);
        float soil = q.b * (.55 + .675 * a1.z) * (.8 + .3 * a2.z);
        vec3 c = mix(vec3(1., .80, .60), vec3(1., .93, .84), smoothstep(.0, .4, b)) * pow(soil * 1.5, 1.3) * lit * .36 * fine;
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

/* ---------- the stone ---------- */
let stone: THREE.Mesh | null = null, stoneK = 1;

/* ---------- light ---------- */
const sun = new THREE.DirectionalLight(0xfff0dc, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
sun.shadow.bias = -0.001;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target, new THREE.HemisphereLight(0x3a4a6c, 0x8d7f70, 0.75), stars, earth);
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
    buildShip();
    takeShip(scene);
  },
  () => {
    const src = getNode<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(getModel('rocks'), 'Rock_0');
    stone = new THREE.Mesh(src.geometry, src.material.clone());
    stone.geometry.computeBoundingSphere();
    stoneK = STONE.size / stone.geometry.boundingSphere!.radius;
    stone.castShadow = true;
    scene.add(stone);
    buildScreen();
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

type Draw = (t: number, s: SpaceShot) => void;
/** The integral of a soft step that takes BRAKE.secs: how long, in effect, a breath has worked. */
const after = (x: number): number => {
  const w = BRAKE.secs, u = Math.min(1, x / w);
  return x <= 0 ? 0 : w * (u ** 3 - u ** 4 / 2) + Math.max(0, x - w);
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
  /** Nothing holds her any more: end over end, without a sound, away from us and down. */
  O2(t, s) {
    point(v1.set(0.62, 0.74, 0.25).normalize(), 118 + 7 * t);
    turnOnScreen(s, 30 + 62 * t);
    ship.position.set(-2.6 + 1.5 * t, 4.4 - 1.9 * t - 0.12 * t * t, 5 - 6.5 * t);
    overMoon(-350, -3160 + 14 * t + 3 * t * t, -900, 0.16 * t);
    lightShip(() => 0, 0);
    beacon.material.opacity = t % 1.1 < 0.45 ? 0.9 : 0.05;
  },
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
    strike(hit);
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
  /** Still turning end over end. With every window that goes dark a breath of gas, against the turn, from her nose and her tail at once: slower, slower, a little too far back, and still. Her tail points at the Moon now. */
  B5(t, s) {
    const { at, off, turn } = BRAKE;
    // degrees turned until now: the turn she has, less what each breath has taken from it
    let deg = turn * t, end = turn * s.secs;
    at.forEach((a, i) => {
      deg -= off[i]! * after(t - a);
      end -= off[i]! * after(s.secs - a);
    });
    point(v1.set(-0.12, 0.97, 0.2).normalize(), s.spin!);
    turnOnScreen(s, deg - end - 9);
    ship.position.set(0.5 - 0.1 * t, 1.4 - 0.25 * t, 0.6 * t);
    overMoon(120, -3240 + 9 * t, -500, 0.22 * t);
    ship.updateMatrixWorld(true);
    // the way her nose goes, in her own frame: the gas goes there, and that holds her
    const eye = body.worldToLocal(v1.set(...s.pos)), seen = nearest(Math.atan2(eye.x, eye.z), [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11]).slice(0, at.length);
    v1.set(...s.look).sub(v2.set(...s.pos)).normalize();
    v2.copy(UP).applyQuaternion(ship.quaternion);
    v2.crossVectors(v1, v2.clone()).applyQuaternion(q1.copy(ship.quaternion).invert());
    const az = THREE.MathUtils.radToDeg(Math.atan2(v2.x, v2.z));
    lightShip((i) => {
      if (i === BOLT_PANE) return 1;
      const n = seen.indexOf(i);
      return n < 0 ? 0 : 1 - smooth(0, 0.3, t - at[n]!);
    }, 0.25, 1.4);
    beacon.material.opacity = t % 1.1 < 0.45 ? 0.9 : 0.05;
    at.forEach((a, i) => {
      const back = off[i]! < 0 ? 180 : 0;
      jet(az + back, 8.6, t - a, BRAKE.secs, 1.1);
      jet(az + 180 + back, 2.2, t - a, BRAKE.secs, 0.9);
    });
  },
};

/** What stands in the picture: the shot, when it began, and what else must go on meanwhile (the cabin, whose lamps go out). */
const on = { name: null as SpaceShotName | null, t0: 0, at: null as number | null, behind: null as Stage | null };
/** Set the picture for a moment of a shot. */
function draw(name: SpaceShotName, t: number): void {
  const s: SpaceShot = SPACE_SHOTS[name], k = smooth(0, 1, Math.min(1, t / s.secs));
  takeShip(scene);
  beginShip();
  ship.position.set(0, 0, 0);
  earth.visible = false;
  if (stone) stone.visible = false;
  if (name !== 'B2') strike(false);
  DRAW[name](t, s);
  endShip();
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
