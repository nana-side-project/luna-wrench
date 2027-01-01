// The sky over the dark floor: more stars than on the plain, for no sun is near them, a faint river of light, and nothing else. Only from
// the rim the north of it is the plain's own, as he has just seen it (home.ts).
import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { tier } from '../../render/quality';
import { HOME, PLAIN_SKY_GLSL, TONE_GLSL } from './home';
import { U } from './shade';

const AT_FAR = 'gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.); gl_Position.z = gl_Position.w * .99999;';
/** The river's pole, and where it is brightest. */
const POLE = 'normalize(vec3(.62, .52, .30))';

export function darkSky(): THREE.Group {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTile: U.uTile, uSunDir: U.uSunDir, uNorth: HOME.uNorth, uTone: HOME.uTone, uHaze: HOME.uHaze },
    vertexShader: `varying vec3 vD; void main(){ vD = position; ${AT_FAR} }`,
    fragmentShader: `varying vec3 vD; uniform sampler2D uTile; uniform vec3 uSunDir; uniform float uNorth; ${TONE_GLSL} ${PLAIN_SKY_GLSL}
      void main(){
        vec3 d = normalize(vD); float k = dot(d, ${POLE}), a = atan(d.z, d.x);
        float n = texture2D(uTile, vec2(a * .32, k * 1.1)).b, m = texture2D(uTile, vec2(a * .95 + .3, k * 2.7)).b;
        float river = exp(-k * k * 16.) * (.35 + 1.3 * n), dark = smoothstep(.45, .75, m) * exp(-k * k * 60.);
        vec3 c = vec3(.0030, .0044, .0150) + vec3(.012, .013, .034) * river * (1. - .75 * dark) + vec3(.017, .008, .024) * river * river * m;
        float s = max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.);
        c += vec3(.05, .022, .010) * pow(s, 6.) * exp(-max(d.y, 0.) * 3.4); // where the sun is, behind the rim
        c = mix(c, asPlain(plainSky(d)), uNorth * smoothstep(-.15, .6, -d.z / max(length(d.xz), .001)) * (1. - smoothstep(.45, .95, d.y)));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  const N = Math.round(2600 * (0.4 + 0.6 * tier.density)), r = mulberry32(19), pos = new Float32Array(N * 3), look = new Float32Array(N * 4), pole = new THREE.Vector3(0.62, 0.52, 0.3).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < N; ) {
    v.set(r() * 2 - 1, r() * 1.05 - 0.05, r() * 2 - 1);
    const l = v.length();
    if (l > 1 || l < 0.05) continue;
    v.divideScalar(l);
    const k = v.dot(pole);
    if (r() > 0.42 + 0.58 * Math.exp(-k * k * 14)) continue;
    const bright = 0.09 + 0.24 * r() + (r() > 0.965 ? 1.1 * r() + 0.5 : 0), warm = r();
    pos.set([v.x * 480, v.y * 480, v.z * 480], i * 3);
    look.set([bright * (0.8 + 0.3 * warm), bright * 0.92, bright * (1.25 - 0.35 * warm), 1.2 + 1.5 * Math.min(1, bright)], i * 4);
    i++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 }, uNorth: HOME.uNorth, uEarth: HOME.uEarth },
    vertexShader: `attribute vec4 look; varying vec3 vC; uniform float uPx, uNorth; uniform vec4 uEarth; void main(){ vC = look.rgb * (1. - uNorth * step(uEarth.w, dot(normalize(position), uEarth.xyz))); ${AT_FAR} gl_PointSize = max(1.6, look.a * uPx); }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .15, d) * 1.6, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const stars = new THREE.Points(geo, mat);
  stars.frustumCulled = false;
  stars.renderOrder = 11;
  const size = new THREE.Vector2();
  stars.onBeforeRender = (r2) => {
    const t = r2.getRenderTarget();
    mat.uniforms.uPx!.value = (t ? t.height : r2.getDrawingBufferSize(size).y) / 420;
  };
  g.add(dome, stars);
  return g;
}
