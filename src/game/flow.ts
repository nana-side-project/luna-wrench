// The game's flow: chapter 1's puzzle registry and current part, the goal text, installing a part, the reward
// screen and its continue button, the end card (or, when a chapter 2 is registered, the hand-off to it), restarting,
// and continuing a saved game (save v2: chapter 1 from its own snapshot, later chapters through game/chapters.ts).
import { CARDS_CH2, GATHER, OLD_TRACKS, SAVE_V2 } from '../config/tuning';
import { V } from '../core/three-helpers';
import { rad } from '../core/math';
import { heightAt } from '../world/terrain';
import { RABBIT, SKIP_START, azOf } from '../world/layout';
import { applyPower, resetIgnite, setRepaired } from '../world/rocket';
import { sweepTracks } from '../world/old-tracks';
import { shipPose } from '../world/ship-pose';
import type { ShipStage } from '../config/ship';
import { mend, mending } from '../story/mending';
import { aimLamp } from '../world/lamp';
import { gameTau, setSun } from '../world/sky';
import { camera, setShadowReach } from '../render/renderer';
import { resetHoles, resetPrints } from '../fx/ground-marks';
import { B, boltHooks, carryAnchor } from '../actors/bolt';
import { cam } from '../camera/state';
import { D } from '../ui/dom';
import { ghost, showPhoto } from '../ui/cards';
import { glowGoal, goalSource, renderGoal, type Goal } from '../ui/hud';
import { showEnd, showReward } from '../ui/overlays';
import { fadeFromDark } from '../ui/ability';
import { resetChecklist, setChecklist, type ChecklistRow } from '../ui/checklist';
import { resetVoice, sayStory } from '../ui/mira-voice';
import { dropLines } from '../ui/text';
import { clearWords, loadWords, wordsData } from '../ui/words';
import { resetWidget, widgetOwner } from '../ui/widget';
import { cueMusic, hushMusic } from '../audio/music';
import { audio, hush } from '../audio/sfx';
import { touch } from '../input/controls';
import { opCtl, pdelay } from '../story/timing';
import { endShot } from '../story/first-word';
import { primeOpening } from '../story/opening';
import { checkpoint, seen, seqState, started } from '../story/sequencer';
import { dropRecap } from '../story/movies';
import { p1 } from '../puzzles/p1-photo';
import { p2 } from '../puzzles/p2-signal';
import { p3 } from '../puzzles/p3-shadow';
import { p4 } from '../puzzles/p4-words';
import { lampAt } from '../puzzles/last-hint';
import { goingOn } from './lost';
import { resetSight } from '../ui/sight';
import { veil } from '../ui/movie-ui';
import { fitted, mendCh1 } from './ch1-save';
import { gatherScene, gatherText, gathering, initGather, leadStep, resetGather, saveGround } from './gather';
import { initLine, lineHooks, resumeLine, startLine } from './line';
import { linedOf } from './line-rules';
import { patch, settlePlates } from './patching';
import { fuelAfterFire, keepFuel, resetFuel } from './fuel';
import { notSpent } from './iron';
import type { ChapterPuzzle, Part, Puzzle, SaveData, StartHow } from './puzzle';
import { madeCount } from './tools';
import {
  CH1_KEYS,
  applyParts,
  applySave,
  clearSave,
  dropArms,
  flushSave,
  normalizeV2,
  registerSave,
  registerSaveExt,
  requestSave,
  restoreSpot,
  safe,
  saveCur,
  saveHooks,
  type PuzzleSave,
  type SaveV2,
} from './save';
import {
  CH,
  activePuzzles,
  chapterText,
  currentChapter,
  enterChapter,
  findPuzzle,
  getChapter,
  hasChapter,
  inLaterChapter,
  onChapterEvent,
  puzzleState,
  recapLine,
  resetChapters,
  restoreChapter,
  savePuzzles,
} from './chapters';
import { hasHints, hintState, resetHints } from './hints';
import { greeting } from './names';
import { speechReset } from '../story/speech';
import { clearFilings } from '../fx/filings';
import { lookThere, stepLookThere } from '../puzzles/common';
import { resetWindows } from '../world/mira-lights';
import { turnDish } from '../world/dish';
import { encodeTrail, loadTrail, resetTrail } from './trail';
import { G, OP, PAUSE, S, SETTINGS, fresh, isPaused, reduced, resetState, setPaused, type GameState } from './state';

