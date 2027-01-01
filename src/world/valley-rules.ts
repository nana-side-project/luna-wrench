// What holds between the ship and the rim of the crater in the evening: how far he may go, and that he cannot run up a cliff. For
// into-place.ts setRules(): the plain stays drawn. Where the walls and the edges are: terrain/region.ts.
import { B } from '../actors/bolt';
import { COLLIDERS as SOUTH } from '../areas/south';
import { CAMERA } from '../config/tuning';
import type { Place } from '../game/place';
import { COLLIDERS, type Collider } from './props';
import { prepareSouth } from './terrain/region';
import { valleyRocks } from './valley-rocks';
import { alongWalls, intoValley, slidesOn } from './terrain/valley-walk';

/** What stands in his way: the plain's own things, the front ridge (else a jump from the saddle lands him on its crest, over the relay's puzzle), the big stone, and the low ones in the slit. */
let solid: Collider[] | null = null;
const inTheWay = (): Collider[] =>
  (solid ??= [...SOUTH.flatMap((c): Collider[] => {
    if (c.kind === 'circle') return [{ x: c.x, z: c.z, r: c.r, h: c.h }];
    const n = Math.ceil(Math.hypot(c.bx - c.ax, c.bz - c.az) / (c.r * 0.7));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: c.ax + ((c.bx - c.ax) * i) / n, z: c.az + ((c.bz - c.az) * i) / n, r: c.r, h: c.h }));
  }), ...valleyRocks().filter((r) => r.kind === 'slit').map((r) => ({ x: r.x, z: r.z, r: r.w * 0.85, h: r.h }))]);

export interface ValleyOpts {
  /** the relay stands: her voice reaches the valley */
  open(): boolean;
  /** he runs against the edge of her voice (said by the chapter) */
  edge(): void;
  music: Place['music'];
}
/** From here on south (z, m) her voice reaches as far as he can go, once the relay stands. */
const SOUTH_FROM = 60;
/** m/s down a wall he has come down on. */
const SLIDE = 5;
export function valleyRules(o: ValleyOpts): Place {
  prepareSouth();
  let x0 = NaN, z0 = NaN; // where he stood a moment ago
  let loose = true; // he began where he may not be (a test address, a scene): free until he is inside
  return {
    colliders: [...COLLIDERS, ...inTheWay()],
    keep: (x, z) => {
      if (!((x - x0) ** 2 + (z - z0) ** 2 < 9)) loose = true;
      else if (!loose) ({ x, z } = alongWalls(x0, z0, x, z, B.pos.y));
      const p = intoValley(x, z, o.open());
      if (loose && p.out) return { x: (x0 = x), z: (z0 = z) };
      if (p.out) {
        if (!o.open() || p.z < SOUTH_FROM) o.edge(); // on the way south with her: a hill, a wall or the crater's edge, no word
        Object.assign(p, alongWalls(x0, z0, p.x, p.z, B.pos.y));
      }
      loose = false;
      return { x: (x0 = p.x), z: (z0 = p.z) };
    },
    // whoever lands on a wall comes down it on both feet
    carry: (x, z, ground) => {
      if (!ground) return null;
      const s = slidesOn(x, z);
      return s ? { vx: -s.x * SLIDE, vz: -s.z * SLIDE } : null;
    },
    pitch: CAMERA.pitchRest,
    lookAbove: CAMERA.lookAbove,
    view: () => {},
    gaze: () => {},
    step: () => null,
    music: o.music,
  };
}
