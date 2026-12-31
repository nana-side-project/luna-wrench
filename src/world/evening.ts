// The evening of chapter 2: the sun goes from where the test fire left it to where it stays until the crater is lit, and its light turns
// gold. Only this file and the movies that put it back write `light.gold`. The end of the way is CH2.tau: the light in the crater and the
// baked shade of the valley are worked out for that direction.
import { CH2 } from '../config/tuning';
import { lerp } from '../core/math';
import { light } from '../render/lighting';
import { setSun } from './sky';

/** The hour in which chapter 1 ends. */
export const NOON = 0.54;
/** 0: as chapter 1 ends; 1: the evening. Give it an eased k; the shadows are drawn anew each time. */
export function evening(k: number): void {
  light.gold = Math.min(1, Math.max(0, k));
  setSun(lerp(NOON, CH2.tau, light.gold));
}
