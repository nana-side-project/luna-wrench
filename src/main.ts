// Bootstrap and frame loop. Builds the world, wires the UI, shows the cold screen (with 「つづきから」 when there is
// a save), and runs the prototype's frame() in the same order. window.__lw exposes the prototype's debug hooks.
// Chapter 2's framework is wired here too: save v2, the pause menu, the hint director, Mira's voice queue, the
// widget slot, the checklist and the cinematic sequencer (each runs only where it applies; chapter 1 is unchanged).
import { ASK_NEAR_ROCKET, LOST, MIRA_LIGHT, MOVE, RENDER } from './config/tuning';
import { audioInit, cue, onAudioStart } from './audio/sfx';
import { setMixerPaused } from './audio/mixer';
import { followBolt, ironSound, stepSound } from './audio/follow';
import { sampleMusic, startMusic } from './audio/music';
import { followScene } from './audio/scene';
import { governFrame, warmUp } from './render/post';
import { drawNow } from './render/stage';
import { camera, fadeFlash, initRenderer, resize, scene } from './render/renderer';
import { RABBIT, RIDGE_C, SHADOWZ, T2, VIEW, WALL_C, Z4, P4 } from './world/layout';
import { buildTerrain, heightAt } from './world/terrain';
import { ignite, updateIgnite, updateRocketGlow } from './world/rocket';
import { updateMiraLights } from './world/mira-lights';
import { shipPose, stepShip } from './world/ship-pose';
import { stepLine } from './game/line';
import { stepPlating } from './game/plating';
import { stepMending } from './story/mending';
import { setSun, sunAt, sunEl, sunState, updateSky } from './world/sky';
import { fitsNow } from './world/old-fit';
import { dust, sparks, stepPool } from './fx/particles';
import { stepFilings, stirIron } from './fx/filings';
import { updateGlow } from './fx/flare';
import { stepOldWay } from './story/old-way-glance';
import { updateFire } from './fx/fire';
import { updateFrost } from './fx/frost';
import { entry } from './game/entry';
import { place } from './game/place';
import { B, animateBolt, boltHooks } from './actors/bolt';
import { addPrint } from './fx/ground-marks';
import { moveBolt } from './actors/controller';
import { cam } from './camera/state';
import { applyTurnSpeed, updateCamera } from './camera/rig';
import { G, OP, S, SETTINGS, isPaused, playNow, reduced, sig } from './game/state';
import { PUZZLES, continueGame, hintTarget, initFlow, startPuzzle, talkCount, updatePuzzle } from './game/flow';
import { gatherHolds, gatherText, gathering, isOccupied, stepGather } from './game/gather';
import { lostOut } from './game/lost';
import { initBench, stepBench } from './game/bench';
import { initRake, stepRake } from './game/raking';
import { canThrow, initThrow, stepThrow } from './game/throwing';
import { drawRemind } from './ui/bench-remind';
import { updateTouchButtons } from './ui/touch-buttons';
import { iron, pour } from './game/iron';
import { talkHooks, updateInteract } from './game/interact';
import { clearSave, hasProgress, makeSlopeSafe, probeStorage, readSave, requestSave, saveCur, setSafePredicate, tickSave, type SaveLive } from './game/save';
import { abilities, activePuzzles, chapterRecords, currentChapter, hasChapter, inLaterChapter, tickChapter } from './game/chapters';
import { ask, canAsk, hintCfg, hintOut, inPlay, tickHints } from './game/hints';
import { recordTrail } from './game/trail';
import { IN, touch } from './input/controls';
import { goLandscape, initInput, menuAllowed, releaseHeld, renderMute } from './input/input';
import { D } from './ui/dom';
import { drawRobotView } from './ui/robot-view';
import { drawGhost, drawPhotoCard, drawSig, initCards, photo, refreshNoise } from './ui/cards';
import { TALK, action, glowAsk, glowGoal, hintLeaves, initCompass, renderGoal, showAsk, showHint, stepHint, updateCompass, updateHud } from './ui/hud';
import { placeHeadWords } from './ui/overhead';
import { stepSight } from './ui/sight';
import { veilNow } from './ui/movie-ui';
import { updateView } from './ui/view';
import { initOverlays } from './ui/overlays';
import { initWatch, stepWatch, watching } from './ui/watch';
import { knockRing } from './ui/knock';
import { mline, speakLine } from './ui/text';
import { sayLine, tickVoice, voice, voiceOut } from './ui/mira-voice';
import { initWidget, layoutWidget, tapOwner, updateWidget, widgetHooks } from './ui/widget';
import { checklistHooks, initChecklist, setLeftOwner } from './ui/checklist';
import { volumeHooks } from './ui/volume';
import { initMenu, menuHooks, type RecordRow } from './ui/menu';
import { seqState } from './story/sequencer';
import { initSight } from './story/sight-things';
import { firstListen } from './story/first-word';
import { initMovies, updateMovies } from './story/movies';
import { updateSpeech } from './story/speech';
import { registerCh2 } from './chapters/ch2';
import { registerCommonLines } from './chapters/common/lines';
import { registerGatherText } from './chapters/ch1/gather-text';
import { initRakeFeel, stepRakeFeel } from './fx/rake-feel';
import { initThrowFeel, stepThrowFeel } from './fx/throw-feel';
import { initSandEars, stepSandEars } from './fx/sand-ears';
import { initGatherFeel, loadStep, stepGatherFeel } from './fx/gather-feel';
import { updateAmounts } from './ui/amounts';
import { finishOpening, primeOpening, runOpening } from './story/opening';
import { PUMP_HOME, capturePhoto } from './puzzles/p1-photo';
import { MEM3, P3, TAU3, captureShadowMemory, p3State, shadowTip } from './puzzles/p3-shadow';
import { earthHidden } from './puzzles/p4-words';
import { hooks } from './debug/hooks';
import './debug';

