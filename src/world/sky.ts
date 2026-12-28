// The sky: a gradient dome with the sun, stars, the Earth, and the sun's path through the lunar day.
// The sky group follows the camera so it is always "at infinity". Everything in it is drawn at the far plane after the
// ground, so anything solid hides it.
import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { getTexture } from '../core/models';
import { V } from '../core/three-helpers';
import { HORIZON_GLSL, haze } from '../render/haze';
import { light, updateLighting } from '../render/lighting';
import { tier } from '../render/quality';
import { shrinkTexture } from '../render/shrink';
import { scene } from '../render/renderer';
import { EARTH_DIR, SUN_DIR, dirAzEl } from './layout';

export const sky = new THREE.Group();
scene.add(sky);
const FAR = 900;
const AT_FAR = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w;';

/* ---------- the dome and the sun ---------- */
const domeMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uSun: { value: SUN_DIR }, uWarm: { value: 1 }, uHaze: { value: haze } },
  vertexShader: `varying vec3 vD; void main(){ vD = position; ${AT_FAR} }`,
  // Alpha 0 marks open sky: the grading pass (render/post.ts) measures there how much of the sun is hidden.
  fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uWarm;
    ${HORIZON_GLSL}
    void main(){
      vec3 d = normalize(vD);
      float h = max(d.y, 0.), a = acos(clamp(dot(d, uSun), -1., 1.));
      vec3 c = mix(vec3(.0018, .0066, .0175), horizonColor(d.xz), exp(-h * 9.));
      // Not physical (the Moon has no air): the concept image's golden glow round a low sun, flat along the horizon.
      float side = acos(clamp(dot(normalize(d.xz + 1e-6), uHaze.xz), -1., 1.)), up = abs(d.y - uSun.y);
      float e = length(vec2(side, up * 2.2));
      c += uHaze.y * (vec3(1., .40, .09) * .30 * exp(-e * 11.) + vec3(1., .52, .16) * .9 * exp(-e * 22.));
      c += vec3(1., .42, .10) * uHaze.y * .5 * exp(-side * 3.2) * exp(-h * 130.); // the orange line along the horizon
      vec3 disc = mix(vec3(1., .90, .76) * 11., vec3(1., .62, .24) * 9., uWarm), halo = mix(vec3(1., .86, .68) * .9, vec3(1., .50, .14) * 2., uWarm);
      c += disc * smoothstep(.0098, .0062, a) + halo * exp(-a * 70.);
      gl_FragColor = vec4(c, 0.);
    }`,
});
const dome = new THREE.Mesh(new THREE.SphereGeometry(FAR, 24, 12), domeMat);
dome.name = 'Sky'; // a coarse one: its shader works by direction alone
dome.renderOrder = 10; // after all solid things: only open sky pays for this shader
sky.add(dome);

/* ---------- stars ---------- */
const EARTH_R = Math.asin(34 / 640); // angular radius of the Earth's disc, the prototype's
const starMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: { uPx: { value: 1 }, uGain: { value: 1 }, uHaze: { value: haze }, uEarth: { value: new THREE.Vector4(EARTH_DIR.x, EARTH_DIR.y, EARTH_DIR.z, Math.cos(EARTH_R)) } },
  vertexShader: `attribute vec4 look; varying vec3 vC; uniform float uPx, uGain; uniform vec4 uEarth, uHaze;
    void main(){
      vec3 d = normalize(position);
      float glow = uHaze.y * exp(-acos(clamp(dot(normalize(d.xz), uHaze.xz), -1., 1.)) * 2.5) * exp(-max(d.y, 0.) * 5.);
      // none behind the Earth's disc, none under the horizon, fewer in the sun's glow
      vC = look.rgb * uGain * step(dot(d, uEarth.xyz), uEarth.w) * smoothstep(-.005, .06, d.y) * (1. - min(1., glow * 1.3));
      gl_PointSize = max(1.5, look.a * uPx); ${AT_FAR}
    }`,
  fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .2, d), 0.); }',
});
{
  // a scatter of stars with a few bright ones, and the Milky Way: a band of very faint ones
  const N = 1900, BAND = Math.round(4200 * tier.density), r = mulberry32(4), tint = new THREE.Color();
  const pos = new Float32Array((N + BAND) * 3), look = new Float32Array((N + BAND) * 4);
  const bn = V(0.35, 0.75, -0.55).normalize(), bu = V(1, 0, 0).cross(bn).normalize(), bv = bn.clone().cross(bu), v = V(0, 0, 0);
  for (let i = 0; i < N + BAND; i++) {
    const a = r() * Math.PI * 2;
    let mag: number, size: number;
    if (i < N) {
      const y = r() * 1.02 - 0.02, q = Math.sqrt(1 - y * y), m = Math.pow(r(), 9);
      v.set(Math.cos(a) * q, y, Math.sin(a) * q);
      mag = 0.2 + 1.1 * m;
      size = 1.3 + 1.1 * m;
    } else {
      const g = (r() + r() + r() - 1.5) * 0.2;
      v.copy(bu).multiplyScalar(Math.cos(a)).addScaledVector(bv, Math.sin(a)).addScaledVector(bn, g).normalize();
      mag = 0.03 + 0.07 * r() * r();
      size = 1.5;
    }
    v.multiplyScalar(FAR).toArray(pos, i * 3);
    tint.setHSL(r() < 0.3 ? 0.08 : 0.6, 0.5 * r(), 0.8);
    look.set([tint.r * mag, tint.g * mag, tint.b * mag, size], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const stars = new THREE.Points(g, starMat);
  stars.renderOrder = -9;
  const size = new THREE.Vector2();
  stars.onBeforeRender = (r) => {
    const t = r.getRenderTarget();
    starMat.uniforms.uPx!.value = (t ? t.height : r.getDrawingBufferSize(size).y) / 620;
  };
  sky.add(stars);
}

/* ---------- Earth ---------- */
/**
 * A sphere ray-traced on one quad: a perfect outline, air drawn outside the limb, one draw call. R is the sphere's
 * radius in quad units (the quad spans -1..1).
 */
const earthMat = ((): THREE.ShaderMaterial => {
  const map = getTexture('earth'), clouds = getTexture('earthClouds');
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, clouds]) {
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    shrinkTexture(t, 768); // the disc is some 70 px across on a phone
  }
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uMap: { value: map }, uClouds: { value: clouds }, uL: { value: V(1, 0, 0) }, uView: { value: V(0, 0, 0) } },
    vertexShader: `varying vec2 vP; void main(){ vP = uv * 2. - 1.; ${AT_FAR} }`,
    fragmentShader: `varying vec2 vP; uniform sampler2D uMap, uClouds; uniform vec3 uL, uView;
      const float R = .8, PI = 3.14159265;
      void main(){
        vec2 p = vP / R; float r = length(p);
        float cover = 1. - smoothstep(1. - 1.5 * fwidth(r), 1., r);
        vec3 n = vec3(p, sqrt(max(1. - r * r, 0.)));
        // Body frame: roll the axis a little, then latitude, then longitude.
        float cr = cos(.20), sr = sin(.20);
        vec3 b = vec3(cr * n.x + sr * n.y, -sr * n.x + cr * n.y, n.z);
        float cl = cos(uView.y), sl = sin(uView.y);
        b = vec3(b.x, cl * b.y + sl * b.z, -sl * b.y + cl * b.z);
        float lat = asin(clamp(b.y, -1., 1.)) / PI + .5, lon = atan(b.x, b.z);
        vec2 uv = vec2((uView.x + lon) / (2. * PI) + .5, lat);
        vec3 day = texture2D(uMap, uv).rgb;
        float sea = smoothstep(.0, .12, day.b - max(day.r, day.g));
        vec2 cuv = uv + vec2(uView.z, 0.);
        float cloud = texture2D(uClouds, cuv).r, shade = texture2D(uClouds, cuv - vec2(uL.x, uL.y) * .004).r;
        day *= 1. - .4 * shade * (1. - cloud);
        day = mix(day, vec3(.93, .95, 1.), cloud);
        sea *= 1. - cloud;
        float nl = dot(n, uL), lit = smoothstep(-.30, .75, nl) * (.42 + .58 * max(nl, 0.));
        vec3 h = normalize(uL + vec3(0., 0., 1.));
        vec3 c = day * lit * 1.12 + vec3(.004, .010, .026) + sea * lit * vec3(1., .85, .65) * .12 * pow(max(dot(n, h), 0.), 30.);
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .74);
        c = mix(c, vec3(.34, .50, .74) * lit, .08 + .22 * pow(1. - n.z, 1.5)); // thin haze, thicker towards the limb
        c += vec3(.12, .42, 1.) * pow(1. - n.z, 2.6) * (.04 + 1.6 * smoothstep(-.25, .5, nl));
        vec3 o = vec3(.10, .38, 1.) * exp(-max(r - 1., 0.) * 34.) * .8 * smoothstep(-.02, .7, dot(normalize(vec3(p, .15)), uL)); // ends before the disc does, or it leaves a loose arc
        o *= 1. - smoothstep(1.04, 1. / R, r);
        // Past the terminator the disc dissolves into the sky; the star shader already leaves this area empty.
        float a = cover * smoothstep(-.55, .10, nl);
        gl_FragColor = vec4(c * a + o * (1. - cover), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
})();
const earthSize = (2 * FAR * Math.tan(EARTH_R)) / 0.8;
export const earth = new THREE.Mesh(new THREE.PlaneGeometry(earthSize, earthSize), earthMat);
earth.position.copy(EARTH_DIR).multiplyScalar(FAR);
earth.lookAt(0, 0, 0);
earth.renderOrder = -8;
sky.add(earth);
sky.traverse((o) => (o.frustumCulled = false));

