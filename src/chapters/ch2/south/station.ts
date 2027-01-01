// 2-4 from the ship to the rim: the relay on the hill, the old prints through the valley, the last look back. Its order, its saves, and
// what it sets and takes back; the parts are in way.ts, relay.ts, trail.ts, rim.ts. docs/design/ch2-parts/south.md 4 to 7 and 10.
import { B } from '../../../actors/bolt';
import { activate, puzzleState, solve } from '../../../game/chapters';
import type { ChapterPuzzle } from '../../../game/puzzle';
import { requestSave, saveCur } from '../../../game/save';
import { OP, S } from '../../../game/state';
import { actHooks, IN, steering } from '../../../input/controls';
import { cam } from '../../../camera/state';
import { seqState } from '../../../story/sequencer';
import { glowGoal, renderGoal, setAction } from '../../../ui/hud';
import { D } from '../../../ui/dom';
import { headlamp, resetHeadlamp, stepHeadlamp } from '../../../world/headlamp';
import { setRules } from '../../../world/into-place';
import { homeThere } from '../../../world/dark/home';
import { oldFit, stepFit } from '../../../world/old-fit';
import { openSouth } from '../../../world/terrain/region';
import { heightAt } from '../../../world/terrain';
import { valleyRules } from '../../../world/valley-rules';
import type { Place } from '../../../game/place';
import { BY_STATION, openPicture, sayEdge, type Station } from '../station';
import { handHim, letHim, onHisWay, putHim } from './body';
import { photoIn, photoOut, relayCard, stepPhoto } from './card';
import { SPOTS, TOP, kept, loadRelay, loadTrail, onTheWay, resetKept, saveRelay, saveTrail, type Spot } from './kept';
import { GOAL, RELAY_HELP, TITLE, WAY } from './lines';
import { KEY as RELAY_KEY, MIRROR, buildRelay, dropRelay, edgeLamp, facesSouth, mayStand, onBack, pressStand, reach, relay, rimMirror, standThere, stepReach, stepRelay } from './relay';
import { EDGE, afterLook, atTheEdge, endState, keepHome, lookBack, loadAt, resetRim, rimGaze, rimView, stepRim } from './rim';
import { KEY as TRAIL_KEY, along, beginTrail, endTrail, feel, following, lostHeld, lowGaze, lowView, stepTrail, trailHelp } from './trail';
import { resetWords, sayRest, stepWords, takeMast } from './way';

export type SouthStep = 'way' | 'relay' | 'valley' | 'trench' | 'rim';
export const SOUTH_STEPS: readonly SouthStep[] = ['way', 'relay', 'valley', 'trench', 'rim'];

export const relayPuzzle: ChapterPuzzle = {
  key: RELAY_KEY, title: TITLE.relay, requires: [BY_STATION], goal: () => ({ t: GOAL.relay, p: '' }), widget: relayCard,
  hints: { profile: 'normal', lines: [RELAY_HELP.straight, () => (kept.jumped ? RELAY_HELP.jumped : RELAY_HELP.high), RELAY_HELP.hill] },
  save: saveRelay, load: loadRelay,
};
export const trailPuzzle: ChapterPuzzle = {
  key: TRAIL_KEY, title: TITLE.trail, requires: [BY_STATION], goal: () => ({ t: GOAL.trail, p: '' }),
  hints: { profile: 'normal', lines: [() => trailHelp(0), () => trailHelp(1), () => trailHelp(2)] },
  progress: () => lostHeld(), save: saveTrail, load: loadTrail,
};
export const southPuzzles: readonly ChapterPuzzle[] = [relayPuzzle, trailPuzzle];

/** no: which run it is; right: the relay has been stood up where it hears all three; from: where a test address puts him. */
const run = { no: 0, on: false, step: 'way' as SouthStep, right: null as (() => void) | null, from: null as { x: number; z: number; face: number } | null, goal: false, scene: false };
let hands: (() => boolean) | null = null;
let rules: Place | null = null;

function place(): Place {
  const base = valleyRules({ open: () => kept.relay !== null, edge: () => (sayEdge(), edgeLamp()), music: () => null });
  return {
    ...base,
    hand: (dt) => handHim(dt) || !!base.hand?.(dt),
    load: () => (base.load?.() ?? 1) * (kept.relay ? loadAt(B.pos.z) : 1),
    view: (want, at) => {
      base.view(want, at);
      if (relay.view > 0.002) { // while it stands there the view draws back, so that its lines can be followed
        want.x += (want.x - at.x) * 0.45 * relay.view;
        want.z += (want.z - at.z) * 0.45 * relay.view;
        want.y += 1.1 * relay.view;
      }
      lowView(want);
      rimView(want, at);
    },
    gaze: (at) => {
      base.gaze(at);
      if (relay.view > 0.002) at.y += 0.7 * relay.view;
      lowGaze(at);
      rimGaze(at);
    },
  };
}
/** He stands there, and the view behind him. */
function stand(x: number, z: number, face: number): void {
  putHim(x, z, face);
  B.pos.y = heightAt(x, z);
  Object.assign(cam, { yaw: face + Math.PI, pitch: 0.24, dist: 7.5, fp: false });
  IN.jumpBuf = 0;
  IN.jumpQueued = false;
  OP.cineCam = null;
  OP.release = null;
  OP.snap = true;
}
function set(): void {
  openSouth(true);
  setRules((rules = place()));
  oldFit.on = true;
  headlamp.mode = 'auto';
  buildRelay();
  resetWords();
  resetRim();
  hands = actHooks.down;
  actHooks.down = () => pressStand(() => run.right?.());
  run.on = true;
}
/** Play goes on with him. */
const free = (): void => {
  S.phase = 'play';
  D.lids.classList.add('open');
  openPicture();
};

