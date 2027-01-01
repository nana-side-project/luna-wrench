// The world he has come from, seen from the rim of the crater: the valley, the ship with her one lit window, the groove and both rows of
// prints. The plain is not drawn while he is here (set.ts), so it is a still picture of it: takeHome() draws the real one once, in the last
// moment of the look back (or behind the dark when a save is opened), from one eye over the rim to the north, in three parts side by side.
// It does not hang there as a card: it lies on the land's own shape, a coarse net from the rim to the last mountains, and only what rises
// over those stands up behind them. So near things move before far ones when he walks along the rim.
// One liberty: the look back has seen all this from higher than he stands now, and from his own height the saddle of the valley would hide
// the ship. So that land falls away from the rim by as much as that eye was higher (fall()): what he has just seen is what he finds.
// Nearer than a few metres beyond the edge the crater's own ground takes over (beyond()). Once he is below the rim nothing of it is drawn.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GRADE } from '../../config/tuning';
import { smooth } from '../../core/math';
import { boltRoot } from '../../actors/bolt';
import { HORIZON_GLSL, haze } from '../../render/haze';
import { light } from '../../render/lighting';
import { hasChain } from '../../render/post';
import { tier } from '../../render/quality';
import { camera, getRenderer, markShadowsDirty, scene as plain } from '../../render/renderer';
import { EARTH_DIR } from '../layout';
import { earth, sky } from '../sky';
import { groundAt as seenGround, groundFocus } from '../terrain/mesh';
import { asOpen } from '../terrain/region';
import { ORIGIN, PLAN, RAD, azOf, clamp, fromWorld, groundAt, outside, rimAt } from './plan';

/** From here it is taken: over the crater, a little behind where the eye stands when he looks home, and about as high as in the look back. */
const EYE = { x: -21.5, y: 10, z: 246 } as const;
/** m it is higher than the eye behind him on the rim. The land falls by that, from so far to so far from here. */
const FALL = { by: 5.5, from: 14, to: 75 } as const;
const fall = (x: number, z: number): number => FALL.by * smooth(FALL.from, FALL.to, Math.hypot(x - EYE.x, z - EYE.z));
/** Each of the three parts: degrees to either side of its middle; from how deep to how high (up per m ahead); pixels per m ahead. */
const HALF = 28, LOW = -0.62, HIGH = 0.2, FINE = tier.name === 'phone' ? 720 : 960;
const SIDE = Math.tan(HALF * RAD) * 1.006, MAX = 4;
/** Columns and rows of the net; how far it goes (m from the ship), and how far it stands up there (m). */
const COLS = tier.name === 'phone' ? 180 : 240, ROWS = 44, END = 620, OVER = 60;
/** It is there while the eye is so high over the crater's upper floor: from lower down the rim hides all of it. */
const FROM = 33;
const EXPOSURE = 1.12; // of the eye in here (set.ts: BRIGHT)

/* ---------- where the crater's own ground ends ---------- */
/** The land beyond the rim: its height in the plan, and 0..1 how much of it is the picture's. Near the rim it is the crater's own ground. `sunk`: m that own ground goes down under it, where the picture hides all of it. `over`: 0..1, the picture goes before everything that lies about there. `seen`: the plain's own height there, if it is asked for. */
export function beyond(u: number, v: number, seen?: number): { h: number; far: number; sunk: number; over: number } {
  const own = groundAt(u, v), off = outside(PLAN.floor, u, v);
  if (off <= 0) return { h: own, far: 0, sunk: 0, over: 0 };
  const s = off - rimAt(azOf(PLAN.floor, { u, v })) / Math.tan(PLAN.wallDeg * RAD), z = ORIGIN.z - v, north = smooth(286, 256, z);
  if (s < 3.5 || north <= 0) return { h: own, far: 0, sunk: 0, over: 0 };
  const x = u + ORIGIN.x, k = smooth(3.5, 8, s) * north, before = smooth(80, 58, Math.abs(Math.atan2(x - EYE.x, EYE.z - z)) / RAD);
  return { h: own + ((seen ?? plainAt(x, z)) - fall(x, z) - ORIGIN.y - own) * k, far: smooth(4.5, 13, s) * before, sunk: smooth(10.5, 15, s) * smooth(0.9, 1, before) * (1.5 + 0.12 * s), over: smooth(11.5, 14, s) };
}
/** The ground of the evening as it is drawn there. */
const plainAt = (x: number, z: number): number => asOpen(() => seenGround(x, z));