/** Every puzzle of the chapter, in order of play. New puzzles are added here. */
export const PUZZLES: Puzzle[] = [p1, p2, p3, p4];

export const curPuzzle = (): Puzzle => PUZZLES[Math.max(0, Math.min(PUZZLES.length - 1, S.p - 1))];
export const curPart = (): Part => curPuzzle().part();

function goal(): Goal {
  if (inLaterChapter()) return laterGoal();
  if (gathering()) {
    // the one thing to do now stands under it
    const step = leadStep();
    return { ...gatherText.goal, lead: step ? gatherText.lead[step] : undefined };
  }
  const nm = curPart().name;
  if (S.carry) return { t: `${nm}をロケットへ運ぶ`, p: 'ロケットのそばで E を押すと、取り付けられる' };
  if (S.found) return { t: `${nm}を見つけた`, p: '' };
  return curPuzzle().goal();
}

/**
 * Chapter 2 on, the goal panel shows: a playable shot's goal, else the widget owner's goal, else the chapter's own
 * goal (between puzzles), else the first active puzzle's.
 */
function laterGoal(): Goal {
  if (seqState.goal) return seqState.goal;
  const ow = widgetOwner();
  const own = ow ? findPuzzle(ow) : undefined;
  if (own && puzzleState(own.key) === 'active') return own.goal();
  const cg = currentChapter()?.goal?.();
  if (cg) return cg;
  const a = activePuzzles();
  return a.length ? a[0].goal() : { t: '', p: '' };
}

/** The puzzle 「？ ミラに聞く」 asks about: the widget owner, else the first active puzzle with a hint ladder. */
export function hintTarget(): string | null {
  const ow = widgetOwner();
  if (ow && hasHints(ow)) return ow;
  for (const p of activePuzzles()) if (hasHints(p.key)) return p.key;
  return null;
}

/* ---------- save (v2) ---------- */

/** Chapter 1's playing time so far (s), not counting a pause in progress (S.t0 moves on when a pause ends). */
function ch1Elapsed(): number {
  const now = performance.now();
  return (now - S.t0 - (isPaused() ? now - PAUSE.since : 0)) / 1000;
}

/** Chapter 1's snapshot (exactly the v1 save format: GameState + B, el, tau, rw, extra). */
function ch1Snapshot(): SaveData {
  const at = mending.ground ?? B.pos; // while he hangs on the ship or flies, the save has him on the ground
  return {
    ...(JSON.parse(JSON.stringify(S)) as GameState),
    carry: S.carry && !(mending.on && S.phase === 'cine'), // the press has decided it: the part is on her
    B: { x: at.x, y: at.y, z: at.z },
    el: ch1Elapsed(),
    tau: gameTau(),
    rw: (S.phase === 'reward' || S.phase === 'cine') && !S.done,
    extra: curPuzzle().save?.(),
  };
}
/**
 * autosave() takes the snapshot at that moment (as v1 did); the write follows within 0.5 s. final / puzzles: chapter
 * 1's last snapshot and puzzle states, kept from the hand-off on (the save's ch1 and its c1-* puzzles stay "done").
 */
const ch1 = { pending: null as SaveData | null, final: null as SaveData | null, puzzles: null as Record<string, PuzzleSave> | null };

/** Save soon (chapter 1: a snapshot of this moment, with the current puzzle's extras). */
export function autosave(): void {
  if (!inLaterChapter() && S.opened) ch1.pending = ch1Snapshot();
  requestSave();
}

/** Leaving the page: write at once, with a fresh snapshot. */
function saveOnLeave(): void {
  ch1.pending = null;
  flushSave();
  saveGround();
}

function ch1Puzzles(prev: Record<string, PuzzleSave>): Record<string, PuzzleSave> {
  const out = { ...prev };
  CH1_KEYS.forEach((k, i) => {
    const n = i + 1, time = S.times[i] || 0;
    const state = S.done || n < S.p ? 'solved' : n === S.p && !S.gather ? 'active' : 'locked';
    out[k] = { ...(prev[k] || { flags: {}, hintStep: 0, hintClock: 0 }), state, time };
  });
  return out;
}

