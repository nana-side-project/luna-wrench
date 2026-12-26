// The time between two puzzles of chapter 1: Bolt gathers dark iron sand, or does not, until he asks Mira about the next
// part. In the state it is S.gather in phase 'play', with S.p already counting the part that comes next (so the ship
// shows what is fitted, she has her new name and windows, and an older build would simply go on with that puzzle).
// flow.ts enters it (startGather) and leaves it (askNext -> startPuzzle); this file holds what goes on meanwhile: the
// rules of what may be dug, the clocks (the hints', the quiet minute's, the bench's reminder), and what is saved.
import type { ToolId } from '../config/tools';
import { BENCH } from '../config/tools';
import { GATHER, IRON } from '../config/tuning';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { setShadowReach } from '../render/renderer';
import { D } from '../ui/dom';
import { glowGoal, hideHint, hideHintLater, promptText, showHint, showWaitUI, shipMark, type Goal } from '../ui/hud';
import { mline, miraLine } from '../ui/text';
import { pdelay } from '../story/timing';
import { callOut } from '../world/mira-lights';
import { decodeCombed, decodeDug, digOut, dug, encodeCombed, encodeDug, resetDug } from '../world/iron-dug';
import { newReminder, resetReminder, stepReminder } from './bench-reminder';
import { CH, inLaterChapter } from './chapters';
import { iron, isFull, kit, loadIron, onIron, pour, resetIron, saveIron, takeUp } from './iron';
import { flushSave, readAside, registerAside, registerSaveExt, requestSave, writeAside } from './save';
import { G, OP, S } from './state';
import { benchStage, canMakeAny, leadToBench, loadTools, onTools, resetTools, saveTools, story } from './tools';

/** What she calls after a quiet minute, and how fast she says it (ms a character). */
export interface GatherCall {
  text: string;
  speed: number;
}
/** The words, registered by content (chapters/ch1/gather-text.ts). */
export const gatherText = { goal: { t: '', p: '' } as Goal, dig: '', digButton: '', ask: '', askButton: '', give: '', giveButton: '', full: '', back: '', ship: '', iron: '', port: '',
  /** the bench: how it is called (the circle's word), what the words over his head and the button say of it, the faint reminder */
  bench: '', benchOpen: '', benchOpenButton: '', benchRaise: '', benchRaiseButton: '', remind: '',
  /** the tools' names on its page, and what it says of another shelf to come */
  tools: {} as Record<ToolId, string>, shelf: '',
  /** the one line under the goal until the first tool is made */
  lead: { dig: '', bring: '', raise: '', open: '' } as Record<LeadStep, string>,
  /** the button that throws, and the row of the view in the pause menu with its two choices */
  throwButton: '',
  /** the circle on a ball that lies about, the one line about the first that came down short, and what stands beside the amount of one thrown into the middle */
  ball: '', ballHint: '', centre: '', view: '', viewBehind: '', viewEyes: '',
  call: (_next: number): GatherCall | null => null };

/** The way to the first tool: dig, bring it to the ship, put the bench together, open it. */
export type LeadStep = 'dig' | 'bring' | 'raise' | 'open';

/** Between two puzzles. */
export const gathering = (): boolean => S.gather && S.opened && !S.done;
/** Dark sand gives iron: from the moment the first part is on the ship. */
export const canGather = (): boolean => S.opened && !S.done && S.p > 1;

/**
 * What else takes his hands or the player's eyes: the open bench, a throw. Each side adds its own question here once.
 * While one says yes the hints' clock stands still, nobody calls him, and the quiet minute begins anew.
 */
export const occupied: (() => boolean)[] = [];
/** The same for what only stops the hints' clock: the rake in dark sand (he may walk on like that without a thought). */
export const absorbed: (() => boolean)[] = [];
export const isOccupied = (): boolean => occupied.some((f) => f());
/** Where he is led until the first tool is made; null afterwards, and in a puzzle. */
export function leadStep(): LeadStep | null {
  if (!gathering() || !leadToBench()) return null;
  const s = benchStage();
  if (s === 'up') return 'open';
  if (s === 'ready') return 'raise';
  return iron.given + iron.out + iron.back >= BENCH.raiseAt ? 'bring' : 'dig';
}
/** The faint 「作業台で強化する」: on while it is to be seen (game/bench-reminder.ts has the rule). */
export const remind = { on: false };
export const reminder = newReminder();

