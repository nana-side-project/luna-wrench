// How long the action button has to be held (real seconds). The one place that knows: interact.ts asks here for every hold.
// Pure; the numbers are HOLDS in config/line.ts. (Fitting a part is no hold: one press, and story/mending.ts.)
import { HOLDS } from '../config/line';
import { tools } from './tools';

/** Scoops of dark sand in this press: he gets into it. */
let scoops = 0;
export const newPress = (): void => void (scoops = 0);
export const scooped = (): void => void scoops++;

/** Seconds for digging, now. iron: dark sand lies under his hand. */
export function needOf(iron = false): number {
  return HOLDS.teeth[Math.min(tools.lv.teeth, HOLDS.teeth.length - 1)]! * (iron ? HOLDS.dark[Math.min(scoops, HOLDS.dark.length - 1)]! : HOLDS.pale);
}
/** ... and for handing in n grains of a back that holds cap; slow: the hand-ins of the line. */
export function giveSecs(n: number, cap: number, slow = false): number {
  const [little, full] = HOLDS.give;
  return slow ? full : little + (full - little) * Math.min(1, n / Math.max(1, cap));
}
