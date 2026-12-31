// Chapter 2 as one run (docs/design/ch2-run.md): what its save holds up to, where the south is open, the strip he sleeps on, the fuel, and that the finished game knows it before its menu is built.
import { describe, expect, it, vi } from 'vitest';
import { ORDER, loadState, resetState, setHand, state } from '../../src/chapters/ch2/state';
import { WALK_EDGE } from '../../src/world/terrain/mesh-clip';
import { edgeDist, inWalk, openSouth } from '../../src/world/terrain/region';
import { heightAt } from '../../src/world/terrain';
import { backPrints, outPrints } from '../../src/world/old-way';
import { ROWS, rowPrints, rowWays } from '../../src/world/valley-rows';
import { shipShade } from '../../src/world/sunlight';
import { SUN_DIR } from '../../src/world/layout';
import { rad } from '../../src/core/math';
import { CH2 } from '../../src/config/tuning';
import { sunAzEl } from '../../src/world/terrain/sun';
import { cleanStrip } from '../../src/world/clean-strip';
import { combCover } from '../../src/world/comb-lines';
import { combedAt, dug, dugAt, rakeOut, resetDug } from '../../src/world/iron-dug';
import { AFTER_FIRE, fuel, fuelAfterFire, loadFuel, resetFuel } from '../../src/game/fuel';
import { gauge } from '../../src/world/ship-gauge';
import { S } from '../../src/game/state';
import main from '../../src/main.ts?raw';

