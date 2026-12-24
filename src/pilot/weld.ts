// The weld: burst schedule, flicker, sparks (ballistic on the GPU, lunar gravity, one bounce), glow, smoke and light.
import * as THREE from 'three';
import { hash, rng, smooth } from './util';

const ON = [3.2, 2.4, 3.8, 2.8], OFF = [1.5, 1.8, 1.2, 1.9];
const CYCLE = ON.reduce((a, b) => a + b) + OFF.reduce((a, b) => a + b);
const SLOT = 0.11; // seconds between possible pops
const MAX = 1400;
/** People who ask for less motion get a steady arc instead of a flickering one. */
export const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface WeldState {
  on: boolean;
  level: number; // 0..1 brightness with flicker
  ease: number; // 0 welding, 1 between bursts
  index: number; // burst number, moves the weld along the seam
  into: number; // 0..1 progress of the move to the next point while off
  pop: number; // strength of a pop starting in this slot, else 0
  slot: number;
}

/** The state at time t. Pass `out` to reuse an object in the frame loop. */
export function weldAt(t: number, out = {} as WeldState): WeldState {
  const turn = Math.floor(t / CYCLE);
  let u = t - turn * CYCLE, k = 0;
  while (u >= ON[k]! + OFF[k]!) { u -= ON[k]! + OFF[k]!; k++; }
  const on = u < ON[k]!, slot = Math.floor(t / SLOT);
  const h = hash(slot);
  const pop = on && h > 0.62 ? 0.4 + 0.6 * ((h - 0.62) / 0.38) : 0;
  const age = t / SLOT - slot;
  const buzz = CALM ? 0.75 : 0.62 + 0.2 * hash(Math.floor(t * 31)) + 0.12 * Math.sin(t * 57);
  const level = on ? Math.min(1, (buzz + (CALM ? 0 : pop * 0.6 * Math.exp(-age * 2))) * smooth(0, 0.12, u) * smooth(ON[k]!, ON[k]! - 0.1, u)) : 0;
  const v = on ? 0 : (u - ON[k]!) / OFF[k]!;
  out.on = on; out.level = level; out.ease = on ? 0 : Math.sin(Math.PI * v);
  out.index = turn * 4 + k; out.into = v; out.pop = pop; out.slot = slot;
  return out;
}

/** Tip position and brightness (level squared) of the arc, for the amber glow on the engine (`glowFromWeld`). */
const glow = { value: new THREE.Vector4() };

