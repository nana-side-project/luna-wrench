// The macro map: how areas (regions of the one continuous moon surface, src/areas/*) are authored in their own
// local coordinates and placed into the world. Pure: no DOM, no three.js.
//
// Conventions (docs/design/chapter2.md 0.1): world x = east, n = north, world z = -n, metres, the rocket at the
// origin; W(x, n) is a world map point. Inside an area, L(u, v) is a local point (u = east, v = north) measured
// from the area's origin, so the chapter-2 crater is authored around L(0, 0) = W(-25, -262).
// Heights: world y; the plain around the rocket is about 0.
import type { BakeBoxSpec } from './terrain/bake-compute';
import { crater, cap, cut, edge, flat, knob, ridge, sunSlot, trench, valley, type CapSpec, type CutSpec, type EdgeSpec, type SunSlotSpec, type CraterSpec, type Feature, type FlatSpec, type KnobSpec, type RidgeSpec, type TrenchSpec, type ValleySpec } from './terrain/features';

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
  | ({ kind: 'flat' } & FlatSpec)
  | ({ kind: 'trench' } & TrenchSpec)
  | ({ kind: 'cap' } & CapSpec)
  | ({ kind: 'cut' } & CutSpec)
  | ({ kind: 'edge' } & EdgeSpec)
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
    case 'flat':
      return flat(s);
    case 'trench':
      return trench(s);
    case 'cap':
      return cap(s);
    case 'cut':
      return cut(s);
    case 'edge':
      return edge(s);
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
}

/** A solid obstacle (rock, ridge): circles and capsules, `h` m tall above the ground (beam and sight blockers use it too). */
export type Collider =
  | { id: string; kind: 'circle'; x: number; z: number; r: number; h: number }
  | { id: string; kind: 'capsule'; ax: number; az: number; bx: number; bz: number; r: number; h: number };
