// Bolt gathers dark iron sand: first in line, one thing after the other, between puzzles 1 and 2 (`gathering()`: S.gather, with
// S.p already counting the part that comes next; game/line.ts has what is seen of it), and from then on wherever and
// whenever he likes, in the middle of the puzzles. This file holds the rules of what may be dug, the clocks that go with it
// (the hints' stands still, the bench's reminder runs), and what is saved.
import type { ToolId } from '../config/tools';
import { REMIND } from '../config/tools';
import { GATHER, IRON } from '../config/tuning';
import { B } from '../actors/bolt';
import { setShadowReach } from '../render/renderer';
import { D } from '../ui/dom';
import { hideHint, hideHintLater, promptText, showHint, showWaitUI, shipMark, type Goal } from '../ui/hud';
import { watching } from '../ui/watch';
import { decodeCombed, decodeDug, digOut, dug, encodeCombed, encodeDug, resetDug } from '../world/iron-dug';
import { IN } from '../input/controls';
import { dropPlating, initPlating, plating, pourBegins, pourOver } from './plating';
import { newReminder, resetReminder, stepReminder } from './bench-reminder';
import { CH, inLaterChapter } from './chapters';
import { lineStep, type LeadStep } from './line-rules';
import { amounts, gaveOf, inLine, loadPlates, patch, resetPatching, savePlates } from './patching';
import { iron, isFull, kit, loadIron, onIron, pour, resetIron, saveIron, takeUp } from './iron';
import { flushSave, readAside, registerAside, registerSaveExt, requestSave, writeAside } from './save';
import { G, OP, S } from './state';
import { canMakeAny, leadToBench, loadTools, onTools, resetTools, saveTools, story } from './tools';

/** The words, registered by content (chapters/ch1/gather-text.ts). */
export const gatherText = { goal: { t: '', p: '' } as Goal, dig: '', digButton: '', give: '', giveButton: '', full: '', back: '', ship: '', iron: '', port: '',
  /** the bench: how it is called (the circle's word), what the words over his head and the button say of it, the faint reminder */
  bench: '', benchOpen: '', benchOpenButton: '', benchRaise: '', benchRaiseButton: '', remind: '',
  /** the tools' names on its page, and what it says of another shelf to come */
  tools: {} as Record<ToolId, string>, shelf: '',
  /** the one line under the goal in the first iron, by step */
  lead: { dig: '', bring: '', raise: '', open: '', comb: '', seal: '' } as Record<LeadStep, string>,
  /** what she says as the tear cuts her voice off (game/line.ts) */
  torn: '',
  /** the button that throws, and the row of the view in the pause menu with its two choices */
  throwButton: '',
  /** the circle on a ball that lies about, the one line about the first that came down short, and what stands beside the amount of one thrown into the middle */
  ball: '', ballHint: '', centre: '', view: '', viewBehind: '', viewEyes: '' };

/** In the first iron, between puzzles 1 and 2: there is one thing to do at a time, and no puzzle. */
export const gathering = (): boolean => S.gather && S.opened && !S.done;
/** Dark sand gives iron: from the moment the first part is on the ship. */
export const canGather = (): boolean => S.opened && !S.done && S.p > 1;

/**
 * What else takes his hands or the player's eyes: the open bench, a throw. Each side adds its own question here once.
 * While one says yes the hints' clock stands still.
 */
export const occupied: (() => boolean)[] = [];
/** The same for what only stops the hints' clock: the rake in dark sand (he may walk on like that without a thought). */
export const absorbed: (() => boolean)[] = [];
export const isOccupied = (): boolean => occupied.some((f) => f());
/** The one thing to do now, in the first iron; null: the tear is closed, or it is another time. */
export const leadStep = (): LeadStep | null => (gathering() && inLine() ? lineStep(amounts()) : null);
/** The faint 「作業台で強化する」: on while it is to be seen (game/bench-reminder.ts has the rule). */
export const remind = { on: false };
export const reminder = newReminder();

