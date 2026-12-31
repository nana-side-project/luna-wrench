// Particles: moon dust (soft puffs lit by the sun of the moment) and sparks (hot streaks that cool from white to red).
// Both move on the CPU under lunar gravity and bounce on the ground; the shaders draw them.
import * as THREE from 'three';
import { FX } from '../config/tuning';
import { light } from '../render/lighting';
import { scene } from '../render/renderer';
import { place } from '../game/place';
import { ironNow } from '../world/iron-dug';
import { heightAt, shadowAmt } from '../world/terrain';

interface Particle {
  l: number; // life left (s)
  m: number; // full life
  g: number; // the ground under it when last asked
}
export interface Pool {
  n: number;
  /** Position, velocity, and colour + share of life left, per particle. */
  pos: Float32Array;
  vel: Float32Array;
  col: Float32Array;
  attrs: THREE.BufferAttribute[];
  obj: THREE.Object3D;
  data: Particle[];
  cur: number;
  alive: number; // particles in flight after the last step
}

function pool(n: number, make: (pos: THREE.BufferAttribute, vel: THREE.BufferAttribute, col: THREE.BufferAttribute) => THREE.Object3D, Attr: typeof THREE.BufferAttribute): Pool {
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), col = new Float32Array(n * 4);
  const attrs = [new Attr(pos, 3), new Attr(vel, 3), new Attr(col, 4)] as const;
  for (const a of attrs) a.setUsage(THREE.DynamicDrawUsage);
  const obj = make(...attrs);
  obj.frustumCulled = false;
  obj.visible = false;
  scene.add(obj);
  return { n, pos, vel, col, attrs: [...attrs], obj, data: Array.from({ length: n }, () => ({ l: 0, m: 1, g: 0 })), cur: 0, alive: 0 };
}

/* ---------- dust ---------- */
const drawSize = new THREE.Vector2();
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uLight: { value: light.dust }, uH: { value: 1 }, uSize: { value: FX.dust.size }, uOpacity: { value: FX.dust.opacity } },
  vertexShader: `attribute vec4 aCol; uniform float uH, uSize; uniform vec3 uLight; varying vec4 vC; varying float vSeed;
    void main(){
      float k = 1. - aCol.a; // age 0..1
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mv;
      if (aCol.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      vSeed = fract(float(gl_VertexID) * .618) * 6.283;
      gl_PointSize = uSize * (.7 + 1.5 * sqrt(k)) * projectionMatrix[1][1] * uH * .5 / -mv.z;
      vC = vec4(aCol.rgb * uLight, smoothstep(0., .08, k) * (1. - k) * (1. - k) * smoothstep(.25, 1.2, -mv.z));
    }`,
  fragmentShader: `varying vec4 vC; varying float vSeed; uniform float uOpacity;
    void main(){
      vec2 q = gl_PointCoord * 2. - 1.; float r = length(q);
      float n = .7 + .3 * sin(q.x * 5. + vSeed * 9.) * sin(q.y * 4.3 - vSeed * 7.);
      float a = smoothstep(1., .0, r) * n * vC.a * uOpacity;
      if (a < .004) discard;
      gl_FragColor = vec4(vC.rgb * (.85 - .3 * q.y), a); // a little darker underneath
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }`,
});
export const dust = pool(FX.dust.count, (pos, _vel, col) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  g.setAttribute('aCol', col);
  const p = new THREE.Points(g, dustMat);
  p.renderOrder = 3;
  p.onBeforeRender = (r) => {
    const t = r.getRenderTarget();
    dustMat.uniforms.uH!.value = t ? t.height : r.getDrawingBufferSize(drawSize).y;
  };
  return p;
}, THREE.BufferAttribute);

