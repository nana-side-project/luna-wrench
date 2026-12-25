// The prototype's frame loop: the game's own movement, camera, light and post, and the gathering loop on top.
import { governFrame, liveQuality, renderFrame, warmUp } from '../render/post';
import { camera, fadeFlash, getRenderer, initRenderer, resize, scene } from '../render/renderer';
import { buildTerrain, heightAt } from '../world/terrain';
import { applyPower, ignite, updateIgnite, updateRocketGlow } from '../world/rocket';
import '../world/lamp';
import { updateSky } from '../world/sky';
import { dust, sparks, stepPool } from '../fx/particles';
import { updateGlow } from '../fx/flare';
import { updateFire } from '../fx/fire';
import { B, animateBolt } from '../actors/bolt';
import { moveBolt } from '../actors/controller';
import { cam } from '../camera/state';
import { updateCamera } from '../camera/rig';
import { G, OP, S, isPaused, setPaused } from '../game/state';
import { V } from '../core/three-helpers';
import { touch } from '../input/controls';
import { goLandscape, initInput, renderMute } from '../input/input';
import { audioInit, hush } from '../audio/sfx';
import { D } from '../ui/dom';
import { initCompass, updateCompass } from '../ui/hud';
import { L, act, balance, cancel, comb, letGo, lookDown, outside, press, release, reset, setAll, stillView, updateLoop } from './game';
import { bitCount } from './bits';
import { glancing } from './glance';
import { bench, benchFade, building, closeBench, openBench, waiting, working } from './bench';
import { addLump, lumpAt } from './comb';
import { upload, uploadComb } from './combtex';
import { density, ringLeft } from './field';
import { burn, burning, carriedName, find, grab, mark, mayBurn, places } from './finds';
import { press as pressTile, tileOf } from './menu';
import { bot, report, startBot, stepBot, stopBot, type Order, type Who } from './bot';
import { panelSpots } from './ship';
import { drawSight, sightMarks } from './sight';
import { V as val, buyLine, cap, gate, offered, opened, price, retarget } from './state';
import { KEYS, LINES, SIM, type LineKey } from './table';
import { balls, hand, judge, lying, throwCancel, throwPress, throwRelease } from './throw';

export let ready: Promise<void> = Promise.resolve();
const renderer = initRenderer(D.canvas);
let cpu = 0;

