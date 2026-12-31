// What chapter 2 itself keeps in the save (`ext.ch2`); each puzzle keeps its own. Nothing happens at import: registerCh2() calls keepState().
import { registerSaveExt, requestSave } from '../../game/save';

export const ORDER = ['rest', 'yui', 'prints', 'crack', 'south', 'dark', 'end'] as const;
export type At = (typeof ORDER)[number];

const START = { at: 'rest' as At, clean: false, hand: false, missed: false };
export const state = {
  /** the station he is in */
  ...START,
  // clean: the ground where he sleeps has been smoothed once in this save
  // hand: his hand has fitted into the old print: 「ボルトの記録」 is in the menu
  // missed: the movie's files did not come in time: it stands among the memories all the same
};
export const resetState = (): void => void Object.assign(state, START);

/** From a save, whatever stands in it. Unknown or broken: from the beginning of the chapter. */
export function loadState(v: unknown): void {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  state.at = ORDER.includes(o.at as At) ? (o.at as At) : 'rest';
  state.clean = o.clean === true;
  state.hand = o.hand === true;
  state.missed = o.missed === true;
}
export const keepState = (): void => registerSaveExt('ch2', { save: () => ({ at: state.at, clean: state.clean, hand: state.hand, missed: state.missed }), load: loadState });

/** Mirror C's old print has taken his hand (only the crater says so: story-script 2-5). */
export function setHand(): void {
  if (state.hand) return;
  state.hand = true;
  requestSave();
}
