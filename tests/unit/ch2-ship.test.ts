// Chapter 2 beside the ship: the gauge, his boots in the old prints, the lamp, the place where he turns round, and the crack.
import { describe, expect, it } from 'vitest';
import { CRACK, CRACK_WORK, FIT, LAMP, PATCH, WAKE } from '../../src/config/ch2-ship';
import { CH2 } from '../../src/config/tuning';
import { rad } from '../../src/core/math';
import { SUN_DIR } from '../../src/world/layout';
import { sunAzEl } from '../../src/world/terrain/sun';
import { DUST } from '../../src/config/ship';
import { crackPlay } from '../../src/chapters/ch2/ship/crack-play';
import { SAY, CRACK as WORDS, WAKE as SCREEN } from '../../src/chapters/ch2/ship/lines';
import { clockOf, isBlow, place, secsOf, valuesAt, valuesOf } from '../../src/story/mend-score';
import { lampWants } from '../../src/world/headlamp';
import { inSun } from '../../src/world/sunlight';
import { fitAt, fitPlace, landing, oldFit, resetFit, rowStride, stepFit } from '../../src/world/old-fit';
import { oldBack } from '../../src/world/old-way';
import { ironAt } from '../../src/world/iron';
import { heightAt } from '../../src/world/terrain';
import { printLight } from '../../src/world/print-light';
import { bootPlace } from '../../src/chapters/ch2/ship/boot-place';
import { rowPrints } from '../../src/world/valley-rows';
import script from '../../docs/design/story-script.md?raw';

describe('what is said beside the ship', () => {
  it('is the story script, letter by letter', () => {
    const bare = script.replace(/\*\*/g, '');
    for (const line of Object.values(SAY)) expect(bare, line).toContain(line);
  });
  it('goes into two lines on a phone and names no one who left the prints', () => {
    for (const line of [...Object.values(SAY), ...WORDS.hints, WORDS.goal.t, SCREEN.tap, SCREEN.again]) {
      expect(line.length).toBeLessThanOrEqual(38);
      expect(line).not.toMatch(/ルカ|だれ|誰/);
    }
  });
});

describe('the lamp on his forehead', () => {
  it('does not flicker at the edge of a shadow', () => {
    expect(lampWants(LAMP.on - 0.01, false)).toBe(true);
    expect(lampWants((LAMP.on + LAMP.off) / 2, false)).toBe(false);
    expect(lampWants((LAMP.on + LAMP.off) / 2, true)).toBe(true);
    expect(lampWants(LAMP.off + 0.01, true)).toBe(false);
  });
  it('is on where he stands before the crack, and off where he comes from', () => {
    const at = place(...CRACK.stand), was = SUN_DIR.clone(), sun = sunAzEl(CH2.tau);
    SUN_DIR.setFromSphericalCoords(1, rad(90 - sun.el), Math.PI - rad(sun.az));
    expect(lampWants(inSun(at.x, at.z), false)).toBe(true);
    expect(lampWants(inSun(0, 30), true)).toBe(false);
    SUN_DIR.copy(was);
  });
});

describe('his boots in the old prints', () => {
  const back = rowPrints('back').filter((p) => p.z > 28 && p.z < 37);
  it('fit where he goes back along them, and nowhere else', () => {
    oldFit.on = true;
    expect(back.length).toBeGreaterThan(10);
    for (const p of back) {
      const f = fitAt(p.x, p.z, p.yaw);
      expect(f.row).toBe('back');
      expect(f.along).toBe(true);
      expect(fitAt(p.x, p.z, p.yaw + Math.PI).along).toBe(false);
    }
    expect(fitAt(9, 33, Math.PI).row).toBe(null);
  });
  it('a step goes to a print that is within reach, and only to one of the same foot', () => {
    let hit = 0;
    oldFit.on = true;
    for (const p of back)
      for (const side of [1, -1] as const) {
        fitPlace(p.x, p.z, p.yaw);
        stepFit(0.016);
        const to = landing(p.x, p.z, p.yaw, side);
        if (!to) continue;
        hit++;
        expect(Math.hypot(to.x - p.x, to.z - p.z)).toBeLessThanOrEqual(Math.hypot(FIT.aside, FIT.ahead) + 1e-6);
        expect(back.concat(rowPrints('back')).some((q) => Math.hypot(q.x - to.x, q.z - to.z) < 1e-6)).toBe(true);
      }
    expect(hit).toBeGreaterThan(back.length * 0.8);
  });
  it('are left alone when nobody asked for it', () => {
    resetFit();
    const p = back[0]!;
    expect(landing(p.x, p.z, p.yaw, 1)).toBe(null);
    expect(rowStride()).toBe(0);
  });
});

