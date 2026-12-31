// HOMEWARD-7: the rocket model (art/blender/game_rocket.py), its repairs, its power state (hatch, porthole, beacon),
// the opening flicker, and the test-fire visuals (flame, blast on the ground, flare, flame light, dust).
import * as THREE from 'three';
import { POSE } from '../config/ship';
import { LIGHTS, PAINT, TEST_FIRE } from '../config/tuning';
import { smooth } from '../core/math';
import { getModel, getNode } from '../core/models';
import { V, canvasTex, col, legacyLightFactor } from '../core/three-helpers';
import { dust, emit, sparks } from '../fx/particles';
import { light } from '../render/lighting';
import { tier } from '../render/quality';
import { markShadowsDirty, scene } from '../render/renderer';
import { shrinkTextures } from '../render/shrink';
import { speech } from '../story/speech';
import { halo, litDisplay } from './halo';
import { LAMP } from './lamp';
import { COLLIDERS } from './props';
import { dusty } from './ship-dust';
import { buildRig } from './ship-parts';
import { OUTER, STANDING } from './ship-stance';
import { heightAt } from './terrain';

export interface Rocket {
  outer: THREE.Group; // stands on the ground at the origin
  inner: THREE.Group; // tilted as it landed; the model's frame
  holeMat: THREE.MeshStandardMaterial; // the meteor hole's ember glow
  glassMat: THREE.MeshBasicMaterial; // porthole
  hatchGlow: THREE.Sprite; // the terminal where Bolt talks to Mira
  hatchMat: THREE.MeshBasicMaterial;
  pg: THREE.Sprite; // porthole glow
  beacon: THREE.Sprite;
}

/** From here on the simplified model is drawn (m from the camera). */
const FAR = 45;
/** Footpads: [azimuth in degrees, distance from the origin], as FEET in game_rocket.py. */
const FEET = [[-42, 2.47], [110, 2.6], [222, 2.45]] as const;

const model = getModel('rocket');
shrinkTextures(model, 1024, 512);

/** A lit pane: `gain` lifts its colour above 1, so that it blooms while it is on. */
function pane(g: THREE.BufferGeometry, map: THREE.Texture, gain: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(gain), 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col('#ffb35c'), map, vertexColors: true }));
}

/** The ship in the game (ship-parts.ts): her bones, and what is on her. */
export const ship = buildRig('now');