export const southStation: Station = {
  at: 'south',
  async enter(fresh) {
    southStation.leave();
    const no = run.no, mine = (): boolean => no === run.no;
    if (puzzleState(TRAIL_KEY) === 'solved') { // the crater is next: it takes over from this very place
      set();
      endState();
      openPicture();
      return;
    }
    if (fresh) resetKept();
    set();
    const from = run.from;
    run.from = null;
    // ---- where he is
    if (kept.relay) {
      standThere(kept.relay);
      const r = kept.relay, face = facesSouth(r), s = SPOTS[kept.spot];
      if (s) stand(s.x, s.z, s.face);
      else stand(r.x - Math.cos(face) * 1.15 - Math.sin(face) * 0.35, r.z + Math.sin(face) * 1.15 - Math.cos(face) * 0.35, face);
      free();
    } else if (kept.mast) {
      const at = from ?? onTheWay(saveCur.save?.bolt);
      stand(at.x, at.z, at.face);
      onBack();
      if (kept.line >= 2) photoIn(true);
      free();
    } else {
      free();
      await takeMast(mine);
      if (!mine()) return;
      requestSave();
    }
    // ---- the relay
    if (!kept.relay) {
      run.step = 'way';
      activate(RELAY_KEY);
      await new Promise<void>((r) => (run.right = r));
      run.right = null;
      if (!mine()) return;
      await reach(sayRest, mine);
      if (!mine()) return;
      requestSave();
    } else solve(RELAY_KEY);
    // ---- the valley
    photoOut();
    beginTrail();
    activate(TRAIL_KEY);
    renderGoal();
    glowGoal();
    await new Promise<void>((r) => (run.right = r));
    run.right = null;
    if (!mine()) return;
    endTrail();
    run.scene = true;
    await lookBack(mine);
    if (!mine()) return;
    keepHome([rimMirror()]);
    solve(TRAIL_KEY);
    resetHeadlamp();
    setAction(null);
  },
  leave() {
    run.no++;
    const right = run.right;
    run.right = null;
    right?.(); // whoever waits sees that his run is over
    if (!run.on) return;
    run.on = run.scene = run.goal = false;
    if (hands) actHooks.down = hands;
    hands = null;
    setAction(null);
    endTrail();
    letHim();
    resetWords();
    resetRim();
    photoOut();
    dropRelay();
    afterLook();
    oldFit.on = false;
    stepFit(0);
    resetHeadlamp();
    if (rules) setRules(null);
    rules = null;
    openSouth(false);
  },
  update(rdt, now) {
    if (!run.on) return;
    stepHeadlamp(rdt);
    stepFit(rdt);
    const still = !seqState.id && S.phase === 'play';
    stepReach(rdt);
    stepRelay(rdt, now);
    stepPhoto(rdt, steering());
    if (!kept.relay && kept.mast && still) stepWords(rdt, relay.is === 'back' || relay.is === 'try');
    if (!run.goal && (kept.relay || relay.is === 'back')) { // as soon as the button offers something
      run.goal = true;
      renderGoal();
      glowGoal();
    }
    if (!kept.relay || run.scene) return;
    stepTrail(rdt);
    stepRim(rdt, still);
    if (still && run.right && atTheEdge()) run.right();
  },
  goal: () => (run.on && !run.scene && run.goal ? { t: kept.relay ? GOAL.trail : GOAL.relay, p: '' } : null),
  hint: () => null,
  busy: () => following(),
  calm: () => run.on && S.phase === 'play' && !seqState.id && !onHisWay() && (kept.relay ? run.right !== null : relay.is === 'back' && (kept.tries === 0 || Math.hypot(B.pos.x, B.pos.z) < 90)),
};
/** The crater is opened from a save: the south stands for a moment, behind the dark, for the picture of the way home. */
export function homeFromSave(): void {
  if (run.on || homeThere()) return;
  const at = { x: B.pos.x, y: B.pos.y, z: B.pos.z, face: B.face };
  set();
  standThere(kept.relay ?? TOP);
  endState();
  keepHome([rimMirror()]);
  southStation.leave();
  B.pos.set(at.x, at.y, at.z);
  B.face = at.face;
}
/** For a test address: as if a save had been closed at this step. Called before enter(false). */
export function southAt(step: SouthStep): void {
  resetKept();
  if (step === 'way') return;
  kept.mast = true;
  kept.line = WAY.length;
  if (step === 'relay') {
    run.from = { x: -8, z: 96, face: 0.25 };
    return;
  }
  kept.relay = { ...TOP };
  kept.spot = ({ valley: 'mouth', trench: 'trench', rim: 'rim' } as const satisfies Record<Exclude<SouthStep, 'way' | 'relay'>, Spot>)[step];
}
/** For the hooks. */
export const south = { run, kept, relay, feel, along, mayStand, MIRROR, EDGE };