/**
 * t: s since this gathering time began or was gone on with; quiet: s in which he did nothing of it; calls: how often she
 * has called him; calm: it has only just begun, and nothing is said, framed or offered yet.
 */
export const gather = { t: 0, quiet: 0, calls: 0, calm: false };
/** on: she has been asked, and the picture dips into the dark before the puzzle begins (flow.ts, askNext). */
export const asking = { on: false };
/** wide: the view still stands farther off than usual, at this distance (0: not); grace: s the hint clock still stands after a scoop; unsaved: s since the first scoop that is not in the save yet (0: none); gave: s since a hand-in ended. */
const run = { wide: 0, grace: 0, unsaved: 0, gave: 1e3 };
/** A hand-in has only just ended: whoever taps the button again has not asked her anything. */
export const justGave = (): boolean => run.gave < GATHER.afterGive;

/** The picture of the gathering time, begun or gone on with: nothing of a puzzle is on the screen. */
export function gatherScene(): void {
  Object.assign(gather, { t: 0, quiet: 0, calls: 0 });
  run.grace = run.wide = 0;
  endCalm();
  hideHint(); // nor does an old hint outlive its puzzle
  G.mlv = S.p - 1;
  G.waitK = 0;
  showWaitUI(false);
  D.photo.hidden = D.sig.hidden = D.clock.hidden = D.words.hidden = true;
  D.photo.classList.remove('big');
  setShadowReach(false);
}

/** It has only just begun: what she told him last rings on, and he is seen from farther off (flow.ts, startGather). */
export function beginCalm(): void {
  gather.calm = true;
  D.goal.classList.add('goal-waits');
  Object.assign(cam, GATHER.first);
  run.wide = cam.dist;
}
/** He has begun something, or a moment has passed: the goal comes up, and the button says what it does. */
export function endCalm(): void {
  gather.calm = false;
  D.goal.classList.remove('goal-waits');
}
/** The view comes closer as he walks; whoever sets its distance himself keeps that. */
function comeCloser(rdt: number): void {
  if (!run.wide || B.moveAmt < 0.1) return;
  if (cam.dist !== run.wide || cam.fp) {
    run.wide = 0;
    return;
  }
  const k = 1 - Math.exp(-GATHER.viewIn * rdt), { dist, pitch } = GATHER.view;
  cam.dist += (dist - cam.dist) * k;
  cam.pitch += (pitch - cam.pitch) * k;
  run.wide = cam.dist - dist < 0.02 ? 0 : cam.dist;
}

/** He scoops at (x, z) in dark sand: what comes up goes on his back. Returns the grains. */
export function scoopAt(x: number, z: number): number {
  if (isFull()) return takeUp(0, x, z); // the ground keeps what he cannot carry
  return takeUp(Math.ceil(kit.scoop * digOut(x, z) - 1e-9), x, z);
}

/**
 * Once a frame in play, after the interactions. While he digs dark sand or hands it in (and a moment longer, from one
 * scoop to the next) the clock of the puzzle's hints stands still, for GATHER.hintHold seconds a puzzle at most.
 */
export function stepGather(rdt: number): void {
  const open = isOccupied();
  // until the first tool the line under the goal says it
  remind.on = stepReminder(reminder, rdt, gathering() && S.phase === 'play' && !OP.cineCam && !asking.on && !gather.calm && !open, canMakeAny() && !leadToBench(), D.prompt.hidden && D.hint.hidden && !D.stage.classList.contains('sub-on'));
  if (!canGather() || S.phase !== 'play') return;
  const busy = open || absorbed.some((f) => f()) || pour.on || (G.holdKind === 'dig' && !!G.inter?.iron && !isFull());
  run.gave += rdt;
  run.grace = busy ? GATHER.hintGrace : Math.max(0, run.grace - rdt);
  if (run.unsaved > 0 && (run.unsaved += rdt) >= IRON.saveEvery) {
    run.unsaved = 0;
    requestSave();
  }
  if (!S.gather) {
    if (run.grace > 0 && S.held < GATHER.hintHold) {
      const d = Math.min(rdt, GATHER.hintHold - S.held);
      S.held += d;
      if (S.matched) S.heldM += d;
    }
    return;
  }
  gather.t += rdt;
  if (gather.calm && (gather.t >= GATHER.calm || G.holdKind || B.moveAmt > 0.1)) endCalm();
  comeCloser(rdt);
  if (asking.on) return; // he has asked: nobody calls him
  // any hold counts as doing something: a dig in pale sand too
  gather.quiet = G.holdKind || open ? 0 : gather.quiet + rdt;
  if (gather.quiet >= (gather.calls ? GATHER.quietAgain : GATHER.quiet) && !mline.busy) callHim();
}

