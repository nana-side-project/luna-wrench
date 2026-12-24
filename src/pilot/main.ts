// Entry of the visual quality pilot: one real-time scene, separate from the game (nothing here imports game modules).
import * as THREE from 'three';
import './pilot.css';
import { radioBlip, setServo, setWeld, sparkBurst } from './audio';
import { loadAssets } from './assets';
import { rigBolt } from './bolt';
import { buildCamera } from './camera';
import { bindSound, hideCover, placeMarker, setProgress, showError } from './hud';
import * as layout from './layout';
import { buildPost } from './post';
import { detectTier, governor, type Live } from './quality';
import { buildSky } from './sky';
import { buildStage, environment } from './stage';
import { hash } from './util';
import { buildDust, buildWeld, weldAt, type WeldState } from './weld';

interface Info { tris: number; calls: number; textures: number; geometries: number; sceneTris: number; sceneCalls: number; shadowTris: number; shadowCalls: number; tier: string }
declare global {
  interface Window {
    __pilot: { ready: boolean; info(): Info; setTime(t: number): void; freeze(on: boolean): void; dev?: Record<string, unknown> };
  }
}

let ready = false, frozen = false, dirty = true, time = 1.2;
const info: Info = { tris: 0, calls: 0, textures: 0, geometries: 0, sceneTris: 0, sceneCalls: 0, shadowTris: 0, shadowCalls: 0, tier: '' };
let jump: (t: number) => void = (t) => { time = t; };
window.__pilot = {
  get ready() { return ready; },
  info: () => ({ ...info }),
  setTime: (t) => jump(t),
  freeze: (on) => { frozen = on; if (on) jump(layout.FREEZE_TIME); },
};

