// The macro map: how areas (regions of the one continuous moon surface, src/areas/*) are authored in their own
// local coordinates and placed into the world. Pure: no DOM, no three.js.
//
// Conventions (docs/design/chapter2.md 0.1): world x = east, n = north, world z = -n, metres, the rocket at the
// origin; W(x, n) is a world map point. Inside an area, L(u, v) is a local point (u = east, v = north) measured
// from the area's origin, so the chapter-2 crater is authored around L(0, 0) = W(-25, -262).
// Heights: world y; the plain around the rocket is about 0.
import type { BakeBoxSpec } from './terrain/bake-compute';
import { crater, cap, cut, flat, knob, pit, ridge, shelf, sunSlot, trench, valley, type CapSpec, type CutSpec, type SunSlotSpec, type CraterSpec, type Feature, type FlatSpec, type KnobSpec, type PitSpec, type RidgeSpec, type ShelfSpec, type TrenchSpec, type ValleySpec } from './terrain/features';

/** A ground point in world coordinates (same shape as layout.ts GP). */
export interface GP {
  x: number;
  z: number;
}
/** A point with height (world). */
export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** World map point W(x, n) -> ground point. */
export const Wp = (x: number, n: number): GP => ({ x, z: -n });
/** Ground point -> map coordinates (x, n). */
export const toMap = (p: GP): { x: number; n: number } => ({ x: p.x, n: -p.z });
/** Compass azimuth (deg, 0 = north, 90 = east) of a ground direction (dx, dz). */
export const azOfXZ = (dx: number, dz: number): number => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;

/** An area's local frame. */
export interface Frame {
  /** world map coordinates of local (0, 0) */
  readonly ox: number;
  readonly on: number;
  /** local L(u, v) -> world ground point */
  L(u: number, v: number): GP;
  /** local L(u, v) + height -> world point */
  L3(u: number, v: number, y: number): P3;
  /** world ground point -> local (u, v) */
  toLocal(p: GP): { u: number; v: number };
  /** world map W(x, n) -> local (u, v) */
  fromW(x: number, n: number): { u: number; v: number };
}

/** Make the local frame of an area whose origin is the world map point W(ox, on). */
export function frame(ox: number, on: number): Frame {
  return {
    ox,
    on,
    L: (u, v) => ({ x: ox + u, z: -(on + v) }),
    L3: (u, v, y) => ({ x: ox + u, y, z: -(on + v) }),
    toLocal: (p) => ({ u: p.x - ox, v: -p.z - on }),
    fromW: (x, n) => ({ u: x - ox, v: n - on }),
  };
}

/** A feature as data (world coordinates), tagged by kind. */
export type FeatureSpec =
  | ({ kind: 'knob' } & KnobSpec)
  | ({ kind: 'ridge' } & RidgeSpec)
  | ({ kind: 'valley' } & ValleySpec)
  | ({ kind: 'crater' } & CraterSpec)
  | ({ kind: 'shelf' } & ShelfSpec)
  | ({ kind: 'pit' } & PitSpec)
  | ({ kind: 'flat' } & FlatSpec)
  | ({ kind: 'trench' } & TrenchSpec)
  | ({ kind: 'cap' } & CapSpec)
  | ({ kind: 'cut' } & CutSpec)
  | ({ kind: 'sunSlot' } & SunSlotSpec);

/** Build the evaluator for one feature spec. */
export function compileFeature(s: FeatureSpec): Feature {
  switch (s.kind) {
    case 'knob':
      return knob(s);
    case 'ridge':
      return ridge(s);
    case 'valley':
      return valley(s);
    case 'crater':
      return crater(s);
    case 'shelf':
      return shelf(s);
    case 'pit':
      return pit(s);
    case 'flat':
      return flat(s);
    case 'trench':
      return trench(s);
    case 'cap':
      return cap(s);
    case 'cut':
      return cut(s);
    case 'sunSlot':
      return sunSlot(s);
  }
}

