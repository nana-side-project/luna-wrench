// Turns what Bolt is doing into sound: his steps, the torch, a crackle for every spark flash, and now and then a small
// round murmur when he sets off or turns. When he stands still, nothing sounds.
import { FILINGS } from '../config/tuning';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { hintState } from '../game/hints';
import { G, S } from '../game/state';
import { arc } from '../fx/weld';
import { FLASH, flash } from '../render/renderer';
import { inShadow } from '../world/terrain';
import { Attention, sayAgain, unsaid } from './repeat';
import { cue, prepareVoice, setWeld } from './sfx';

/** Closer to the rocket than this (m) the ground sounds different. */
const NEAR_ROCKET = 5.2;
/** Seconds between murmurs, at least and at most. */
const QUIET = [9, 22] as const;

const attention = new Attention();
let inputs = 0;
let clock = 0, lastStep = -1, nextMurmur = 6, wasMoving = false, face = 0, turned = 0, lastFlash = 0;

/** A boot came down (boltHooks.onStep): x, z in metres, side +1 for his left. */
export function stepSound(x: number, z: number, side: number): void {
  if (!B.ground || B.lie > 0.1 || clock - lastStep < 0.09) return;
  lastStep = clock;
  const level = (0.45 + 0.55 * Math.min(1, B.moveAmt)) * (B.moveAmt < 0.08 ? 0.6 : 1);
  const on = Math.hypot(x, z) < NEAR_ROCKET ? 'stepMetal' : inShadow(x, z) ? 'stepFrost' : side > 0 ? 'stepL' : 'stepR';
  cue(on, { level, pan: side > 0 ? -0.1 : 0.1 });
}

const saidIron = unsaid();
/** Iron grains stand up round his boot: a whisper, now and then, softer while he walks on over the dark sand. */
export function ironSound(): void {
  if (clock - saidIron.at < FILINGS.soundGap) return;
  cue('ironStir', { level: sayAgain(saidIron, 0, clock, 0.4, 0, 5) });
}

/** Bolt touched down after a jump: the landing sound stands for that moment's steps. */
export function landSound(impact: number): void {
  lastStep = clock + 0.06;
  cue('land', { level: Math.min(1, 0.45 + impact * 0.2) });
}

/**
 * A repeating signal (puzzle 1's ping, puzzle 2's beep) is due: how loud it may be, 0 for not this time. Once Bolt and the view
 * have stood still for a while it only reminds softly every few seconds, so that standing on the Moon is almost silent; the
 * first step, hop, turn or key brings it back. insist: it is new or being explained, and goes on.
 */
export const signalDue = (insist: boolean): number => attention.due(insist);

/** Per frame. dt: the physics step, rdt: real time. */
export function followBolt(dt: number, rdt: number): void {
  if (dt <= 0) return;
  clock += dt;
  const d = Math.atan2(Math.sin(B.face - face), Math.cos(B.face - face));
  face = B.face;
  turned = turned * Math.exp(-dt / 0.4) + Math.abs(d);
  const moving = B.moveAmt > 0.25;
  attention.tick(rdt, B.pos.x, B.pos.z, cam.yaw, cam.fp ? cam.fpPitch : cam.pitch, !B.ground || hintState.inputs !== inputs);
  inputs = hintState.inputs;
  // the part in his hands will mend her voice: have the next one ready before she uses it
  prepareVoice(G.mlv, S.found ? Math.min(3, G.mlv + 1) : G.mlv);
  if (clock > nextMurmur && !G.speaking && B.ground && B.lie < 0.1 && ((moving && !wasMoving) || turned > 1.6)) {
    cue('murmur');
    nextMurmur = clock + QUIET[0] + Math.random() * (QUIET[1] - QUIET[0]);
  }
  wasMoving = moving;

  // the torch is heard for as long as its arc is seen; a wrench strike throws a burst of its own
  const welding = arc.level > 0.02, bright = flash.intensity / FLASH.strike;
  setWeld(welding ? arc.level : 0);
  if (!welding && G.holdKind !== 'install' && bright > 0.5 && bright > lastFlash + 0.15) cue('spark', { level: Math.min(1, bright) });
  lastFlash = bright;
}
