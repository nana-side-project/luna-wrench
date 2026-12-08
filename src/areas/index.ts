// The world map: every area of the one continuous moon surface, in the order their terrain features apply.
// world/terrain.ts reads this once at load, so heightAt includes every area from the first frame (the chapter-2 relay
// hill and front ridge are visible from chapter 1, docs/design/chapter2.md 13 #16). Area modules hold data only.
import type { AreaBase } from '../world/macro';
import { EAST } from './east';
import { SOUTH } from './south';

export const AREAS: readonly AreaBase[] = [SOUTH, EAST];

/** What the terrain light bake depends on besides the chapter-1 ground: every area's feature specs (heightHash). */
export const bakeInputs = (): unknown => AREAS.map((a) => ({ id: a.id, features: a.features }));