/* ---------- save v2 and the settings (read before anything shows) ---------- */
probeStorage();
const bootSave = readSave();
if (bootSave) {
  SETTINGS.hintSpeed = bootSave.settings.hintSpeed;
  SETTINGS.camSpeed = bootSave.settings.camSpeed || 1;
  SETTINGS.reducedMotion = !!bootSave.settings.reducedMotion;
}
D.stage.classList.toggle('ch2-rm', SETTINGS.reducedMotion);

/** Chapter 2's framework: register the shared lines and wire the hint director, voice queue, widget, menu. */
function initFramework(): void {
  registerCommonLines();
  registerGatherText();
  if (!hasChapter(2)) registerCh2(); // before the menu is built: it has rows of its own (a page made for the crater alone has put its own there already, debug/dark-hooks.ts)
  setSafePredicate(makeSlopeSafe(heightAt));
  initWidget();
  initChecklist();
  initMenu();
  // 「ミラに聞く」 and automatic hints speak through Mira's voice queue, after whatever she is saying
  hintOut.say = (text, kind) => {
    void sayLine({ text, prio: kind === 'nudge' ? 'ambient' : 'hint' });
  };
  hintOut.speaking = () => mline.busy || voice.busy;
  hintOut.bolt = () => ({ x: B.pos.x, z: B.pos.z, face: B.face });
  hintOut.glowAsk = glowAsk;
  hintOut.now = () => playNow() / 1000;
  // chapter 1's clock of a lost player: only while he can search and nothing else is going on
  lostOut.free = () => S.phase === 'play' && !document.hidden && !watching() && !OP.cineCam && !S.waiting && !G.holdKind && !pour.on && !isOccupied() && veilNow() < 0.1;
  lostOut.speaking = () => mline.busy;
  lostOut.gathering = gatherHolds;
  lostOut.quiet = (short) => playNow() - mline.lastEnd > (short ? LOST.breathShort : LOST.breath) * 1000 && !hintLeaves();
  hintCfg.target = hintTarget;
  hintCfg.fallback = () => currentChapter()?.hint?.() ?? null;
  hintCfg.hasFallback = () => !!currentChapter()?.hint;
  voiceOut.speak = speakLine;
  voiceOut.now = () => playNow() / 1000;
  voiceOut.externalBusy = () => mline.busy && !voice.busy;
  voiceOut.externalEnd = () => mline.lastEnd / 1000;
  // the goal panel follows the widget's owner and glows once; on phones the photo/checklist choice follows too
  widgetHooks.onOwnerChange = (key) => {
    renderGoal();
    glowGoal();
    setLeftOwner(key);
  };
  checklistHooks.onTap = (key) => {
    tapOwner(key, playNow() / 1000);
    ask(key);
  };
  // the left cards moved or changed size: the widget slot keeps clear of them (and of the status and goal panels)
  checklistHooks.onLayout = layoutWidget;
  menuHooks.canOpen = menuAllowed;
  menuHooks.records = records;
  menuHooks.talks = talkCount;
  menuHooks.onChange = requestSave;
  menuHooks.onOpen = releaseHeld;
  menuHooks.onClose = () => D.canvas.focus();
  menuHooks.renderMute = renderMute;
  menuHooks.view = () => (touch.mode && canThrow() ? { name: gatherText.view, behind: gatherText.viewBehind, eyes: gatherText.viewEyes, fp: cam.fp } : null);
  menuHooks.setView = (fp) => {
    cam.fp = fp;
    if (fp) cam.fpPitch = 0.1;
  };
  // letting go of a volume slider answers with a small sound of that channel
  volumeHooks.sample = (ch) => (ch === 'music' ? sampleMusic() : cue('tick'));
}