/** The parts of the save the game itself owns (other systems and content register theirs). */
function registerSaves(): void {
  registerSave('chapter', { save: () => CH.current });
  registerSave('ch1', {
    save: () => {
      if (inLaterChapter()) return ch1.final ?? undefined;
      if (!S.opened || (seqState.id && seqState.again)) return undefined; // a movie watched again: the snapshot from before it stands
      const snap = ch1.pending ?? ch1Snapshot();
      ch1.pending = null;
      return snap;
    },
  });
  registerSave('tau', {
    save: () => (seqState.id && seqState.again ? undefined : gameTau()),
    load: (v) => setSun(v), // applySave() runs only when a later chapter resumes (chapter 1 has its snapshot)
  });
  registerSave('bolt', {
    save: () => {
      if (seqState.id && seqState.again) return undefined; // a memory stands him elsewhere: where he was before it holds
      const at = mending.ground ?? B.pos, cur = { x: at.x, z: at.z, face: B.face };
      if (!inLaterChapter()) return cur;
      // in a cinematic (a flashback may stand Bolt somewhere else): the newest safe spot from before it
      const last = seqState.id ? safe.spots[safe.spots.length - 1] : undefined;
      if (last) return { x: last.x, z: last.z, face: last.face };
      // in the air, on ice or mid-carry: the nearest safe spot (7.3)
      const ok = B.ground && !B.carryMesh && safe.isSafe(cur.x, cur.z);
      return restoreSpot(cur, ok);
    },
  });
  registerSave('trail', { save: () => encodeTrail() });
  registerSave('puzzles', {
    save: () => {
      if (seqState.id && seqState.again) return undefined;
      const prev = saveCur.save?.puzzles ?? {};
      if (S.opened && !inLaterChapter()) return savePuzzles(ch1Puzzles(prev));
      return savePuzzles(ch1.puzzles ? { ...prev, ...ch1.puzzles } : prev);
    },
  });
  registerSave('stats', {
    save: () => {
      const times: Record<string, number> = { ...(saveCur.save?.stats.times ?? {}) };
      CH1_KEYS.forEach((k, i) => {
        if (S.times[i]) times[k] = S.times[i];
      });
      for (const k in CH.times) if (CH.times[k] > 0) times[k] = CH.times[k];
      return { times, talks: talkCount(), lastPlayed: Date.now() };
    },
  });
  keepFuel();
  registerSaveExt('talks', {
    save: () => hintState.talks,
    load: (v) => {
      hintState.talks = typeof v === 'number' ? v : 0;
    },
  });
  registerSaveExt('words', { save: wordsData, load: loadWords });
  registerSaveExt('checklist', {
    save: () => (checklistFor.keys ? { keys: [...checklistFor.keys], title: checklistFor.title ?? null } : null),
    load: (v) => {
      const c = v as { keys: string[]; title: string | null } | null;
      checklistFor.keys = c && Array.isArray(c.keys) ? [...c.keys] : null;
      checklistFor.title = c && c.title ? c.title : undefined;
    },
  });
  saveHooks.canWrite = () => S.opened || inLaterChapter();
  saveHooks.settings = () => ({
    hintSpeed: SETTINGS.hintSpeed,
    muted: audio.muted,
    firstPerson: cam.fp,
    reducedMotion: SETTINGS.reducedMotion,
    camSpeed: SETTINGS.camSpeed,
  });
}

/** 「ミラと話した回数」: chapter 1's count (its end card's number) plus every ask and automatic hint since. */
export const talkCount = (): number => (S.hints || 0) + hintState.talks;

/* ---------- the checklist (chapter 2 on) ---------- */

/** Which puzzles the checklist card lists (null hides it). Rows follow the puzzles' states. */
export const checklistFor = { keys: null as string[] | null, title: undefined as string | undefined };

/** Show the checklist for these puzzles (their `checklist` labels), or hide it with null. */
export function showChecklist(keys: string[] | null, title?: string): void {
  checklistFor.keys = keys ? [...keys] : null;
  checklistFor.title = title;
  refreshChecklist();
  requestSave();
}

const rowsBuf: ChecklistRow[] = [];
export function refreshChecklist(): void {
  if (!checklistFor.keys || !inLaterChapter()) {
    setChecklist(null);
    return;
  }
  rowsBuf.length = 0;
  for (const k of checklistFor.keys) {
    const p: ChapterPuzzle | undefined = findPuzzle(k);
    if (!p || !p.checklist) continue;
    rowsBuf.push({ key: k, label: p.checklist.label, sub: p.checklist.sub, done: puzzleState(k) === 'solved' });
  }
  setChecklist(rowsBuf, checklistFor.title);
}

