// 2-5 `dark` as a part of the run (docs/design/ch2-run.md): the crater of visit.ts as a station and as a puzzle.
import type { ChapterPuzzle } from '../../../game/puzzle';
import { BY_STATION, type Station } from '../station';
import { TITLE_PUZZLE } from './lines';
import { KEY, answer, enter, goal, leave, load, save, update } from './visit';

export { darkMenu } from './visit';
export const darkPuzzle: ChapterPuzzle = { key: KEY, title: TITLE_PUZZLE, requires: [BY_STATION], goal, save, load };
/** It has its own clock for who is lost; and he walks on in it while the end is on (`stays`), every mirror as before. */
export const darkStation: Station = { at: 'dark', ownAsk: true, stays: true, enter, leave, update: (rdt) => update(rdt), goal, hint: answer };
