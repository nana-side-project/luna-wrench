import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLATES, PLATE_ORDER, POSE, type ShipStage } from '../../src/config/ship';
import { heightAt } from '../../src/world/terrain';
import { OUTER, STANDING, hurtAt, stance } from '../../src/world/ship-stance';

const STAGES: ShipStage[] = [0, 1, 2, 3, 4, 5];
const flat = (m: THREE.Matrix4): number[] => m.elements.map((x) => Math.round(x * 1e4) / 1e4 + 0);
const same = (a: THREE.Matrix4, b: THREE.Matrix4): void => expect(Math.max(...a.elements.map((x, i) => Math.abs(x - b.elements[i]!)))).toBeLessThan(1e-3);
const world = (v: THREE.Vector3): THREE.Vector3 => v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), OUTER);
/** Matrix4.multiply round trips leave a trace of rounding: compared to a tenth of a millimetre. */

describe('how the ship lies and stands', () => {
  it('stands from stage 1 to 4 exactly as she stood before', () => {
    const was = new THREE.Object3D();
    was.position.y = -0.5;
    was.rotation.set(0.06, 0, -0.2);
    was.updateMatrix();
    for (const s of [1, 2, 3, 4] as const) same(stance(hurtAt(s)).inner, was.matrix);
    same(STANDING, was.matrix);
  });
  it('has every joint home once its part is fitted', () => {
    const one = new THREE.Matrix4(), four = stance(hurtAt(4)).joints;
    for (const m of Object.values(four)) same(m, one);
    for (const j of ['leg', 'foot', 'terminal'] as const) same(stance(hurtAt(1)).joints[j], one);
    for (const j of ['fin110', 'finL'] as const) same(stance(hurtAt(2)).joints[j], one);
    same(stance(hurtAt(3)).joints.nose, one);
  });
  it('changes to the eye at every step', () => {
    for (let i = 1; i < STAGES.length; i++) {
      const all = (s: ShipStage): string => JSON.stringify([flat(stance(hurtAt(s)).inner), ...Object.values(stance(hurtAt(s)).joints).map(flat)]);
      expect(all(STAGES[i]!)).not.toBe(all(STAGES[i - 1]!));
    }
  });
  it('keeps the low foot on the soil all the way up, near where the plan has it at first', () => {
    for (let k = 0; k <= 1; k += 0.1) {
      const f = world(stance({ ...hurtAt(0), lean: k }).foot), high = f.y + heightAt(0, 0) - heightAt(f.x, f.z);
      expect(high).toBeGreaterThan(0.15);
      expect(high).toBeLessThan(0.62);
    }
    const f = world(stance(hurtAt(0)).foot);
    expect(Math.hypot(f.x - POSE.leg.foot[0], f.z - POSE.leg.foot[1])).toBeLessThan(0.25);
  });
  it('leans over the low leg, and stands upright on a longer one at the end', () => {
    const tip = (s: ShipStage): number => {
      const v = new THREE.Vector3(0, 1, 0).transformDirection(stance(hurtAt(s)).inner);
      return THREE.MathUtils.radToDeg(Math.acos(v.y));
    };
    expect(tip(0)).toBeGreaterThan(tip(1) + 8);
    expect(tip(5)).toBeLessThan(5);
    expect(stance(hurtAt(5)).longer).toBeGreaterThan(0.3);
    expect(stance(hurtAt(4)).longer).toBe(0);
  });
});
describe('the plates of an old save', () => {
  it('names every plate once, the tear first', () => {
    expect([...PLATE_ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: PLATES.all }, (_, i) => i));
    expect(PLATE_ORDER.slice(0, 4)).toEqual([0, 1, 2, 3]);
  });
});
