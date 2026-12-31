// Light through the lunar day: colours and strengths follow the sun's height, the Earth takes over as the key light at
// night, and the reflected environment follows the sun. world/sky.ts setSun() calls updateLighting().
import * as THREE from 'three';
import { GOLD, LIGHTS, RENDER, SHADOW } from '../config/tuning';
import { lerp, smooth } from '../core/math';
import { col } from '../core/three-helpers';
import { EARTH_DIR, SUN_DIR } from '../world/layout';
import { setHaze } from './haze';
import { earthshine, hemi, keyDir, markShadowsDirty, scene, sun } from './renderer';

/** The light of the moment, for shaders and effects. */
export const light = {
  day: 1, // 0 night .. 1 the sun is up
  warm: 1, // 1 gold, low sun .. 0 white, high sun
  /** 0..1: the evening of chapter 2. The sun stands where it stands, but colours and strengths are those of a lower one (GOLD.el). world/evening.ts writes it. */
  gold: 0,
  high: 0, // 0 low sun or night .. 1 the sun at its highest
  exposure: RENDER.exposure as number,
  /** A scene holds the whole picture back (1 = not at all), so that one light in it is seen: world/mira-lights.ts dimWorld() */
  hold: 1,
  /** What unlit effects (dust) are lit by, linear. */
  dust: new THREE.Color(),
};
const L = LIGHTS, LOW = col(L.sun.lowColor), HIGH = col(L.sun.highColor), EARTH = col(L.earthshine.color);

export function updateLighting(): void {
  const el = THREE.MathUtils.radToDeg(Math.asin(SUN_DIR.y));
  const look = lerp(el, GOLD.el, light.gold); // `el` for where the light comes from, `look` for how it looks
  const day = smooth(-1.5, 3, el), warm = 1 - smooth(L.sun.goldUntil, L.sun.whiteFrom, look);
  // Between the two key lights only the shadowless earthshine is left, so the switch cannot be seen.
  const moon = smooth(-3, -9, el);
  if (day > 0) {
    keyDir.copy(SUN_DIR);
    sun.color.lerpColors(HIGH, LOW, warm);
    sun.intensity = lerp(L.sun.high, L.sun.low, warm) * day;
  } else {
    keyDir.copy(EARTH_DIR);
    sun.color.copy(EARTH);
    sun.intensity = L.earthshine.night * moon;
  }
  // Under a high sun the lit land throws light into every shadow, most of all across a crater; a low sun leaves them dark.
  sun.shadow.intensity = 1 - SHADOW.bounce * smooth(8, 16, look);
  earthshine.intensity = lerp(L.earthshine.night * (1 - moon), L.earthshine.day, day);
  hemi.intensity = lerp(L.hemi.night, lerp(L.hemi.high, L.hemi.day, warm), day);
  scene.environmentIntensity = lerp(L.env.night, L.env.day, day);
  scene.environmentRotation.y = Math.atan2(SUN_DIR.x, SUN_DIR.z);
  light.day = day;
  light.warm = warm;
  // flat ground faces a high sun: the eye closes down, first quickly, then up to noon
  const high = lerp(lerp(RENDER.exposure, RENDER.exposureMorning, smooth(7, 17, look)), RENDER.exposureNoon, smooth(17, 40, look));
  light.high = smooth(7, 30, look);
  light.exposure = lerp(RENDER.exposureNight, high, day);
  light.dust.copy(sun.color).multiplyScalar(0.06 * sun.intensity + 0.01).addScalar(0.03);
  setHaze(warm * smooth(-9, 1, look), day);
  markShadowsDirty();
}

/* ---------- the environment: what metal reflects, and much of the light in shadow ---------- */
/** One generator that keeps its shaders and writes every new environment over the last one: three.js would make both anew. */
class Environment extends THREE.PMREMGenerator {
  private kept: THREE.WebGLRenderTarget | null = null;
  /** three.js (0.187) calls this inside fromScene() for the target to fill. */
  protected _allocateTarget(): THREE.WebGLRenderTarget {
    return (this.kept ??= (THREE.PMREMGenerator.prototype as unknown as { _allocateTarget(): THREE.WebGLRenderTarget })._allocateTarget.call(this));
  }
}
let environment: Environment | null = null, envStep = NaN;
let envScene: THREE.Scene | null = null, envMat: THREE.ShaderMaterial | null = null;

/** Draw the environment again when the sun has climbed or sunk 4 degrees; its compass direction is only a rotation. */
export function updateEnvironment(renderer: THREE.WebGLRenderer): void {
  const el = lerp(THREE.MathUtils.radToDeg(Math.asin(SUN_DIR.y)), GOLD.el, light.gold), step = Math.max(-2, Math.round(el / 4));
  if (step === envStep || (light.gold > 0 && light.gold < 1 && envStep === envStep)) return; // on the way into the evening: once, when it has come (each one costs a phone a moment)
  envStep = step;
  if (!envScene || !envMat) {
    envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uSun: { value: new THREE.Vector3() }, uDay: { value: 1 }, uWarm: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // The sun stands over +Z here. Below the horizon: regolith, brightest opposite the sun, where its lit side shows.
      fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uDay, uWarm;
        void main(){
          vec3 d = normalize(vD);
          float side = normalize(d.xz + 1e-5).y;
          vec3 sky = mix(vec3(.050, .062, .090), vec3(.10, .125, .175), exp(-max(d.y, 0.) * 4.));
          vec3 sunC = mix(vec3(1., .86, .70), vec3(1., .54, .22), uWarm);
          sky += sunC * 6. * uDay * pow(max(dot(d, uSun), 0.), 44.);
          // A soft card opposite the sun keeps shadowed metal readable, like a bounce board on a film set.
          sky += vec3(.50, .56, .72) * mix(.30, .60, uDay) * pow(max(dot(d, normalize(vec3(.25, .38, -.9))), 0.), 4.);
          vec3 lit = mix(vec3(.46, .42, .37), vec3(.52, .41, .32), uWarm);
          vec3 land = mix(vec3(.15, .155, .175), lit, .5 - .5 * side) * (.55 + .5 * smoothstep(0., -.7, d.y));
          land = mix(vec3(.07, .085, .12), land, uDay);
          gl_FragColor = vec4(mix(land, sky, smoothstep(-.03, .03, d.y)), 1.);
        }`,
    });
    envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), envMat));
  }
  const a = THREE.MathUtils.degToRad(step * 4 + 5);
  envMat.uniforms.uSun!.value.set(0, Math.sin(a), Math.cos(a));
  envMat.uniforms.uDay!.value = light.day;
  envMat.uniforms.uWarm!.value = light.warm;
  environment ??= new Environment(renderer);
  scene.environment = environment.fromScene(envScene, 0.015, 0.1, 50).texture;
}

/** After a lost WebGL context: this texture only ever existed on the GPU. */
export function resetEnvironment(): void {
  envStep = NaN;
}
updateLighting();
