// Turns what Bolt is doing into sound every frame: motor whine from his movement, the arc while he installs or
// repairs, a crackle for every spark flash.
import { B } from '../actors/bolt';
import { G } from '../game/state';
import { FLASH, flash } from '../render/renderer';
import { setServo, setWeld, sparkBurst } from './ambience';

let servo = 0, face = 0, lastFlash = 0;

export function followBolt(dt: number): void {
  if (dt <= 0) return;
  const turn = Math.abs(Math.atan2(Math.sin(B.face - face), Math.cos(B.face - face))) / dt;
  face = B.face;
  const working = G.holdKind === 'install' || G.repairing > 0;
  const want = Math.min(1, (B.ground ? 0.5 : 0.12) * B.moveAmt + Math.min(0.35, turn * 0.05) + (G.holdKind === 'dig' ? 0.45 : working ? 0.3 : 0));
  servo += (want - servo) * Math.min(1, dt * 9);
  setServo(servo < 0.02 ? 0 : servo);
  const bright = flash.intensity / FLASH.strike;
  setWeld(working, 0.55 + 0.45 * Math.min(1, bright));
  if (bright > 0.5 && bright > lastFlash + 0.15) sparkBurst(bright); // a burst, not the arc's own flicker (below 0.5)
  lastFlash = bright;
}
