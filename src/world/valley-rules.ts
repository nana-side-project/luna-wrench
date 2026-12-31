// What holds between the ship and the rim of the crater in the evening: how far he may go, and that he cannot run up a cliff. For
// into-place.ts setRules(): the plain stays drawn. STUB (package land): no steepness yet, and the valley is a plain box.
import { CAMERA, MOVE } from '../config/tuning';
import type { Place } from '../game/place';
import { COLLIDERS as SOUTH } from '../areas/south';
import { COLLIDERS, type Collider } from './props';

/** What stands in his way: the plain's own things, the front ridge (else a jump from the saddle lands him on its crest, over the relay's puzzle) and the big stone. */
let solid: Collider[] | null = null;
const inTheWay = (): Collider[] =>
  (solid ??= SOUTH.filter((c) => c.id === 'frontRidge' || c.id === 'strayStone').flatMap((c): Collider[] => {
    if (c.kind === 'circle') return [{ x: c.x, z: c.z, r: c.r, h: c.h }];
    const n = Math.ceil(Math.hypot(c.bx - c.ax, c.bz - c.az) / (c.r * 0.7));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: c.ax + ((c.bx - c.ax) * i) / n, z: c.az + ((c.bz - c.az) * i) / n, r: c.r, h: c.h }));
  }));

export interface ValleyOpts {
  /** the relay stands: her voice reaches the valley */
  open(): boolean;
  /** he runs against the edge of her voice (said by the chapter) */
  edge(): void;
  music: Place['music'];
}
export function valleyRules(o: ValleyOpts): Place {
  let x0 = NaN, z0 = NaN; // where he last stood well
  const free = (x: number, z: number): boolean => Math.hypot(x, z) <= MOVE.commsRadius || (o.open() && x > -50 && x < 19 && z > 100 && z < 239.5);
  return {
    colliders: [...COLLIDERS, ...inTheWay()],
    keep: (x, z) => {
      if (free(x, z) || x0 !== x0) return { x: (x0 = x), z: (z0 = z) };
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
