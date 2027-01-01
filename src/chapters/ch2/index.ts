// Chapter 2, from the test fire's last picture to the light in the crater: its stations in their order, and which one is on.
// docs/design/ch2-run.md. main.ts calls registerCh2() before the menu is built. What belongs to no single station is here: the files that are
// fetched and thrown away, the crater that is built while he walks, the clock of 「ミラに聞く」, the rows of the menu, what is taken back when all is left.
import { RUN_CH2 } from '../../config/tuning';
import { B } from '../../actors/bolt';
import { endTones } from '../../audio/sfx';
import { zoomCam } from '../../camera/rig';
import { CH, abilities, onChapterEvent, puzzleState, registerChapter } from '../../game/chapters';
import { hintTarget } from '../../game/flow';
import { saveGround } from '../../game/gather';
import { ask, hintCfg } from '../../game/hints';
import { dropPack, onPack, packFrom, packPhase, wantPack } from '../../core/packs';
import { requestSave, writeNow } from '../../game/save';
import { S, SETTINGS } from '../../game/state';
import { setShadowReach } from '../../render/renderer';
import { light } from '../../render/lighting';
import { addMovie, bringPacks, playMovie } from '../../story/movies';
import { yui } from '../../story/movies/e-yui';
import { seqState, skipSequence } from '../../story/sequencer';
import { pdelay } from '../../story/timing';
import { clearCards, showChapterTitle } from '../../ui/ability';
import { D } from '../../ui/dom';
import { askNear, renderGoal, setAction } from '../../ui/hud';
import { menuHooks } from '../../ui/menu';
import { breathe, darkWord, lids, veil, veilNow } from '../../ui/movie-ui';
import { scenes } from '../../ui/watch';
import { cleanStrip } from '../../world/clean-strip';
import { prepareCrater } from '../../world/dark/set';
import { evening } from '../../world/evening';
import { setRules } from '../../world/into-place';
import { valleyRules } from '../../world/valley-rules';
import { readyWorkshop } from '../../world/workshop';
import { EVENING_TRACKS, faintTracks } from '../../world/old-tracks';
import { darkMenu, darkPuzzle, darkStation } from './dark/station';
import { cardOn, endStation } from './end';
import { crackPuzzle, crackStation } from './ship/crack';
import { MENU, TITLE } from './lines';
import { freshSoil } from './ship/bed';
import { restStation } from './ship/rest';
import { printsStation } from './ship/wake';
import { dropRelay, leanMast } from './south/relay';
import { homeFromSave, southAt, southPuzzles, southStation, type SouthStep } from './south/station';
import { ORDER, sayEdge, type At, type Station } from './station';
import { keepState, resetState, state } from './state';

/* ---------- the movie between his sleep and his waking: from dark to dark ---------- */
/** What it is made of. Without the workshop there is no movie; without the cabin it leaves one shot out. */
const FILES = ['workshop', 'cabin'] as const;
const show = { no: 0 };
/** One after the other: on a slow line the workshop, without which there is no movie, has it for itself. */
function bringCabin(s: Station): void {
  const first = packPhase(FILES[0]);
  if ((s.at === 'rest' || s.at === 'yui') && (first === 'steps' || first === 'ready')) wantPack(FILES[1]);
}
const yuiStation: Station = {
  at: 'yui',
  enter: async () => {
    const no = ++show.no;
    S.phase = 'cine';
    veil(1, 0);
    const there = await bringPacks(FILES, RUN_CH2.first); // as long as they are on their way, his small lamp breathing
    if (no !== show.no) return;
    if (there) {
      await pdelay(RUN_CH2.still, RUN_CH2.still);
      if (no !== show.no) return;
      await playMovie(yui);
      if (no !== show.no) return;
    }
    S.phase = 'cine';
    state.missed = !there; // it did not come in time: he wakes without it, and it stands among the memories
    requestSave();
    FILES.forEach(dropPack);
    await pdelay(30, 30);
    if (no === show.no) buildCrater();
  },
  leave: () => void show.no++,
};