/** Per-frame puzzle logic. */
export function updatePuzzle(rdt: number, now: number): void {
  if (!S.opened || S.done || S.gather || seqState.movie) return; // behind a movie the puzzle stands still, and in the first iron there is none
  curPuzzle().update(rdt, now);
  stepLookThere(rdt);
}

/** The part goes from his hands onto the ship (the test fire needs the igniter in place). */
function seatPart(): void {
  S.carry = false;
  if (B.carryMesh) {
    const m = B.carryMesh.m;
    if (m.parent) m.parent.remove(m);
    B.carryMesh = null;
  }
  setRepaired(S.p);
  autosave(); // as fitted: whoever closes the page now finds her mended, with the reward
}
/**
 * The press on the button: he mends the ship with the part by hand (story/mending.ts; the save is made when it sits); puzzle 4: the
 * test fire; then the reward.
 */
export async function finishInstall(): Promise<void> {
  dropLines(); // whatever she still had to say about the search is behind them
  G.holdKind = null;
  const P = curPuzzle(), n = S.p;
  if (!(await mend(n as 1 | 2 | 3 | 4, seatPart))) return; // the game was started again meanwhile
  S.phase = 'reward';
  await P.install?.();
  await reward();
}

/** Mira's lines first; when she has said them and what came back stands there, the piano takes over. */
export async function reward(): Promise<void> {
  S.phase = 'reward';
  await showReward(curPuzzle().reward);
  if (S.phase === 'reward') cueMusic('reward', S.p); // Mira's motif, one note longer with every part
}

/** The chapter's end card, with her lullaby. */
function endCard(): void {
  showEnd(S);
  cueMusic('end');
}

/**
 * What the story puts between a puzzle's reward and what comes next (story/movies, wired by main.ts): a promise that ends
 * when it is over, or null for nothing. It never rejects.
 */
export const betweenHooks = { play: (_after: number): Promise<void> | null => null };
const between = { on: false };
/** The first iron, in line, begins, once the pump is on her and the movie over (game/line.ts). S.p counts the next puzzle from now on. */
export function startGather(): void {
  Object.assign(S, { p: 2, gather: true, lined: 0, matched: false, found: false, carry: false, heard: false, waiting: false, hintLv: 0, talkN: 0, held: 0, heldM: 0, t0: performance.now() });
  goingOn();
  S.phase = 'play';
  gatherScene();
  dishFollows();
  aimLamp(null);
  startLine();
  renderGoal();
  D.canvas.focus();
  autosave();
}
/** Puzzle n (2 to 4) begins, whatever was before. how: out of the first iron, or by itself. */
export function startPuzzle(n: number, how: StartHow = {}): void {
  Object.assign(S, { p: n, gather: false, held: 0, heldM: 0 });
  goingOn();
  gatherScene();
  if (S.lined) patch(); // the plates that are on their way to the tear fly on
  else {
    S.lined = 2; // a leap over the line
    settlePlates();
  }
  PUZZLES[n - 1]!.start(how);
  dishFollows();
  autosave();
}
lineHooks.done = () => startPuzzle(2, { fromLine: true });
/** The mended antenna looks at the Earth from puzzle 3 on. */
export function dishFollows(): void {
  turnDish(S.p > 2 || S.done ? 1 : 0);
}

/**
 * "続ける" on the reward screen: a short movie if the story has one here, then the first iron (after puzzle 1) or the next
 * puzzle by itself; after the last one chapter 2 if it is registered, else the end card. A page closed during the movie comes back to the reward (rw in ch1Snapshot).
 */
function onContinue(): void {
  if (between.on) return;
  if (S.p < PUZZLES.length) {
    const movie = betweenHooks.play(S.p);
    D.reward.hidden = true;
    // what follows is set up while the picture is dark; where the story has no movie, a breath of it stands between her words and the plain
    const next = (light: number): void => {
      if (S.p === 1) return startGather(); // it has a dark of its own
      veil(1, 0);
      startPuzzle(S.p + 1);
      veil(0, light);
    };
    if (!movie) return next(GATHER.noMovie);
    between.on = true;
    void movie.finally(() => {
      between.on = false;
      next(GATHER.light);
    });
    return;
  }
  if (hasChapter(2)) {
    if (!handing.on) void handOff();
    return;
  }
  D.reward.hidden = true;
  S.done = true;
  S.phase = 'end';
  G.mlv = 3;
  D.sig.hidden = true;
  D.clock.hidden = true;
  D.words.hidden = true;
  endCard();
  autosave();
}

