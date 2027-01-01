// The short movies between the puzzles (docs/design/story.md, section 6): which there are, when they play, what the menu
// and the goal panel say about them, and how the game is put away before one and given back after it. Content: this
// folder holds their Japanese words. main.ts wires it to the game with initMovies(); systems never import it.
import { MOVIE, RUN_CH2 } from '../../config/tuning';
import { B, gaze } from '../../actors/bolt';
import { returnBolt, updateActor } from '../../actors/bolt-stage';
import { stepWipe } from '../../actors/bolt-wipe';
import { hushMusic } from '../../audio/music';
import { endLampChord, holdTones, hush } from '../../audio/sfx';
import { cam } from '../../camera/state';
import { dropPack, needPack, packPhase, tickPacks } from '../../core/packs';
import type { PackName } from '../../core/models';
import { CH } from '../../game/chapters';
import { betweenHooks, dishFollows } from '../../game/flow';
import { flushSave } from '../../game/save';
import { G, OP, S, isPaused, playNow } from '../../game/state';
import { camera, setShadowReach, shadowReachWide } from '../../render/renderer';
import { light } from '../../render/lighting';
import { stage } from '../../render/stage';
import { goalRecap, hideHint, showHint } from '../../ui/hud';
import { menuHooks } from '../../ui/menu';
import { bars, breathe, clearMovieUi, lids, tickMovieUi, veil, veilNow } from '../../ui/movie-ui';
import { clearSub, mline } from '../../ui/text';
import { D } from '../../ui/dom';
import { leaveCabin } from '../../world/cabin';
import { leaveMemoryAlone } from '../../world/memory-alone';
import { leaveLanding, tickLanding } from '../../world/landing';
import { leaveSpace, tickSpace } from '../../world/space';
import { nameShown, showName } from '../../world/ship-name';
import { resetWindows } from '../../world/mira-lights';
import { suspendPlace } from '../../world/into-place';
import { setSun, sunState } from '../../world/sky';
import { cast } from '../../game/names';
import { runSequence, seen, seqState, type SeqCtx } from '../sequencer';
import { showRim } from './outside';
import { lamps } from './a-lamps';
import { threeDays } from './b-three-days';
import { lowerLetters, wipeName } from './c-lower-letters';

export interface Movie {
  /** in the save's `seen` list: never change it */
  id: string;
  /** plays after this puzzle's reward */
  after: number;
  /** its name under 「思い出を見る」 */
  title: string;
  /** one line over the next goal for whoever skipped it */
  recap?: string;
  /** it belongs to a later chapter, which plays it itself (playMovie): listed only once it has been seen, and it leaves the picture dark */
  chapter?: number;
  /** the files it is made of; without the first of them it cannot be shown at all. They are fetched behind the dark, and thrown away after a recall in a later chapter */
  packs?: readonly PackName[];
  /** a later chapter's: it stands among the memories although nobody has seen it (its files came too late) */
  listed?: () => boolean;
  body: (q: SeqCtx) => Promise<void>;
}
/** In order of the story. */
export const MOVIES: Movie[] = [lamps, threeDays, lowerLetters];
/** A later chapter brings its own along. */
export function addMovie(m: Movie): void {
  if (!MOVIES.includes(m)) MOVIES.push(m);
}

const frame = (): Promise<void> => new Promise((r) => setTimeout(r, 30));
/** Behind the dark: the files of a movie, at most `ms` for all of them, and no more than RUN_CH2.cabin for each after the first; one that fails is not waited for; his small lamp breathes when it takes longer than a moment. False: it cannot be shown. */
export async function bringPacks(names: readonly PackName[], ms: number = RUN_CH2.late): Promise<boolean> {
  const t0 = playNow(), slow = setInterval(() => {
    breathe(playNow() - t0 > RUN_CH2.lamp && veilNow() > 0.99); // left meanwhile: the picture is the game's again
  }, 100);
  try {
    let first: boolean | null = null;
    for (const n of names) {
      const there: boolean = packPhase(n) === 'ready' || (await needPack(n, Math.min(first === null ? ms : RUN_CH2.cabin, Math.max(0, ms - (playNow() - t0))), frame, playNow));
      first ??= there;
      if (!first) break;
    }
    return first ?? true;
  } finally {
    clearInterval(slow);
    breathe(false);
  }
}
/** Which files a recall needs: a movie of chapter 1 has the cabin at hand in chapter 1, and none any more later on. */
const recallPacks = (m: Movie): readonly PackName[] => m.packs ?? (CH.current > 1 && IN_CABIN.includes(m) ? ['cabin'] : []);
const IN_CABIN: readonly Movie[] = [lamps, threeDays];