async function start(): Promise<void> {
  const canvas = document.getElementById('pl-gl') as HTMLCanvasElement;
  const tier = detectTier();
  info.tier = tier.name;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // the composer multisamples
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  bindSound();

  const assets = await loadAssets(tier, setProgress);
  await new Promise((r) => setTimeout(r, 30)); // let the full loading bar paint: building the scene blocks the page for a moment
  const scene = new THREE.Scene();
  const rig = buildCamera(canvas);
  const { camera } = rig;
  const stage = buildStage(scene, assets, renderer, tier);
  const sky = buildSky(assets.earth);
  scene.add(sky.group);
  const bolt = rigBolt(stage.bolt);
  const weld = buildWeld(stage.weldNormal, stage.groundY(stage.weldPoint.x, stage.weldPoint.z) + 0.02, tier.sparks);
  const dust = buildDust(tier.dust, new THREE.Vector3(2, 0, 4.5));
  scene.add(weld.group, dust.points);
  const post = buildPost(renderer, scene, camera, tier);

  let width = 1, height = 1;
  const live: Live = { ratio: 1, bloomScale: tier.bloomScale, samples: tier.samples, move: tier.shadowEvery.move };
  let cap = tier.maxPixelRatio;
  const resize = (): void => {
    width = innerWidth; height = innerHeight;
    const ratio = live.ratio = Math.min(devicePixelRatio || 1, cap);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    post.resize(width, height, ratio, live.bloomScale);
    rig.resize(width / height);
    weld.setSize(width, height);
    sky.setPixelRatio(ratio);
    dirty = true;
  };
  addEventListener('resize', resize);
  resize();

  // The weld creeps along the seam: each burst starts at the next point, and the torch drops back in between (below the visor).
  const along = new THREE.Vector3(0, 1, 0).cross(stage.weldNormal).normalize();
  const spot = (i: number): number => (hash(i * 3 + 1) - 0.5) * 0.2;
  const target = new THREE.Vector3(), tip = new THREE.Vector3();
  const pose = (t: number, w: WeldState, iterations: number): void => {
    const s = w.on ? spot(w.index) : THREE.MathUtils.lerp(spot(w.index), spot(w.index + 1), THREE.MathUtils.smoothstep(w.into, 0.1, 0.9));
    target.copy(stage.weldPoint).addScaledVector(along, s).addScaledVector(stage.weldNormal, 0.03 + 0.12 * w.ease);
    target.y += -0.34 * w.ease + (w.on ? 0.006 * Math.sin(t * 9) : 0);
    bolt.update(t, target, w.ease, iterations);
    bolt.tip.getWorldPosition(tip);
  };
  jump = (t) => {
    time = Math.max(0, t);
    const w = weldAt(time);
    pose(time, w, 60);
    weld.replay(time, tip);
    rig.reset();
    dirty = true;
  };

  const state = weldAt(0), slow = governor();
  let frame = 0, lastSlot = -1, lastBurst = -1, lastPhase = -1;
  const draw = (dt: number): void => {
    const w = weldAt(time, state);
    if (dt > 0) {
      pose(time, w, 3);
      weld.update(time, dt, tip, w);
      setWeld(w.on, w.level);
      setServo(w.on ? 0 : w.ease * 0.8);
      if (w.pop > 0 && w.slot !== lastSlot) sparkBurst(w.pop);
      if (w.index !== lastBurst) { if (lastBurst >= 0 && w.index % 4 === 2) radioBlip(); lastBurst = w.index; }
      lastSlot = w.slot;
    }
    dust.update(time, live.ratio);
    sky.follow(camera.position);
    renderer.info.reset();
    const phase = w.index * 2 + (w.on ? 0 : 1);
    const every = w.on ? tier.shadowEvery.weld : live.move;
    if (dirty || phase !== lastPhase || (every > 0 && frame % every === 0)) renderer.shadowMap.needsUpdate = true;
    lastPhase = phase;
    post.render(time);
    placeMarker(stage.engineMarker, camera, width, height);
    const r = renderer.info;
    Object.assign(info, { tris: r.render.triangles, calls: r.render.calls, textures: r.memory.textures, geometries: r.memory.geometries });
    frame++;
  };

  // Per-pass figures for info(): the shadow pass ends when the scene's first object is drawn.
  scene.onBeforeRender = () => { info.shadowTris = -renderer.info.render.triangles; info.shadowCalls = -renderer.info.render.calls; };
  sky.group.children[0]!.onBeforeRender = () => { info.shadowTris += renderer.info.render.triangles; info.shadowCalls += renderer.info.render.calls; };
  scene.onAfterRender = () => {
    info.sceneTris = renderer.info.render.triangles - info.shadowTris;
    info.sceneCalls = renderer.info.render.calls - info.shadowCalls;
  };

  jump(time);
  rig.update(time, 1);
  // With the composer's buffer bound, three.js builds the same shader variants the frame loop will use.
  renderer.setRenderTarget(post.buffer);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  draw(0);

  const covered = matchMedia('(orientation: portrait) and (pointer: coarse)'); // the same query shows the "turn your phone" cover
  let last = performance.now(), asleep = false;
  renderer.setAnimationLoop((now) => {
    const ms = Math.max(0, now - last), dt = Math.min(0.05, ms / 1000);
    last = now;
    if (covered.matches && ready) {
      if (!asleep) { asleep = true; setWeld(false); setServo(0); }
      return;
    }
    if (asleep) { asleep = false; dirty = true; }
    else if (ready && !frozen) {
      const next = slow(ms, { ...live });
      if (next) {
        if (next.samples !== live.samples) post.setSamples(next.samples);
        cap = next.ratio;
        Object.assign(live, next);
        resize();
      }
    }
    if (!frozen) time += dt;
    const moving = rig.update(time, dt);
    if (frozen && !dirty && !moving) return;
    draw(frozen ? 0 : dt);
    dirty = false;
    ready = true;
  });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    // three.js refills ordinary textures itself, but the environment map only ever existed on the GPU.
    scene.environment?.dispose();
    scene.environment = environment(renderer);
    dirty = true;
  });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  hideCover();
  if (new URLSearchParams(location.search).has('dev')) window.__pilot.dev = { THREE, scene, camera, renderer, stage, post, weld, rig, layout, live, redraw: () => { dirty = true; } };
}

start().catch((e: unknown) => {
  console.error(e);
  showError();
});
