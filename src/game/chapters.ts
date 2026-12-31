// Chapter registry (chapter 2 on). A chapter is { id, title, order, puzzles, begin(), resume(save) }; content
// registers chapters and their puzzles here, systems never import chapter content.
// - Puzzle states: locked / active / solved. 'linear': each puzzle needs the one before it; 'free': a puzzle is
//   active as soon as every key in its `requires` is solved.
// - Puzzles report progress with progress(key) (resets that puzzle's hint clock, saves soon) and finish with
//   solve(key) (unlocks what depended on it, saves soon).
// - Chapter 1 is not driven from here: game/flow.ts plays it exactly as before and hands off to chapter 2's begin()
//   when its last reward is dismissed (if a chapter 2 is registered).
// No DOM: unit-testable.
import type { ChapterPuzzle, PuzzleState } from './puzzle';
import type { Abilities, PuzzleSave, SaveV2 } from './save';
import { registerSave, requestSave } from './save';
import { hintClock, hintStep, progressEvent as hintProgress, registerHints, unregisterHints, type HintStep } from './hints';

export interface Chapter {
  id: number;
  /** the chapter's name (「凍ったクレーター」), for the chapter title card and the records */
  title: string;
  order: 'linear' | 'free';
  puzzles: ChapterPuzzle[];
  /** a fresh start, handed off from the previous chapter (puzzle states are already initialised) */
  begin(): void | Promise<void>;
  /** continue from a save (puzzle states, hint steps and save sections are already restored) */
  resume(save: SaveV2): void | Promise<void>;
  /** the resume greeting's second line (7.3); null = no greeting (e.g. before the opening cinematics are over) */
  recap?(save: SaveV2): string | null;
  /** the chapter's aim: an extra greeting line after 3+ days away */
  aim?: string;
  /** the goal panel when no puzzle provides one (between puzzles, in story beats) */
  goal?(): { t: string; p: string } | null;
  /**
   * 「？ ミラに聞く」 when no active puzzle has a hint ladder (between puzzles, in story beats): Mira's answer, built
   * when asked. Without it the ask button hides at such moments (7.1: asking always gets an answer).
   */
  hint?(): string | null;
  /** it opens the picture itself: 「つづきから」 begins in the dark, and no picture of the plain is seen before the chapter's own */
  opens?: boolean;
  /** Mira answers whenever she is asked (the key, the pause menu), also while her button is not there; hints never come by themselves (the chapter has its own clock for the button) */
  answers?: boolean;
  /** per frame while the chapter runs (real seconds) */
  update?(rdt: number, now: number): void;
  /** it is left for a new game: whatever it has put on the screen, under his hands and round him goes. Safe at any moment, and twice. */
  leave?(): void;
}

/** The running chapter's progress (saved through the 'puzzles' section and `checkpoint`/`seen`). */
export const CH = {
  /** the running chapter (1 = chapter 1, driven by game/flow.ts) */
  current: 1,
  states: {} as Record<string, PuzzleState>,
  /** play seconds spent while each puzzle was active */
  times: {} as Record<string, number>,
  flags: {} as Record<string, Record<string, number | boolean | string>>,
};

/** Bolt's and Mira's abilities (the save's `abilities`). ask: 「？ ミラに聞く」 can be used (chapter 2 from R-5). */
export const abilities: Abilities = { eye: false, headlight: false, thruster: false, retrace: false, ask: false };
registerSave('abilities', {
  save: () => ({ ...abilities }),
  load: (v) => {
    Object.assign(abilities, v);
  },
});

/**
 * Shared texts registered by content (chapters/common/lines.ts): the first line of every resume greeting, the
 * checklist card's default title, and the chapter title card's number line (「第2章」).
 */
export const chapterText = { resumeFirst: '', checklistTitle: '', chapterNo: (no: number): string => String(no) };

const chapters = new Map<number, Chapter>();
type Ev = 'solved' | 'progress' | 'active' | 'changed';
const subs: Record<Ev, ((key: string) => void)[]> = { solved: [], progress: [], active: [], changed: [] };
/** active puzzles of the running chapter, in authored order (kept, not rebuilt every frame) */
const activeList: ChapterPuzzle[] = [];

