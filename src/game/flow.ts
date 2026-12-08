// The chapter's flow: the puzzle registry and current part, the goal text, installing a part, the reward screen
// and its continue button, the end card, restarting, and restoring a saved game.
import { V } from '../core/three-helpers';
import { rad } from '../core/math';
import { heightAt } from '../world/terrain';
import { RABBIT, SKIP_START, azOf } from '../world/layout';
import { applyPower, resetIgnite } from '../world/rocket';
import { aimLamp } from '../world/lamp';
import { setSun } from '../world/sky';
import { camera, setShadowReach } from '../render/renderer';
import { resetHoles, resetPrints } from '../fx/ground-marks';
import { B, boltHooks, carryAnchor } from '../actors/bolt';
import { cam } from '../camera/state';
import { D } from '../ui/dom';
import { ghost, showPhoto } from '../ui/cards';
import { goalSource, renderGoal, type Goal } from '../ui/hud';
import { showEnd, showReward } from '../ui/overlays';
import { touch } from '../input/controls';
import { opCtl } from '../story/timing';
import { primeOpening } from '../story/opening';
import { p1 } from '../puzzles/p1-photo';
import { p2 } from '../puzzles/p2-signal';
import { p3 } from '../puzzles/p3-shadow';
import { p4 } from '../puzzles/p4-words';
import type { Part, Puzzle, SaveData } from './puzzle';
import { clearSave, saveGame, stateOf } from './save';
import { G, OP, S, resetState } from './state';

/** Every puzzle of the chapter, in order of play. New puzzles are added here. */
export const PUZZLES: Puzzle[] = [p1, p2, p3, p4];

export const curPuzzle = (): Puzzle => PUZZLES[Math.max(0, Math.min(PUZZLES.length - 1, S.p - 1))];
export const curPart = (): Part => curPuzzle().part();

function goal(): Goal {
  const nm = curPart().name;
  if (S.carry) return { t: `${nm}をロケットへ運ぶ`, p: 'ロケットのそばで E を長押しすると取り付けられる' };
  if (S.found) return { t: `${nm}を見つけた`, p: '' };
  return curPuzzle().goal();
}

/** Save now (with the current puzzle's extras). */
export function autosave(): void {
  saveGame(curPuzzle().save?.());
}

/** Per-frame puzzle logic. */
export function updatePuzzle(rdt: number, now: number): void {
  if (!S.opened || S.done) return;
  curPuzzle().update(rdt, now);
}

/** The part is in: (puzzle 4: the test fire), then the reward. */
export function finishInstall(): void {
  S.phase = 'reward';
  G.holdKind = null;
  S.carry = false;
  if (B.carryMesh) {
    const m = B.carryMesh.m;
    if (m.parent) m.parent.remove(m);
    B.carryMesh = null;
  }
  autosave();
  const P = curPuzzle();
  if (P.install) void P.install().then(() => reward());
  else void reward();
}

export function reward(): Promise<void> {
  S.phase = 'reward';
  return showReward(curPuzzle().reward);
}

/** "続ける" on the reward screen: the next puzzle, or the end card. */
function onContinue(): void {
  D.reward.hidden = true;
  const next = PUZZLES[S.p];
  if (next && S.p < PUZZLES.length) {
    next.start();
    autosave();
    return;
  }
  S.done = true;
  S.phase = 'end';
  G.mlv = 3;
  D.sig.hidden = true;
  D.clock.hidden = true;
  D.words.hidden = true;
  showEnd(S);
  autosave();
}

/** Start the chapter again, from the opening or straight from puzzle 1. */
export function resetGame(withOpening: boolean): void {
  D.end.hidden = true;
  clearSave();
  resetState();
  G.mlv = 0;
  setSun(0);
  setShadowReach(false);
  PUZZLES.forEach((p) => p.reset());
  resetIgnite();
  OP.cineCam = null;
  B.carryMesh = null;
  aimLamp(null);
  D.sig.hidden = true;
  resetPrints();
  resetHoles();
  G.farDigs = 0;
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

/**
 * Continue a saved game (the prototype's boot(data)). The world was primed for the opening, so the opening's
 * camera and pose are undone first.
 */
export function restoreGame(data: SaveData): void {
  resetState(stateOf(data));
  if (data.B) B.pos.set(data.B.x, data.B.y, data.B.z);
  if (['reward', 'op', 'cold', 'cine'].includes(S.phase)) S.phase = S.done ? 'end' : 'play';
  S.t0 = performance.now() - (data.el || 0) * 1000;
  S.opened = true;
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
  if (S.p === 1) p1.restore(data);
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
  if (S.done) showEnd(S);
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

export function initFlow(): void {
  goalSource.get = goal;
  boltHooks.onCarryStart = renderGoal;
  D.rwNext.addEventListener('click', onContinue);
  D.again.addEventListener('click', () => resetGame(false));
  D.againOp.addEventListener('click', () => resetGame(true));
  window.addEventListener('pagehide', autosave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autosave();
  });
}
