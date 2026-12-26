// How the ship lies or stands in each stage of her repair. The bones are in world/ship-parts.ts, the numbers in
// config/ship.ts. EMPTY for now: she always stands as she did before (stage 1 to 4).
import type { ShipStage } from '../config/ship';

/**
 * Put her into the pose of `stage`: how she leans, leg, terminal, nose, wings, dust, colliders, contact shadow. It does not
 * show or hide the fitted parts; that is setRepaired() in world/rocket.ts. It works at once and moves nothing by itself.
 * k: how far she has got there from the stage before, 0..1; a healing drives it, everybody else leaves it at 1.
 * Called by the opening, a reset, a loaded game and the debug hooks.
 */
export function shipPose(_stage: ShipStage, _k = 1): void {}

/** Once a frame (main.ts): plates on their way, sparks in the tear, dust that falls. */
export function stepShip(_rdt: number): void {}