export const rocket: Rocket = (() => {
  const outer = new THREE.Group(), G = new THREE.Group();
  outer.add(G);
  G.add(model, ship.bones.body);
  const near = getNode(model, 'Rocket_Near'), far = getNode(model, 'Rocket_Far');
  near.add(ship.near);
  far.add(ship.far);
  const ember = getNode<THREE.Mesh>(model, 'Hole_Ember');
  model.traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!m.isMesh || m.name === ship.meshes.lamps.name) return;
    const led = m.material.name.startsWith('LED');
    m.castShadow = !led && m !== ember;
    m.receiveShadow = !led;
    m.material.shadowSide = THREE.FrontSide; // faces nobody can see were removed from the model
    if (m.material.name === 'Rocket_Hull' || m.material.name === 'Rocket_Name') m.material.color.setScalar(PAINT);
    if (m.name === ship.meshes.hull.name || m.name === ship.meshes.farHull.name) dusty(m.material);
    for (const t of [m.material.map, m.material.normalMap, m.material.roughnessMap]) if (t) t.anisotropy = tier.anisotropy;
  });
  // the lower half of the name is under dust and soot until movie C wipes it free
  for (const n of ['Name_Tail', 'Name_Tail_Dust']) getNode(model, n).visible = false;
  const lod = new THREE.LOD();
  lod.addLevel(near, 0);
  lod.addLevel(far, FAR, 0.05);
  G.add(lod);

  const holeMat = new THREE.MeshStandardMaterial({ color: col('#191410'), roughness: 0.8, metalness: 0.4, emissive: col('#ff5a10'), emissiveIntensity: 0.35, side: THREE.DoubleSide });
  ember.material = holeMat;
  // the core's screen swings with the core; like all small things it is not drawn from far off
  const display = getNode<THREE.Mesh>(model, 'Repair_3_Screen'), nearBy = new THREE.LOD();
  litDisplay(display);
  nearBy.addLevel(display, 0);
  nearBy.addLevel(new THREE.Object3D(), FAR, 0.05);
  nearBy.position.copy(display.position);
  display.position.set(0, 0, 0);
  ship.bones.rep3.add(nearBy);

  const glass = pane(new THREE.CircleGeometry(0.33, 28), canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 78, 6, 64, 64, 66);
    r.addColorStop(0, '#fff');
    r.addColorStop(0.6, '#d8c8b8');
    r.addColorStop(1, '#5a4638');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }), 1.8);
  glass.position.copy(getNode(model, 'Porthole').position);
  const pg = halo('#ffa040', 1.6, 0.55);
  pg.position.copy(glass.position).z += 0.12;
  // the terminal at the base: where Bolt talks to Mira
  const screen = pane(new THREE.PlaneGeometry(0.5, 0.36), canvasTex(256, 184, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.62);
    r.addColorStop(0, '#d2cabd');
    r.addColorStop(1, '#4d443c');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.beginPath();
    for (let x = 16; x <= w - 16; x += 2) {
      const a = Math.exp(-(((x - w / 2) / 46) ** 2));
      g.lineTo(x, h / 2 + Math.sin(x * 0.29) * 52 * a);
    }
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
  }), 2.2);
  screen.position.copy(getNode(model, 'Terminal').position).z += 0.004; // it slides with the terminal
  const hg = halo('#ffb35c', 1.4, 0.7);
  hg.position.copy(screen.position).z += 0.13;
  const beacon = halo('#ff3b2f', 2.2, 1);
  beacon.position.set(0, 12.0, 0);
  G.add(glass, pg);
  ship.bones.terminal.add(screen, hg);
  ship.bones.nose.add(beacon);
  STANDING.decompose(G.position, G.quaternion, G.scale); // everything below reads her as she stands; how she lies is ship-pose.ts
  outer.position.set(0, heightAt(0, 0), 0);
  outer.rotation.y = OUTER;
  scene.add(outer);
  outer.updateMatrixWorld(true);
  return { outer, inner: G, holeMat, glassMat: glass.material, hatchGlow: hg, hatchMat: screen.material, pg, beacon };
})();
COLLIDERS.push({ x: 0, z: 0, r: 2.3 });
/** Her feet: where the soil is pressed and shaded, and where he cannot walk (world). The low one moves with her pose. */
export const pads = FEET.map(([az, r]) => {
  const a = THREE.MathUtils.degToRad(az) + rocket.outer.rotation.y;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r, r: 0.5 };
});
COLLIDERS.push(...pads);

/** Told of every setRepaired(): what else belongs to a repair (the gauge, world/ship-gauge.ts). */
export const onRepaired: ((n: number) => void)[] = [];
/** Show the first n repairs on the ship (0..4): pump, antenna, core, igniter with the patched wiring. */
export function setRepaired(n: number): void {
  ship.show({ rep1: n >= 1, rep2: n >= 2, rep3: n >= 3, rep4: n >= 4, cover: n >= 4, torn: n < 4, lamp2: n >= 2, tip4: n >= 4, panels: false });
  ship.bones.rep3.visible = n >= 3; // its screen is a mesh of its own
  for (const f of onRepaired) f(n);
  markShadowsDirty();
}
setRepaired(0);

