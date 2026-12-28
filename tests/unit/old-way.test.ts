// The ways Bolt walked before the game begins (world/old-way.ts): where they lead, and that he could have walked them.
import { describe, expect, it } from 'vitest';
import { OPENING_START, RIDGE_C, SHADOWZ, type GP } from '../../src/world/layout';
import { COLLIDERS as SOUTH } from '../../src/areas/south';
import { OLD_WAY, backPrints, grooveK, oldBack, oldOut, oldRest, outPrints, restPrints, type WayPoint } from '../../src/world/old-way';
import { heightAt } from '../../src/world/terrain';

const slope = ({ x, z }: GP): number => {
  const e = 0.3;
  return (Math.atan(Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)) * 180) / Math.PI;
};
const worst = (w: readonly WayPoint[]): number => Math.max(...w.map(slope));
const ship = (p: GP): number => Math.hypot(p.x, p.z);

describe('the old ways', () => {
  it('could be walked: nowhere steeper than 25 degrees', () => {
    for (const [n, w] of Object.entries({ oldOut, oldBack, oldRest })) {
      const p = w.reduce((a, b) => (slope(b) > slope(a) ? b : a));
      expect(worst(w), `${n} at ${p.x.toFixed(1)},${(-p.z).toFixed(1)}`).toBeLessThanOrEqual(25);
    }
  });
  it('go from the ship past the edge of her voice, the way back beside the way out', () => {
    expect(ship(oldOut[0]!)).toBeLessThan(10);
    for (const w of [oldOut, oldBack]) expect(Math.max(...w.map(ship))).toBeGreaterThan(140);
    // still there to see 12 m beyond the 128 m
    for (const p of oldOut) if (ship(p) < 140) expect(p.s < 1.2 || grooveK(p.s) === 1).toBe(true);
    for (const p of oldBack) {
      const d = Math.min(...oldOut.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
      expect(d).toBeGreaterThan(0.95);
      expect(d).toBeLessThan(2.2);
    }
  });
  it('lead from the ship to his feet, toes away from her, and nobody has walked back', () => {
    expect(ship(restPrints[0]!)).toBeLessThan(7);
    for (const p of restPrints.slice(-2)) expect(Math.hypot(p.x - OPENING_START.x, p.z - OPENING_START.z)).toBeLessThan(1.3);
    for (const p of restPrints) expect((Math.sin(p.yaw) * p.x + Math.cos(p.yaw) * p.z) / ship(p)).toBeGreaterThan(0.6);
    for (const p of restPrints) expect(Math.hypot(p.x - RIDGE_C.x, p.z - RIDGE_C.z)).toBeGreaterThan(1.3); // he hopped over the rocks
  });
  it('toes point the way he went: out to the south, back to the ship', () => {
    const north = (y: number): number => -Math.cos(y);
    const mean = (l: { yaw: number }[]): number => l.reduce((a, p) => a + north(p.yaw), 0) / l.length;
    expect(mean(outPrints)).toBeLessThan(-0.7);
    expect(mean(backPrints)).toBeGreaterThan(0.7);
  });
  it('none of the ways goes through a cliff or the cold places', () => {
    for (const w of [oldOut, oldBack]) for (const p of w) for (const c of SOUTH) if (c.kind === 'circle') expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeGreaterThan(c.r);
    for (const w of [oldOut, oldRest]) for (const p of w) for (const c of SHADOWZ) expect(Math.hypot(c.x - p.x, c.z - p.z), `${p.x},${-p.z}`).toBeGreaterThan(c.r);
  });
  it('are few enough for one small mesh', () => {
    expect(outPrints.length + backPrints.length + restPrints.length).toBeLessThan(700);
    expect(OLD_WAY.haul - 0.09).toBeGreaterThan(OLD_WAY.groove / 2); // the groove does not run through the boots
  });
});