/** T-1: the reward screen fades out over 0.6 s (at once with reduced motion), in the test fire's camera. */
async function fadeOutReward(): Promise<void> {
  const el = D.reward;
  if (el.hidden) return;
  el.style.pointerEvents = 'none';
  if (!reduced()) {
    el.style.transition = `opacity ${CARDS_CH2.rewardFade}ms ease`;
    el.style.opacity = '0';
    await pdelay(CARDS_CH2.rewardFade, CARDS_CH2.rewardFade);
  }
  el.hidden = true;
  el.style.transition = el.style.opacity = el.style.pointerEvents = '';
}
const handing = { on: false };

/**
 * Chapter 1 is over (the test fire's reward was dismissed) and a chapter 2 is registered: instead of the end card,
 * chapter 2 begins (its T cinematic) while the reward screen fades out. Saved at once as 「第1章クリア」 (chapter 2,
 * no checkpoint: resume at T-1), with chapter 1's puzzles all solved.
 */
export async function handOff(): Promise<void> {
  handing.on = true;
  const fade = fadeOutReward();
  D.end.hidden = true;
  S.done = true;
  S.phase = 'cine';
  G.mlv = 3;
  fuelAfterFire();
  G.holdKind = null;
  D.sig.hidden = true;
  D.clock.hidden = true;
  D.words.hidden = true;
  D.photo.hidden = true;
  D.photo.classList.remove('big');
  ch1.final = ch1Snapshot();
  ch1.puzzles = {};
  const all = ch1Puzzles(saveCur.save?.puzzles ?? {});
  for (const k of CH1_KEYS) ch1.puzzles[k] = all[k];
  try {
    await enterChapter(2);
    refreshChecklist();
    renderGoal();
    await fade;
  } finally {
    handing.on = false;
  }
}

/** Forget every chapter-2-or-later system's state (a new game). */
function resetLater(): void {
  resetHints();
  resetChapters();
  resetTrail();
  resetWidget();
  resetChecklist();
  resetVoice();
  clearWords();
  resetSight();
  seen.clear();
  started.clear();
  checkpoint.id = '';
  checklistFor.keys = null;
  checklistFor.title = undefined;
  resetGather();
  resetFuel();
  ch1.pending = ch1.final = ch1.puzzles = null;
  safe.spots.length = 0;
}

/** Start the chapter again, from the opening or straight from puzzle 1. */
export function resetGame(withOpening: boolean): void {
  D.end.hidden = true;
  hush();
  hushMusic();
  dropLines();
  dropRecap();
  clearSave();
  resetLater();
  goingOn();
  resetState();
  greeting.first = false;
  G.mlv = 0;
  setSun(0);
  setShadowReach(false);
  PUZZLES.forEach((p) => p.reset());
  resetIgnite();
  setRepaired(0);
  shipPose(0);
  dishFollows();
  OP.cineCam = OP.release = null;
  endShot();
  resetWindows();
  speechReset();
  B.carryMesh = null;
  aimLamp(null, true);
  lookThere(null);
  clearFilings();
  D.sig.hidden = true;
  resetPrints();
  resetHoles();
  sweepTracks(0);
  G.farDigs = G.nothings = 0;
  ghost.op = 0;
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  B.strikeT = null;
  B.stumble = 0;
  if (withOpening) {
    opCtl.skip = false;
    primeOpening();
    return;
  }
  S.opened = true;
  S.metRocket = true; // whoever plays again knows her
  S.phase = 'play';
  S.t0 = performance.now();
  B.pos.set(SKIP_START.x, 0, SKIP_START.z);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  B.face = Math.atan2(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z);
  B.lie = B.lieTarget = 0;
  cam.fp = false;
  cam.fpPitch = 0.06;
  cam.yaw = -rad(azOf(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z));
  cam.pitch = 0.18;
  cam.dist = 8;
  D.stage.classList.remove('op');
  D.lids.classList.add('open');
  D.cold.hidden = true;
  applyPower(1);
  showPhoto(true);
  D.keys.hidden = touch.mode;
  if (touch.mode) D.touch.hidden = false;
  renderGoal();
  D.canvas.focus();
}

