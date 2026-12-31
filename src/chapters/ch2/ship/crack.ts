// 2-4, its beginning: the crack low on her shaded side. STUB (package ship).
import type { ChapterPuzzle } from '../../../game/puzzle';
import { solve } from '../../../game/chapters';
import { BY_STATION, blankStation, type Station } from '../station';

export const crackPuzzle: ChapterPuzzle = { key: 'c2-crack', title: '船の割れ目', requires: [BY_STATION], goal: () => ({ t: '', p: '' }) };
export const crackStation: Station = blankStation('crack', () => solve(crackPuzzle.key));