/** A sheet over the ground around (cx, cz), in world axes; `at` gives its height above the soil and one value per vertex. */
export function groundSheet(cx: number, cz: number, radius: number, at: (x: number, z: number, r: number) => [up: number, value: number]): THREE.BufferGeometry {
  const RINGS = 16, N = 48, pos: number[] = [], value: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    for (let i = 0; i <= N; i++) {
      const r = (radius * j) / RINGS, a = (i / N) * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, [up, v] = at(x, z, r);
      pos.push(x, heightAt(x, z) + up, z);
      value.push(v);
      uv.push(i / N, r);
      if (j < RINGS && i < N) {
        const p = j * (N + 1) + i, q = p + N + 1;
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aV', new THREE.Float32BufferAttribute(value, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/* ---------- the sky's light that the ship keeps off the soil under it ---------- */
const padAt = pads.map((p) => new THREE.Vector2(p.x, p.z));
/** Where the wreck's low foot lay when Bolt found her (config/ship.ts, POSE.leg.foot). */
const dragged = new THREE.Vector2(...POSE.leg.foot);
/** Her low foot stands here now (world): shade and collider follow. */
export function lowFootAt(x: number, z: number, r: number): void {
  Object.assign(pads[1]!, { x, z, r });
  padAt[1]!.set(x, z);
}
{
  const m = new THREE.Mesh(groundSheet(0, 0, 5.6, (_x, _z, r) => [0.012, r]), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uPads: { value: padAt }, uFrom: { value: dragged } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform vec2 uPads[3], uFrom;
      void main(){
        float a = .5 * pow(1. - min(1., length(vP) / 4.), 1.5);
        for (int i = 0; i < 3; i++) { float k = 1. - clamp((distance(vP, uPads[i]) - .35) / .5, 0., 1.); a = max(a, .75 * k * k); }
        // the furrow her low foot has drawn, from where it lay to where it stands
        vec2 d = uPads[1] - uFrom, q = vP - uFrom;
        a = max(a, .42 * (1. - smoothstep(.1, .3, distance(q, d * clamp(dot(q, d) / max(dot(d, d), 1e-4), 0., 1.)))));
        gl_FragColor = vec4(.010, .009, .012, a);
      }`,
  }));
  m.renderOrder = 1;
  rocket.outer.attach(m);
}

/* ---------- power ---------- */
/** 1 once the rocket has power (after the two whacks in the opening). */
export const rocketPower = { on: 1 };

/** Switch the rocket's lights (and the work lamp) on or off. */
export function applyPower(on: boolean | number): void {
  rocketPower.on = on ? 1 : 0;
  rocket.hatchMat.color.copy(col(on ? '#ffb35c' : '#24170d'));
  rocket.hatchGlow.visible = !!on;
  rocket.pg.visible = !!on;
  rocket.glassMat.color.copy(col(on ? '#ffb35c' : '#140e0a'));
  rocket.beacon.material.color.copy(col(on ? '#ffb35c' : '#ff3b2f'));
  rocket.beacon.scale.setScalar(on ? 1.6 : 2.2);
  LAMP.spot.intensity = on ? LAMP.restIntensity : 0;
  LAMP.lens.color.copy(col(on ? '#fff2d8' : '#262626'));
  LAMP.glow.visible = !!on;
}

/** How much is left for the rest of her lamps while something large takes her power (1: all): porthole, terminal, beacon, and the work lamp that hangs on her. */
const draw = { k: 1, spot: 0 };
export function leavePower(k: number): void {
  if (k === draw.k || !rocketPower.on) return;
  if (draw.k === 1) draw.spot = LAMP.spot.intensity;
  draw.k = k;
  LAMP.spot.intensity = draw.spot * k;
  LAMP.lens.color.copy(col('#262626')).lerp(col('#fff2d8'), k);
  LAMP.glow.material.opacity = 0.85 * k;
  rocket.hatchMat.color.copy(col('#24170d')).lerp(col('#ffb35c'), k);
  rocket.pg.material.opacity = 0.55 * k;
}

/** The porthole stutters and dies (first whack in the opening, and when Mira sends the photo). */
export function flicker(): void {
  [0, 90, 170, 260, 380].forEach((ms, i) =>
    setTimeout(() => {
      rocket.pg.visible = i % 2 === 0;
      rocket.glassMat.color.copy(col(i % 2 === 0 ? '#ffb35c' : '#140e0a'));
    }, ms),
  );
  setTimeout(() => {
    rocket.pg.visible = false;
    rocket.glassMat.color.copy(col('#140e0a'));
  }, 470);
}

/** Per-frame glow: a warm flickering porthole and breathing hatch with power, a blinking red beacon without. */
export function updateRocketGlow(T: number): void {
  if (rocketPower.on) {
    // linear values, as in r128; both lamps lift a little while Mira speaks
    rocket.glassMat.color.setRGB(1, 0.55 + Math.sin(T * 7) * 0.03, 0.25).multiplyScalar((1 + 0.6 * speech.level) * (0.05 + 0.95 * draw.k));
    rocket.hatchGlow.material.opacity = (0.5 + Math.sin(T * 3) * 0.25 + 0.4 * speech.level) * draw.k;
    rocket.beacon.material.opacity = (0.55 + Math.sin(T * 1.5) * 0.15) * draw.k;
  } else rocket.beacon.material.opacity = T % 1.1 < 0.45 ? 1 : 0.06;
}

/* ---------- the test fire: flame from the bell, its blast over the ground, a ring of dust, the ground shaking ---------- */
const uFire = { value: 0 }, uTime = { value: 0 };
const GLOW = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const NOISE = `float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ns(vec2 p, float wrap){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, wrap), b = mod(i.x + 1., wrap);
    return mix(mix(h2(vec2(a, i.y)), h2(vec2(b, i.y)), f.x), mix(h2(vec2(a, i.y + 1.)), h2(vec2(b, i.y + 1.)), f.x), f.y); }`;
const bell = getNode(rocket.inner, 'Bell_Exit');
/** Where the jet meets the ground (world). */
const hit = V(0, 0, 0);
{
  const q = bell.getWorldPosition(V(0, 0, 0)), axis = V(0, -1, 0).transformDirection(bell.matrixWorld);
  while (q.y > heightAt(q.x, q.z)) q.addScaledVector(axis, 0.02);
  hit.set(q.x, heightAt(q.x, q.z), q.z);
}
export const flameG = new THREE.Group();
flameG.visible = false;
bell.add(flameG);
{
  // starts inside the bell and runs into the soil, which cuts it off
  const jet = (r0: number, r1: number, up: number, len: number, inner: string, outer: string): THREE.Mesh => {
    const g = new THREE.CylinderGeometry(r0, r1, len + up, 28, 8, true);
    g.translate(0, (up - len) / 2, 0);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW,
      uniforms: { uK: uFire, uT: uTime },
      vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.);
        vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `${NOISE} varying vec2 vUv; varying float vF; uniform float uK, uT;
        void main(){
          float n = ns(vec2(vUv.x * 14., vUv.y * 5. + uT * 17.), 14.), shock = .8 + .35 * cos(vUv.y * 26.);
          float a = vF * vF * smoothstep(1., .8, vUv.y) * (.55 + .7 * n) * shock;
          gl_FragColor = vec4(mix(vec3(${outer}), vec3(${inner}), vF * vF * vF) * a * uK, 0.);
        }`,
    }));
  };
  flameG.add(jet(0.62, 1.15, 0.5, 1.6, '3.6, 1.5, .45', '2., .5, .08'), jet(0.36, 0.5, 0.55, 1.4, '9., 6.4, 3.8', '6., 3., 1.'));
}
const blast = new THREE.Mesh(
  groundSheet(hit.x, hit.z, 5.2, (_x, _z, r) => [0.05 + 0.3 * Math.min(1, r / 3) ** 2, r / 5.2]),
  new THREE.ShaderMaterial({
    ...GLOW,
    uniforms: { uK: uFire, uT: uTime },
    vertexShader: 'attribute float aV; varying float vR; varying vec2 vUv; void main(){ vR = aV; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${NOISE} varying float vR; varying vec2 vUv; uniform float uK, uT;
      void main(){
        float n = ns(vec2(vUv.x * 40., vUv.y * 1.3 - uT * 11.), 40.) * .65 + ns(vec2(vUv.x * 90., vUv.y * 3. - uT * 16.), 90.) * .35;
        float a = smoothstep(.28 + vR * .5, .95, n + .45 * exp(-vR * 7.)) * (1. - smoothstep(.35, 1., vR));
        vec3 c = mix(vec3(1.7, .42, .06), vec3(8., 5., 2.4), exp(-vR * 9.));
        gl_FragColor = vec4(c * (a + .8 * exp(-vR * 9.)) * uK, 0.);
      }`,
  }),
);
blast.visible = false;
blast.renderOrder = 4;
rocket.outer.attach(blast);

const FLAME = LIGHTS.flame,
  flameMax = FLAME.r128 * legacyLightFactor(FLAME.range, FLAME.decay, FLAME.matchAt, FLAME.newDecay, FLAME.newRange);
export const flameLight = new THREE.PointLight(col('#ff9a4a'), 0, FLAME.newRange, FLAME.newDecay);
flameLight.position.copy(hit).y += 0.75;
rocket.outer.attach(flameLight);

/** Big soft clouds of soil, one draw call. aP: position and size, aA: opacity. */
const CLOUDS = 36;
const clouds = Array.from({ length: CLOUDS }, () => ({ l: 0, m: 1, v: V(0, 0, 0), size: 1.5, grow: 7, a: 0.42 }));
const cloudP = new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4), cloudA = new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS), 1);
const cloudMesh = (() => {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('aP', cloudP);
  g.setAttribute('aA', cloudA);
  g.instanceCount = CLOUDS;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uLight: { value: light.dust }, uK: uFire, uHit: { value: hit } },
    vertexShader: `attribute vec4 aP; attribute float aA; varying vec2 vQ; varying float vA, vS, vHot; uniform vec3 uHit;
      void main(){
        vQ = position.xy * 2.; vA = aA; vS = float(gl_InstanceID) * 2.4; vHot = 1. / (1. + dot(aP.xyz - uHit, aP.xyz - uHit) * .22);
        vec4 p = viewMatrix * vec4(aP.xyz, 1.); p.xy += position.xy * aP.w; gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `${NOISE} varying vec2 vQ; varying float vA, vS, vHot; uniform vec3 uLight; uniform float uK;
      void main(){
        float n = ns(vQ * 2.2 + vS, 999.) * .6 + ns(vQ * 5. - vS, 999.) * .4, a = smoothstep(1., .15, length(vQ) + (n - .5) * .5) * vA;
        if (a < .004) discard;
        vec3 c = vec3(.80, .76, .69) * uLight * (.75 + .5 * n + .2 * vQ.y) + vec3(1.5, .52, .13) * vHot * uK;
        gl_FragColor = vec4(c, a * (.6 + .5 * n));
      }`,
  }));
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 3;
  scene.add(m);
  return m;
})();
let cloudI = 0;
/** One soft cloud of soil: from where, how fast (m/s), for how long (s), how wide at first and by how much more at the end (m), how thick 0..1. */
export function soilCloud(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, a: number): void {
  const p = clouds[cloudI]!;
  Object.assign(p, { l: life, m: life, size, grow, a });
  p.v.set(vx, vy, vz);
  cloudP.setXYZW(cloudI, x, y, z, size);
  cloudA.setX(cloudI, 0);
  cloudI = (cloudI + 1) % CLOUDS;
  cloudMesh.visible = true;
}
/** Test-fire state: on while the engine burns, `heat` 1 while the igniter draws her power and the bell warms, `off` counts down the sputter, `shake` drives the camera shake.
 * ember: how far the bell still glows from the fire while nothing burns, 0..1; the scene that shows it lets it go out. */
export const ignite = { on: false, t: 0, off: 0, shake: 0, heat: 0, ember: 0 };
/** How warm the bell is now, 0..1. */
let warm = 0;
export const flare = halo('#ffa04a', 9, 0);
flare.position.copy(hit).y += 0.7;
flare.visible = false;
scene.add(flare);

export function updateIgnite(rdt: number): void {
  let k = 0;
  if (ignite.on) {
    ignite.t += rdt;
    k = smooth(0, TEST_FIRE.catches, ignite.t) * (0.82 + Math.random() * 0.36);
  } else if (ignite.off > 0) {
    ignite.off -= rdt;
    k = Math.random() < ignite.off * 1.4 ? 0.6 * Math.random() : 0; // sputters out
  }
  flameG.visible = blast.visible = flare.visible = k > 0.02;
  uFire.value = k;
  uTime.value = (uTime.value + rdt) % 1000;
  warm = ignite.on ? Math.max(0, warm - rdt / TEST_FIRE.catches) : ignite.heat ? Math.min(1, warm + (1000 * rdt) / (TEST_FIRE.sink + TEST_FIRE.breath)) : 0;
  const ember = Math.max(TEST_FIRE.ember * warm * warm, ignite.ember);
  flameLight.intensity = flameMax * (k + ember);
  flare.visible ||= ember > 0;
  flare.material.opacity = Math.min(0.95, 0.95 * k + 5 * ember);
  flare.scale.setScalar(k > 0.02 ? 7 * Math.min(1, 0.4 + 3 * k) + k * 4 : 2.8);
  ignite.shake = Math.max(ignite.on ? 0.14 * smooth(0, TEST_FIRE.catches, ignite.t) : 0, ignite.shake - rdt * 0.2);
  if (k > 0.3) {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.28, v = 5 + Math.random() * 9;
      emit(sparks, hit.x, hit.y + 0.3, hit.z, Math.cos(a) * v, 0.8 + Math.random() * 3, Math.sin(a) * v, 0.6 + Math.random() * 0.7, 1.7, 0.9, 0.35);
    }
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * 6.28, v = 4 + Math.random() * 7;
      emit(dust, hit.x, hit.y + 0.2, hit.z, Math.cos(a) * v, 0.5 + Math.random() * 1.8, Math.sin(a) * v, 1.4 + Math.random(), 0.82, 0.78, 0.7);
    }
    if (Math.random() < rdt * 14) {
      const a = Math.random() * 6.28;
      soilCloud(hit.x, hit.y + 0.2, hit.z, Math.cos(a) * (3 + Math.random() * 3), 0.6 + Math.random(), Math.sin(a) * (3 + Math.random() * 3), 2.4 + Math.random() * 1.2, 1.5, 7, 0.42);
    }
  }
  if (!cloudMesh.visible) return;
  let alive = false;
  for (let i = 0; i < CLOUDS; i++) {
    const p = clouds[i]!;
    if (p.l <= 0) continue;
    p.l -= rdt;
    alive ||= p.l > 0;
    const t = Math.min(1, 1 - p.l / p.m);
    cloudP.setXYZW(i, cloudP.getX(i) + p.v.x * rdt, cloudP.getY(i) + p.v.y * rdt, cloudP.getZ(i) + p.v.z * rdt, p.size + t * p.grow);
    p.v.multiplyScalar(1 - rdt * 0.8);
    cloudA.setX(i, p.l > 0 ? p.a * Math.sin(Math.PI * Math.min(1, t * 1.3)) : 0);
  }
  cloudP.needsUpdate = cloudA.needsUpdate = true;
  cloudMesh.visible = alive;
}

/** Stop the test fire and clear its visuals (used by a game reset). */
export function resetIgnite(): void {
  ignite.on = false;
  ignite.off = 0;
  ignite.shake = 0;
  ignite.heat = 0;
  ignite.ember = 0;
  flare.material.opacity = 0;
}
