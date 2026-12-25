// Renderer, scene, main camera and the scene-wide lights. Frames are drawn by render/post.ts renderFrame(); how the
// lights follow the sun's height is in render/lighting.ts.
import * as THREE from 'three';
import { RENDER, SHADOW, LIGHTS } from '../config/tuning';
import { col, legacyLightFactor } from '../core/three-helpers';
import { EARTH_DIR, SUN_DIR } from '../world/layout';
import { cam } from '../camera/state';
import './haze';
import './cold';
import './paint';
import { tier } from './quality';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(RENDER.background);
scene.fog = new THREE.Fog(0, RENDER.fogNear, RENDER.fogFar);
scene.fog.color.setRGB(...RENDER.hazeColor);

export const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);
scene.add(camera); // the camera carries what Bolt holds in first person

let _renderer: THREE.WebGLRenderer | null = null;

/** Create the WebGL renderer on the canvas. Returns null when WebGL is unavailable. */
export function initRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  try {
    // no antialias here: the scene is drawn into a multisampled buffer of its own
    _renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  const r = _renderer;
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.maxPixelRatio));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; // used only when drawing straight to the screen (no float buffers)
  r.shadowMap.enabled = true;
  // r128 used PCFSoftShadowMap; r187 removed it and PCFShadowMap is now the soft (Vogel disk) filter.
  r.shadowMap.type = THREE.PCFShadowMap;
  r.shadowMap.autoUpdate = false; // renderFrame() decides when to redraw it
  r.info.autoReset = false;
  canvas.addEventListener('webglcontextrestored', markShadowsDirty);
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
// three.js turns its five shadow samples by a different angle at every pixel, which shows as a fine pattern of dots along
// Bolt's shadow. A fixed angle is enough: each sample is itself a smooth average of four texels.
{
  const C = THREE.ShaderChunk as Record<string, string>;
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment!.replaceAll('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '.5');
}
export const hemi = new THREE.HemisphereLight(col(LIGHTS.hemi.sky), col(LIGHTS.hemi.ground), LIGHTS.hemi.day);
scene.add(hemi);

/** The one shadow-casting light: the sun by day, the Earth by night (keyDir). */
export const sun = new THREE.DirectionalLight(col(LIGHTS.sun.lowColor), LIGHTS.sun.low);
sun.castShadow = true;
sun.shadow.mapSize.set(tier.shadow, tier.shadow);
Object.assign(sun.shadow.camera, { near: SHADOW.near, far: SHADOW.far });
sun.shadow.bias = SHADOW.bias;
sun.shadow.radius = SHADOW.radius;
{
  // three.js makes this target by itself, but with a colour texture nobody reads, as large as the depth: one byte per pixel instead of four
  const { x, y } = sun.shadow.mapSize, map = new THREE.WebGLRenderTarget(x, y, { format: THREE.RedFormat }), d = new THREE.DepthTexture(x, y, THREE.UnsignedIntType);
  d.format = THREE.DepthFormat;
  d.compareFunction = THREE.LessEqualCompare;
  d.minFilter = d.magFilter = THREE.LinearFilter;
  map.depthTexture = d;
  sun.shadow.map = map;
}
scene.add(sun, sun.target);
/** Where the key light comes from; written by lighting.ts. */
export const keyDir = SUN_DIR.clone();

export const earthshine = new THREE.DirectionalLight(col(LIGHTS.earthshine.color), LIGHTS.earthshine.day);
earthshine.position.copy(EARTH_DIR);
scene.add(earthshine);

/** Spark flash at the wrench tip. Set FLASH.strike / FLASH.repair and let fadeFlash bring it down. */
const FL = LIGHTS.flash, flashK = legacyLightFactor(FL.range, FL.decay, FL.matchAt, FL.newDecay);
export const FLASH = { strike: FL.r128Strike * flashK, repair: FL.r128Repair * flashK, fadePerSecond: FL.r128FadePerSecond * flashK };
export const flash = new THREE.PointLight(col('#ffb469'), 0, FL.range, FL.newDecay);
scene.add(flash);

export function fadeFlash(dt: number): void {
  flash.intensity = Math.max(0, flash.intensity - dt * FLASH.fadePerSecond);
}

/* ---------- the shadow box ---------- */
/** moved: the box or the light changed since the map was last drawn; renderFrame() clears it. */
export const shadowState = { moved: true };
export function markShadowsDirty(): void {
  shadowState.moved = true;
}
let reach: number = SHADOW.reach;
const right = new THREE.Vector3(), up = new THREE.Vector3(), centre = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/**
 * Centre the key light and its shadow box on a point (Bolt, or a memory camera's spot). The box is only as tall as the
 * light's angle needs, which gives a low sun far sharper shadows, and it moves in whole texels, so edges do not crawl
 * while Bolt walks.
 */
export function aimSunAt(x: number, y: number, z: number): void {
  const c = sun.shadow.camera, s = Math.max(0, keyDir.y), k = Math.sqrt(1 - s * s);
  // rounded up to 2 m steps: the texel size may not change with every small move of the sun
  const top = Math.min(reach + 4, Math.ceil((reach * s + SHADOW.casterHeight * k) / 2) * 2), bottom = -Math.min(reach + 4, Math.ceil((reach * s + SHADOW.below * k) / 2) * 2);
  if (c.right !== reach || c.top !== top || c.bottom !== bottom) {
    Object.assign(c, { left: -reach, right: reach, top, bottom });
    c.updateProjectionMatrix();
    shadowState.moved = true;
  }
  right.crossVectors(Y, keyDir).normalize();
  up.crossVectors(keyDir, right);
  const tx = (2 * reach) / sun.shadow.mapSize.x, ty = (top - bottom) / sun.shadow.mapSize.y;
  sun.shadow.normalBias = SHADOW.normalBias * tx;
  centre.set(x, y, z);
  const r = centre.dot(right), u = centre.dot(up);
  centre.addScaledVector(right, Math.round(r / tx) * tx - r).addScaledVector(up, Math.round(u / ty) * ty - u);
  if (centre.distanceToSquared(sun.target.position) > 1e-8) shadowState.moved = true;
  sun.target.position.copy(centre);
  const px = sun.position.x, pz = sun.position.z;
  sun.position.copy(centre).addScaledVector(keyDir, SHADOW.sunDistance);
  if (Math.abs(px - sun.position.x) + Math.abs(pz - sun.position.z) > 1e-4) shadowState.moved = true;
  sun.target.updateMatrixWorld();
}

/** Long shadows (puzzle 3) need a wider shadow box. */
export const shadowReachWide = (): boolean => reach === SHADOW.reachWide;
export function setShadowReach(wide: boolean): void {
  reach = wide ? SHADOW.reachWide : SHADOW.reach;
  aimSunAt(sun.target.position.x, sun.target.position.y, sun.target.position.z);
}
aimSunAt(0, 0, 0);