/** Only the GameState fields of a chapter-1 snapshot (drops B, el, tau, rw, extra). */
function stateOf(data: SaveData): Partial<GameState> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(fresh())) if (k in data) out[k] = (data as Record<string, unknown>)[k];
  return out as Partial<GameState>;
}

/**
 * Continue a saved game (the prototype's boot(data)). The world was primed for the opening, so the opening's
 * camera and pose are undone first.
 */
export function restoreGame(raw: SaveData): void {
  const data = mendCh1(raw);
  goingOn();
  resetState(stateOf(data));
  setRepaired(fitted(data)); // rw: installed, reward not yet dismissed
  shipPose(fitted(data) as ShipStage);
  sweepTracks(fitted(data) >= PUZZLES.length ? OLD_TRACKS.swept : 0); // the last part in is the engine lit
  dishFollows();
  if (data.B) B.pos.set(data.B.x, data.B.y, data.B.z);
  if (['reward', 'op', 'cold', 'cine'].includes(S.phase)) S.phase = S.done ? 'end' : 'play';
  S.t0 = performance.now() - (data.el || 0) * 1000;
  S.opened = true;
  S.lined = linedOf(data, madeCount()); // his tools have been read already
  if (!madeCount()) notSpent(); // his tools could not be read: their price is hers again, or he could never make the first one
  settlePlates();
  resetWindows();
  greeting.first = !S.done; // the next line says once more who she is
  // undo primeOpening: back to the prototype's start-of-page pose (its boot never primed the opening on a restore)
  opCtl.skip = true;
  OP.lock = false;
  B.lie = B.lieTarget = 0;
  B.face = Math.PI;
  cam.fp = false;
  cam.fpPitch = 0.1;
  cam.yaw = rad(-15);
  cam.pitch = 0.26;
  cam.dist = 7.5;
  D.cold.hidden = true;
  D.lids.classList.add('open');
  D.stage.classList.remove('op');
  applyPower(1);
  showPhoto(false);
  D.keys.hidden = touch.mode;
  if (touch.mode) D.touch.hidden = false;
  if (S.gather) {
    setSun(data.tau || 0);
    if (S.lined) startPuzzle(S.p); // through the line already, or saved in one of the gathering times there once were
    else {
      gatherScene();
      resumeLine();
    }
  } else if (S.p === 1) p1.restore(data);
  else curPuzzle().restore(data);
  // left in the moment a dug-up part floats into Bolt's hands: give it to him
  if (S.found && !S.carry && !data.rw && !S.done) S.carry = true;
  if (S.carry) {
    const P = curPart();
    carryAnchor.add(P.m);
    P.m.visible = true;
    P.m.position.set(0, 0, 0);
    P.m.rotation.set(0, 0, 0);
    P.gl.material.opacity = 0.35;
    B.carryMesh = { m: P.m, gl: P.gl, t: 9, from: V(0, 0, 0) };
  }
  if (lampAt()) aimLamp(lampAt(), true); // the hint was given before the page was closed
  if (S.done && !hasChapter(2)) endCard();
  renderGoal();
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  camera.position.set(B.pos.x - 2, B.pos.y + 3, B.pos.z + 8);
  // saved between a repair and its continue button: show the reward again
  if (data.rw && !S.done) {
    S.found = true;
    S.carry = false;
    const m = curPart().m;
    if (m.parent) m.parent.remove(m); // already installed
    void reward();
  }
  D.canvas.focus();
}

/* ---------- continuing a save ---------- */

const DAY_MS = 24 * 3600 * 1000;

/**
 * 「つづきから」. A chapter-1 save resumes exactly as before, from its snapshot, with no greeting (a finished
 * chapter 1 goes on to chapter 2 when one is registered). A later chapter: the world is set up, every save section
 * is restored, then the greeting (7.3: dark to bright in 1 s, 「……ボルト？　よかった、つながった。」, the chapter's
 * aim after 3+ days away, the recap line; the goal panel glows once) and the chapter's resume().
 */