/* ---------- the crater, built a little at a time while he walks ---------- */
/** left: steps still to do (null: nobody has begun); ms: the longest that one took; n: how many are done. */
export const crater = { it: null as Iterator<void> | null, over: false, n: 0, ms: 0 };
function buildCrater(): void {
  if (crater.over) return;
  const t = performance.now();
  try {
    crater.it ??= prepareCrater();
    crater.over = !!crater.it.next().done;
  } catch (e) {
    console.error(e); // the station of the crater builds it itself, and says so in its own way
    crater.over = true;
  }
  crater.n++;
  crater.ms = Math.max(crater.ms, performance.now() - t);
}
/** What is left of it, before anybody stands in it: behind the dark, a little in every picture, his small lamp breathing. Nothing at all if it stands. */
async function wholeCrater(no: number): Promise<void> {
  if (crater.over) return;
  veil(1, veilNow() > 0.99 ? 0 : 0.3);
  S.phase = 'cine';
  await pdelay(30, 30);
  breathe(true);
  while (!crater.over && no === run.no) {
    const t = performance.now();
    do buildCrater();
    while (!crater.over && performance.now() - t < RUN_CH2.build);
    await pdelay(4, 4); // a picture in between
  }
  breathe(false);
}
/** One step in this frame? While he only walks, and while a scene on the way south is watched. */
const mayBuild = (s: Station): boolean =>
  s.at !== 'rest' && s.at !== 'yui' && s.at !== 'dark' && s.at !== 'end' && veilNow() < 0.01 && (s.calm?.() === true || (s.at === 'south' && !!seqState.id && !seqState.again));

/* ---------- who is lost ---------- */
const lost = { t: 0, look: 0, goal: '' };
/** Something Mira could answer just now. */
const answerable = (): boolean => hintTarget() !== null || !!run.on?.hint?.();
function found(): void {
  lost.t = 0;
  if (CH.current !== 2 || !run.on || run.on.ownAsk || run.on.at === 'end' || !abilities.ask) return;
  abilities.ask = false;
}
function stepLost(s: Station, rdt: number): void {
  if (s.ownAsk || s.at === 'end' || S.phase !== 'play' || seqState.id || document.hidden || veilNow() > 0.01) return;
  if (!s.busy?.()) lost.t += rdt;
  if ((lost.look -= rdt) > 0) return;
  lost.look = 1;
  const slow = SETTINGS.hintSpeed;
  const want = slow !== 'off' && (abilities.ask || lost.t >= RUN_CH2.lost * (slow === 'soon' ? 0.5 : 1)) && answerable(); // 「ヒントの早さ」; the menu's row is there all the same
  if (want === abilities.ask) return;
  abilities.ask = want;
  if (want) askNear(true);
}
/** The goal panel follows what the station says, also when it changes its mind by itself. */
function stepGoal(s: Station): void {
  const g = s.goal?.(), now = `${s.at} ${g?.t} ${g?.p}`;
  if (now === lost.goal) return;
  lost.goal = now;
  renderGoal();
}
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
  clearCards();
}
/** The station that is on, until it has come to its end or given up. */
let playing: Promise<unknown> = Promise.resolve();
/**
 * The world as a station finds it: the hour, the gold, the reach of the shadows, the old prints; and beside the ship in the evening the
 * same rules as later in the south (no phrase of the music by itself, the ridge is no way). South and the crater set their own.
 */
