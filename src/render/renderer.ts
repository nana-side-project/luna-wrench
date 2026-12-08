// Renderer, scene, main camera and the scene-wide lights.
import * as THREE from 'three';
import { RENDER, SHADOW, LIGHTS } from '../config/tuning';
import { DPR } from '../core/env';
import { col, legacyLightFactor } from '../core/three-helpers';
import { EARTH_DIR, SUN_DIR } from '../world/layout';
import { cam } from '../camera/state';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(RENDER.background);
scene.fog = new THREE.Fog(RENDER.fogColor, RENDER.fogNear, RENDER.fogFar);

export const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);
scene.add(camera); // the camera carries what Bolt holds in first person

let _renderer: THREE.WebGLRenderer | null = null;

/** Create the WebGL renderer on the canvas. Returns null when WebGL is unavailable. */
export function initRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  try {
    _renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  const r = _renderer;
  r.setPixelRatio(Math.min(DPR, RENDER.maxPixelRatio));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = RENDER.exposure;
  r.shadowMap.enabled = true;
  // r128 used PCFSoftShadowMap; r187 removed it and PCFShadowMap is now the soft (Vogel disk) filter.
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
}

/** The renderer (initRenderer must have succeeded). */
export function getRenderer(): THREE.WebGLRenderer {
  if (!_renderer) throw new Error('renderer not initialised');
  return _renderer;
}

/** Fit the drawing buffer and camera to the stage element. Portrait-ish screens pull the camera back. */
export function resize(stageEl: HTMLElement): void {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  getRenderer().setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (w / h < 0.8) cam.dist = Math.max(cam.dist, 10);
}

/* ---------- lights ---------- */
export const hemi = new THREE.HemisphereLight(col('#3d5f9a'), col('#151413'), LIGHTS.hemi);
scene.add(hemi);

export const sun = new THREE.DirectionalLight(col('#fff1dc'), LIGHTS.sun);
sun.castShadow = true;
sun.shadow.mapSize.set(SHADOW.mapSize, SHADOW.mapSize);
Object.assign(sun.shadow.camera, { left: -SHADOW.reach, right: SHADOW.reach, top: SHADOW.reach, bottom: -SHADOW.reach, near: SHADOW.near, far: SHADOW.far });
sun.shadow.bias = SHADOW.bias;
sun.shadow.normalBias = SHADOW.normalBias;
scene.add(sun, sun.target);

export const earthshine = new THREE.DirectionalLight(col('#6fa8ff'), LIGHTS.earthshine);
earthshine.position.copy(EARTH_DIR);
scene.add(earthshine);

/** Spark flash at the wrench tip. Set FLASH.strike / FLASH.repair and let fadeFlash bring it down. */
const FL = LIGHTS.flash, flashK = legacyLightFactor(FL.range, FL.decay, FL.matchAt, FL.newDecay);
export const FLASH = { strike: FL.r128Strike * flashK, repair: FL.r128Repair * flashK, fadePerSecond: FL.r128FadePerSecond * flashK };
export const flash = new THREE.PointLight(col('#ffc070'), 0, FL.range, FL.newDecay);
scene.add(flash);

export function fadeFlash(dt: number): void {
  flash.intensity = Math.max(0, flash.intensity - dt * FLASH.fadePerSecond);
}

/** Centre the sun's light and shadow box on a point (Bolt, or a memory camera's spot). */
export function aimSunAt(x: number, y: number, z: number): void {
  const d = SHADOW.sunDistance;
  sun.position.set(x + SUN_DIR.x * d, y + SUN_DIR.y * d, z + SUN_DIR.z * d);
  sun.target.position.set(x, y, z);
  sun.target.updateMatrixWorld();
}

/** Long shadows (puzzle 3) need a wider shadow box. */
export function setShadowReach(wide: boolean): void {
  const c = sun.shadow.camera, r = wide ? SHADOW.reachWide : SHADOW.reach;
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r });
  c.updateProjectionMatrix();
}
