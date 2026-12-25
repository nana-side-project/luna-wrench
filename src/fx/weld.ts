// Bolt's welding while he fits a part: a soft steady arc, a dense ball of short sparks with a few long ones that fall and
// bounce, a thread of warm smoke, and the light on what is near. The look is the approved pilot's. It starts and stops
// with the torch (`bolt.arc`), swells and dies away instead of flashing, and shows past the part that hides the tip.
import * as THREE from 'three';
import { RM } from '../core/env';
import { bolt, carryAnchor } from '../actors/bolt';
import { tier } from '../render/quality';
import { FLASH, flash, scene } from '../render/renderer';
import { emit, sparks } from './particles';

/** Sparks a second on a PC, the light's strength (share of FLASH.repair), and how fast the arc comes up and dies (1/s). */
const RATE = 760, LIGHT = 0.42, RISE = 12, FALL = 6;

/** Where the arc burns, and how bright it is: 0..1. */
export const arc = { at: new THREE.Vector3(), level: 0 };
const part = new THREE.Vector3(), out = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
let swell = 0, carry = 0, smokeA = 0;

const quad = new THREE.PlaneGeometry(1, 1);
const own = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor } as const;
function add(g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.visible = false;
  o.renderOrder = order;
  scene.add(o);
  return o;
}

// the glow spreads in the lens, so part of it shows round whatever stands before the arc
const veilMat = new THREE.ShaderMaterial({
  ...own, blendDst: THREE.OneFactor, depthTest: false,
  uniforms: { uP: { value: arc.at }, uI: { value: 0 } },
  vertexShader: `uniform vec3 uP; varying vec2 vQ;
    void main(){ vQ = position.xy * 2.; vec4 c = viewMatrix * vec4(uP, 1.); c.xy += position.xy * 3.; gl_Position = projectionMatrix * c; }`,
  fragmentShader: `varying vec2 vQ; uniform float uI;
    void main(){ float r = length(vQ); gl_FragColor = vec4(vec3(1., .40, .10) * (.24 * exp(-r * r * 20.) + .11 * exp(-r * 4.5)) * smoothstep(1., .4, r) * uI, 0.); }`,
});
const veil = add(quad, veilMat, 6);

// eight puffs that thin out as they rise, lit by the arc at their foot
const PUFFS = 8, smokeGeo = new THREE.InstancedBufferGeometry();
smokeGeo.index = quad.index;
smokeGeo.setAttribute('position', quad.getAttribute('position'));
smokeGeo.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, (_, i) => i / PUFFS), 1));
smokeGeo.instanceCount = PUFFS;
const smokeMat = new THREE.ShaderMaterial({
  ...own, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uP: { value: arc.at }, uT: { value: 0 }, uA: { value: 0 }, uL: { value: 0 } },
  vertexShader: `attribute float aI; uniform vec3 uP; uniform float uT; varying vec2 vQ; varying float vK, vS;
    void main(){ float k = fract(uT * .32 + aI); vK = k; vS = aI * 40.; vQ = position.xy * 2.;
      vec3 p = uP + vec3(-.16 * k + .07 * sin(aI * 30.), .06 + .85 * k, .14 * k * cos(aI * 21.));
      vec4 c = viewMatrix * vec4(p, 1.); c.xy += position.xy * (.16 + .75 * k); gl_Position = projectionMatrix * c; }`,
  fragmentShader: `varying vec2 vQ; varying float vK, vS; uniform float uA, uL;
    void main(){ float r = length(vQ), n = .65 + .35 * sin(vQ.x * 5. + vS) * sin(vQ.y * 4. - vS * 1.7);
      float a = smoothstep(1., .1, r) * n * vK * (1. - vK) * (1. - vK) * .7 * uA;
      gl_FragColor = vec4(mix(vec3(.16, .13, .13), vec3(1.4, .72, .32), exp(-vK * 5.) * uL) * a, 0.);
      gl_FragColor.a = a; }`,
});
const smoke = add(smokeGeo, smokeMat, 4);

function spark(power: number): void {
  const far = Math.random() < 0.28, h = Math.random();
  if (far) {
    // the long ones rise to all sides, high enough to clear the part, and fall in an arc: they are seen from everywhere
    const a = Math.random() * 6.283, v = 0.25 + 1.15 * Math.random();
    dir.set(Math.cos(a) * v, 1.25 + 1.15 * Math.random() * power, Math.sin(a) * v).addScaledVector(out, 0.2);
  } else {
    // the short ones make a dense ball, open towards the side away from the part
    dir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.95).addScaledVector(out, 0.35 + 0.4 * Math.random());
    dir.y += 0.25;
    dir.normalize().multiplyScalar((1.8 + 2.8 * Math.random()) * (0.7 + 0.45 * power));
  }
  emit(sparks, arc.at.x, arc.at.y, arc.at.z, dir.x, dir.y, dir.z, far ? 1.1 + 1.2 * Math.random() : 0.1 + 0.17 * Math.random(), far ? 2.3 : 1.7, (far ? 1.05 : 0.72) + 0.3 * h, 0.2 + 0.16 * h);
}

/** Per frame, after Bolt and the fading of `flash`. t: game time, dt: its step. Returns whether `flash` is the arc's light. */
export function updateWeld(t: number, dt: number): boolean {
  const on = bolt.arc.visible;
  swell = Math.min(1, Math.max(0, swell + (on ? RISE * (1.02 - swell) : -FALL * (swell + 0.05)) * dt));
  smokeA += ((on ? 1 : 0) - smokeA) * Math.min(1, dt * 1.6);
  if (on) {
    bolt.arc.visible = false; // its flicker gives way to the steady arc drawn here
    bolt.torchTip.getWorldPosition(arc.at);
    out.copy(arc.at).sub(carryAnchor.getWorldPosition(part)).setY(0);
    if (out.lengthSq() < 1e-4) out.set(0, 0, 1);
    out.normalize();
    arc.at.addScaledVector(out, 0.03).y += 0.07;
  }
  // it breathes and murmurs; no single beat stands out
  arc.level = swell * (RM ? 0.8 : 0.8 + 0.09 * Math.sin(t * 23) + 0.06 * Math.sin(t * 37.7 + 1) + 0.05 * Math.sin(t * 7.3));
  veil.visible = arc.level > 0.01;
  smoke.visible = smokeA > 0.02;
  veilMat.uniforms.uI!.value = arc.level;
  const glow = FLASH.repair * LIGHT * arc.level, mine = veil.visible && (on || flash.intensity <= glow); // a wrench strike goes first
  if (mine) {
    // the light stands a little off the metal, so that it falls on the part, the ship and Bolt alike, and never jumps
    flash.position.copy(arc.at).addScaledVector(out, 0.2);
    flash.position.y += 0.12;
    flash.intensity = glow;
  }
  if (smoke.visible) {
    smokeMat.uniforms.uT!.value = t;
    smokeMat.uniforms.uA!.value = smokeA;
    smokeMat.uniforms.uL!.value = arc.level;
  }
  if (on) carry += dt * RATE * (0.45 + 0.55 * tier.density) * arc.level;
  for (; carry >= 1; carry--) spark(arc.level);
  return mine;
}