/** What every area module exports for the world map (more fields are area-specific). */
export interface AreaBase {
  id: string;
  frame: Frame;
  /** terrain features in the order they apply (earlier ones are reshaped by later ones) */
  features: FeatureSpec[];
  /** rough footprint (world) for loading and the debug map */
  bounds: { x0: number; z0: number; x1: number; z1: number };
  /** boxes the terrain light bake covers (tools/bake-terrain.ts) */
  bake?: readonly BakeBoxSpec[];
  /** permanently shadowed thermal fields (world/temperature.ts) */
  thermal?: readonly ThermalSpec[];
}

/**
 * A crater thermal field (docs/design/chapter2.md 9 #14): applies inside the inner rim edge of the crater feature
 * `crater` wherever the sun does not reach; there T = base + wK w + dK d (d = m from the pit's centre), minus `pit`
 * inside the pit, clamped. The numbers live in config/tuning.ts THERMAL_CH2.
 */
export interface ThermalSpec {
  id: string;
  crater: string;
  pit: { x: number; z: number; r: number };
}

/* ---------------------------------------------------------------- shared shapes for area data (read by systems) */

/** A climbable flat-topped ledge (9 #10): ground = max(heightAt, top) over its rectangle. */
export interface Platform {
  id: string;
  /** centre (world) */
  cx: number;
  cz: number;
  /** half extents along the platform's local x (along the wall) and z (toward the wall) */
  hx: number;
  hz: number;
  /** rotation about y (THREE rotation.y): local +z points along (sin yaw, cos yaw) in world x/z */
  yaw: number;
  /** world y of the top at the centre */
  top: number;
  /** the top falls this many degrees toward local +z (the wall), so things do not roll off */
  tiltDeg: number;
}

/** An authored ice polygon (9 #11): low-grip ground, only where the ground is at or below `maxY`. */
export interface IcePoly {
  id: string;
  /** world ground points, counter-clockwise or clockwise */
  pts: GP[];
  maxY: number;
}

/** A solid obstacle (rock, ridge): circles and capsules, `h` m tall above the ground (beam and sight blockers use it too). */
export type Collider =
  | { id: string; kind: 'circle'; x: number; z: number; r: number; h: number }
  | { id: string; kind: 'capsule'; ax: number; az: number; bx: number; bz: number; r: number; h: number };

/** An old track (9 #12). Chevrons point along `pts`. `gaps` are [from, to] arc lengths (m) with no prints. */
export interface TrackSpec {
  id: string;
  style: 'bolt' | 'rover3';
  /** the drag groove between the two bands (the out-track only) */
  drag: boolean;
  pts: GP[];
  gaps: [number, number][];
  /** side-to-side wander (m) and its wavelength (m), 0 for a straight run */
  wobble: number;
  wobbleLen: number;
  /** arc lengths (m) where the rover stopped (prints doubled) */
  stops: number[];
  /** contrast multiplier (the floor's tangle is 0.5) */
  contrast: number;
}

/** Something Mira's eye can notice (9 #7). Lines live with the chapter (chapters/ch2/lines.ts), keyed by id. */
export interface SeeableSpec {
  id: string;
  /** world point (y = height above the ground there when `onGround`, else world y) */
  x: number;
  y: number;
  z: number;
  onGround: boolean;
  /** size (m) and how far away it can be noticed (m) */
  radius: number;
  range: number;
  /** only noticed inside the headlight cone or another light */
  needsLight: boolean;
  priority: number;
}

/** A comms shape (9 #1): a disc, or a wedge (sector) with its axis as a compass azimuth. `shape` is the save v2 field name (chapter2.md 8.5 SaveV2.comms), so a save record is `{ id, ...shape }` (game/save.ts CommsShapeSave). */
export type CommsShape = { shape: 'disc'; x: number; z: number; r: number } | { shape: 'wedge'; x: number; z: number; r: number; axisDeg: number; halfDeg: number };

/** A light-relay node (9 #9). dir8: 0 = north, 1 = north-east, ... 7 = north-west (45 deg steps, clockwise). */
export interface BeamNodeSpec {
  id: string;
  kind: 'source' | 'mirror' | 'receiver' | 'blocker';
  x: number;
  z: number;
  /** beam height (world y) at the node; blockers: their top */
  y: number;
  /** hit radius (m) */
  r: number;
  dir8?: number;
}
