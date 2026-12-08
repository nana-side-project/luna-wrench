// The sky: stars, the Earth (with clouds and atmosphere), the sun, and the sun's path through the lunar day.
// The sky group follows the camera so it is always "at infinity".
import * as THREE from 'three';
import { DPR } from '../core/env';
import { fbm3, lerp, mulberry32, noise3, smooth } from '../core/math';
import { V, dotTex, glowSprite } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { EARTH_DIR, SUN_DIR, dirAzEl } from './layout';

export const sky = new THREE.Group();
scene.add(sky);

/* ---------- stars ---------- */
function starLayer(n: number, size: number, bright: number, band: boolean): void {
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  const bn = V(0.35, 0.75, -0.55).normalize(), bu = V(1, 0, 0).cross(bn).normalize(), bv = bn.clone().cross(bu);
  const r = mulberry32(n);
  for (let i = 0; i < n; i++) {
    let v: THREE.Vector3;
    if (band) {
      const a = r() * Math.PI * 2, g = (r() + r() + r() - 1.5) * 0.16;
      v = bu.clone().multiplyScalar(Math.cos(a)).addScaledVector(bv, Math.sin(a)).addScaledVector(bn, g).normalize();
    } else {
      v = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      if (v.lengthSq() > 1 || v.lengthSq() < 0.01) {
        i--;
        continue;
      }
      v.normalize();
    }
    v.multiplyScalar(1500);
    p.set([v.x, v.y, v.z], i * 3);
    const b = bright * (0.35 + Math.pow(r(), 2) * 0.65), t = r();
    c.set(t < 0.2 ? [b * 0.8, b * 0.9, b] : t < 0.3 ? [b, b * 0.85, b * 0.65] : [b, b, b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  sky.add(
    new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: size * DPR, sizeAttenuation: false, vertexColors: true, map: dotTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    ),
  );
}
starLayer(9000, 1.6, 0.32, true); // the Milky Way band
starLayer(2600, 1.8, 0.9, false);
starLayer(260, 3.2, 1, false);

/* ---------- Earth ---------- */
function earthTextures(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const Wd = 512, Hd = 256, c1 = document.createElement('canvas'), c2 = document.createElement('canvas');
  c1.width = c2.width = Wd;
  c1.height = c2.height = Hd;
  const g1 = c1.getContext('2d')!, g2 = c2.getContext('2d')!, i1 = g1.createImageData(Wd, Hd), i2 = g2.createImageData(Wd, Hd);
  for (let y = 0; y < Hd; y++) {
    const lat = (0.5 - (y + 0.5) / Hd) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < Wd; x++) {
      const lon = ((x + 0.5) / Wd) * Math.PI * 2, px = cl * Math.cos(lon), py = sl, pz = cl * Math.sin(lon);
      const n = fbm3(px * 1.7 + 5, py * 1.7 + 1, pz * 1.7, 5), k = (y * Wd + x) * 4;
      let r: number, g: number, b: number;
      if (n < 0.52) {
        const d = smooth(0.3, 0.52, n);
        r = lerp(6, 22, d);
        g = lerp(28, 82, d);
        b = lerp(70, 140, d);
      } else {
        const dry = noise3(px * 3 + 9, py * 3, pz * 3), e = smooth(0.52, 0.7, n);
        r = lerp(lerp(52, 170, dry), 120, e);
        g = lerp(lerp(96, 148, dry), 110, e);
        b = lerp(lerp(44, 92, dry), 90, e);
      }
      const ice = smooth(1.05, 1.25, Math.abs(lat) + (noise3(px * 6, py * 6, pz * 6) - 0.5) * 0.3);
      r = lerp(r, 235, ice);
      g = lerp(g, 242, ice);
      b = lerp(b, 250, ice);
      i1.data[k] = r;
      i1.data[k + 1] = g;
      i1.data[k + 2] = b;
      i1.data[k + 3] = 255;
      const cn = fbm3(px * 2.6 + 20, py * 4.2, pz * 2.6, 5);
      i2.data[k] = i2.data[k + 1] = i2.data[k + 2] = 255;
      i2.data[k + 3] = smooth(0.47, 0.66, cn) * 235;
    }
  }
  g1.putImageData(i1, 0, 0);
  g2.putImageData(i2, 0, 0);
  const t1 = new THREE.CanvasTexture(c1), t2 = new THREE.CanvasTexture(c2);
  t1.colorSpace = t2.colorSpace = THREE.SRGBColorSpace;
  return [t1, t2];
}
const [eTex, cTex] = earthTextures();
const ER = 34, EDIST = 640;
export const earth = new THREE.Group();
sky.add(earth);
earth.position.copy(EARTH_DIR).multiplyScalar(EDIST);
export const earthBall = new THREE.Mesh(new THREE.SphereGeometry(ER, 64, 48), new THREE.MeshStandardMaterial({ map: eTex, roughness: 0.75, fog: false }));
earth.add(earthBall);
export const clouds = new THREE.Mesh(
  new THREE.SphereGeometry(ER * 1.012, 64, 48),
  new THREE.MeshStandardMaterial({ map: cTex, transparent: true, depthWrite: false, roughness: 1, fog: false }),
);
earth.add(clouds);
const atmoVS = 'varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}';
/** Atmosphere rim lit on the sun side. Its sunDir uniform is in view space (see setAtmoSun). */
export const atmoFront = new THREE.ShaderMaterial({
  uniforms: { sunDir: { value: V(1, 0, 0) } },
  vertexShader: atmoVS,
  fragmentShader:
    'uniform vec3 sunDir;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.0-clamp(dot(vN,vV),0.0,1.0),2.6);float l=smoothstep(-0.3,0.55,dot(vN,sunDir));vec3 c=mix(vec3(0.2,0.5,1.0),vec3(0.65,0.88,1.0),f);gl_FragColor=vec4(c*f*l*1.7,1.0);}',
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
export const atmoBack = new THREE.ShaderMaterial({
  uniforms: { sunDir: { value: V(1, 0, 0) } },
  vertexShader: atmoVS,
  fragmentShader:
    'uniform vec3 sunDir;varying vec3 vN;varying vec3 vV;void main(){float d=-dot(vN,vV);float f=pow(smoothstep(0.0,0.42,d),2.2);float l=smoothstep(-0.35,0.6,dot(vN,sunDir));gl_FragColor=vec4(vec3(0.3,0.6,1.0)*f*l*0.9,1.0);}',
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.BackSide,
});
earth.add(new THREE.Mesh(new THREE.SphereGeometry(ER * 1.03, 64, 48), atmoFront));
earth.add(new THREE.Mesh(new THREE.SphereGeometry(ER * 1.12, 64, 48), atmoBack));
earthBall.rotation.z = clouds.rotation.z = 0.41;

/** Point the atmosphere's lit side at the sun, as seen by a camera (pass its matrixWorldInverse). */
const _sv = V(0, 0, 0);
export function setAtmoSun(viewMatrix: THREE.Matrix4): void {
  _sv.copy(SUN_DIR).transformDirection(viewMatrix);
  atmoFront.uniforms.sunDir.value.copy(_sv);
  atmoBack.uniforms.sunDir.value.copy(_sv);
}

/** Per-frame: clouds drift, the Earth turns. */
export function updateSky(T: number): void {
  clouds.rotation.y = T * 0.004;
  earthBall.rotation.y = T * 0.0015;
}

/* ---------- the sun ---------- */
export const sunSprite = glowSprite('#fff4e0', 90, 1);
export const sunHalo = glowSprite('#ffd9a8', 460, 0.25);
sunSprite.position.copy(SUN_DIR).multiplyScalar(1200);
sunHalo.position.copy(sunSprite.position);
sky.add(sunSprite, sunHalo);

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
/** The current lunar time of day (0..1). */
export const sunState = { tau: 0 };
/** Move the sun to a time of day: rewrites SUN_DIR in place and moves the sun sprites. */
export function setSun(tau: number): void {
  sunState.tau = ((tau % 1) + 1) % 1;
  SUN_DIR.copy(sunAt(sunState.tau));
  sunSprite.position.copy(SUN_DIR).multiplyScalar(1200);
  sunHalo.position.copy(sunSprite.position);
}
/** Sun elevation in degrees. */
export const sunEl = (): number => (Math.asin(SUN_DIR.y) * 180) / Math.PI;
/** Clock text for a time of day: 06:00 at dawn, 18:00 at sunset. */
export function lunarClock(tau: number): string {
  const h = tau < 0.8 ? 6 + (tau / 0.8) * 12 : 18 + ((tau - 0.8) / 0.2) * 12, m = Math.floor(h * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