/** calm: the first iron has only just begun, and nothing is said, framed or offered yet (game/line.ts). */
export const gather = { calm: false };
/** grace: s the hint clock still stands after a scoop; unsaved: s since the first scoop that is not in the save yet (0: none). */
const run = { grace: 0, unsaved: 0 };

/** The hints' clocks stand still for what he does with the sand (GATHER.hintHold a puzzle at most). */
export const gatherHolds = (): boolean => run.grace > 0 && S.held < GATHER.hintHold;

/** The bare plain, with nothing of a puzzle on the screen: the first iron begins, or another puzzle will at once. */
export function gatherScene(): void {
  run.grace = 0;
  dropPlating();
  hideHint(); // an old hint does not outlive its puzzle
  G.mlv = S.p - 1;
  G.waitK = 0;
  showWaitUI(false);
  D.photo.hidden = D.sig.hidden = D.clock.hidden = D.words.hidden = true;
  D.photo.classList.remove('big');
  setShadowReach(false);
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
  // whoever has forgotten the bench: in play, near the ship, and never while he waits for the shadow
  const counts = canGather() && !gathering() && S.phase === 'play' && !watching() && !OP.cineCam && !S.waiting && !open && Math.hypot(B.pos.x, B.pos.z) < REMIND.near;
  remind.on = stepReminder(reminder, rdt, counts, canMakeAny(), D.prompt.hidden && D.hint.hidden && !D.stage.classList.contains('sub-on'));
  if (!canGather() || S.phase !== 'play') return;
  const busy = open || absorbed.some((f) => f()) || pour.on || (G.holdKind === 'dig' && !!G.inter?.iron && !isFull());
  run.grace = busy ? GATHER.hintGrace : Math.max(0, run.grace - rdt);
  if (run.unsaved > 0 && (run.unsaved += rdt) >= IRON.saveEvery) {
    run.unsaved = 0;
    requestSave();
  }
  if (!S.gather && !S.found && watching()) return void (S.t0 += rdt * 1000); // a scene to watch is no time of the puzzle's, however many there are
  if (S.gather || run.grace <= 0 || S.held >= GATHER.hintHold) return;
  const d = Math.min(rdt, GATHER.hintHold - S.held);
  S.held += d;
  if (S.matched) S.heldM += d;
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
  resetPatching();
  resetDug();
  gather.calm = false;
  Object.assign(run, { grace: 0, unsaved: 0 });
}
export function initGather(): void {
  story.now = () => (inLaterChapter() ? { chapter: CH.current, parts: 4 } : { chapter: 1, parts: S.done ? 4 : S.opened ? S.p - 1 : 0, line: gathering() });
  // before the iron: what his back may hold goes by the basket
  registerSaveExt('tools', { save: () => (S.opened ? saveTools() : undefined), load: loadTools });
  registerSaveExt('iron', {
    save: () => (S.opened ? saveIron() : undefined),
    load: (v) => {
      loadIron(v);
      loadGround();
    },
  });
  registerSaveExt('plates', { save: () => (S.opened ? savePlates() : undefined), load: loadPlates });
  promptText.dig = () => gatherText.dig;
  // until the first hand-in the dark sand says what it is for; not in a puzzle, where it would look like a clue
  promptText.teach = () => gathering() && !iron.given && !isFull();
  shipMark.home = () => ['bring', 'seal'].includes(leadStep() ?? '');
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
    if (!e.first) return;
    showHint(gatherText.ballHint);
    hideHintLater(GATHER.ballHint * 1000);
  });
  onIron('back', () => {
    if (D.hint.dataset.h === gatherText.ballHint) hideHint();
  });
  onIron('pourStart', pourBegins);
  onIron('pour', patch);
  occupied.push(() => !!plating.on);
  initPlating();
  onIron('land', (e) => {
    gaveOf(e.n);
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
    const line = gathering() && inLine(), held = IN.eHeld && !isOccupied();
    if (e.n) gaveOf(e.n);
    pourOver(line, line && !leadStep(), held); // Bolt goes up to his plates himself
    if (!e.n) return;
    run.unsaved = 0;
    flushSave();
    saveGround();
  });
}
