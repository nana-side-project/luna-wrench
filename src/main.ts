// Bootstrap and frame loop. Builds the world, wires the UI, shows the cold screen (with 「つづきから」 when there is
// a save), and runs the prototype's frame() in the same order. window.__lw exposes the prototype's debug hooks.
import './styles/main.css';
import { RM } from './core/env';
import { RENDER } from './config/tuning';
import { audioInit } from './audio/sfx';
import { camera, fadeFlash, initRenderer, resize, scene } from './render/renderer';
import { RABBIT, RIDGE_C, SHADOWZ, T2, VIEW, WALL_C, Z4, P4 } from './world/layout';
import { buildTerrain, heightAt } from './world/terrain';
import { ignite, updateIgnite, updateRocketGlow } from './world/rocket';
import { setAtmoSun, setSun, sunAt, sunEl, sunState, updateSky } from './world/sky';
import { dust, sparks, stepPool } from './fx/particles';
import { updateFrost } from './fx/frost';
import { B, animateBolt } from './actors/bolt';
import { moveBolt } from './actors/controller';
import { cam } from './camera/state';
import { updateCamera } from './camera/rig';
import { G, OP, S, sig } from './game/state';
import { initFlow, restoreGame, updatePuzzle } from './game/flow';
import { updateInteract } from './game/interact';
import { clearSave, loadSave } from './game/save';
import { IN, touch } from './input/controls';
import { goLandscape, initInput, renderMute } from './input/input';
import { D } from './ui/dom';
import { drawGhost, drawPhotoCard, drawSig, initCards, photo, refreshNoise } from './ui/cards';
import { initCompass, renderGoal, showHint, updateCompass, updateHud } from './ui/hud';
import { initOverlays } from './ui/overlays';
import { finishOpening, primeOpening, runOpening } from './story/opening';
import { PUMP_HOME, capturePhoto } from './puzzles/p1-photo';
import { p2 } from './puzzles/p2-signal';
import { MEM3, P3, TAU3, captureShadowMemory, p3, p3State, shadowTip } from './puzzles/p3-shadow';
import { earthHidden, p4 } from './puzzles/p4-words';
import { hooks } from './debug/hooks';
import './debug';

