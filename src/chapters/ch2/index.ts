// Chapter 2, from the test fire's last picture to the light in the crater: its stations in their order, and which one is on.
// docs/design/ch2-run.md. The finished game does not know it yet: registerCh2() is called by debug/from-hooks.ts (`?from=`) alone,
// and by main.ts once all packages have joined.
import { registerChapter } from '../../game/chapters';
import { hintCfg } from '../../game/hints';
import { wantPack } from '../../core/packs';
import { writeNow } from '../../game/save';
import { setShadowReach } from '../../render/renderer';
import { light } from '../../render/lighting';
import { addMovie, playMovie } from '../../story/movies';
import { yui } from '../../story/movies/e-yui';
import { seqState, skipSequence } from '../../story/sequencer';
import { pdelay } from '../../story/timing';
import { D } from '../../ui/dom';
import { veil } from '../../ui/movie-ui';
import { evening } from '../../world/evening';
import { setRules } from '../../world/into-place';
import { valleyRules } from '../../world/valley-rules';
import { EVENING_TRACKS, faintTracks } from '../../world/old-tracks';
import { darkPuzzle, darkStation } from './dark/station';
import { endStation } from './end';
import { crackPuzzle, crackStation } from './ship/crack';
import { restStation } from './ship/rest';
import { printsStation } from './ship/wake';
import { southAt, southPuzzles, southStation, type SouthStep } from './south/station';
import { ORDER, sayEdge, type At, type Station } from './station';
import { keepState, resetState, state } from './state';

/** The movie between his sleep and his waking: from dark to dark. */
const yuiStation: Station = { at: 'yui', enter: () => playMovie(yui), leave: () => {} };
export const STATIONS: Readonly<Record<At, Station>> = {
  rest: restStation, yui: yuiStation, prints: printsStation, crack: crackStation, south: southStation, dark: darkStation, end: endStation,
};

/** Who is on; no: which run it is. A run that was replaced stops at its next breath. below: a station whose place the one that is on goes on in. */
export const run = { on: null as Station | null, below: null as Station | null, no: 0 };
function leaveAll(): void {
  const { on, below } = run;
  run.on = run.below = null;
  if (seqState.id && !seqState.again) skipSequence(); // a scene of theirs that still runs would put its last word on what comes now
  on?.leave();
  below?.leave();
}
/** The station that is on, until it has come to its end or given up. */
let playing: Promise<unknown> = Promise.resolve();
/**
 * The world as a station finds it: the hour, the gold, the reach of the shadows, the old prints; and beside the ship in the evening the
 * same rules as later in the south (no phrase of the music by itself, the ridge is no way). South and the crater set their own.
 */
function setting(at: At): void {
  if (at === 'yui') return;
  const k = at === 'rest' ? 0 : 1;
  evening(k);
  setShadowReach(k === 1);
  faintTracks(k ? EVENING_TRACKS : 1);
  if (at === 'rest') setRules(null);
  if (at === 'prints' || at === 'crack') setRules(valleyRules({ open: () => false, edge: sayEdge, music: () => null }));
}
/** One station, to its end. False: the run was replaced meanwhile. */
async function part(s: Station, fresh: boolean, no: number): Promise<boolean> {
  const p = s.enter(fresh).catch((e: unknown) => console.error(e)); // one part that breaks does not end the game
  playing = p;
  await p;
  return no === run.no;
}
/** From here to the end, station after station. */
export async function play(at: At, fresh: boolean): Promise<void> {
  const no = ++run.no, scene = seqState.id !== null, before = playing;
  leaveAll();
  if (scene) {
    await Promise.race([before, pdelay(1000, 1000)]); // it tidies up behind itself first
    if (no !== run.no) return;
  }
  if (ORDER.indexOf(at) <= ORDER.indexOf('yui')) for (const p of ['workshop', 'cabin'] as const) wantPack(p); // 22 s of `rest` to bring them in
  const from = ORDER.indexOf(at), under = from > 0 ? STATIONS[ORDER[from - 1]!] : null;
  if (under?.stays) {
    run.below = under;
    setting(under.at);
    if (!(await part(under, false, no))) return;
  }
  for (const next of ORDER.slice(from)) {
    const s = STATIONS[next], was = run.on;
    if (was?.stays) run.below = was;
    else was?.leave();
    run.on = s;
    state.at = next;
    writeNow();
    setting(next);
    if (!(await part(s, fresh, no))) return;
    fresh = true;
  }
}

/** A test address asks for more than the save says: from the station's beginning, or from a step of the south. */
const asked = { fresh: false, step: null as SouthStep | null };
export function askFrom(step: SouthStep | null): void {
  asked.fresh = !step;
  asked.step = step;
}

export function registerCh2(): void {
  hintCfg.nudges = false; // 「……ボルト？　いるよね。」 belongs to the end of the story
  keepState();
  addMovie(yui);
  registerChapter({
    id: 2,
    title: '凍ったクレーター',
    order: 'free',
    puzzles: [crackPuzzle, ...southPuzzles, darkPuzzle],
    begin: () => {
      resetState();
      void (async () => { // not awaited: enterChapter() waits for begin(), and the hand-off for that
        const no = ++run.no;
        while (!D.reward.hidden && no === run.no) await pdelay(30, 30); // the card fades over the fire's last picture; then the cut
        if (no === run.no) await play('rest', true);
      })();
    },
    resume: () => {
      veil(1, 0);
      const { fresh, step } = asked;
      Object.assign(asked, { fresh: false, step: null });
      if (step) southAt(step);
      void play(state.at, fresh);
    },
    recap: () => null,
    goal: () => run.on?.goal?.() ?? { t: '', p: '' },
    hint: () => run.on?.hint?.() ?? null,
    update: (rdt, now) => {
      run.on?.update?.(rdt, now);
      run.below?.update?.(rdt, now);
    },
    leave: () => {
      run.no++;
      leaveAll();
      setRules(null);
      light.gold = 0;
      faintTracks(1);
      veil(0, 0);
      resetState();
    },
  });
}
