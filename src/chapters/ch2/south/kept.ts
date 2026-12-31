// What the south keeps in a save, under its two puzzles, and where he comes back to (docs/design/ch2-parts/south.md 10).
import { RELAY } from '../../../config/relay';
import { MOVE } from '../../../config/tuning';
import { allThree, relaySees } from '../../../game/relay-sees';
import { STEEP, intoValley, steepness } from '../../../world/terrain/valley-walk';
import { WAY } from './lines';

/** How far he has come in the valley: the last place where he can be put down again. */
export const SPOTS = {
  hill: null,
  mouth: { x: -8, z: 131, face: 0 },
  slit: { x: -22, z: 161, face: -0.9 },
  trench: { x: -32, z: 188, face: 0.2 },
  over: { x: -30, z: 204, face: 0.25 },
  rim: { x: -24.5, z: 226, face: 0.1 },
} as const;
export type Spot = keyof typeof SPOTS;
export const SPOT_ORDER = Object.keys(SPOTS) as Spot[];
export interface Stand {
  x: number;
  z: number;
  yaw: number;
}
const blank = () => ({
  /** he has the mast on his back */
  mast: false,
  /** how many of the lines of the way she has said */
  line: 0,
  tries: 0,
  /** which lamps a try has lit so far, one bit each: a new combination is a new kind of try */
  kinds: [] as number[],
  best: 0,
  /** a jump has lit a lamp */
  jumped: false,
  relay: null as Stand | null,
  spot: 'hill' as Spot,
  /** m along the way out he has followed */
  far: 0,
  /** she has said the line of the small steps */
  small: false,
});
export const kept = blank();
export const resetKept = (): void => void Object.assign(kept, blank());

const num = (v: unknown, lo: number, hi: number, or: number): number => (typeof v === 'number' && v >= lo && v <= hi ? v : or);
type Loose = Record<string, unknown>;
const loose = (v: unknown): Loose => (v && typeof v === 'object' ? (v as Loose) : {});
/** The relay stands where all three are seen, or it does not stand. */
export const standOf = (v: unknown): Stand | null => {
  const { x, z, yaw } = loose(v);
  return typeof x === 'number' && typeof z === 'number' && Math.hypot(x, z) < 200 && allThree(relaySees(x, z)) ? { x, z, yaw: num(yaw, -100, 100, 0) } : null;
};
export const saveRelay = (): unknown => ({ mast: kept.mast, line: kept.line, tries: kept.tries, kinds: kept.kinds, best: kept.best, jumped: kept.jumped, relay: kept.relay });
export function loadRelay(v: unknown): void {
  resetKept();
  const d = loose(v);
  kept.relay = standOf(d.relay);
  kept.mast = d.mast === true || !!kept.relay;
  kept.line = kept.relay ? WAY.length : Math.floor(num(d.line, 0, WAY.length, 0));
  kept.tries = Math.floor(num(d.tries, 0, 1e4, 0));
  kept.kinds = Array.isArray(d.kinds) ? d.kinds.filter((k): k is number => Number.isInteger(k) && k >= 0 && k < 1 << RELAY.see.length) : [];
  kept.best = Math.floor(num(d.best, 0, 3, 0));
  kept.jumped = d.jumped === true;
}
export const saveTrail = (): unknown => ({ spot: kept.spot, far: Math.round(kept.far), small: kept.small });
export function loadTrail(v: unknown): void {
  const d = loose(v);
  kept.spot = kept.relay && SPOT_ORDER.includes(d.spot as Spot) ? (d.spot as Spot) : 'hill';
  kept.far = num(d.far, 0, 400, 0);
  kept.small = d.small === true;
}
/** The top of the hill, for whoever comes from a test address. */
export const TOP: Stand = { x: 17, z: 109, yaw: 0 };

/** The mast on his back and nothing stands yet: where he was when the page was closed, if it is a place on the way or the hill where he can stand; else beside the ship. */
export const BESIDE = { x: 1.5, z: 12, face: 0 } as const;
export function onTheWay(b: { x: number; z: number; face: number } | null | undefined): { x: number; z: number; face: number } {
  if (!b || ![b.x, b.z, b.face].every(Number.isFinite) || Math.hypot(b.x, b.z) < 6 || Math.hypot(b.x, b.z) > MOVE.commsRadius) return BESIDE;
  return intoValley(b.x, b.z, false).out || steepness(b.x, b.z).k > STEEP ? BESIDE : { x: b.x, z: b.z, face: b.face };
}
