// Where the player only watches: the movies, the repairs, the plates Bolt drives home, the workbench while he builds it or
// makes the first of a tool, the test fire, and what the opening shows from outside. The whole screen is the picture's then (styles/watch.css): no button, no stick, no goal, nothing to answer.
// - What counts as such a scene: every S.phase 'cine' and 'reward', and what a scene adds here itself (`scenes`) while the phase
//   stays 'play' or 'op'. It is asked once a frame, before the picture is drawn, so nothing flashes up between two scenes.
// - Leaving is there and is not offered: any touch, click or key first brings a small faint word at the top right, beside the
//   sound button (away from resting thumbs and from the subtitles), and only a tap on it, or Enter, leaves. It goes again by itself. It is the
//   same everywhere.
// - What was held when it began is let go (`onWatch`, input/input.ts), and what is still held when it ends does nothing by itself.
import '../styles/watch.css';
import { WATCH } from '../config/tuning';
import { S, isPaused } from '../game/state';
import { D } from './dom';

export interface Scene {
  /** it runs now */
  on: () => boolean;
  /** the player leaves it. Without it, or while `can` says no, the word does not come */
  leave?: () => void;
  can?: () => boolean;
  /** a touch means something of its own here, or all is black: neither the word nor the small buttons beside it come, and they go if they stand */
  quiet?: () => boolean;
}
export const scenes: Scene[] = [];
/** Called when one begins. */
export const onWatch: (() => void)[] = [];

/** Right now, not only since the last picture: whoever changes a button's word asks this. */
export const watching = (): boolean => S.phase === 'cine' || S.phase === 'reward' || scenes.some((s) => s.on());
/** on: as of the last picture; left: s the word still stands; shown: s it has stood. */
export const watch = { on: false, left: 0, shown: 0 };

const way = (): Scene | undefined => (S.phase === 'reward' ? undefined : scenes.find((s) => s.leave && s.on() && s.can?.() !== false));
const quiet = (): boolean => scenes.some((s) => s.on() && s.quiet?.());
const word = (on: boolean): void => {
  D.stage.classList.toggle('asked', on);
  watch.left = on ? WATCH.stays : 0;
  if (!on) watch.shown = 0;
};
/** The player has touched something: the word comes, or stays longer. */
export function askLeave(): void {
  if (watch.on && S.phase !== 'reward' && !quiet()) word(true);
}
/** The tap on the word, or Enter. It must have stood a moment: a finger that was just coming down does not mean it. */
export function leaveScene(): void {
  if (watch.shown < WATCH.least) return askLeave();
  const s = way();
  word(false);
  s?.leave!();
}
/** Once a frame, after everything that may begin or end a scene. rdt: the frame's real time (s). */
export function stepWatch(rdt: number): void {
  const on = watching(), st = D.stage.classList;
  if (on !== watch.on) {
    watch.on = on;
    st.toggle('watch', on);
    word(false);
    if (on) for (const f of onWatch) f();
  }
  const scene = on && S.phase !== 'reward';
  st.toggle('scene', scene); // on the reward's own page the sound button stays
  if (watch.left > 0) {
    watch.shown += rdt;
    if ((watch.left -= rdt) <= 0 || !scene || quiet()) word(false);
  }
  const hidden = !(watch.left > 0 && way());
  if (D.leave.hidden !== hidden) D.leave.hidden = hidden;
}
export function initWatch(): void {
  window.addEventListener('pointerdown', (e) => {
    if (!isPaused() && !(e.target instanceof Element && e.target.closest('#leave'))) askLeave();
  }, { capture: true, passive: true });
  // while the other thumb rests on the screen a phone makes no click of a tap: the finger itself counts, and a click only without one (keys, a screen reader)
  let finger = -1;
  D.leave.addEventListener('pointerdown', (e) => void (finger = e.pointerId));
  D.leave.addEventListener('pointerup', (e) => {
    const on = document.elementFromPoint(e.clientX, e.clientY);
    if (finger === e.pointerId && on && D.leave.contains(on)) leaveScene();
    finger = -1;
  });
  D.leave.addEventListener('click', (e) => {
    if (!e.detail) leaveScene();
  });
}
