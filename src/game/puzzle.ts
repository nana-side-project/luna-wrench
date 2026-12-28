// The interface every puzzle implements. Systems (interactions, flow, saving, hints, the widget slot) only talk to
// puzzles through it. Chapter 1's puzzles (a buried part to dig up and install) implement `Puzzle`; chapter 2 on
// implement `ChapterPuzzle` and register through game/chapters.ts. Every chapter-2 field is optional on `Puzzle`, so
// chapter 1 keeps working unchanged.
import type * as THREE from 'three';
import type { GP } from '../world/layout';
import type { Goal } from '../ui/hud';
import type { Reward } from '../ui/overlays';
import type { GameState } from './state';

/** A point on the ground (y optional: the ground height there). */
export interface Vec3Like {
  x: number;
  y?: number;
  z: number;
}

/** Chapter-2 puzzle states: locked (its `requires` are not solved), active, solved. */
export type PuzzleState = 'locked' | 'active' | 'solved';

/** One step of a hint ladder: text with optional {向き} and {距離} (filled from the marker), or a function of the moment. */
export type HintLine = string | (() => string);

/** The 3-step 「ミラに聞く」 ladder of a puzzle (chapter2.md 7.1, 9 #24). The automatic hints say the same lines. */
export interface HintLadder {
  /** ① say the aim again, ② the sense or fact to use, ③ almost the answer (always with a pin) */
  lines: [HintLine, HintLine, HintLine];
  /** said instead of ③ when asked again after ③ (the pin shows again either way) */
  alt3?: HintLine;
  /** where ③'s pin goes and what {向き}/{距離} measure; null = no pin */
  marker?(): Vec3Like | null;
  /** which time set: 'normal' 90/180/300 s, 'short' 60/120/200 s (at すぐ: half) */
  profile: 'normal' | 'short';
}

/**
 * The single widget under the compass (3.8, 9 #15). The widget slot builds it once into its body element and
 * updates it only while its puzzle owns the slot.
 */
export interface WidgetSpec {
  /** small owner icon shown at the widget's left (text or inline SVG markup) */
  icon: string;
  /** build the widget's DOM into `el` (called once, the first time it is shown) */
  mount(el: HTMLElement): void;
  /** per frame while shown, with real elapsed seconds */
  update?(rdt: number): void;
}

/** The part buried for a puzzle. */
export interface Part {
  m: THREE.Object3D; // the part's mesh group
  gl: THREE.Sprite; // its glow
  home: GP; // where it is buried
  name: string; // shown in the goal, prompt and toast
  hit: number; // a dig this close finds it (m)
  near: number; // a dig this close is "near" (m)
}

/** What a chapter-1 save holds besides S (the prototype's hot-reload snapshot, plus a few puzzle extras). */
export interface SaveData extends Partial<GameState> {
  B?: { x: number; y: number; z: number };
  el?: number; // seconds into the current puzzle
  tau?: number; // lunar time of day
  rw?: boolean; // saved between a repair and its reward's continue button
  extra?: Record<string, unknown>;
}

/** What any chapter's puzzle can offer to the chapter systems. All optional on chapter 1's puzzles. */
export interface PuzzleExtras {
  /** stable id used by saves, records, hints and the widget slot ('c1-photo', 'c2-relay', ...) */
  key?: string;
  /** the record's label in the pause menu's きろく (e.g. 「1問目（写真）」) */
  title?: string;
  /** free-order chapters: keys that must be solved before this one becomes active */
  requires?: string[];
  /** its row on the checklist card (やることカード); no row when absent */
  checklist?: { label: string; sub: string };
  /** its widget in the slot under the compass */
  widget?: WidgetSpec;
  /** its landmark for the widget-owner rule (nearest wins), or null */
  anchor?(): Vec3Like | null;
  /** its 「ミラに聞く」 ladder */
  hints?: HintLadder;
  /** 0..1 nearness to the answer; an improvement of 0.05 within 15 s holds the hint clock */
  progress?(): number;
  /** Mira's-eye registrations (game/gaze.ts, a later package) */
  seeables?: unknown[];
  /** chapter 2 on: rebuild this puzzle's state from what save() returned */
  load?(data: unknown): void;
  /** the second line of Mira's resume greeting while this puzzle is current */
  recap?(): string;
}

/** How a puzzle begins. fromLine: the first iron has just ended, her windows have risen and the view is on the ship (puzzle 2). */
export interface StartHow {
  fromLine?: boolean;
}
export interface Puzzle extends PuzzleExtras {
  id: number; // 1..n, order of play
  part(): Part;
  /** called when the previous reward is dismissed */
  start(how?: StartHow): void;
  update(rdt: number, now: number): void;
  /** Mira's answer when Bolt talks to her at the rocket */
  /** He asks her. false: what she said was no help, and the clock of a lost player goes on (game/lost.ts). */
  talk(): void | false;
  /** goal while the part is neither found nor carried */
  goal(): Goal;
  reward: Reward;
  /** the part was just dug up */
  onFound(): void;
  /** Mira's line when it is found, and its typing speed */
  foundLine: [string, number];
  /** a dig near the answer / far from it */
  onDigNear?(): void;
  onDigFar?(farDigs: number): void;
  /** after the part is installed, before the reward (puzzle 4: the test fire) */
  install?(): Promise<void>;
  /** back to the state before the chapter started */
  reset(): void;
  /** rebuild this puzzle's scene state from a save (S is already restored) */
  restore(data: SaveData): void;
  /** extra values to keep in a save (chapter 1: kept in the save's `extra`) */
  save?(): Record<string, unknown>;
}

/**
 * A chapter-2-and-later puzzle. It registers into a chapter (game/chapters.ts); the chapter calls start() when it
 * becomes active and update() every frame while it is active. It reports progress with chapters.progress(key) and
 * calls chapters.solve(key) when it is solved.
 */
export interface ChapterPuzzle extends PuzzleExtras {
  key: string;
  /** became active (fresh, not from a save) */
  start?(): void;
  /** per frame while active (real elapsed seconds, performance.now()) */
  update?(rdt: number, now: number): void;
  /** the goal panel while this puzzle owns it (2 lines: what, how) */
  goal(): { t: string; p: string };
  /** the puzzle's own values for the save (flags, aims, positions) */
  save?(): unknown;
  /** after it is solved (or when a chapter restarts): tidy its scene objects */
  reset?(): void;
}