/* ---------- the net ---------- */
function* net(): Generator<void, THREE.BufferGeometry> {
  const pos: number[] = [], own: number[] = [], index: number[] = [], wide = 3 * HALF - 0.5, rows = ROWS + 2;
  for (let i = 0; i <= COLS; i++) {
    if (i % 3 === 2) yield;
    const a = ((i / COLS) * 2 - 1) * wide * RAD, s = Math.sin(a), c = Math.cos(a), low = 0.16 * smooth(54, 64, Math.abs(a) / RAD); // to the sides the far mountains go down behind the near ones, before the picture ends
    const farAt = (r: number): number => { const p = fromWorld(EYE.x + s * r, EYE.z - c * r); return beyond(p.u, p.v, 0).far; };
    let r0 = 6;
    while (r0 < 120 && farAt(r0) <= 0) r0 += 0.75;
    const half = EYE.z * c - EYE.x * s, r1 = half + Math.sqrt(half * half + END * END - EYE.x ** 2 - EYE.z ** 2), step = (r1 / r0) ** (1 / ROWS);
    for (let j = 0; j < rows; j++) {
      const r = r0 * step ** Math.min(ROWS, j), x = EYE.x + s * r, z = EYE.z - c * r, p = fromWorld(x, z), q = step ** 0.45;
      // never lower than the land really is: what stands over the net would be seen on whatever lies behind it, and slide there
      let y = plainAt(x, z);
      if (r > 30) for (const t of [r / q, r * q]) y = Math.max(y, plainAt(EYE.x + s * t, EYE.z - c * t));
      const up = j > ROWS ? OVER : 0, b = beyond(p.u, p.v, y);
      pos.push(x, b.h + ORIGIN.y + up + 0.08 * b.far - low * Math.max(0, r - 60), z); // a hair over the own ground, whose corners are others
      own.push(y + up, b.far, b.over);
      if (i && j) { const d = i * rows + j, e = d - 1, b2 = d - rows, f2 = b2 - 1; index.push(f2, e, b2, b2, e, d); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 3));
  g.setIndex(index);
  return g;
}

/* ---------- the picture ---------- */
export const HOME = {
  /** 0..1: the sky over it is the plain's, and the Earth stands in it */
  uNorth: { value: 0 },
  uHome: { value: null as THREE.Texture | null },
  /** the exposure of the plain, over that of the crater: both pictures go through the same last pass (render/post.ts) */
  uTone: { value: 1 },
  uHaze: { value: haze },
  uEarth: { value: new THREE.Vector4(EARTH_DIR.x, EARTH_DIR.y, EARTH_DIR.z, Math.cos(Math.asin(34 / 640))) },
};
/** What the last pass does to the plain and not to a set: its exposure, and the hold on warm brights. */
export const TONE_GLSL = `
  uniform float uTone;
  vec3 asPlain(vec3 c){
    c *= uTone * ${EXPOSURE.toFixed(2)};
    float b = dot(c, vec3(.2126, .7152, .0722)), warmth = smoothstep(.0, .3, (c.r - c.b) / max(c.r, 1e-4));
    return c / (1. + ${GRADE.shoulder.toFixed(2)} * max(b - .2, 0.) * warmth * (1. - smoothstep(2., 7., b))) / ${EXPOSURE.toFixed(2)};
  }`;
/** The plain's own sky in a direction (world/sky.ts). */
export const PLAIN_SKY_GLSL = `${HORIZON_GLSL}
  vec3 plainSky(vec3 d){ return mix(vec3(.0018, .0066, .0175), horizonColor(d.xz), exp(-max(d.y, 0.) * 9.)); }`;

const f = (x: number): string => x.toFixed(5);
export interface Home {
  group: THREE.Group;
  /** once a frame, when the eye stands where it will */
  update(): void;
}
export function* darkHome(): Generator<void, Home> {
  const mesh = new THREE.Mesh(yield* net(), new THREE.ShaderMaterial({
    uniforms: HOME, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 aOwn; varying vec3 vP; varying float vFar; void main(){ vP = vec3(position.x, aOwn.x, position.z); vFar = aOwn.y; vec4 e = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * e; // some way out it lies a step nearer than it is: no corner of the coarse ground below may cut through it
      float d = max(length(e.xyz), .01); vec4 n = projectionMatrix * vec4(e.xyz * (1. - min(1.5 * aOwn.z, .25 * d) / d), 1.); gl_Position.z = n.z / n.w * gl_Position.w; }`,
    fragmentShader: `varying vec3 vP; varying float vFar; uniform sampler2D uHome; ${TONE_GLSL}
      void main(){
        vec3 d = vP - vec3(${f(EYE.x)}, ${f(EYE.y)}, ${f(EYE.z)});
        float a = atan(d.x, -d.z), i = clamp(floor(a / ${f(2 * HALF * RAD)} + 1.5), 0., 2.), m = (i - 1.) * ${f(2 * HALF * RAD)}, s = sin(m), c = cos(m);
        float ahead = max(d.x * s - d.z * c, .01);
        vec2 q = vec2((d.x * c + d.z * s) / ahead / ${f(SIDE)} * .5 + .5, (d.y / ahead - ${f(LOW)}) / ${f(HIGH - LOW)});
        if (q.y > .998) discard;
        vec4 t = texture2D(uHome, vec2((i + clamp(q.x, .001, .999)) / 3., max(q.y, .002)));
        float k = clamp(vFar, 0., 1.);
        if (t.a * k < .02) discard; // the open sky over it: stars and the Earth stand there
        gl_FragColor = vec4(asPlain(t.rgb * t.rgb * t.rgb * ${f(MAX)}), t.a) * k;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -5; // before everything else that can be seen through: dust and the glow of the glasses stand in front of it
  const globe = new THREE.Mesh(earth.geometry, earth.material);
  globe.quaternion.copy(earth.quaternion);
  globe.frustumCulled = false;
  globe.renderOrder = -6;
  const group = new THREE.Group();
  group.name = 'Home';
  group.add(mesh, globe);
  return {
    group,
    update() {
      const up = HOME.uHome.value ? camera.position.y - ORIGIN.y : 0;
      HOME.uNorth.value = smooth(FROM - 4, FROM, up);
      group.visible = up > FROM;
      globe.position.copy(camera.position).add(earth.position);
    },
  };
}

/* ---------- taking it ---------- */
let kept: THREE.WebGLRenderTarget | null = null;
export const homeThere = (): boolean => kept !== null;
/** For the tests and the eye: what is in it. */
export function homePixels(): { w: number; h: number; px: Uint8Array } | null {
  if (!kept) return null;
  const { width: w, height: h } = kept, px = new Uint8Array(w * h * 4);
  getRenderer().readRenderTargetPixels(kept, 0, 0, w, h, px);
  return { w, h, px };
}
export function dropHome(): void {
  kept?.dispose();
  kept = null;
  HOME.uHome.value = null;
}
/** Now, from the plain as it stands: its hour, its light, her windows. without: what is there in the crater's own picture too. */
export function takeHome(without: readonly (THREE.Object3D | null)[]): void {
  dropHome();
  if (!hasChain()) return; // no float buffers: as it was without it
  const r = getRenderer(), w = Math.round(2 * SIDE * FINE), h = Math.round((HIGH - LOW) * FINE);
  const shot = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: tier.samples });
  kept = new THREE.WebGLRenderTarget(3 * w, h, { depthBuffer: false });
  const copy = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tShot: { value: shot.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    // eight bits are enough when they are spread as the eye sees, with a grain finer than one of their steps
    fragmentShader: `varying vec2 vUv; uniform sampler2D tShot; float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 c = texture2D(tShot, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0., 0., 0., 1.); gl_FragColor = vec4(pow(clamp(c.rgb / ${f(MAX)}, 1e-7, 1.), vec3(1. / 3.)) + (rnd(gl_FragCoord.xy) - .5) / 255., clamp(c.a, 0., 1.)); }`,
  }));
  const eye = new THREE.PerspectiveCamera(2 * Math.atan(-LOW) / RAD, SIDE / -LOW, 0.5, camera.far), clear = new THREE.Color(), alpha = r.getClearAlpha(), ground = plain.background, focus = groundFocus.at, to = r.getRenderTarget();
  const hidden = [sky, boltRoot, ...without].filter((o) => o?.visible) as THREE.Object3D[];
  r.getClearColor(clear);
  for (const o of hidden) o.visible = false;
  plain.background = null;
  groundFocus.at = { x: EYE.x, z: 226 };
  r.setClearColor(0, 0);
  r.shadowMap.needsUpdate = true;
  for (let i = 0; i < 3; i++) {
    eye.position.set(EYE.x, EYE.y, EYE.z);
    eye.rotation.y = -(i - 1) * 2 * HALF * RAD;
    eye.updateMatrixWorld();
    // wider below than above, which no field of view can say
    eye.projectionMatrix.makePerspective(-SIDE * eye.near, SIDE * eye.near, HIGH * eye.near, LOW * eye.near, eye.near, eye.far, eye.coordinateSystem);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    r.setRenderTarget(shot);
    r.render(plain, eye);
    kept.scissorTest = true;
    kept.viewport.set(i * w, 0, w, h);
    kept.scissor.copy(kept.viewport);
    r.setRenderTarget(kept);
    copy.render(r);
  }
  r.setRenderTarget(to);
  r.setClearColor(clear, alpha);
  plain.background = ground;
  groundFocus.at = focus;
  for (const o of hidden) o.visible = true;
  markShadowsDirty();
  copy.material.dispose();
  copy.dispose();
  shot.dispose();
  HOME.uHome.value = kept.texture;
  HOME.uTone.value = clamp(light.exposure * light.hold, 0, 9) / EXPOSURE;
}