const renderer = initRenderer(D.canvas);
if (!renderer) {
  D.nogl.hidden = false;
  D.cold.hidden = true;
} else {
  buildTerrain(scene);
  initCompass();
  initCards();
  initOverlays();
  initFlow();
  initInput();
  new ResizeObserver(() => resize(D.stage)).observe(D.stage);
  resize(D.stage);

  /* ---------- loop ---------- */
  let last = performance.now(), cardT = 0;
  const frame = (now: number): void => {
    if (IN.rotPaused) {
      last = now;
      requestAnimationFrame(frame);
      return;
    }
    const rdt = Math.min(0.25, (now - last) / 1000), dt = Math.min(0.05, rdt);
    last = now;
    G.T += dt;
    const T = G.T;
    if (S.phase === 'play' || S.phase === 'op' || S.phase === 'cold' || S.phase === 'cine') moveBolt(S.phase === 'cold' ? 0 : dt);
    if (OP.watchJump && !OP.jumped && Math.hypot(B.pos.x - RIDGE_C.x, B.pos.z - RIDGE_C.z) < 9)
      showHint(touch.mode ? '「ジャンプ」で跳ぶ　重力は地球の1/6' : '<kbd>SPACE</kbd>で跳ぶ　重力は地球の1/6');
    animateBolt(dt, T, rdt);
    updateCamera(dt);
    updateInteract(rdt);
    updatePuzzle(rdt, now);
    updateIgnite(rdt);
    stepPool(dust, dt, false);
    stepPool(sparks, dt, true);
    fadeFlash(dt);
    updateFrost(T);
    updateSky(T);
    updateRocketGlow(T);
    setAtmoSun(camera.matrixWorldInverse);
    updateHud();
    updateCompass();
    drawSig();
    cardT -= rdt;
    if (cardT <= 0) {
      cardT = 0.07;
      if (!RM) refreshNoise();
      drawPhotoCard();
      drawGhost();
    }
    renderer.render(scene, camera);
    lw.frames++;
    requestAnimationFrame(frame);
  };

  /* ---------- the cold screen ---------- */
  const start = (): void => {
    goLandscape();
    audioInit();
    D.cold.hidden = true;
    D.canvas.focus();
    void runOpening();
  };
  D.skip.addEventListener('click', () => finishOpening(true));
  const saved = loadSave();
  if (saved) {
    // a saved game: 「つづきから」 restores it, 「はじめから」 forgets it and plays the opening
    const row = document.createElement('div');
    row.className = 'cold-choices';
    const cont = document.createElement('button');
    cont.className = 'btn';
    cont.type = 'button';
    cont.id = 'continue';
    cont.textContent = '▶　つづきから';
    const anew = document.createElement('button');
    anew.className = 'btn ghost';
    anew.type = 'button';
    anew.id = 'restart';
    anew.textContent = 'はじめから';
    row.append(cont, anew);
    D.start.hidden = true;
    D.start.after(row);
    // once chosen, the cold screen goes back to the single start button (shown again by 「オープニングから遊ぶ」)
    const settle = (): void => {
      row.remove();
      D.start.hidden = false;
    };
    cont.addEventListener('click', () => {
      settle();
      goLandscape();
      audioInit();
      restoreGame(saved);
    });
    anew.addEventListener('click', () => {
      settle();
      clearSave();
      start();
    });
  }
  D.start.addEventListener('click', start);

  /* ---------- boot ---------- */
  renderMute();
  capturePhoto();
  primeOpening();
  renderGoal();
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  camera.position.set(B.pos.x - 2, B.pos.y + 3, B.pos.z + 8);

  /* ---------- debug hooks (the prototype's, for tests) ---------- */
  const lw = {
    frames: 0,
    op: () => OP,
    startP4: () => p4.start(),
    p4: () => ({ P4, Z4: { x: Z4.x, z: Z4.z, r: Z4.r }, WALL_C, hid: earthHidden(B.pos.x, B.pos.z), words: [...document.querySelectorAll('#words li')].map((l) => l.classList.contains('on')) }),
    zones: () => SHADOWZ.map((z) => ({ x: z.x, z: z.z, r: z.r })),
    ignite: () => ({ ...ignite }),
    mem3: (o: Partial<typeof MEM3>) => {
      Object.assign(MEM3, o);
      captureShadowMemory();
      return photo.color!.toDataURL('image/png');
    },
    h: (x: number, z: number) => heightAt(x, z),
    memURL: () => photo.color!.toDataURL('image/png'),
    p3: () => ({ tau: sunState.tau, tau3: TAU3, P3, el: sunEl(), waitK: G.waitK, snap: !!p3State.snap }),
    setSun: (t: number) => setSun(t),
    startP3: () => p3.start(),
    shadowTip: (t: number) => shadowTip(sunAt(t)),
    rabbit: () => RABBIT,
    pumpAt: () => ({ ...PUMP_HOME }),
    hop: () => {
      B.ground = false;
      B.vy = 0.6;
      B.pos.y = heightAt(B.pos.x, B.pos.z) + 1.6;
    },
    t2: () => T2,
    startP2: () => p2.start(),
    sig: () => sig,
    S: () => S,
    teleport: (x: number, z: number) => {
      B.pos.set(x, heightAt(x, z), z);
      B.vel.set(0, 0, 0);
    },
    look: (yaw: number, fp?: boolean, p?: number) => {
      cam.yaw = yaw;
      cam.fp = !!fp;
      if (p != null) cam.fpPitch = p;
    },
    view: () => ({ x: VIEW.x, z: VIEW.z }),
    bolt: () => ({ x: B.pos.x, z: B.pos.z, v: Math.hypot(B.vel.x, B.vel.z), air: B.air, ground: B.ground, yaw: cam.yaw, fov: camera.fov, fp: cam.fp }),
    pump: () => PUMP_HOME,
    photo: () => photo,
    fov: RENDER.fov,
  };
  Object.assign(lw, hooks); // hooks registered by other modules (src/debug/hooks.ts)
  (window as unknown as { __lw: typeof lw }).__lw = lw;

  requestAnimationFrame(frame);
}
