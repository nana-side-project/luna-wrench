// From the game's numbers to the few words the music knows: place, time of day, part of the story. Pure.
import type { Phase } from '../../game/state';
import { BASES, RABBIT, type GP } from '../../world/layout';
import { inShadow } from '../../world/terrain';
import type { MusicScene } from './scheduler';

/** How near (m) belongs to a place. */
const NEAR = { rocket: 13, rabbit: 20, ruin: 17 } as const;

/** Where a point of the map belongs. The rocket's circle is Mira's; then the cold hollows, the ruins, the rabbit rock. */
export function placeAt(x: number, z: number): MusicScene['place'] {
  const near = (p: GP, r: number): boolean => Math.hypot(x - p.x, z - p.z) < r;
  if (Math.hypot(x, z) < NEAR.rocket) return 'rocket';
  if (inShadow(x, z)) return 'cold';
  for (const b of BASES) if (near(b, NEAR.ruin)) return 'ruin';
  return near(RABBIT, NEAR.rabbit) ? 'rabbit' : 'plain';
}

/** Lunar time of day (0..1, world/sky.ts: up at 0, down at 0.8) to the four lights the music knows. */
export function timeAt(tau: number): MusicScene['time'] {
  if (tau >= 0.8) return tau > 0.97 ? 'dawn' : 'night';
  return tau < 0.14 ? 'dawn' : tau < 0.62 ? 'day' : 'dusk';
}

/**
 * Cutscenes and the reward's typed lines are 'opening' for the music: only composed cues, no phrase of its own that the
 * next cue would cut. Once the continue button stands there, it may play again.
 */
export function phaseOf(p: Phase, rewardDone: boolean): MusicScene['phase'] {
  if (p === 'play' || p === 'end') return p;
  return p === 'reward' && rewardDone ? 'reward' : 'opening';
}