/** Per-frame: the Earth turns, its clouds a little faster. */
export function updateSky(T: number): void {
  (earthMat.uniforms.uView!.value as THREE.Vector3).set(2.2 + T * 0.0015, 0.16, T * 0.0004); // starts over East Asia
}
updateSky(0);

const toEarth = earth.quaternion.clone().invert();
/** The sun moved: relight the world, the dome and the Earth. */
function applySun(): void {
  updateLighting();
  domeMat.uniforms.uWarm!.value = light.warm;
  starMat.uniforms.uGain!.value = 1.7 - 0.7 * light.day;
  // The lit side follows the sun, but turned towards us: the true phase would be a thin crescent for most of the game.
  const L = (earthMat.uniforms.uL!.value as THREE.Vector3).copy(SUN_DIR).applyQuaternion(toEarth);
  L.z = 0.55 + 0.45 * L.z;
  L.normalize();
}
applySun();

/* ---------- the sun's path ---------- */
// lunar time of day: TAU 0..1 is one cycle. Day is 0-.8: the sun comes up in the east at 7 deg (where the game starts),
// arcs over the south and goes down in the west. Night is .8-1. Holding "wait" (puzzle 3) runs it forward.
export function sunAt(tau: number): THREE.Vector3 {
  tau = ((tau % 1) + 1) % 1;
  if (tau < 0.8) {
    const s = tau / 0.8;
    return dirAzEl(90 + 180 * s, 7 + 33 * Math.sin(Math.PI * s));
  }
  const u = (tau - 0.8) / 0.2;
  return dirAzEl(270 + 180 * u, 7 - 32 * Math.sin(Math.PI * u));
}
/** The current lunar time of day (0..1). of: the game's own hour while a movie shows another one (world/landing.ts). */
export const sunState = { tau: 0, of: null as number | null };
/** The hour of the game, whatever a movie shows: what a save keeps, also when the page is closed in the middle of it. */
export const gameTau = (): number => sunState.of ?? sunState.tau;
/** Move the sun to a time of day: rewrites SUN_DIR in place and relights everything. */
export function setSun(tau: number): void {
  sunState.tau = ((tau % 1) + 1) % 1;
  SUN_DIR.copy(sunAt(sunState.tau));
  applySun();
}
/** Sun elevation in degrees. */
export const sunEl = (): number => (Math.asin(SUN_DIR.y) * 180) / Math.PI;
/** Clock text for a time of day: 06:00 at dawn, 18:00 at sunset. */
export function lunarClock(tau: number): string {
  const h = tau < 0.8 ? 6 + (tau / 0.8) * 12 : 18 + ((tau - 0.8) / 0.2) * 12, m = Math.floor(h * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