export function registerChapter(ch: Chapter): void {
  chapters.set(ch.id, ch);
}
export const getChapter = (id: number): Chapter | undefined => chapters.get(id);
export const hasChapter = (id: number): boolean => chapters.has(id);
export const currentChapter = (): Chapter | undefined => chapters.get(CH.current);
/** chapter 2 or later is running (systems that chapter 1 must not see check this) */
export const inLaterChapter = (): boolean => CH.current >= 2 && chapters.has(CH.current);

/** Listen for puzzle events of the running chapter ('changed' fires after any state change). */
export function onChapterEvent(ev: Ev, fn: (key: string) => void): void {
  subs[ev].push(fn);
}
const emit = (ev: Ev, key: string): void => {
  for (const f of subs[ev]) f(key);
};

export function findPuzzle(key: string): ChapterPuzzle | undefined {
  for (const ch of chapters.values()) for (const p of ch.puzzles) if (p.key === key) return p;
  return undefined;
}
export const puzzleState = (key: string): PuzzleState => CH.states[key] ?? 'locked';
/** The running chapter's active puzzles (the same array each call; do not keep or change it). */
export const activePuzzles = (): readonly ChapterPuzzle[] => activeList;

function rebuildActive(): void {
  activeList.length = 0;
  const ch = currentChapter();
  if (!ch) return;
  for (const p of ch.puzzles) if (CH.states[p.key] === 'active') activeList.push(p);
}

function requiresOf(ch: Chapter, i: number): string[] {
  const p = ch.puzzles[i];
  if (ch.order === 'linear') return i > 0 ? [ch.puzzles[i - 1].key] : [];
  return p.requires ?? [];
}

function becomeActive(p: ChapterPuzzle, fresh: boolean, step: HintStep = 0, clock = 0): void {
  CH.states[p.key] = 'active';
  if (p.hints) registerHints(p.key, p.hints, p.progress ? () => p.progress!() : undefined, step, clock);
  if (fresh) p.start?.();
  emit('active', p.key);
}

/** Make every locked puzzle whose requirements are met active. */
function unlock(ch: Chapter, fresh: boolean): void {
  let changed = true;
  while (changed) {
    changed = false;
    ch.puzzles.forEach((p, i) => {
      if ((CH.states[p.key] ?? 'locked') !== 'locked') return;
      if (requiresOf(ch, i).every((k) => CH.states[k] === 'solved')) {
        becomeActive(p, fresh);
        changed = true;
      }
    });
  }
}

/** Start a chapter fresh: initial puzzle states, then its begin(). */
export async function enterChapter(id: number): Promise<void> {
  const ch = chapters.get(id);
  if (!ch) return;
  CH.current = id;
  for (const p of ch.puzzles) {
    CH.states[p.key] = 'locked';
    CH.times[p.key] = 0;
    CH.flags[p.key] = {};
  }
  unlock(ch, true);
  rebuildActive();
  emit('changed', '');
  requestSave();
  await ch.begin();
}

/** Force a puzzle active (a story trigger), whatever its requirements. */
export function activate(key: string): void {
  const p = findPuzzle(key);
  if (!p || CH.states[key] === 'active' || CH.states[key] === 'solved') return;
  becomeActive(p, true);
  rebuildActive();
  emit('changed', key);
  requestSave();
}

/** The puzzle moved forward (7.2's progress events): its hint clock restarts and the game saves soon. */
export function progress(key: string): void {
  hintProgress(key);
  emit('progress', key);
  requestSave();
}

/** The puzzle is solved: what depended on it unlocks, the game saves soon. */
export function solve(key: string): void {
  if (CH.states[key] === 'solved') return;
  CH.states[key] = 'solved';
  unregisterHints(key);
  emit('solved', key);
  const ch = currentChapter();
  if (ch) unlock(ch, true);
  rebuildActive();
  emit('changed', key);
  requestSave();
}

