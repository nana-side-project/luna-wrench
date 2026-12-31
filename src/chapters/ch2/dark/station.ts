// 2-5 `dark` as a part of the run: the crater of visit.ts as a station and a puzzle. STUB (package dark): until then the crater is
// played by itself (`?try=dark`, registerDark()).
import type { ChapterPuzzle } from '../../../game/puzzle';
import { solve } from '../../../game/chapters';
import { BY_STATION, blankStation, type Station } from '../station';

export const darkPuzzle: ChapterPuzzle = { key: 'c2-light', title: 'くらやみの光', requires: [BY_STATION], goal: () => ({ t: '', p: '' }) };
export const darkStation: Station = { ...blankStation('dark', () => solve(darkPuzzle.key)), ownAsk: true, stays: true };