/** Nothing has happened for a while: her windows rise and the goal glows; the first time she calls him as well. */
function callHim(): void {
  const line = gather.calls++ ? null : gatherText.call(S.p), next = S.p;
  gather.quiet = 0;
  callOut(0.6);
  glowGoal();
  if (!line) return;
  void pdelay(GATHER.callLead * 1000, GATHER.callLead * 1000).then(() => {
    // he has begun something meanwhile: it can wait
    if (gathering() && S.p === next && S.phase === 'play' && !G.holdKind && !isOccupied() && !asking.on) void miraLine(line.text, line.speed);
  });
}

/* ---------- save ---------- */

const GROUND = 'lw-ground-v1';
/** The dug and combed ground, in an entry of its own: only when a hand-in ends, when a tool is made and when the page is left. */
export function saveGround(): void {
  if (!dug.dirty) return;
  if (writeAside(GROUND, JSON.stringify({ v: 1, id: iron.id, map: encodeDug(), comb: encodeCombed() }))) dug.dirty = false;
}
function loadGround(): void {
  resetDug();
  try {
    const d = JSON.parse(readAside(GROUND) || 'null') as { v?: number; id?: string; map?: string; comb?: string } | null;
    if (d && d.v === 1 && d.id === iron.id && typeof d.map === 'string') {
      decodeDug(d.map);
      if (typeof d.comb === 'string') decodeCombed(d.comb);
    }
  } catch {
    /* fresh ground */
  }
}
/** A new game. `old`: parts fitted in a save from before the gathering (kept for the grant of a later step). */
export function resetGather(old = 0): void {
  resetTools();
  resetReminder(reminder);
  remind.on = false;
  resetIron(old);
  resetDug();
  endCalm();
  Object.assign(gather, { t: 0, quiet: 0, calls: 0 });
  Object.assign(run, { wide: 0, grace: 0, unsaved: 0, gave: 1e3 });
}
export function initGather(): void {
  story.now = () => (inLaterChapter() ? { chapter: CH.current, parts: 4 } : { chapter: 1, parts: S.done ? 4 : S.opened ? S.p - 1 : 0 });
  // before the iron: what his back may hold goes by the basket
  registerSaveExt('tools', { save: () => (S.opened ? saveTools() : undefined), load: loadTools });
  registerSaveExt('iron', {
    save: () => (S.opened ? saveIron() : undefined),
    load: (v) => {
      loadIron(v);
      loadGround();
    },
  });
  promptText.dig = () => gatherText.dig;
  // until the first hand-in the dark sand says what it is for; only between puzzles: in one it would look like a clue
  promptText.teach = () => gathering() && !iron.given && !isFull();
  shipMark.home = () => gathering() && isFull();
  promptText.ask = () => gatherText.ask;
  promptText.give = () => gatherText.give;
  promptText.bench = (raise) => (raise ? gatherText.benchRaise : gatherText.benchOpen);
  registerAside(GROUND, () => (dug.dirty = true)); // given up for want of room: to be written again
  const soon = (): void => void (run.unsaved ||= 1e-6);
  onIron('scoop', (e) => {
    if (e.got) soon();
  });
  onIron('comb', soon);
  onIron('back', soon);
  // his sand seems gone: the first time, one line says that it is not
  onIron('short', (e) => {
    soon();
    if (!e.first || !gathering()) return;
    showHint(gatherText.ballHint);
    hideHintLater(GATHER.ballHint * 1000);
  });
  onIron('back', () => {
    if (D.hint.dataset.h === gatherText.ballHint) hideHint();
  });
  onIron('land', () => {
    run.gave = 0;
    soon();
  });
  onTools('open', () => {
    resetReminder(reminder);
  });
  onTools('up', requestSave);
  onTools('made', () => {
    run.unsaved = 0;
    flushSave();
    saveGround();
  });
  // the amounts first, then the ground: whatever is lost in between, it is never his iron
  onIron('pourEnd', (e) => {
    run.gave = 0;
    if (!e.n) return;
    run.unsaved = 0;
    flushSave();
    saveGround();
  });
}