/** The arc lights the engine's metal through its own shader: a real light strong enough for the dark bell would paint the ground pink. */
export function glowFromWeld(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uGlow;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 toArc = (viewMatrix * vec4(uGlow.xyz, 1.)).xyz + vViewPosition;
      float arc2 = dot(toArc, toArc);
      vec3 arcL = toArc / sqrt(arc2), arcH = normalize(arcL + normalize(vViewPosition));
      totalEmissiveRadiance += vec3(1., .46, .13) * uGlow.w * smoothstep(3.2, 0., arc2) / (.10 + arc2)
        * ((diffuseColor.rgb * 1.6 + .02) * smoothstep(-.35, .8, dot(normal, arcL)) + .6 * pow(max(dot(normal, arcH), 0.), 14.));`);
  };
}

export interface Weld {
  group: THREE.Group;
  light: THREE.PointLight;
  update(t: number, dt: number, tip: THREE.Vector3, w: WeldState): void;
  /** Rebuild the particles as if the scene had been running until t. */
  replay(t: number, tip: THREE.Vector3): void;
  /** The picture's size in CSS pixels. */
  setSize(w: number, h: number): void;
}

export function buildWeld(normal: THREE.Vector3, floor: number, share: number): Weld {
  const group = new THREE.Group();
  const quad = new THREE.PlaneGeometry(1, 1);

  // Sparks
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const attr = (n: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
  const aPos = attr(3), aVel = attr(3), aLife = attr(4); // birth, life, width, heat
  geo.setAttribute('aPos', aPos); geo.setAttribute('aVel', aVel); geo.setAttribute('aLife', aLife);
  aLife.array.fill(-100);
  geo.instanceCount = MAX;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uFloor: { value: floor }, uAspect: { value: 1.8 }, uMin: { value: 0.003 } },
    vertexShader: `
      attribute vec3 aPos, aVel; attribute vec4 aLife; uniform float uT, uFloor, uAspect, uMin; varying vec2 vQ; varying vec3 vC;
      vec3 at(float s){
        const float g = 1.62;
        float h = max(aPos.y - uFloor, .001);
        float hit = (aVel.y + sqrt(aVel.y * aVel.y + 2. * g * h)) / g;
        vec3 p = aPos;
        p.xz += aVel.xz * (min(s, hit) + .55 * max(s - hit, 0.));
        float a = min(s, hit), y = aPos.y + aVel.y * a - .5 * g * a * a;
        float b = max(s - hit, 0.), up = .42 * (g * hit - aVel.y);
        p.y = max(uFloor, y + up * b - .5 * g * b * b);
        return p;
      }
      void main(){
        float s = uT - aLife.x, k = s / aLife.y;
        if (k < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 a = projectionMatrix * viewMatrix * vec4(at(s), 1.);
        vec4 b = projectionMatrix * viewMatrix * vec4(at(max(s - .036, 0.)), 1.);
        vec2 d = (a.xy / a.w - b.xy / b.w) * vec2(uAspect, 1.);
        float l = length(d); d = l > 1e-5 ? d / l : vec2(1., 0.);
        float w = max(aLife.z * projectionMatrix[1][1] / a.w, uMin);
        vec4 c = mix(b, a, position.x + .5);
        c.xy += (d * position.x * w + vec2(-d.y, d.x) * position.y * w) / vec2(uAspect, 1.) * c.w;
        gl_Position = c;
        vQ = position.xy * 2.;
        float cool = 1. - k;
        vC = mix(vec3(1., .20, .03), mix(vec3(1., .34, .06), vec3(1., .52, .16), aLife.w), cool) * (5. * cool * cool + 1.);
      }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC;
      void main(){ float e = 1. - abs(vQ.y); float tail = smoothstep(-1., .6, vQ.x) * smoothstep(1., .8, vQ.x); gl_FragColor = vec4(vC * e * e * tail, 1.); }`,
  });
  const sparks = new THREE.Mesh(geo, mat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 5;

  // Flare at the tip: a small core, a halo and uneven rays, all in one quad that turns with the flicker.
  const flareMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uP: { value: new THREE.Vector3() }, uI: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: `uniform vec3 uP; varying vec2 vQ;
      void main(){ vQ = position.xy * 2.; vec4 c = viewMatrix * vec4(uP, 1.); c.xy += position.xy * 3.6; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vQ; uniform float uI, uSeed;
      float h(float n){ return fract(sin(n * 91.7 + uSeed) * 4375.5); }
      void main(){
        float r = length(vQ), a = (atan(vQ.y, vQ.x) / 6.2831853 + .5) * 26.;
        float i = floor(a), f = abs(fract(a) - .5) * 2.;
        float len = .07 + .22 * h(i) * h(i);
        float ray = pow(1. - f, 5.) * smoothstep(len, 0., r) ;
        vec3 c = vec3(1., .82, .52) * 5. * smoothstep(.045, .012, r) + vec3(1., .40, .08) * ray * 4.
               + vec3(1., .34, .06) * (2.2 * exp(-r * 12.) + .035 * exp(-r * 4.)) * smoothstep(1., .5, r);
        gl_FragColor = vec4(c * uI, 1.);
      }`,
  });
  const flare = new THREE.Mesh(quad, flareMat);
  flare.frustumCulled = false;
  flare.renderOrder = 6;

  // Smoke: eight soft puffs that thin out as they rise.
  const SMOKE = 8;
  const smokeGeo = new THREE.InstancedBufferGeometry();
  smokeGeo.index = quad.index;
  smokeGeo.setAttribute('position', quad.getAttribute('position'));
  smokeGeo.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SMOKE }, (_, i) => i / SMOKE), 1));
  smokeGeo.instanceCount = SMOKE;
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uP: { value: new THREE.Vector3() }, uT: { value: 0 }, uA: { value: 0 }, uL: { value: 0 } },
    vertexShader: `attribute float aI; uniform vec3 uP; uniform float uT; varying vec2 vQ; varying float vK, vS;
      void main(){ float k = fract(uT * .32 + aI); vK = k; vS = aI * 40.; vQ = position.xy * 2.;
        vec3 p = uP + vec3(-.28 * k + .07 * sin(aI * 30.), .06 + .85 * k, .12 * k * cos(aI * 21.));
        vec4 c = viewMatrix * vec4(p, 1.); c.xy += position.xy * (.16 + .75 * k); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vQ; varying float vK, vS; uniform float uA, uL;
      void main(){ float r = length(vQ); float n = .65 + .35 * sin(vQ.x * 5. + vS) * sin(vQ.y * 4. - vS * 1.7);
        float a = smoothstep(1., .1, r) * n * vK * (1. - vK) * (1. - vK) * .75 * uA;
        gl_FragColor = vec4(mix(vec3(.16, .13, .15), vec3(1.4, .72, .32), exp(-vK * 5.) * uL), a); }`,
  });
  const smoke = new THREE.Mesh(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  smoke.renderOrder = 4;

  const light = new THREE.PointLight('#ffb469', 0, 4, 2);
  group.add(sparks, flare, smoke, light);

  let next = 0, lastSlot = -1, carry = 0, smokeA = 0, rand = rng(1);
  const v = new THREE.Vector3(), DROP = new THREE.Vector3(0.8, 0.1, 0.5);
  const lightShift = new THREE.Vector3(0.45, 0.05, 0.25); // away from the visor and close to the bell, so the flange and the throat get most of it
  const emit = (t: number, tip: THREE.Vector3, power: number): void => {
    // A cone off the surface, plus some scatter in every direction.
    v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(0.95);
    v.addScaledVector(normal, 0.55 + 0.4 * rand()).normalize();
    // A dense ball of short sparks, and a fifth that live long enough to arc down in front of the bell and bounce.
    const far = rand() < 0.2, life = far ? 0.9 + 1.3 * rand() : 0.1 + 0.16 * rand();
    const speed = (far ? 0.6 + 1.2 * rand() : 1.8 + 3 * rand()) * (0.7 + 0.45 * power);
    if (far) v.addScaledVector(DROP, 0.5);
    aPos.setXYZ(next, tip.x + normal.x * 0.02, tip.y + 0.01, tip.z + normal.z * 0.02);
    aVel.setXYZ(next, v.x * speed, v.y * speed + 0.25, v.z * speed);
    aLife.setXYZW(next, t, life, 0.013 + 0.013 * rand(), rand());
    next = (next + 1) % MAX;
  };
  const step = (t: number, dt: number, tip: THREE.Vector3, w: WeldState): void => {
    if (w.on) {
      carry += dt * 620 * share * w.level;
      while (carry >= 1) { emit(t - dt * rand(), tip, w.level); carry--; }
      if (w.pop > 0 && w.slot !== lastSlot) for (let i = 0; i < 60 * share * w.pop; i++) emit(t, tip, 1);
    }
    lastSlot = w.slot;
    smokeA += ((w.on ? 1 : 0) - smokeA) * Math.min(1, dt * 0.9);
  };
  const show = (t: number, tip: THREE.Vector3, w: WeldState): void => {
    aPos.needsUpdate = aVel.needsUpdate = aLife.needsUpdate = true;
    mat.uniforms.uT!.value = t;
    flareMat.uniforms.uP!.value.copy(tip).addScaledVector(normal, 0.02);
    flareMat.uniforms.uI!.value = w.level;
    flareMat.uniforms.uSeed!.value = Math.floor(t * (CALM ? 2 : 18)) % 97;
    flare.visible = w.level > 0.01;
    smokeMat.uniforms.uP!.value.copy(tip);
    smokeMat.uniforms.uT!.value = t;
    smokeMat.uniforms.uA!.value = smokeA;
    smokeMat.uniforms.uL!.value = w.level;
    light.position.copy(tip).addScaledVector(normal, 0.22).add(lightShift);
    light.intensity = 5 * w.level * w.level;
    glow.value.set(tip.x, tip.y, tip.z, w.level * w.level);
  };
  return {
    group, light,
    update(t, dt, tip, w) { step(t, dt, tip, w); show(t, tip, w); },
    replay(t, tip) {
      rand = rng(1); next = 0; carry = 0; lastSlot = -1; smokeA = 0;
      aLife.array.fill(-100);
      const dt = 1 / 60;
      for (let s = Math.max(0, t - 5); s < t; s += dt) step(s, dt, tip, weldAt(s));
      show(t, tip, weldAt(t));
    },
    setSize(w, h) { mat.uniforms.uAspect!.value = w / h; mat.uniforms.uMin!.value = 2.4 / h; }, // 1.2 px; the picture is 2 units high
  };
}

/** Motes in the sunlight near the camera. */
export function buildDust(count: number, center: THREE.Vector3): { points: THREE.Points; update(t: number, pr: number): void } {
  const r = rng(8), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos.set([center.x + (r() - 0.5) * 11, 0.1 + r() * 4.2, center.z + (r() - 0.5) * 9], i * 3); seed[i] = r(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `attribute float aS; uniform float uT, uPR; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uT * .11 + aS * 60.), sin(uT * .08 + aS * 90.) * .5, cos(uT * .09 + aS * 40.)) * .45;
        vec4 c = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * c;
        vA = (.25 + .75 * pow(.5 + .5 * sin(uT * (.5 + aS) + aS * 50.), 3.)) * smoothstep(1., 2.5, -c.z);
        gl_PointSize = clamp((6. + 9. * aS) / -c.z, 1.3, 5.) * uPR; }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .66, .34) * .34 * vA * smoothstep(1., 0., d), 1.); }',
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return { points, update(t, pr) { m.uniforms.uT!.value = t; m.uniforms.uPR!.value = pr; } };
}