/** A puzzle's own flags (kept in the save's puzzles[key].flags). */
export function puzzleFlags(key: string): Record<string, number | boolean | string> {
  return (CH.flags[key] ??= {});
}

/** Per frame (real seconds): active puzzles update; play time is counted for each active puzzle. */
export function tickChapter(rdt: number, now: number, playing: boolean): void {
  const ch = currentChapter();
  if (!ch || CH.current < 2) return;
  ch.update?.(rdt, now);
  for (let i = 0; i < activeList.length; i++) {
    const p = activeList[i];
    if (playing) CH.times[p.key] = (CH.times[p.key] || 0) + rdt;
    p.update?.(rdt, now);
  }
}

/** The 'puzzles' part of the save for the running chapter (chapter 1 is described by its own snapshot). */
export function savePuzzles(prev: Record<string, PuzzleSave>): Record<string, PuzzleSave> {
  const out: Record<string, PuzzleSave> = { ...prev };
  const ch = currentChapter();
  if (!ch || CH.current < 2) return out;
  for (const p of ch.puzzles) {
    out[p.key] = {
      state: CH.states[p.key] ?? 'locked',
      flags: { ...(CH.flags[p.key] || {}) },
      hintStep: hintStep(p.key),
      hintClock: hintClock(p.key),
      time: CH.times[p.key] || 0,
      data: p.save ? p.save() : undefined,
    };
  }
  return out;
}

/** Restore a chapter's puzzle states, flags, hint steps and data from a save (before the chapter's resume()). */
export function restoreChapter(save: SaveV2): Chapter | undefined {
  const ch = chapters.get(save.chapter);
  if (!ch) return undefined;
  CH.current = save.chapter;
  // earlier chapters: states and times only (for the records)
  for (const c of chapters.values()) {
    if (c.id >= save.chapter) continue;
    for (const p of c.puzzles) {
      const ps = save.puzzles[p.key];
      if (!ps) continue;
      CH.states[p.key] = ps.state;
      CH.times[p.key] = ps.time;
    }
  }
  for (const p of ch.puzzles) {
    const ps = save.puzzles[p.key];
    CH.states[p.key] = ps ? ps.state : 'locked';
    CH.times[p.key] = ps ? ps.time : 0;
    CH.flags[p.key] = ps ? { ...ps.flags } : {};
    if (ps && ps.data !== undefined) p.load?.(ps.data);
    if (CH.states[p.key] === 'active') becomeActive(p, false, ps ? ps.hintStep : 0, ps ? ps.hintClock : 0);
  }
  unlock(ch, false);
  rebuildActive();
  emit('changed', '');
  return ch;
}

/** The current puzzle's resume line: the chapter's recap, else the first active puzzle's recap(). */
export function recapLine(save: SaveV2): string | null {
  const ch = chapters.get(save.chapter);
  if (!ch) return null;
  if (ch.recap) return ch.recap(save);
  for (const p of activeList) if (p.recap) return p.recap();
  return null;
}

/** Records for the pause menu (chapter 2 on): label and seconds of each puzzle the player has reached. */
export function chapterRecords(): { label: string; secs: number; done: boolean }[] {
  const out: { label: string; secs: number; done: boolean }[] = [];
  for (const ch of [...chapters.values()].sort((a, b) => a.id - b.id)) {
    if (ch.id > CH.current) continue;
    for (const p of ch.puzzles) {
      const st = CH.states[p.key];
      if (!st || st === 'locked' || !p.title) continue;
      out.push({ label: p.title, secs: CH.times[p.key] || 0, done: st === 'solved' });
    }
  }
  return out;
}

/** Forget every chapter's progress (a new game). Registrations stay. */
export function resetChapters(): void {
  if (CH.current >= 2) currentChapter()?.leave?.();
  Object.assign(CH, { current: 1, states: {}, times: {}, flags: {} });
  Object.assign(abilities, { eye: false, headlight: false, thruster: false, retrace: false, ask: false });
  for (const ch of chapters.values()) for (const p of ch.puzzles) unregisterHints(p.key);
  rebuildActive();
}