function setting(at: At): void {
  if (!state.clean && (at === 'rest' || at === 'prints')) {
    cleanStrip();
    saveGround();
    state.clean = true;
    requestSave();
  }
  if (at === 'yui') return;
  const k = at === 'rest' ? 0 : 1;
  evening(k);
  setShadowReach(k === 1);
  faintTracks(k ? EVENING_TRACKS : 1);
  if (at === 'rest') setRules(null);
  // the relay's mast leans at her leg as long as he has not come for it; south itself has it from there
  if (at === 'prints' || at === 'crack') leanMast();
  else if (at === 'rest') dropRelay();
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
  if (ORDER.indexOf(at) <= ORDER.indexOf('yui')) wantPack(FILES[0]); // 22 s of `rest` to bring them in; the cabin follows: update()
  const from = ORDER.indexOf(at), under = from > 0 ? STATIONS[ORDER[from - 1]!] : null;
  if (under?.stays) {
    run.below = under;
    setting(under.at);
    await wholeCrater(no);
    if (no !== run.no) return;
    homeFromSave();
    if (!(await part(under, false, no))) return;
  }
  for (const next of ORDER.slice(from)) {
    const s = STATIONS[next], was = run.on;
    if (was?.stays) run.below = was;
    else was?.leave();
    run.on = s;
    state.at = next;
    lost.t = 0;
    if (next !== 'end') abilities.ask = false; // `end` goes on in the crater, whose own clock runs
    if (!s.ownAsk && next !== 'end') askNear(false);
    setting(next);
    writeNow();
    if (next === 'dark') {
      await wholeCrater(no);
      if (no !== run.no) return;
      homeFromSave(); // on the way from the south it has been taken already
    }
    const over = part(s, fresh, no);
    if (next === 'dark' && fresh) void showChapterTitle(null, TITLE, RUN_CH2.title); // over its first picture, down from the rim
    if (!(await over)) return;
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
  addMovie(Object.assign(yui, { packs: FILES, listed: () => state.missed }));
  onPack('workshop', readyWorkshop);
  darkMenu();
  packFrom('workshop', () => CH.current === 1 && S.p >= 4);
  packFrom('cabin', () => CH.current === 1); // later on only for who asks for it: play() below, and a memory
  for (const e of ['progress', 'solved', 'active'] as const) onChapterEvent(e, found);
  // black, or the last card: nothing of the game stands on it, no stick and no panel
  scenes.push({ on: () => CH.current === 2 && (veilNow() > 0.99 || cardOn()), quiet: () => veilNow() > 0.99 && !seqState.id });
  const other = (key: string): boolean => menuHooks.extra.some((r) => r.key === key && r.on()); // the crater by itself (`?try=dark`) has a row of its own
  menuHooks.extra.push(
    { key: 'ch2-ask', name: MENU.ask, on: () => CH.current === 2 && S.phase === 'play' && !seqState.id && answerable() && !other('dark-ask'), opts: [['ask', MENU.askNow]], now: () => null, set: () => {
      hintCfg.enabled = true;
      ask();
      return true;
    } },
    { key: 'ch2-record', name: MENU.record, on: () => CH.current === 2 && state.hand, opts: [['see', MENU.recordNow]], now: () => null, set: () => {}, page: () => MENU.records },
  );
  registerChapter({
    id: 2,
    title: TITLE,
    order: 'free',
    opens: true,
    answers: true,
    puzzles: [crackPuzzle, ...southPuzzles, darkPuzzle],
    begin: () => {
      resetState();
      freshSoil();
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
    // '' : her first line alone. Where he only watches, wakes or has nothing left to do she says nothing
    recap: () => (!asked.fresh && (['crack', 'south', 'dark'] as At[]).includes(state.at) && puzzleState(darkPuzzle.key) !== 'solved' ? '' : null),
    goal: () => run.on?.goal?.() ?? { t: '', p: '' },
    hint: () => run.on?.hint?.() ?? null,
    update: (rdt, now) => {
      const { on, below } = run;
      on?.update?.(rdt, now);
      below?.update?.(rdt, now);
      if (!on) return;
      bringCabin(on);
      if (mayBuild(on)) buildCrater();
      stepLost(on, rdt);
      stepGoal(on);
    },
    leave: () => {
      run.no++;
      leaveAll();
      dropRelay();
      setRules(null);
      light.gold = 0;
      faintTracks(1);
      setShadowReach(false);
      setAction(null);
      askNear(false);
      zoomCam(null, 0);
      endTones();
      breathe(false);
      darkWord(null);
      lids(null);
      veil(0, 0);
      lost.t = 0;
      resetState();
      freshSoil();
    },
  });
}