/** One step of the whole world (s). */
function step(dt: number, rdt: number): void {
  stepBot(dt);
  G.T += dt;
  moveBolt(dt);
  animateBolt(dt, G.T, rdt);
  updateCamera(dt);
  const t0 = performance.now();
  updateLoop(dt, rdt);
  cpu += (performance.now() - t0 - cpu) * 0.05;
  updateIgnite(rdt);
  updateFire(rdt);
  stepPool(dust, dt, false);
  stepPool(sparks, dt, true);
  fadeFlash(dt);
}
function dress(): void {
  updateGlow(G.T);
  updateSky(G.T);
  updateRocketGlow(G.T);
  updateCompass();
  drawSight();
}
if (!renderer) {
  D.nogl.hidden = false;
  D.cold.hidden = true;
} else {
  buildTerrain(scene, B.pos);
  initCompass();
  initInput();
  new ResizeObserver(() => resize(D.stage)).observe(D.stage);
  resize(D.stage);
  applyPower(true);
  S.opened = true;
  reset();
  renderMute();
  const begin = (): void => {
    if (S.phase === 'play') return;
    goLandscape();
    audioInit();
    D.cold.hidden = true;
    S.phase = 'play';
    if (touch.mode) D.touch.hidden = false;
    D.canvas.focus();
  };
  D.start.addEventListener('click', begin);

  let last = performance.now(), pausedT = 0;
  const p = { frames: 0, maxStep: 0.25, hold: false };
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const ms = now - last, rdt = Math.min(p.maxStep, ms / 1000);
    last = now;
    if (p.hold) return;
    if (isPaused() || S.phase !== 'play') {
      hush();
      pausedT += rdt;
      if (pausedT >= 0.5) {
        pausedT = 0;
        dress();
        uploadComb(renderer, 1);
        renderFrame(scene, camera);
      }
      if (S.phase !== 'play') updateCamera(rdt);
      p.frames++;
      return;
    }
    // slow frames are cut into short steps, so the comb never jumps
    const n = Math.min(5, Math.max(1, Math.ceil(rdt / 0.05)));
    for (let i = 0; i < n; i++) step(Math.min(0.05, rdt / n), rdt / n);
    dress();
    uploadComb(renderer, rdt);
    governFrame(ms);
    renderFrame(scene, camera, stillView() && !ignite.on ? false : undefined);
    p.frames++;
  };

  /* ---------- hooks for checks: window.__proto ---------- */
  const proto = {
    frames: () => p.frames,
    begin,
    /** Stop the frame loop's own time; step() and shot() then drive it. */
    freeze: (on: boolean) => void (p.hold = on),
    state: () => ({ ...L, x: B.pos.x, z: B.pos.z, face: B.face, v: Math.hypot(B.vel.x, B.vel.z), rate: comb.rate, dens: comb.dens, comb: { x: comb.x, z: comb.z, up: comb.up }, find: { ...find, mark: mark() }, sight: sightMarks(), carry: S.carry, carried: carriedName(), outside: outside(), balance: balance(), bits: bitCount(), panelSpots, cpu, upload: { ...upload }, bot: bot.on, act: { ...act }, aimHand: { ...hand }, throwT: B.throwT, benchOpen: bench.open, lit: bench.lit, building: building(), queue: waiting(), working: working(), offered: KEYS.filter(offered), cap: cap() }),
    give: (n: number) => void ((L.bank += n), (L.delivered += n), retarget()),
    fill: (k = 1) => void (L.bag = cap() * k),
    /** Buy without the menu (paid from the bank). */
    buyLine, open: openBench, close: closeBench, pressTile, tile: (k: LineKey) => tileOf(k),
    levels: () => ({ ...L.lv }),
    prices: () => KEYS.map((k) => ({ k, open: opened(k), price: price(k), gate: gate(k), lv: L.lv[k], of: LINES[k].cost.length })),
    wish: (k: LineKey) => void ((L.wish = k), (L.picked = true)),
    glancing, fade: benchFade, setAll, burn, burning, mayBurn, ringLeft, grab, val, lump: addLump, lumpAt,
    /** Turn him so many degrees off the ship and tap the button. */
    throwAt: (deg = 0) => {
      B.face = Math.atan2(-B.pos.x, -B.pos.z) + (deg * Math.PI) / 180;
      throwPress();
      throwRelease();
    },
    aid: (on: boolean) => void (L.aimOn = on), arm: (on: boolean) => void (L.autoOn = on),
    throwPress, throwRelease, throwCancel, letGo, judge,
    balls: () => balls.map((b) => ({ way: b.way, n: b.n, x: b.p.x, y: b.p.y, z: b.p.z, caught: b.caught, centre: b.centre, T: b.T })),
    lying: () => lying().map((b) => ({ x: b.p.x, z: b.p.z, n: b.n, way: b.way })),
    teleport: (x: number, z: number, face?: number) => {
      B.pos.set(x, heightAt(x, z), z);
      B.vel.set(0, 0, 0);
      if (face != null) {
        B.face = face;
        cam.yaw = face + Math.PI;
      }
      OP.snap = true;
    },
    press, release, cancel, lookDown, reset,
    density,
    spots: () => places,
    cam: (o: Partial<typeof cam>) => void (Object.assign(cam, o), (OP.snap = true)),
    /** Look from anywhere: positions as [x, height over the ground, z]; null gives the camera back. */
    look: (pos: [number, number, number] | null, at?: [number, number, number]) => {
      OP.cineCam = pos && at ? { pos: V(pos[0], heightAt(pos[0], pos[2]) + pos[1], pos[2]), look: V(at[0], heightAt(at[0], at[2]) + at[1], at[2]) } : null;
      if (OP.cineCam) camera.position.copy(OP.cineCam.pos);
    },
    /** Run `secs` of play without drawing. */
    step: (secs: number, dt = 1 / 30) => {
      for (let i = 0; i < Math.round(secs / dt); i++) step(dt, dt);
    },
    /** Draw one frame now; returns its cost. */
    shot: () => {
      dress();
      uploadComb(renderer, 1);
      renderFrame(scene, camera, !stillView() || ignite.on);
      const i = getRenderer().info.render;
      return { calls: i.calls, tris: i.triangles };
    },
    autoplay: (who: Who = 'normal', order: Order = 'balanced', byHand = false) => startBot(who, order, byHand),
    stopAuto: stopBot,
    /** Play a whole session fast, without drawing, until every tool is in (or maxT seconds of play). */
    run: (who: Who = 'normal', order: Order = 'balanced', maxT = 3000, byHand = false, dt = 1 / 30) => {
      reset();
      startBot(who, order, byHand);
      while (!L.done && L.t < maxT) step(dt, dt);
      stopBot();
      return report();
    },
    report,
    scene: () => scene,
    sim: SIM, bot,
    quality: liveQuality,
    pause: (on: boolean) => setPaused('test', on),
  };
  (window as unknown as { __proto: typeof proto }).__proto = proto;

  ready = warmUp(scene, camera).then(() => {
    last = performance.now();
    requestAnimationFrame(frame);
  });
}