/** The game as it stands before one is watched again, put away; what it returns gives everything a movie may touch back. */
function remember(): () => void {
  const pos = B.pos.clone(), face = B.face, view = { ...cam }, mlv = G.mlv, phase = S.phase, end = D.end.hidden, hint = D.hint.hidden ? '' : D.hint.dataset.h || '', t0 = playNow();
  const outside = suspendPlace(), gold = light.gold, tau = sunState.tau, wide = shadowReachWide(), held = B.carryMesh?.m, at = gaze.at, fov = camera.fov, tones = holdTones();
  D.end.hidden = true;
  if (held) held.visible = false; // the part he carries by now is not in these pictures yet
  flushSave(); // as the game stands now: nothing is saved until the movie is over
  mline.wait = true;
  light.gold = 0;
  setSun(0); // the shots on the Moon are made for the morning they first play in
  setShadowReach(false);
  return () => {
    B.pos.copy(pos);
    B.face = face;
    if (held) held.visible = true;
    Object.assign(cam, view);
    G.mlv = mlv;
    S.t0 += playNow() - t0; // the puzzle's clock stood still (a pause has already moved it)
    S.phase = phase;
    D.end.hidden = end;
    if (hint) showHint(hint);
    light.gold = gold;
    setSun(tau);
    setShadowReach(wide);
    outside();
    gaze.at = at;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    tones();
    mline.wait = false;
  };
}

/** Play one; `again`: from the pause menu or the end card. It never rejects. */
async function play(m: Movie, again: boolean): Promise<void> {
  const back = again ? remember() : null;
  B.vel.set(0, 0, 0);
  G.holdKind = null;
  hideHint();
  clearSub();
  goalRecap(null);
  hushMusic(MOVIE.musicFade);
  veil(1, 0);
  let how: 'done' | 'skipped' = 'skipped';
  try {
    how = await runSequence({ id: m.id, skipFirst: true, movie: true, again, checkpoint: false }, async (q) => {
      const files = again ? recallPacks(m) : [];
      if (files.length) {
        let there: boolean | null = null;
        void bringPacks(files).then((ok) => (there = ok));
        await q.until(() => there !== null);
        if (!there && m.packs) return; // back to the game, and nothing is lost: it may be asked for again
      }
      await m.body(q);
    });
  } catch (e) {
    console.error(e);
  }
  // whatever the movie was doing: the Moon, Bolt on it, the usual lights and sounds
  stage.now = null;
  leaveCabin();
  leaveSpace();
  leaveLanding();
  leaveMemoryAlone();
  returnBolt();
  lids(null);
  gaze.at = null;
  cast.stage = null;
  OP.cineCam = null;
  OP.snap = true;
  showRim(true);
  resetWindows();
  endLampChord(0.5);
  if (how === 'skipped') hush();
  clearMovieUi();
  bars(0, 0);
  back?.();
  if (again && CH.current > 1) for (const n of recallPacks(m)) dropPack(n); // the crater, the valley and a movie's sets are never all kept at once
  dishFollows();
  if (!again && how === 'skipped') {
    recap.t = MOVIE.recap;
    goalRecap(m.recap ?? null);
  }
  if (m.chapter && !again && CH.current !== m.chapter) return; // a new game was begun meanwhile: its picture is not ours
  veil(1, 0);
  if (again || !m.chapter) veil(0, 0.9); // a chapter's own movie leaves the dark to what follows it
}
/** A chapter plays one of its own; it ends in the dark. It never rejects. */
export const playMovie = (m: Movie): Promise<void> => play(m, false);

const recap = { t: 0 };
/** A new game: the line a skipped movie left on the card belongs to the old one. */
export function dropRecap(): void {
  recap.t = 0;
  goalRecap(null);
}
export const movieOf = (id: string): Movie | undefined => MOVIES.find((m) => m.id === id);
/** Watch one again, now. */
export function recall(id: string): void {
  const m = movieOf(id);
  if (m && canRecall()) void play(m, true);
}
const canRecall = (): boolean => (S.phase === 'play' || S.phase === 'end') && !seqState.id && !S.waiting && !OP.cineCam;

export function initMovies(): void {
  betweenHooks.play = (after) => {
    const m = MOVIES.find((x) => !x.chapter && x.after === after);
    return m && !seen.has(m.id) ? play(m, false) : null;
  };
  // also what an older save has gone past without seeing it
  menuHooks.memories = () => MOVIES.filter((m) => seen.has(m.id) || m.listed?.() || (!m.chapter && (S.done || S.p > m.after))).map((m) => ({ id: m.id, label: m.title }));
  menuHooks.canRecall = canRecall;
  menuHooks.recall = recall;
}

/** From movie C on the small name on her tail is wiped clean, in every save (also when the movie was skipped). */
function nameFollows(): void {
  const on = S.p > lowerLetters.after || S.done;
  if (on === nameShown()) return;
  if (on) wipeName();
  showName(on);
}
/** Once a frame, after Bolt's own animation and before the picture is drawn. */
export function updateMovies(rdt: number): void {
  if (isPaused()) return;
  const reward = S.phase === 'reward';
  if (!seqState.id) tickPacks(rdt, S.opened && S.phase === 'play', reward || (B.moveAmt < 0.05 && B.ground), reward);
  // the space set is needed right after the first tap: it is made ready behind the start screen, and what is left of it in quiet moments
  const calm = !stage.now && !seqState.id && (S.phase === 'cold' || reward || (S.phase === 'play' && B.moveAmt < 0.05 && B.ground));
  tickSpace(calm);
  tickLanding(calm);
  tickMovieUi(rdt);
  stepWipe(rdt);
  if (seqState.id !== lowerLetters.id) nameFollows();
  if (stage.now) {
    updateActor(rdt);
    stage.now.update(rdt);
  }
  if (recap.t > 0 && S.phase === 'play' && !seqState.id) {
    recap.t -= rdt;
    if (recap.t <= 0) goalRecap(null);
  }
}
