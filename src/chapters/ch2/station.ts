// Chapter 2 is played in stations, one after the other (docs/design/ch2-run.md). What every one of them keeps to; no words here.
import { MOVE } from '../../config/tuning';
import { D } from '../../ui/dom';
import { S } from '../../game/state';
import { toast, toastState } from '../../ui/hud';
import { EDGE } from './lines';
import { veil } from '../../ui/movie-ui';
import type { At } from './state';

export { ORDER, type At } from './state';
export type GoalText = { t: string; p: string };

export interface Station {
  readonly at: At;
  /**
   * Play it. The promise ends when the part is over, with everything as the next one finds it. fresh: from its beginning
   * (never take for granted where Bolt stands: from a test address he comes from nowhere); false: go on from what its puzzles
   * have loaded, or from its beginning if they have nothing. It is called with the hour, the gold and the shadows of its part already set.
   */
  enter(fresh: boolean): Promise<void>;
  /** Take back what it has set: buttons, tone, lens, place, gaze, lamp. Safe at any moment (enter() may still be waiting), and twice. */
  leave(): void;
  /** once a frame while it is on (real seconds) */
  update?(rdt: number, now: number): void;
  /** the goal panel; null: hidden */
  goal?(): GoalText | null;
  /** what Mira answers when she is asked and no puzzle has a ladder; null: there is nothing to ask */
  hint?(): string | null;
  /** true: he walks and nothing else goes on, so the crater may be built in small steps */
  calm?(): boolean;
  /** true: he is on to something by himself just now, and the clock of who is lost stands still */
  busy?(): boolean;
  /** it has its own clock for who is lost: the chapter does not bring up 「ミラに聞く」 */
  ownAsk?: boolean;
  /** the next station goes on in its place: leave() waits until that one is left */
  stays?: boolean;
}

/** `requires` of every puzzle here: no such key is ever solved, so a puzzle opens only when its station says activate(key). */
export const BY_STATION = 'c2-by-station';

/** Open the picture. Every station that is played calls it as soon as he stands where he should. Never ask veilNow() first: a fade to black that has only been ordered (no picture is drawn while the page is hidden) still shows 0, and would close it for good. */
export function openPicture(secs = 0.6): void {
  veil(0, secs);
}

/** He runs against the edge of her voice: the `edge` of valleyRules(), for every station of the evening. Only his own steps count: a save that is being opened puts him anywhere. */
export function sayEdge(): void {
  if (S.phase !== 'play') return;
  if (!toastState.timer || D.toast.hidden) toast(EDGE(), '', MOVE.commsToastMs);
}
