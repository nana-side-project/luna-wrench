// Frost glints: tiny blue crystals that flash one after another on the ground of every permanent shadow.
import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { scene } from '../render/renderer';
import { SHADOWZ } from '../world/layout';
import { heightAt } from '../world/terrain';

const PER_ZONE = 260;
const mat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: { uT: { value: 0 }, uH: { value: 1 } },
  vertexShader: `attribute float aS; uniform float uT, uH; varying float vA;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mv;
      vA = .06 + pow(max(0., sin(uT * 2.2 + aS * 70.)), 8.); // always faintly there
      gl_PointSize = clamp(.10 * projectionMatrix[1][1] * uH * .5 / -mv.z, 2.5, .03 * uH);
      vA *= smoothstep(75., 20., -mv.z);
    }`,
  fragmentShader: `varying float vA;
    void main(){
      vec2 q = abs(gl_PointCoord * 2. - 1.); // a four-pointed glint
      float r = length(q), star = exp(-r * 7.) * 2.2 + .5 * (exp(-q.x * 22.) + exp(-q.y * 22.)) * max(0., 1. - r) * max(0., 1. - r);
      gl_FragColor = vec4(vec3(.26, .58, 1.) * 1.6 * star * vA * smoothstep(1., .8, r), 0.);
    }`,
});
{
  const r = mulberry32(9), n = SHADOWZ.length * PER_ZONE, pos = new Float32Array(n * 3), seed = new Float32Array(n), size = new THREE.Vector2();
  SHADOWZ.forEach((s, k) => {
    for (let i = 0; i < PER_ZONE; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * s.r * 0.85, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, j = k * PER_ZONE + i;
      pos.set([x, heightAt(x, z) + 0.03, z], j * 3);
      seed[j] = r();
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = 2;
  pts.onBeforeRender = (rr) => {
    const t = rr.getRenderTarget();
    mat.uniforms.uH!.value = t ? t.height : rr.getDrawingBufferSize(size).y;
  };
  scene.add(pts);
}

/** Per-frame twinkle (T is game time in seconds). */
export function updateFrost(T: number): void {
  mat.uniforms.uT!.value = T;
}
