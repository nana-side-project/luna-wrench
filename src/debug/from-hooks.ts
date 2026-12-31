// Chapter 2 as one run, from any of its stations: `?from=rest|yui|prints|crack|south|relay|valley|trench|rim|dark|end` puts it behind the
// start button. Each keeps a save of its own (`from-rest:` ..), so none goes on where another was left, and the player's game is as it was afterwards. __lw.ch2(): how it stands. __lw.goCh2(station, fresh?): there now. ch2Try(goal, hint): words to try the frame with.
import { B } from '../actors/bolt';
import { STATIONS, askFrom, crater, play, run } from '../chapters/ch2';
import { load } from '../chapters/ch2/dark/visit';
import { state } from '../chapters/ch2/state';
import { ORDER, type At } from '../chapters/ch2/station';
import { SOUTH_STEPS, type SouthStep } from '../chapters/ch2/south/station';
import { CH, abilities, hasChapter, puzzleState } from '../game/chapters';
import { entry } from '../game/entry';
import { continueGame } from '../game/flow';
import { fuel } from '../game/fuel';
import { place } from '../game/place';
import { emptySave, useStorage, type PuzzleSave } from '../game/save';
import { S } from '../game/state';
import { packPhase } from '../core/packs';
import { light } from '../render/lighting';
import { stage } from '../render/stage';
import { darkWord, veil, veilNow } from '../ui/movie-ui';
import { sunState } from '../world/sky';
import { addHooks } from './hooks';

/** What `end` finds in the crater: all seven in the light, both scenes at the old mirror and the last one seen. */
const LIT = { a: [204.228, -39.686], b: 135, c: [2, -23.55, 174.3], free: 1, g: [3, -35, 20], carried: null, over: true, seen: ['hand:A', 'how', 'B lit', 'down', 'say:frost', 'floor', 'hand:B', 'C lit', 'thaw', 'free', 'blade', 'vein', 'pocket', 'face', 'say:face', 'fit', 'took:C', 'say:alone', 'took:G', 'end'] };
const solved: PuzzleSave = { state: 'solved', flags: {}, hintStep: 0, hintClock: 0, time: 0 };
/** Where he stands at each beginning (his stations put him down themselves), and which puzzles are behind him. */
const WAY: [At, number, number, string[]][] = [
  ['rest', 0, 38, []], ['yui', -0.6, 38, []], ['prints', -0.6, 38, []], ['crack', 1, 27, []], ['south', 1.5, 12, ['c2-crack']],
  ['dark', -20.5, 238.5, ['c2-crack', 'c2-relay', 'c2-trail']], ['end', -25, 316.2, ['c2-crack', 'c2-relay', 'c2-trail', 'c2-light']],
];
const from = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('from');
const step = SOUTH_STEPS.includes(from as SouthStep) && from !== 'way' ? (from as SouthStep) : null, at: At | null = step ? 'south' : ORDER.includes(from as At) ? (from as At) : null;
if (at) {
  const own = (k: string): string => `from-${from}:${k}`;
  try {
    const l = localStorage;
    useStorage({ getItem: (k) => l.getItem(own(k)), setItem: (k, v) => l.setItem(own(k), v), removeItem: (k) => l.removeItem(own(k)) });
  } catch {
    useStorage(null);
  }
  const [, x, z, done] = WAY.find((w) => w[0] === at)!;
  entry.play = () => {
    askFrom(step);
    return continueGame({ ...emptySave(), chapter: 2, fuel: 3, bolt: { x, z, face: Math.PI }, puzzles: Object.fromEntries(done.map((k) => [k, { ...solved, data: k === 'c2-crack' ? { closed: true } : k === 'c2-light' ? LIT : undefined }])), ext: { ch2: { at, clean: false, hand: at === 'end' } } });
  };
}

addHooks({
  ch2: () => ({
    known: hasChapter(2), chapter: CH.current, at: state.at, on: run.on?.at ?? null, below: run.below?.at ?? null, run: run.no, kept: { ...state }, phase: S.phase, tau: sunState.tau, gold: light.gold,
    veil: veilNow(), rules: !!place.now, stage: !!stage.now, workshop: packPhase('workshop'), bolt: B.pos.toArray(), calm: run.on?.calm?.() ?? false, goal: run.on?.goal?.() ?? null,
    crater: { steps: crater.n, over: crater.over, longest: crater.ms }, fuel: fuel.percent, ask: abilities.ask,
    puzzles: Object.fromEntries(['c2-crack', 'c2-relay', 'c2-trail', 'c2-light'].map((k) => [k, puzzleState(k)])),
  }),
  /** The station that is on says this in the goal panel, and answers that when she is asked, and he is free: to try the frame round it. */
  ch2Try: (goal: string, hint: string | null): void => {
    if (!run.on) return;
    Object.assign(run.on, { goal: () => ({ t: goal, p: '' }), hint: () => hint });
    S.phase = 'play';
    veil(0, 0);
    darkWord(null);
  },
  goCh2: (to: At, fresh = true): void => {
    if (!(to in STATIONS) || CH.current !== 2) return;
    if (to === 'end' && puzzleState('c2-light') !== 'solved') load(LIT); // the end lies over a crater where all is done
    void play(to, fresh);
  },
});