export async function continueGame(save: SaveV2): Promise<void> {
  loadTrail(save.trail);
  const later = save.chapter >= 2 ? getChapter(save.chapter) : undefined;
  if (!later) {
    if (!save.ch1) {
      resetGame(true);
      return;
    }
    seen.clear();
    started.clear();
    resetGather(fitted(mendCh1(save.ch1))); // a save from before the gathering has nothing of it
    applyParts(save, ['seen'], ['seqStarted', 'words', 'tools', 'iron', 'plates']); // the movies already watched, or begun; what she has said; his tools, then his iron, then the plates it became
    if (save.ch1.done && hasChapter(2)) veil(1, 0); // the next chapter opens it, on its own first picture
    restoreGame(save.ch1);
    if (S.done && hasChapter(2)) void handOff(); // 第1章クリア saved before chapter 2 existed: on to T-1
    return;
  }
  if (later.opens) veil(1, 0); // before anything is drawn: the chapter opens it where he really is
  const s = dropArms(normalizeV2(JSON.parse(JSON.stringify(save))) as SaveV2);
  // chapter 1 is behind: its state stays "done" (its interactions are off), its records stay
  resetState();
  S.opened = true;
  S.done = true;
  S.p = PUZZLES.length;
  setRepaired(PUZZLES.length);
  shipPose(PUZZLES.length as ShipStage);
  sweepTracks(OLD_TRACKS.swept);
  dishFollows();
  S.phase = 'cine';
  if (s.ch1) {
    S.hints = s.ch1.hints || 0;
    if (Array.isArray(s.ch1.times)) S.times = [...s.ch1.times];
  }
  S.t0 = performance.now();
  opCtl.skip = true;
  OP.lock = false;
  OP.cineCam = null;
  resetWindows();
  speechReset();
  G.mlv = 3;
  B.lie = B.lieTarget = 0;
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  B.carryMesh = null;
  B.pos.set(s.bolt.x, heightAt(s.bolt.x, s.bolt.z), s.bolt.z);
  B.face = s.bolt.face;
  cam.fp = !touch.mode && !!s.settings.firstPerson; // on a phone the button for it is gone once he throws
  cam.fpPitch = 0.06;
  cam.yaw = B.face + Math.PI;
  cam.pitch = 0.22;
  cam.dist = 8;
  OP.snap = true;
  D.cold.hidden = true;
  D.end.hidden = true;
  D.lids.classList.add('open');
  D.stage.classList.remove('op');
  applyPower(1);
  D.photo.hidden = true;
  D.photo.classList.remove('big');
  D.sig.hidden = true;
  D.clock.hidden = true;
  D.words.hidden = true;
  D.keys.hidden = touch.mode;
  if (touch.mode) D.touch.hidden = false;
  saveCur.save = s;
  resetGather(PUZZLES.length);
  applySave(s);
  S.lined = s.ch1?.lined || 2;
  settlePlates();
  const ch = restoreChapter(s);
  refreshChecklist();
  renderGoal();
  camera.position.set(B.pos.x - Math.sin(B.face) * 8, B.pos.y + 3, B.pos.z - Math.cos(B.face) * 8);
  D.canvas.focus();
  const recap = recapLine(s);
  if (recap != null) {
    if (!later.opens) void fadeFromDark();
    glowGoal();
    greeting.first = true;
    const lines = [chapterText.resumeFirst];
    if (ch?.aim && s.stats.lastPlayed > 0 && Date.now() - s.stats.lastPlayed >= SAVE_V2.longAwayDays * DAY_MS) lines.push(ch.aim);
    if (recap) lines.push(recap);
    void sayStory(lines.filter((l) => !!l));
  }
  if (S.phase === 'cine') S.phase = 'play';
  await ch?.resume(s);
  requestSave();
}

export function initFlow(): void {
  goalSource.get = goal;
  boltHooks.onCarryStart = renderGoal;
  registerSaves();
  initGather();
  initLine();
  onChapterEvent('changed', () => {
    refreshChecklist();
    renderGoal();
  });
  D.rwNext.addEventListener('click', onContinue);
  D.again.addEventListener('click', () => resetGame(false));
  D.againOp.addEventListener('click', () => resetGame(true));
  window.addEventListener('pagehide', saveOnLeave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveOnLeave();
    // whoever looks away misses nothing: play, every scene and movie, and from chapter 2 on all there is stand still
    setPaused('hidden', document.hidden && (S.phase === 'play' || seqState.id !== null || inLaterChapter()));
  });
}
