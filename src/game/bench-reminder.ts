// The faint 「作業台で強化する」 for whoever has forgotten the workbench. Pure: the caller says each frame how things are.
// Only while something can be made and the bench stays closed; REMIND.first seconds until the first, REMIND.again until
// each one after it. Opening the bench begins everything anew.
import { REMIND } from '../config/tools';

export interface Reminder {
  /** s counted since the last one, or since the beginning */
  t: number;
  /** how often it has shown itself since the bench was last open */
  n: number;
  /** s for which it still shows (0: not there) */
  show: number;
}
export const newReminder = (): Reminder => ({ t: 0, n: 0, show: 0 });
export function resetReminder(r: Reminder): void {
  Object.assign(r, newReminder());
}
/**
 * dt: real seconds of play. counts: this time counts (between two puzzles, no movie, no pause); can: something on the
 * bench can be made. While it shows and the time does not count, it goes away; when nothing can be made any more, the
 * clock begins anew as well. Returns whether it shows.
 */
export function stepReminder(r: Reminder, dt: number, counts: boolean, can: boolean): boolean {
  if (!can) resetReminder(r);
  else if (!counts) r.show = 0;
  else if (r.show > 0) r.show = Math.max(0, r.show - dt);
  else if ((r.t += dt) >= (r.n ? REMIND.again : REMIND.first)) Object.assign(r, { t: 0, n: r.n + 1, show: REMIND.shown });
  return r.show > 0;
}
