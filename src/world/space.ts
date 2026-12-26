// Space, a set of the short movies like the cabin (render/stage.ts): the ship before the fall, the Moon below, the Earth,
// stars, the stone. Shots and numbers: config/space.ts, the ship: pastShip() in world/ship-past.ts. EMPTY for now.
import type { SpaceShotName } from '../config/space';

/**
 * Show one shot from start to end: the set takes the Moon's place (stage.now), and gives it back when no other shot of it follows
 * at once. False, at once, when the set is not ready or not in this build: the movie goes on with what it has. It never rejects.
 */
export async function playSpace(_shot: SpaceShotName): Promise<boolean> {
  return false;
}
