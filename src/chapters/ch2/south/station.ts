// 2-4 from the ship to the rim: the relay on the hill, the old prints through the valley, the last look back. STUB (package south).
import type { ChapterPuzzle } from '../../../game/puzzle';
import { solve } from '../../../game/chapters';
import { BY_STATION, blankStation, type Station } from '../station';

export type SouthStep = 'way' | 'relay' | 'valley' | 'trench' | 'rim';
export const SOUTH_STEPS: readonly SouthStep[] = ['way', 'relay', 'valley', 'trench', 'rim'];
export const relayPuzzle: ChapterPuzzle = { key: 'c2-relay', title: '声の届くところ', requires: [BY_STATION], goal: () => ({ t: '', p: '' }) };
export const trailPuzzle: ChapterPuzzle = { key: 'c2-trail', title: '古い足あと', requires: [BY_STATION], goal: () => ({ t: '', p: '' }) };
export const southPuzzles: readonly ChapterPuzzle[] = [relayPuzzle, trailPuzzle];
export const southStation: Station = blankStation('south', () => southPuzzles.forEach((p) => solve(p.key)));
/** For a test address: as if a save had been closed at this step. Called before enter(false). */
export function southAt(step: SouthStep): void {
  void step;
}
