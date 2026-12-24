// The test fire as it is seen: the jet out of the bell with its shock diamonds, the fire that the ground turns outward,
// and a low sheet of dust driven away from it. world/rocket.ts owns the state (`ignite`), the flame light and the hot
// streaks on the soil; this follows the light's flicker, so everything burns and dies together.
import * as THREE from 'three';
import { LIGHTS } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { legacyLightFactor } from '../core/three-helpers';
import { light } from '../render/lighting';
import { keyDir, scene } from '../render/renderer';
import { flameG, flameLight, ignite } from '../world/rocket';
import { heightAt } from '../world/terrain';

const F = LIGHTS.flame, FULL = F.r128 * legacyLightFactor(F.range, F.decay, F.matchAt, F.newDecay, F.newRange);
scene.updateMatrixWorld(true);
/** Where the jet meets the ground. */
const hit = flameLight.getWorldPosition(new THREE.Vector3());
hit.y = heightAt(hit.x, hit.z);
// Out of the rocket's group, which is hidden for memory photo #3 (the number of lights must not change), and high
// enough that the light does not graze the soil and pick out every grain of it.
scene.attach(flameLight);
flameLight.position.set(hit.x, hit.y + 1.25, hit.z);

const uK = { value: 0 }, uT = { value: 0 };
const GLOW = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const NOISE = `float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ns(vec2 p, float wrap){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, wrap), b = mod(i.x + 1., wrap);
    return mix(mix(h2(vec2(a, i.y)), h2(vec2(b, i.y)), f.x), mix(h2(vec2(a, i.y + 1.)), h2(vec2(b, i.y + 1.)), f.x), f.y); }`;
/** vF: 1 where the shell faces the eye .. 0 at its outline. vUp: height above the ground where the jet meets it (m). */
const VERTEX = `varying vec2 vUv; varying float vF, vUp; uniform float uGround; void main(){ vUv = uv; vUp = (modelMatrix * vec4(position, 1.)).y - uGround; vec4 p = modelViewMatrix * vec4(position, 1.);
  vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`;

/** A shell turned round the y axis from a profile of (radius, height); uv.y runs 0..1 along it. `onSoil`: heights are above the ground round `hit`. */
function shell(profile: [number, number][], fragment: string, onSoil = false): THREE.Mesh {
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(18), 48);
  if (onSoil) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + heightAt(hit.x + p.getX(i), hit.z + p.getZ(i)) - hit.y);
  }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, uniforms: { uK, uT, uGround: { value: hit.y } }, vertexShader: VERTEX,
    fragmentShader: `${NOISE} varying vec2 vUv; varying float vF, vUp; uniform float uK, uT; void main(){ ${fragment} }`,
  }));
  m.renderOrder = 4;
  return m;
}

/* ---------- the jet: in the bell's own frame, thrust along -y; the soil cuts it off ---------- */
const REACH = flameG.getWorldPosition(new THREE.Vector3()).distanceTo(hit) + 0.25;
flameG.clear();
flameG.add(
  // orange mantle: starts round the lip of the bell and widens
  shell([[0.72, 0.22], [0.86, 0], [1.12, -REACH * 0.5], [1.75, -REACH]], `
    float n = ns(vec2(vUv.x * 18., vUv.y * 4. - uT * 13.), 18.) * .6 + ns(vec2(vUv.x * 40., vUv.y * 9. - uT * 21.), 40.) * .4;
    float a = vF * smoothstep(0., .18, vUv.y) * (.35 + 1.1 * n);
    gl_FragColor = vec4(mix(vec3(1.7, .36, .05), vec3(3.4, 1.25, .30), vF * n) * a * uK, 0.);`),
  // white-hot core: the shock diamonds are its brightest parts, orange fire shows between them, and its edge and its foot
  // are ragged and soft, so that the splash on the ground takes over without a seam
  shell([[0.5, 0.5], [0.56, 0], [0.42, -REACH * 0.35], [0.56, -REACH * 0.65], [0.5, -REACH]], `
    float n = ns(vec2(vUv.x * 9., vUv.y * 5. - uT * 24.), 9.) * .6 + ns(vec2(vUv.x * 21., vUv.y * 11. - uT * 37.), 21.) * .4;
    float round = smoothstep(.25 + .4 * n, 1.15, vF), beat = .5 + .5 * cos(vUv.y * 25. - 1.);
    float d = pow(beat, 3.) * smoothstep(.35 + .4 * (1. - beat), 1., vF);
    float a = (round * (.25 + .35 * n) + d) * smoothstep(.02, .5 + .25 * n, vUp);
    gl_FragColor = vec4(mix(vec3(3.2, 1.05, .22), vec3(8., 5.6, 3.4), d) * a * uK, 0.);`),
);

