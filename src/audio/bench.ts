// The notes of the workbench: his wrench on iron, wood, wire and light metal, in a run that comes closer and closer and ends
// in a snap. Pure and tested; the sounds themselves are cues in sfx.ts. Never two knocks alone: that belongs to the story.
import type { ToolId } from '../config/tools';
import { SCALE, note } from './synth';
import { cue } from './sfx';

export type Stuff = 'iron' | 'wood' | 'wire' | 'light';
export const STUFF: Readonly<Record<ToolId, Stuff>> = { width: 'iron', basket: 'wood', throw: 'wire', pull: 'iron', legs: 'wire', teeth: 'light', aim: 'light', auto: 'wire' };
/** When the wrench comes down, 0..1 of the time he works at a piece. Every stuff has a beat of its own. */
export const BEATS: Readonly<Record<Stuff, readonly number[]>> = {
  iron: [0.15, 0.34, 0.5, 0.63, 0.74, 0.83, 0.91],
  wood: [0.15, 0.27, 0.48, 0.6, 0.73, 0.82, 0.91],
  wire: [0.15, 0.38, 0.46, 0.54, 0.73, 0.82, 0.91],
  light: [0.14, 0.25, 0.36, 0.47, 0.68, 0.78, 0.9],
};
/** For one of several, for the bench itself, and with reduced motion. */
export const SHORT: readonly number[] = [0.14, 0.34, 0.52, 0.68, 0.82];
export const RAISE: readonly number[] = [0.1, 0.25, 0.38, 0.5, 0.6, 0.69, 0.77, 0.84, 0.9];
const LOW: Readonly<Record<Stuff, number>> = { iron: SCALE.indexOf(note('A3')), wood: SCALE.indexOf(note('F#3')), wire: SCALE.indexOf(note('D4')), light: SCALE.indexOf(note('E4')) };
/** The note of blow i of n: up the scale by at most five steps, and always onto the same last one. */
export const tapHz = (s: Stuff, i: number, n: number): number => SCALE[LOW[s] + Math.round((5 * i) / Math.max(1, n - 1))]!;

export const tap = (s: Stuff, i: number, n: number): void => cue(s === 'wood' ? 'tapWood' : 'tapIron', { hz: tapHz(s, i, n), level: 0.8 + (0.2 * i) / n });
