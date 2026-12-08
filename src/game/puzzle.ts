// The interface every puzzle implements. Systems (interactions, flow, saving) only talk to puzzles through it.
import type * as THREE from 'three';
import type { GP } from '../world/layout';
import type { Goal } from '../ui/hud';
import type { Reward } from '../ui/overlays';
import type { GameState } from './state';

/** The part buried for a puzzle. */
export interface Part {
  m: THREE.Object3D; // the part's mesh group
  gl: THREE.Sprite; // its glow
  home: GP; // where it is buried
  name: string; // shown in the goal, prompt and toast
  hit: number; // a dig this close finds it (m)
  near: number; // a dig this close is "near" (m)
}

/** What a save holds besides S (the prototype's hot-reload snapshot, plus a few puzzle extras). */
export interface SaveData extends Partial<GameState> {
  B?: { x: number; y: number; z: number };
  el?: number; // seconds into the current puzzle
  tau?: number; // lunar time of day
  rw?: boolean; // saved between a repair and its reward's continue button
  extra?: Record<string, unknown>;
}

export interface Puzzle {
  id: number; // 1..n, order of play
  part(): Part;
  /** called when the previous reward is dismissed */
  start(): void;
  update(rdt: number, now: number): void;
  /** Mira's answer when Bolt talks to her at the rocket */
  talk(): void;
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
  /** extra values to keep in a save */
  save?(): Record<string, unknown>;
}
