// A thin line of light from the ship to the Earth (movie C): her new core has found the way home. One draw call, only while it is drawn.
// It keeps its width on the picture however far it runs, and ends in the sky before the Earth's disc.
import * as THREE from 'three';
import { V, col } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { EARTH_DIR } from './layout';

const N = 48, uK = { value: 0 }, uLight = { value: 0 }, uFrom = { value: V(0, 0, 0) }, uSize = { value: new THREE.Vector2(1, 1) };
const line = ((): THREE.Mesh => {
  const g = new THREE.BufferGeometry(), at: number[] = [], index: number[] = [];
  for (let i = 0; i <= N; i++) {
    for (const s of [-1, 1]) at.push(i / N, s, 0);
    if (i < N) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uK, uLight, uFrom, uDir: { value: EARTH_DIR }, uSize, uC: { value: col('#6fe3f2') } },
    vertexShader: `varying float vT, vS; uniform vec3 uFrom, uDir; uniform vec2 uSize;
      vec4 at(float t){ return projectionMatrix * viewMatrix * vec4(uFrom + uDir * 14. * t / (1.004 - t), 1.); }
      void main(){
        vT = position.x; vS = position.y;
        vec4 a = at(max(0., position.x - .01)), b = at(min(1., position.x + .01)), p = at(position.x);
        vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uSize + 1e-6);
        p.xy += vec2(-d.y, d.x) * position.y * max(3.2, uSize.y * .0075) / uSize * 2. * p.w;
        gl_Position = p;
        gl_Position.z = min(gl_Position.z, gl_Position.w * .99999);
      }`,
    fragmentShader: `varying float vT, vS; uniform float uK, uLight; uniform vec3 uC;
      void main(){
        float a = smoothstep(uK, uK - .03, vT) * smoothstep(0., .04, vT) * smoothstep(1., .93, vT), r = abs(vS);
        float head = exp(-pow((vT - uK) / .03, 2.)) * step(.001, uK) * step(uK, .999);
        gl_FragColor = vec4(uC * (exp(-r * r * 40.) * 1.5 + exp(-r * 4.) * .16) * (a * .8 + head * 1.4) * uLight, 0.);
      }`,
  }));
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 12; // after the sky
  m.name = 'Earth_Line';
  m.onBeforeRender = (r) => {
    const t = r.getRenderTarget();
    if (t) uSize.value.set(t.width, t.height);
    else r.getDrawingBufferSize(uSize.value);
  };
  scene.add(m);
  return m;
})();
/** k: how far it has come, 0..1 of the way on the picture; light: how bright (0: it is not there). */
export function earthLine(from: THREE.Vector3 | null, k = 0, light = 1): void {
  line.visible = !!from && light > 0 && k > 0;
  if (!from) return;
  uFrom.value.copy(from);
  uK.value = k;
  uLight.value = light;
}