const { clearMarks } = vi.hoisted(() => ({ clearMarks: vi.fn() }));
vi.mock('../../src/fx/ground-marks', () => ({ clearMarks })); // drawn things: no page here
vi.mock('../../src/world/ship-gauge', () => {
  const gauge = { percent: 0, small: false, big: false }, setGauge = (g: Partial<typeof gauge>): void => void Object.assign(gauge, g);
  return { gauge, setGauge, resetGauge: () => setGauge({ percent: 0, small: false, big: false }) };
});
describe('the state of chapter 2', () => {
  it('takes any value a save may hold', () => {
    for (const v of [undefined, null, 7, 'x', [], {}, { at: 'nowhere' }, { at: 3, hand: 'yes' }]) {
      loadState(v);
      expect(state).toEqual({ at: 'rest', clean: false, hand: false, missed: false });
    }
    for (const at of ORDER) {
      loadState({ at, hand: true });
      expect(state.at).toBe(at);
      expect(state.hand).toBe(true);
    }
    resetState();
    expect(state.at).toBe('rest');
  });
  it('remembers the hand', () => {
    setHand();
    expect(state.hand).toBe(true);
    resetState();
  });
});
describe('where he can walk', () => {
  it('is the disc of chapter 1 until the south is open', () => {
    for (let a = 0; a < 6.28; a += 0.1) for (const r of [0, 60, 129.9, 130.1, 180, 240]) expect(inWalk(Math.cos(a) * r, Math.sin(a) * r)).toBe(r <= WALK_EDGE);
  });
  it('reaches the rim then, and nowhere else', () => {
    openSouth(true);
    expect(inWalk(-20.5, 238.5)).toBe(true);
    expect(inWalk(-12, 146)).toBe(true);
    expect(inWalk(0, 0)).toBe(true);
    expect(inWalk(0, -140)).toBe(false);
    expect(inWalk(80, 200)).toBe(false);
    expect(edgeDist(0, 0)).toBeCloseTo(WALK_EDGE);
    openSouth(false);
  });
});
describe('the old rows', () => {
  it('go on from those of the plain', () => {
    for (const [row, plain] of [['out', outPrints], ['back', backPrints]] as const) {
      const r = rowPrints(row), onPlain = new Set(plain);
      expect(r.filter((p) => onPlain.has(p)).length).toBeGreaterThan(150);
      let most = 0;
      for (let i = 1; i < r.length; i++) {
        const gap = Math.hypot(r[i]!.x - r[i - 1]!.x, r[i]!.z - r[i - 1]!.z);
        if (gap < 7) most = Math.max(most, gap); // more than that: the jump over the trench
      }
      expect(most, row).toBeLessThan(2.6);
    }
    expect(rowPrints('rover3')).toHaveLength(0);
  });
  it('reach the rim, on ground he can walk', () => {
    expect(rowWays('out').at(-1)!.at(-1)!.z).toBeGreaterThan(239);
    for (const row of ['out', 'back'] as const) for (const w of rowWays(row).slice(row === 'out' ? 1 : 0)) for (let i = 10; i < w.length - 25; i += 10) { // the last two metres: the edge itself
      const a = w[i]!, b = w[i + 5]!, d = Math.hypot(a.x - b.x, a.z - b.z);
      expect(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / d, `${row} ${a.x.toFixed(1)} ${a.z.toFixed(1)}`).toBeLessThan(0.6);
    }
    expect(ROWS.rover3[0]!.at(-1)!.x).toBe(20);
  });
});
describe('sun and shade in the evening', () => {
  it('knows the ship\'s shadow, where the crack is', () => {
    const was = SUN_DIR.clone(), s = sunAzEl(CH2.tau), at = (az: number, r: number): number => shipShade(Math.sin((az * Math.PI) / 180) * r, -Math.cos((az * Math.PI) / 180) * r);
    SUN_DIR.setFromSphericalCoords(1, rad(90 - s.el), Math.PI - rad(s.az));
    for (const r of [2.6, 4, 10, 30]) expect(at(74, r), `${r} m behind her`).toBeLessThan(0.1);
    for (const [az, r] of [[254, 3], [180, 38], [74, 60], [120, 8]] as const) expect(at(az, r), `${az} ${r}`).toBe(1); // before her, where he sleeps, past her shadow's end, beside it
    SUN_DIR.copy(was);
  });
});
describe('the ground where he lies down', () => {
  it('is smoothed, and nothing beside it', () => {
    resetDug();
    rakeOut(-8, 35, 8, 35, 1.5);
    const was = dug.version;
    dug.dirty = false;
    expect(combedAt(0, 35)).not.toBeNull();
    cleanStrip();
    expect(clearMarks).toHaveBeenCalledWith(-4.5, 24, 3, 46);
    for (let x = -4.4; x < 3; x += 0.3) for (let z = 24.1; z < 46; z += 0.7) {
      expect(combedAt(x, z)).toBeNull();
      expect(dugAt(x, z)).toBe(0);
      expect(combCover(x, z)).toBe(0);
    }
    expect(combedAt(-7, 35)).not.toBeNull();
    expect(combedAt(6, 35)).not.toBeNull();
    expect(dug.dirty).toBe(true);
    expect(dug.version).toBeGreaterThan(was);
    dug.dirty = false;
    cleanStrip();
    expect(dug.dirty).toBe(false); // smooth already: nothing to write
    resetDug();
  });
});
describe('the fuel', () => {
  it('is nothing before the test fire and three percent after it, also in an old save', () => {
    const done = S.done;
    resetFuel();
    expect([fuel.percent, gauge.small]).toEqual([0, false]);
    S.done = true;
    for (const v of [0, undefined, null, 'x', NaN]) {
      loadFuel(v);
      expect(fuel.percent).toBe(AFTER_FIRE);
    }
    loadFuel(250);
    expect(fuel.percent).toBe(100);
    loadFuel(7);
    fuelAfterFire();
    expect([fuel.percent, gauge.percent, gauge.small, gauge.big]).toEqual([7, 7, true, false]);
    S.done = done;
    resetFuel();
  });
});
it('the game knows chapter 2 before its menu is built', () => {
  expect(main.indexOf('registerCh2()')).toBeGreaterThan(0);
  expect(main.indexOf('registerCh2()')).toBeLessThan(main.indexOf('initMenu()'));
});
