// What is left of the pictures on Mira's screen at every moment while she loses them. Pure numbers; world/memory-loss.ts paints them.
import { LOSS } from '../config/memory';
import { clamp01, smooth } from '../core/math';

const N = LOSS.pictures.length;
/** What stands on the screen, `t` s after the blow: which picture, how much of it is noise, how far it has slipped upwards (1: gone round once), how much of it is there from the top, how bright. */
export function screenAt(t: number): { pic: number; noise: number; slip: number; whole: number; light: number } | null {
  if (t < LOSS.pictures[0] || t >= LOSS.dark) return null;
  let pic = 0;
  while (pic < N - 1 && t >= LOSS.pictures[pic + 1]!) pic++;
  const from = LOSS.pictures[pic]!, to = LOSS.pictures[pic + 1] ?? LOSS.slips, last = pic === N - 1;
  const come = 1 - smooth(0, pic ? 0.07 : 0.16, t - from), go = pic ? 0.09 : 0.34; // the first one goes slowly: that noise the player knows
  if (t < LOSS.slips) return { pic, noise: Math.max(0.8 * come, last ? 0 : 0.92 * smooth(to - go, to, t)), slip: 0, whole: 1, light: 1 };
  let c = -1;
  while (c < LOSS.catches.length - 1 && t >= LOSS.catches[c + 1]![0]) c++;
  const [at, whole, light] = c < 0 ? [LOSS.slips, 1, 1] : LOSS.catches[c]!, next = LOSS.catches[c + 1]?.[0] ?? LOSS.dark, u = clamp01((t - at) / (next - at));
  // she has it for a moment, and it slips again, faster each time
  const held = c < 0 ? 0 : 0.5, slip = Math.max(0, (u - held) / (1 - held)) ** 1.7;
  return { pic, noise: 0.12 + 0.16 * (c + 1) + 0.55 * slip, slip: slip * 0.85, whole, light: light * (1 - 0.45 * slip) };
}