/** きろく: chapter 1's puzzles reached so far (times of the solved ones), then later chapters'. */
function records(): RecordRow[] {
  const out: RecordRow[] = [];
  if (S.opened)
    PUZZLES.forEach((p, i) => {
      if (i + 1 <= S.p - (S.gather ? 1 : 0) && p.title) out.push({ label: p.title, secs: S.times[i] || 0, done: S.done || i + 1 < S.p });
    });
  return out.concat(chapterRecords());
}

/** The world is built and its shaders are ready: boot.ts keeps the loading text until then. */
export let ready: Promise<void> = Promise.resolve();
const renderer = initRenderer(D.canvas);
if (!renderer) {
  D.nogl.hidden = false;
  D.stage.classList.add('no-gl'); // nothing dark lies over the words (his closed eyes would)
  D.cold.hidden = true;
} else {
  buildTerrain(scene, B.pos);
  initCompass();
  initCards();
  initOverlays();
  initFlow();
  boltHooks.onStep = (x, z, yaw, side) => {
    if (!place.now?.hard && !fitsNow()) addPrint(x, z, yaw);
    stepSound(x, z, side);
    loadStep();
    if (S.phase === 'play' && stirIron(x, z, B.pos.x, B.pos.z, gathering() && !iron.dug)) ironSound();
  };
  boltHooks.onHit = knockRing;
  talkHooks.stage = firstListen;
  initMovies();
  initSight();
  initGatherFeel();
  initBench();
  initThrow();
  initRake();
  initRakeFeel();
  initThrowFeel();
  initSandEars();
  onAudioStart(startMusic);
  initInput();
  initWatch();
  initFramework();
  new ResizeObserver(() => resize(D.stage)).observe(D.stage);
  resize(D.stage);

  /* ---------- loop ---------- */
  let last = performance.now(), cardT = 0, pausedT = 0, ch2On = false;
  const live: SaveLive = { playing: false, grounded: true, x: 0, z: 0, face: 0 };
  const frame = (now: number): void => {
    setMixerPaused(!!IN.rotPaused || isPaused());
    if (IN.rotPaused) {
      last = now;
      requestAnimationFrame(frame);
      return;
    }
    // a picture's time is when it was asked for: after the long work of loading that lies before `last`, and time must not run backwards
    const ms = Math.max(0, now - last), rdt = Math.min(lw.maxStep, ms / 1000), dt = Math.min(0.05, rdt);
    last = now;
    if (isPaused()) {
      // the pause menu: no game logic, but the piano plays on; the picture is redrawn now and then (a resize clears the canvas)
      followScene(ms / 1000);
      pausedT += rdt;
      if (pausedT >= 0.5) {
        pausedT = 0;
        drawNow();
      }
      lw.frames++;
      requestAnimationFrame(frame);
      return;
    }
    pausedT = 0;
    G.T += dt;
    const T = G.T;
    const yaw0 = cam.yaw;
    stepPlating(rdt);
    stepMending(rdt);
    if (S.phase === 'play' || S.phase === 'op' || S.phase === 'cold' || S.phase === 'cine') moveBolt(S.phase === 'cold' ? 0 : dt);
    applyTurnSpeed(yaw0);
    if (OP.watchJump && !OP.jumped && Math.hypot(B.pos.x - RIDGE_C.x, B.pos.z - RIDGE_C.z) < 9)
      showHint(touch.mode ? '「ジャンプ」で跳ぶ　重力は地球の1/6' : '<kbd>SPACE</kbd>で跳ぶ　重力は地球の1/6');
    const toShip = seqState.movie ? 0 : Math.hypot(B.pos.x, B.pos.z); // in a movie she is always near
    updateSpeech(rdt, toShip, false, { edge: inLaterChapter() ? voice.crackle > 0 : toShip > MOVE.commsRadius - MIRA_LIGHT.edgeBand, steady: reduced() });
    animateBolt(dt, T, rdt);
    updateCamera(dt);
    stepRake(dt);
    stepBench(rdt);
    updateInteract(rdt);
    stepThrow(rdt);
    updatePuzzle(rdt, now);
    const plain = !place.now?.ground; // in a place with a ground of its own nobody sees the plain, the ship or the iron: they stand still
    if (plain) {
      stepGather(rdt);
      stepLine(rdt);
      stepRakeFeel(dt, rdt);
      stepThrowFeel(dt, rdt);
      stepSandEars(rdt);
      stepGatherFeel(rdt);
    }
    // chapter 2 on: the chapter, hints, the widget slot and the save clock
    const later = inLaterChapter();
    if (later !== ch2On) {
      ch2On = later;
      D.stage.classList.toggle('ch2-on', later);
    }
    const playing = S.phase === 'play' && !document.hidden;
    if (S.opened && playing) recordTrail(B.pos.x, B.pos.z);
    // in play: a cinematic's playable shot (q.play) counts, so R-5's ask button and short hint ladder run there
    const play = inPlay(S.phase, document.hidden, seqState.id, seqState.playing);
    let askable = false;
    if (later) {
      const answers = !!currentChapter()?.answers;
      hintCfg.enabled = abilities.ask || answers;
      if (!seqState.again) tickChapter(rdt, now, play); // a memory watched in between: the chapter waits as it stands
      tickHints(rdt, play && !answers); // there she speaks when she is asked, and by the story
      updateWidget(rdt, activePuzzles(), B.pos.x, B.pos.z, playNow() / 1000, play);
      askable = play && abilities.ask && canAsk();
      // 7.1: by the rocket the action button reads 「ミラの声」 and asks Mira (unless the chapter offers a verb there)
      action.dflt = askable && !place.now && Math.hypot(B.pos.x, B.pos.z) < ASK_NEAR_ROCKET ? TALK : null;
      // safe spots and the periodic save: outside cinematics only (a cinematic closed mid-way replays from its start)
      live.playing = playing && !seqState.id;
      live.grounded = B.ground && !B.carryMesh;
      live.x = B.pos.x;
      live.z = B.pos.z;
      live.face = B.face;
      tickSave(rdt, live);
    } else {
      hintCfg.enabled = false;
      action.dflt = null;
    }
    showAsk(askable);
    tickVoice();
    stepWatch(rdt);
    updateIgnite(rdt);
    updateFire(rdt);
    if (plain) stepOldWay(rdt);
    stepPool(dust, dt, false);
    stepPool(sparks, dt, true);
    if (plain) stepFilings(dt);
    followBolt(dt, rdt);
    followScene(ms / 1000);
    fadeFlash(dt);
    updateFrost(T);
    updateGlow(T);
    if (plain) {
      updateSky(T);
      updateRocketGlow(T);
      updateMiraLights(rdt);
      stepShip(rdt);
    }
    updateMovies(rdt);
    updateHud();
    updateAmounts(rdt);
    updateTouchButtons();
    drawRemind();
    stepHint(rdt);
    updateCompass();
    drawSig();
    updateView();
    placeHeadWords();
    stepSight(rdt);
    drawRobotView();
    cardT -= rdt;
    if (cardT <= 0) {
      cardT = 0.07;
      if (!reduced()) refreshNoise();
      drawPhotoCard();
      drawGhost();
    }
    governFrame(ms);
    drawNow();
    lw.frames++;
    requestAnimationFrame(frame);
  };

  /* ---------- the cold screen ---------- */
  const start = (): void => {
    goLandscape();
    audioInit();
    D.cold.hidden = true;
    D.canvas.focus();
    void (entry.play ?? runOpening)();
  };
  D.skip.addEventListener('click', () => finishOpening(true));
  const saved = bootSave && hasProgress(bootSave) ? bootSave : null;
  if (saved) {
    // a saved game: 「つづきから」 (big) restores it, 「はじめから」 (small) asks once, then forgets it and plays the opening
    const row = document.createElement('div');
    row.className = 'cold-choices';
    const cont = document.createElement('button');
    cont.className = 'btn';
    cont.type = 'button';
    cont.id = 'continue';
    cont.textContent = '▶　つづきから';
    const anew = document.createElement('button');
    anew.className = 'btn ghost ch2-small';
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
      // as it is now: another tab may have gone on with it since this page was opened
      const now = readSave();
      void continueGame(now && hasProgress(now) ? now : (saveCur.save = saved));
    });
    anew.addEventListener('click', () => {
      row.hidden = true;
      D.confirmNew.hidden = false;
      D.confirmNo.focus();
    });
    D.confirmNo.addEventListener('click', () => {
      D.confirmNew.hidden = true;
      row.hidden = false;
      anew.focus();
    });
    D.confirmYes.addEventListener('click', () => {
      D.confirmNew.hidden = true;
      settle();
      clearSave();
      start();
    });
  }
  D.start.addEventListener('click', start);
  // Enter is the large button, also when no button has the focus yet: the hidden ones of the game come first by Tab
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || D.cold.hidden || !D.confirmNew.hidden || document.activeElement instanceof HTMLButtonElement) return;
    e.preventDefault();
    [...D.cold.querySelectorAll<HTMLButtonElement>('.btn')].find((b) => b.offsetWidth)?.click();
  });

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
    maxStep: 0.25, // longest real time one frame may count for (s); gallery.mjs lowers it to catch short poses
    op: () => OP,
    startP4: () => (shipPose(3), startPuzzle(4)), // a jump: she stands as the parts before have left her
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
    startP3: () => (shipPose(2), startPuzzle(3)), // a jump: she stands as the parts before have left her
    shadowTip: (t: number) => shadowTip(sunAt(t)),
    rabbit: () => RABBIT,
    pumpAt: () => ({ ...PUMP_HOME }),
    hop: () => {
      B.ground = false;
      B.vy = 0.6;
      B.pos.y = heightAt(B.pos.x, B.pos.z) + 1.6;
    },
    t2: () => T2,
    startP2: () => (shipPose(1), startPuzzle(2)), // a jump: she stands as the parts before have left her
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

  ready = warmUp(scene, camera).then(() => {
    last = performance.now();
    requestAnimationFrame(frame);
  });
}
