// The baked light data stays in step with the terrain (docs/design/chapter2.md 8.5): the hash in bake-data.ts covers
// every input of the bake (each area's feature specs, the ground inside the boxes every 1 m, tau, the bake version),
// so any terrain change makes this fail until `npm run bake` is run again.
import { describe, expect, it } from 'vitest';
import { CH2 } from '../../src/config/tuning';
import { AREAS, bakeInputs } from '../../src/areas';
import { heightAt } from '../../src/world/terrain';
import { BAKE_META } from '../../src/world/terrain/bake-data';
import { HASH_STEP, heightHash } from '../../src/world/terrain/bake-compute';
import type { FeatureSpec } from '../../src/world/macro';

const BOXES = AREAS.flatMap((a) => a.bake ?? []);
const hashOf = (inputs: unknown, h = heightAt, tau: number = CH2.tau): string => heightHash(BOXES, h, inputs, tau);
/** bakeInputs() with one feature's spec changed. */
function withFeature(id: string, change: (f: FeatureSpec) => FeatureSpec): unknown {
  let found = false;
  const out = AREAS.map((a) => ({
    id: a.id,
    features: a.features.map((f) => {
      if (f.id !== id) return f;
      found = true;
      return change(f);
    }),
  }));
  if (!found) throw new Error(`no feature ${id}`);
  return out;
}

describe('the light bake', () => {
  it('is up to date with the terrain (else run `npm run bake`)', () => {
    expect(BAKE_META.heightHash, 'terrain changed since the last bake: run `npm run bake`').toBe(hashOf(bakeInputs()));
    expect(BAKE_META.tau).toBe(CH2.tau);
    expect(BAKE_META.boxes.map((b) => b.id)).toEqual(BOXES.map((b) => b.id));
  });

  it('its hash sees small changes anywhere: a feature spec inside the boxes or far outside them, the ground, tau', () => {
    const base = hashOf(bakeInputs());
    expect(hashOf(bakeInputs())).toBe(base);
    // the Earth-view cap's ceiling 0.6 m higher (a change the old 8 m height samples missed)
    expect(hashOf(withFeature('south.earthView', (f) => (f.kind === 'cap' ? { ...f, ya: f.ya + 0.6 } : f)))).not.toBe(base);
    // the east range 250 m from the crater: outside every box, but on its horizon
    expect(hashOf(withFeature('east.range', (f) => (f.kind === 'ridge' ? { ...f, height: f.height + 1 } : f)))).not.toBe(base);
    // 1 cm of ground in one HASH_STEP cell inside a box
    const b = BOXES[0], cx = b.x0 + 10 * HASH_STEP, cz = b.z0 + 10 * HASH_STEP;
    const bump = (x: number, z: number): number => heightAt(x, z) + (Math.abs(x - cx) < HASH_STEP / 2 && Math.abs(z - cz) < HASH_STEP / 2 ? 0.01 : 0);
    expect(hashOf(bakeInputs(), bump)).not.toBe(base);
    expect(hashOf(bakeInputs(), heightAt, CH2.tau + 0.01)).not.toBe(base);
  });
});