describe('the look back', () => {
  it('can only happen between the ship and the place where he slept, on the old way', () => {
    expect(WAKE.from).toBeLessThanOrEqual(38);
    expect(WAKE.to).toBeGreaterThanOrEqual(26);
    expect(WAKE.last).toBeGreaterThan(26); // nearer to the ship the fire has blown everything clean
    expect(oldBack.some((p) => p.z < WAKE.to && p.z > 26)).toBe(true);
  });
});

describe('the picture of his boot in the old print', () => {
  it('is taken where the evening sun falls across a clear print of his left foot, on pale soil', () => {
    const was = SUN_DIR.clone(), sun = sunAzEl(CH2.tau);
    SUN_DIR.setFromSphericalCoords(1, rad(90 - sun.el), Math.PI - rad(sun.az));
    const at = bootPlace(), p = at.prints[0]!, e = 0.25;
    const gx = (heightAt(p.x + e, p.z) - heightAt(p.x - e, p.z)) / (2 * e), gz = (heightAt(p.x, p.z + e) - heightAt(p.x, p.z - e)) / (2 * e);
    expect((SUN_DIR.y - gx * SUN_DIR.x - gz * SUN_DIR.z) / Math.hypot(gx, 1, gz)).toBeGreaterThan(0.25); // the ground looks into the sun
    expect(ironAt(p.x, p.z)).toBeLessThan(0.05);
    const left = { x: Math.cos(at.face), z: -Math.sin(at.face) };
    expect((p.x - at.x) * left.x + (p.z - at.z) * left.z).toBeCloseTo(0.235);
    // about half of the sole in shadow or more: its bars stand out
    const img = printLight({ x: SUN_DIR.x * left.x + SUN_DIR.z * left.z, y: SUN_DIR.y, z: SUN_DIR.x * Math.sin(at.face) + SUN_DIR.z * Math.cos(at.face) });
    let dark = 0, light = 0;
    for (let k = 0; k < img.length; k += 4) if (img[k + 1]! < 230) img[k]! < 40 ? dark++ : img[k]! > 100 && light++;
    expect(dark / (dark + light)).toBeGreaterThan(0.4);
    expect(dark / (dark + light)).toBeLessThan(0.8);
    SUN_DIR.copy(was);
  });
});

describe('the crack', () => {
  const p = crackPlay(), c = clockOf(p);
  it('is closed with six blows, ton ten KAN twice, in about the time the plan gives it', () => {
    expect(CRACK_WORK.beats.filter((b) => isBlow(b.do)).map((b) => b.do)).toEqual(['ton', 'ten', 'kan', 'ton', 'ten', 'kan']);
    expect(secsOf(p)).toBeGreaterThan(9);
    expect(secsOf(p)).toBeLessThan(14);
    expect(CRACK_WORK.beats.flatMap((b) => b.hold ?? [])).toEqual(PATCH.rivets.map((_, i) => `rivet${i}`));
    expect(PATCH.off).toHaveLength(7);
    expect(PATCH.off.at(-1)).toBe(0);
  });
  it('moves nothing of the mended ship: no dust comes back, no joint turns', () => {
    const whole = { ...valuesAt(4, 0), dust: DUST.at[4] };
    for (let t = 0; t < secsOf(p); t += 0.1) expect(valuesOf(p, c, t)).toEqual(whole);
  });
  it('the plate covers all of it', () => {
    for (const [x, y] of [...CRACK.line, ...CRACK.twigs.flat()]) {
      expect(Math.abs(x)).toBeLessThan(PATCH.w);
      expect(Math.abs(y)).toBeLessThan(PATCH.h);
    }
  });
});