/* ---------- the fire the ground throws outward: two shells of tongues, curling up as they slow down ---------- */
const splash = new THREE.Group();
splash.position.copy(hit);
splash.visible = false;
scene.add(splash);
const tongues = (count: number, speed: number, hot: number): string => `
  float n = ns(vec2(vUv.x * ${count}., vUv.y * 2.2 - uT * ${speed.toFixed(1)}), ${count}.) * .62 + ns(vec2(vUv.x * ${count * 3}., vUv.y * 6. - uT * ${(speed * 1.7).toFixed(1)}), ${count * 3}.) * .38;
  float v = vUv.y, a = smoothstep(v * .85 - .10, v * .85 + .22, n) * (1. - v * v) * (.35 + .65 * vF) * smoothstep(0., .06, v);
  vec3 c = mix(vec3(1.5, .26, .03), vec3(4.2, 1.7, .42), clamp((1. - v) * n * 1.5, 0., 1.)) + vec3(6., 3.6, 1.6) * exp(-v * 7.);
  gl_FragColor = vec4(c * a * ${hot.toFixed(2)} * uK, 0.);`;
splash.add(
  shell([[0.6, 0.15], [1.4, 0.35], [2.2, 0.95], [2.9, 1.8], [3.3, 2.7]], tongues(9, 3.6, 1.15), true),
  shell([[0.5, 0.12], [1.6, 0.16], [3.2, 0.45], [4.6, 1.0], [5.6, 1.7]], tongues(15, 4.6, 0.8), true),
);

/* ---------- the dust sheet: low billows racing outward, one draw call ---------- */
const N = 64, rnd = mulberry32(77);
const puffs = Array.from({ length: N }, () => ({ l: 0, m: 1, vx: 0, vz: 0, up: 0 }));
/** aP: position and size, aS: opacity and a number of its own. */
const aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aS = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
aP.setUsage(THREE.DynamicDrawUsage);
aS.setUsage(THREE.DynamicDrawUsage);
const sheet = (() => {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('aP', aP);
  g.setAttribute('aS', aS);
  g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uK, uLight: { value: light.dust }, uHit: { value: hit }, uKey: { value: keyDir } },
    vertexShader: `attribute vec4 aP; attribute vec2 aS; uniform vec3 uHit, uKey; varying vec2 vQ, vS; varying vec3 vKey, vFire;
      void main(){
        vQ = position.xy * 2.; vS = aS;
        vec3 to = uHit + vec3(0., .8, 0.) - aP.xyz;
        vKey = mat3(viewMatrix) * uKey;
        vFire = mat3(viewMatrix) * normalize(to) / (1. + dot(to, to) * .05);
        vec4 p = viewMatrix * vec4(aP.xyz, 1.);
        p.xy += position.xy * aP.w * vec2(1.5, .8);
        gl_Position = projectionMatrix * p;
      }`,
    // a lumpy ball of dust: the sun and the fire light the sides that face them
    fragmentShader: `${NOISE} varying vec2 vQ, vS; varying vec3 vKey, vFire; uniform vec3 uLight; uniform float uK;
      void main(){
        float n = ns(vQ * 1.7 + vS.y, 999.) * .6 + ns(vQ * 4.1 - vS.y, 999.) * .4, r = length(vQ) + (n - .5) * .7;
        float a = smoothstep(1., .35, r) * smoothstep(-1., -.35, vQ.y) * vS.x;
        if (a < .004) discard;
        vec3 nor = normalize(vec3(vQ * .9 + (n - .5) * 1.1, .75));
        vec3 c = vec3(.80, .76, .69) * uLight * (.40 + 2.6 * max(0., .25 + .75 * dot(nor, vKey)));
        c += vec3(1.15, .42, .10) * uK * max(0., .35 * length(vFire) + dot(nor, vFire));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 3;
  scene.add(m);
  return m;
})();
let next = 0, due = 0;

/** Per-frame, after updateIgnite(). */
export function updateFire(rdt: number): void {
  const k = Math.min(1.2, flameLight.intensity / FULL);
  uK.value = k;
  uT.value = (uT.value + rdt) % 500;
  splash.visible = k > 0.02;
  if (ignite.on) {
    sheet.visible = true;
    for (due += rdt * 24; due >= 1; due--) {
      const p = puffs[next]!, a = rnd() * Math.PI * 2, v = 7 + rnd() * 5, r = 1.6 + rnd();
      p.l = p.m = 1.9 + rnd() * 0.9;
      p.vx = Math.sin(a) * v;
      p.vz = Math.cos(a) * v;
      p.up = 0.15 + rnd() * 0.5;
      const x = hit.x + Math.sin(a) * r, z = hit.z + Math.cos(a) * r;
      aP.setXYZW(next, x, heightAt(x, z) + 0.25, z, 1);
      aS.setY(next, rnd() * 90);
      next = (next + 1) % N;
    }
  }
  if (!sheet.visible) return;
  let alive = false;
  for (let i = 0; i < N; i++) {
    const p = puffs[i]!;
    if (p.l <= 0) continue;
    p.l -= rdt;
    alive ||= p.l > 0;
    const t = Math.min(1, 1 - p.l / p.m), slow = Math.exp(-1.1 * rdt), x = aP.getX(i) + p.vx * rdt, z = aP.getZ(i) + p.vz * rdt, size = 0.9 + 3.4 * Math.sqrt(t);
    p.vx *= slow;
    p.vz *= slow;
    aP.setXYZW(i, x, heightAt(x, z) + size * 0.22 + p.up * t * 1.5, z, size);
    aS.setX(i, p.l > 0 ? 0.8 * Math.min(1, t * 9) * (1 - t) : 0);
  }
  aP.needsUpdate = aS.needsUpdate = true;
  sheet.visible = alive;
}
