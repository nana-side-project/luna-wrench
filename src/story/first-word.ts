// The moment a player learns that the ROCKET speaks: a low view past Bolt up at the whole ship, whose windows light up with
// Mira's first word, one for each syllable. The opening plays it in full (firstWord); who skipped the opening sees the
// same shot, short, the first time he asks the rocket to speak (firstListen).
import { FIRST_WORD as F, OPENING } from '../config/tuning';
import { V } from '../core/three-helpers';
import { cue } from '../audio/sfx';
import { isSilent } from '../audio/voice';
import { B } from '../actors/bolt';
import { cineShot, releaseCine, roundRocket } from '../camera/rig';
import { inLaterChapter } from '../game/chapters';
import { OP, S, playNow, reduced } from '../game/state';
import { hintState } from '../game/hints';
import { joy, keys } from '../input/controls';
import { camera } from '../render/renderer';
import { dimWorld, facing, lightWindows, swellWindows } from '../world/mira-lights';
import { PANES, litSet } from '../world/mira-panes';
import { heightAt } from '../world/terrain';
import { D } from '../ui/dom';
import { clearSub, mline, say } from '../ui/text';
import { opHold, opWait, pdelay, step } from './timing';

/** Past Bolt, from low on the ground, up at the ship: she stands left of the middle, he on the right. */
export function shipShot(): { pos: ReturnType<typeof V>; look: ReturnType<typeof V> } {
  const d = Math.hypot(B.pos.x, B.pos.z) || 1, ux = B.pos.x / d, uz = B.pos.z / d; // from the ship to Bolt
  const rx = uz, rz = -ux; // the viewer's right
  const x = B.pos.x + ux * F.back - rx * F.side, z = B.pos.z + uz * F.back - rz * F.side;
  const y = Math.max(B.pos.y + F.up, heightAt(x, z) + F.clear);
  return { pos: V(x, y, z), look: V(rx * F.lookSide, heightAt(0, 0) + F.lookUp, rz * F.lookSide) };
}
/** The name tag stands out and the band behind the words is darker while the ship is shown speaking (main.css). */
const tagOut = (on: boolean): void => void D.stage.classList.toggle('ship-speaks', on);
/** Go to the shot. Returns how long the move takes (ms): longer when the camera stands on the far side of the ship. */
function goShot(): { cine: NonNullable<typeof OP.cineCam>; ms: number } {
  const { pos, look } = shipShot(), way = Math.abs(roundRocket(camera.position, pos)), ms = Math.round(F.ease + (F.easeMost - F.ease) * Math.min(1, way / Math.PI));
  dimWorld(F.hold, ms / 1000);
  tagOut(true);
  return { cine: cineShot(pos, look, ms), ms: reduced() ? 0 : ms };
}
/** ms: how long the camera takes back to its place behind Bolt. */
function leaveShot(ms: number): void {
  releaseCine(ms);
  dimWorld(1, F.holdBack);
  swellWindows(0, F.holdBack);
  tagOut(false);
}
/** Whatever was going on, it is over (the opening skipped, a new game). */
export function endShot(): void {
  tagOut(false);
}
/**
 * The ship in view for lines that are hers, three windows lit; what comes back ends it (`ms` as in leaveShot). cut: at
 * once, behind the dark; else the camera goes there as at the first word.
 */
export function shipView(cut: boolean): (ms: number) => void {
  let shot: NonNullable<typeof OP.cineCam>;
  if (cut) {
    const { pos, look } = shipShot();
    shot = cineShot(pos, look, 0);
    dimWorld(F.hold, 0);
    tagOut(true);
  } else shot = goShot().cine;
  lightWindows(facing(shot.pos, 3), cut ? 0.01 : 0.4);
  swellWindows(F.floor, cut ? 0 : 0.4);
  return (ms) => {
    if (OP.cineCam !== shot) return; // something else took over
    leaveShot(ms);
    lightWindows(null, 0.6);
  };
}

/** The opening, from the moment the ship has power. Leaves OP.cineCam cleared, three windows lit. */
export async function firstWord(): Promise<void> {
  lightWindows([], 0.01);
  const { cine, ms } = goShot(), three = facing(cine.pos, 3), all = litSet(PANES);
  await step(opWait(ms));
  // the ship draws breath: every window comes on and goes out again
  if (reduced()) {
    lightWindows(all, 0.1);
    await step(opHold(F.reducedOn));
    lightWindows([], 0.1);
  } else {
    swellWindows(1, 0);
    lightWindows(all, F.swellUp / 1000);
    await step(opWait(F.swellUp));
    lightWindows([], F.swellDown / 1000);
    await step(opWait(F.swellDown));
  }
  swellWindows(F.floor, 0);
  await step(opHold(F.dark));
  const word = '……ボ……ル……ト？';
  const onChar = (i: number): void => {
    const n = [...word.slice(0, i + 1)].filter((c) => !isSilent(c)).length;
    lightWindows(three.slice(0, n), F.charFade / 1000);
  };
  await step(say(word, 150, 500, { onChar }));
  B.tilt = 1.6;
  B.blinkT = 0.7;
  cue('oh');
  if (reduced()) await step(opWait(OPENING.afterFirstWord));
  else {
    swellWindows(1, F.breathe / 1000);
    await step(opWait(F.breathe));
    swellWindows(F.floor, F.breathe / 1000);
    await step(opWait(OPENING.afterFirstWord - F.breathe));
  }
  await step(say('……ウシロ……ミテ……', 140, 600));
  clearSub();
  leaveShot(0);
}

/**
 * Puzzle 1, the opening was skipped: the first time Bolt asks the rocket to speak, the view goes to it for a moment. The
 * game goes on meanwhile (S.phase stays 'play', so a page closed now saves nothing odd). It stays until her line has gone;
 * any stick, key or drag gives the view back at once. False when it is not the time for it: then she just speaks.
 */
export function firstListen(talk: () => void): boolean {
  if (S.p !== 1 || S.metRocket || inLaterChapter() || keys.size > 0 || joy.id !== null || OP.cineCam) return false;
  S.metRocket = true;
  const { cine } = goShot();
  lightWindows(facing(cine.pos, 3), 0.4);
  const n = hintState.inputs, over = (): boolean => OP.cineCam !== cine || hintState.inputs !== n || S.phase !== 'play';
  const wait = async (ms: number, more = (): boolean => true): Promise<void> => {
    const t0 = playNow();
    while (playNow() - t0 < ms && more() && !over()) await pdelay(40, 40);
  };
  void (async () => {
    await wait(F.listenLine);
    if (S.phase === 'play') talk();
    await wait(F.listenMost, () => mline.busy);
    if (OP.cineCam !== cine) return; // a restart took over
    leaveShot(F.leave);
    lightWindows(null, 0.6);
  })();
  return true;
}
