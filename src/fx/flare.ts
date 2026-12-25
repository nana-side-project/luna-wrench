// The hot glow at the wrench tip: a small white core, a halo and uneven rays on one quad. It follows the flash light
// (render/renderer.ts `flash`), so whoever sets the light gets the glow as well; while Bolt welds, it stands on the arc (weld.ts). Also the motes in the sunlight.
import * as THREE from 'three';
import { RM } from '../core/env';
import { mulberry32 } from '../core/math';
import { light } from '../render/lighting';
import { tier } from '../render/quality';
import { FLASH, flash, scene } from '../render/renderer';
import { arc, updateWeld } from './weld';

const flareMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: { uP: { value: flash.position }, uI: { value: 0 }, uSeed: { value: 0 } },
  vertexShader: `uniform vec3 uP; varying vec2 vQ;
    void main(){ vQ = position.xy * 2.; vec4 c = viewMatrix * vec4(uP, 1.); c.xy += position.xy * 2.6; c.z += .25; gl_Position = projectionMatrix * c; }`,
  fragmentShader: `varying vec2 vQ; uniform float uI, uSeed;
    float h(float n){ return fract(sin(n * 91.7 + uSeed) * 4375.5); }
    void main(){
      float r = length(vQ), a = (atan(vQ.y, vQ.x) / 6.2831853 + .5) * 26., i = floor(a), f = abs(fract(a) - .5) * 2.;
      float len = .07 + .22 * h(i) * h(i), ray = pow(1. - f, 5.) * smoothstep(len, 0., r);
      vec3 c = vec3(1., .82, .52) * 5. * smoothstep(.05, .012, r) + vec3(1., .40, .08) * ray * 4.
             + vec3(1., .34, .06) * (2.2 * exp(-r * 12.) + .035 * exp(-r * 4.)) * smoothstep(1., .5, r);
      gl_FragColor = vec4(c * uI, 0.);
    }`,
});
const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flareMat);
flare.frustumCulled = false;
flare.visible = false;
flare.renderOrder = 6;
scene.add(flare);

/* ---------- motes: a box of them that wraps round the camera, fixed to the world ---------- */
const BOX = 13, N = Math.round(150 * tier.density);
const motesMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: { uT: { value: 0 }, uH: { value: 1 }, uLight: { value: new THREE.Color() } },
  vertexShader: `attribute float aS; uniform float uT, uH; varying float vA;
    void main(){
      vec3 p = position + vec3(sin(uT * .11 + aS * 60.), sin(uT * .08 + aS * 90.) * .5, cos(uT * .09 + aS * 40.)) * .45;
      p = mod(p - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
      vec4 c = vec4(mat3(viewMatrix) * p, 1.);
      gl_Position = projectionMatrix * c;
      float s = .25 + .75 * pow(.5 + .5 * sin(uT * (.5 + aS) + aS * 50.), 3.);
      vA = s * smoothstep(1., 2.5, -c.z) * smoothstep(${(BOX / 2).toFixed(1)}, 4., length(p));
      gl_PointSize = clamp((.006 + .010 * aS) * uH / -c.z, 1.3, .006 * uH);
    }`,
  fragmentShader: 'varying float vA; uniform vec3 uLight; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uLight * vA * smoothstep(1., 0., d), 0.); }',
});
{
  const r = mulberry32(8), pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([r() * BOX, r() * BOX, r() * BOX], i * 3);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry(), size = new THREE.Vector2();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  const motes = new THREE.Points(g, motesMat);
  motes.frustumCulled = false;
  motes.renderOrder = 4;
  motes.onBeforeRender = (rr) => {
    const t = rr.getRenderTarget();
    motesMat.uniforms.uH!.value = t ? t.height : rr.getDrawingBufferSize(size).y;
  };
  scene.add(motes);
}

const uP = flareMat.uniforms.uP!;
let last = 0;
/** Per-frame (T = game time in seconds). */
export function updateGlow(T: number): void {
  const welding = updateWeld(T, Math.min(0.05, Math.max(0, T - last)));
  last = T;
  const k = welding ? arc.level : Math.min(1, flash.intensity / FLASH.strike);
  uP.value = welding ? arc.at : flash.position;
  flare.visible = k > 0.01;
  flareMat.uniforms.uI!.value = RM ? 0.5 * k : k;
  flareMat.uniforms.uSeed!.value = RM ? 0 : Math.floor(T * (welding ? 11 : 18)) % 97;
  motesMat.uniforms.uT!.value = T;
  (motesMat.uniforms.uLight!.value as THREE.Color).setRGB(1, 0.72, 0.42).multiplyScalar(0.2 * light.day * (0.35 + 0.65 * light.warm));
}