/* ---------- sparks ---------- */
const sparkMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: { uWidth: { value: FX.sparks.width }, uStreak: { value: FX.sparks.streak } },
  // each spark is a quad stretched along its motion on the screen, never thinner than about a pixel
  vertexShader: `attribute vec3 aPos, aVel; attribute vec4 aCol; uniform float uWidth, uStreak; varying vec2 vQ; varying vec3 vC;
    void main(){
      if (aCol.a <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec4 a = projectionMatrix * viewMatrix * vec4(aPos, 1.), b = projectionMatrix * viewMatrix * vec4(aPos - aVel * uStreak, 1.);
      if (a.w < .15 || b.w < .15) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec2 asp = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.), d = (a.xy / a.w - b.xy / b.w) * asp;
      float l = length(d); d = l > 1e-5 ? d / l : vec2(1., 0.);
      float w = max(uWidth * projectionMatrix[1][1] / a.w, .0034);
      vec4 c = mix(b, a, position.x + .5);
      c.xy += (d * position.x + vec2(-d.y, d.x) * position.y) * w / asp * c.w;
      gl_Position = c;
      vQ = position.xy * 2.;
      float cool = aCol.a; // 1 fresh .. 0 dead
      vC = aCol.rgb * mix(vec3(1., .30, .06), vec3(1., .82, .6), cool * cool * cool) * (2.2 * cool * cool + 1.1) * smoothstep(0., .1, cool);
    }`,
  fragmentShader: `varying vec2 vQ; varying vec3 vC;
    void main(){ float e = 1. - abs(vQ.y), tail = smoothstep(-1., .6, vQ.x) * smoothstep(1., .8, vQ.x); gl_FragColor = vec4(vC * e * e * tail, 0.); }`,
});
export const sparks = pool(FX.sparks.count, (pos, vel, col) => {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('aPos', pos);
  g.setAttribute('aVel', vel);
  g.setAttribute('aCol', col);
  g.instanceCount = FX.sparks.count;
  const m = new THREE.Mesh(g, sparkMat);
  m.renderOrder = 5;
  return m;
}, THREE.InstancedBufferAttribute);

/** Launch one particle (colour in linear RGB; sparks use values above 1 for a hot core). */
export function emit(pool: Pool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number): void {
  const i = pool.cur, d = pool.data[i]!;
  pool.cur = (i + 1) % pool.n;
  d.l = d.m = life;
  d.g = 1e9;
  pool.pos[i * 3] = x;
  pool.pos[i * 3 + 1] = y;
  pool.pos[i * 3 + 2] = z;
  pool.vel[i * 3] = vx;
  pool.vel[i * 3 + 1] = vy;
  pool.vel[i * 3 + 2] = vz;
  const k = pool === dust ? (1 - 0.85 * shadowAmt(x, z)) * (1 - 0.55 * ironNow(x, z)) : 1; // no sun on dust in a permanent shadow; iron sand is dark
  const own = pool === dust && r <= 1 ? place.now?.dust : undefined; // a place with a light of its own; dust brighter than white stands in a lamp there and says so itself
  pool.col[i * 4] = own ? own[0] : r * k;
  pool.col[i * 4 + 1] = own ? own[1] : g * k;
  pool.col[i * 4 + 2] = own ? own[2] : b * k;
  pool.col[i * 4 + 3] = 1;
  pool.obj.visible = true;
}

/** Move particles under lunar gravity; they bounce on the ground, sparks more than dust. */
export function stepPool(pool: Pool, dt: number, lively: boolean): void {
  if (!pool.obj.visible) return;
  const { pos, vel, col } = pool, up = lively ? -0.42 : -0.25, along = lively ? 0.6 : 0.5;
  let alive = 0;
  for (let i = 0; i < pool.n; i++) {
    const d = pool.data[i]!;
    if (d.l <= 0) continue;
    d.l -= dt;
    col[i * 4 + 3] = Math.max(0, d.l / d.m);
    if (d.l <= 0) continue;
    alive++;
    const k = i * 3;
    vel[k + 1]! -= FX.gravity * dt;
    pos[k]! += vel[k]! * dt;
    pos[k + 1]! += vel[k + 1]! * dt;
    pos[k + 2]! += vel[k + 2]! * dt;
    if (pos[k + 1]! > d.g + 0.5) continue; // well above it: no need to ask again
    const gh = (d.g = heightAt(pos[k]!, pos[k + 2]!)) + 0.02;
    if (pos[k + 1]! < gh) {
      pos[k + 1] = gh;
      vel[k + 1]! *= up;
      vel[k]! *= along;
      vel[k + 2]! *= along;
    }
  }
  pool.alive = alive;
  pool.obj.visible = alive > 0;
  for (const a of pool.attrs) a.needsUpdate = true;
}
