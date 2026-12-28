// The landing of the movies: her way over the ground ends in the wreck of the game, its tracks agree with it, and the shots are sound.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DOWN, FALL_TAU, LANDING_SHOTS, type LandingShot } from '../../src/config/landing';
import p3 from '../../src/puzzles/p3-shadow.ts?raw';
import { downAt, lying, wingAt } from '../../src/world/landing-path';
import { STOP, alongAt, footAt, hopAt, lineZ, turnAt } from '../../src/world/landing-way';
import { FAILS, cellLight } from '../../src/world/memory-unit';

const near = (a: THREE.Matrix4, b: THREE.Matrix4, digits: number): void => a.elements.forEach((x, i) => expect(x).toBeCloseTo(b.elements[i]!, digits));
describe('her way over the ground', () => {
  it('goes forward all the time, ever slower, and stops where she lies', () => {
    let v = Infinity;
    for (let t = 0; t < STOP; t += 0.05) {
      const now = alongAt(t + 0.05) - alongAt(t);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(v + 1e-6);
      v = now;
    }
    expect(alongAt(STOP)).toBeCloseTo(0, 6);
    expect(lineZ(0)).toBeCloseTo(0, 6);
    expect(turnAt(STOP)).toBeCloseTo(0, 6);
    expect(hopAt(0)).toBe(0);
    expect(hopAt(DOWN.hop / 2)).toBeCloseTo(DOWN.hopUp, 6);
    expect(turnAt(DOWN.blow)).toBeCloseTo(0, 6); // she has turned his side away before the blow
  });
  it('ends as the wreck that Bolt finds', () => {
    const end = downAt(DOWN.blow + DOWN.falls), wreck = lying();
    near(end.at, wreck.at, 2);
    for (const n of ['nose', 'leg', 'foot'] as const) near(end.joints[n], wreck.joints[n], 2);
    for (const n of ['fin110', 'finL'] as const) near(wingAt(n, 30)!, wreck.at.clone().multiply(wreck.joints[n]), 6);
  });
  it('nowhere jumps', () => {
    const p = new THREE.Vector3(), q = new THREE.Vector3(), top = (t: number, v: THREE.Vector3): THREE.Vector3 => v.set(0, 9, 0).applyMatrix4(downAt(t).at);
    for (let t = -0.6; t < DOWN.blow + DOWN.falls; t += 0.02) expect(top(t, p).distanceTo(top(t + 0.02, q)), String(t)).toBeLessThan(0.75);
  });
  it('every foot draws its line from the first touch to its place', () => {
    for (const i of [0, 1, 2] as const) {
      expect(footAt(i, 0)[0]).toBeLessThan(-20);
      expect(Math.hypot(...footAt(i, STOP))).toBeLessThan(2.6);
    }
  });
});
describe('the shots on the plain', () => {
  it('have rows in order, a still that lies within them, and the hour of puzzle 3', () => {
    expect(p3).toMatch(new RegExp(`TAU3 = ${FALL_TAU}\\b`));
    for (const [n, s] of Object.entries(LANDING_SHOTS) as [string, LandingShot][]) {
      expect(s.still >= 0 && s.still <= s.secs, n).toBe(true);
      expect(!!s.ship !== (s.from !== undefined), n).toBe(true);
      for (const rows of [s.ship, s.cam, s.burn, s.shake]) rows?.forEach((r, i) => (expect(r.length, n).toBe(rows[0]!.length), i && expect(r[0], n).toBeGreaterThan(rows[i - 1]![0]!)));
      for (const r of s.cam) expect(r).toHaveLength(9);
      for (const r of s.ship ?? []) expect(r).toHaveLength(7);
      for (const r of s.gas ?? []) expect(r[0]! < s.secs && r.length === 5, n).toBe(true);
    }
  });
});
describe('the memory unit', () => {
  it('fails cell by cell, unevenly, until three are left, faint', () => {
    expect(FAILS).toHaveLength(12);
    expect(FAILS.filter((t) => t === Infinity)).toHaveLength(3);
    FAILS.forEach((t, i) => {
      expect(cellLight(i, -1)).toBe(1);
      const after = cellLight(i, 60);
      if (t === Infinity) expect(after > 0.02 && after < 0.06).toBe(true);
      else expect(after).toBeLessThan(0.001);
    });
  });
});
