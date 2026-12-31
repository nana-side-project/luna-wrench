// What holds between the ship and the rim of the crater in the evening: how far he may go, and that he cannot run up a cliff. For
// into-place.ts setRules(): the plain stays drawn. STUB (package land): no steepness yet, and the valley is a plain box.
import { CAMERA, MOVE } from '../config/tuning';
import type { Place } from '../game/place';
import { COLLIDERS } from './props';

export interface ValleyOpts {
  /** the relay stands: her voice reaches the valley */
  open(): boolean;
  /** he runs against the edge of her voice (said by the chapter) */
  edge(): void;
  music: Place['music'];
}
export function valleyRules(o: ValleyOpts): Place {
  let x0 = 0, z0 = 0;
  const free = (x: number, z: number): boolean => Math.hypot(x, z) <= MOVE.commsRadius || (o.open() && x > -50 && x < 19 && z > 100 && z < 239.5);
  return {
    colliders: COLLIDERS,
    keep: (x, z) => {
      if (free(x, z)) return { x: (x0 = x), z: (z0 = z) };
      o.edge();
      return { x: x0, z: z0 };
    },
    pitch: CAMERA.pitchRest,
    lookAbove: CAMERA.lookAbove,
    view: () => {},
    gaze: () => {},
    step: () => null,
    music: o.music,
  };
}
