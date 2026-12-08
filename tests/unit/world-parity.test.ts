// The port must build exactly the prototype's world. These values were read from
// reference/prototype-v13.html (window.__lw hooks) running in a browser.
import { describe, expect, it } from 'vitest';
import { P4, RABBIT, SHADOWZ, T2, VIEW, WALL_C } from '../../src/world/layout';
import { heightAt } from '../../src/world/terrain';

const REF_HEIGHTS: [number, number, number][] = [
  [0, 0, -0.4487154827674761],
  [-9, 2.5, 0.10573406883039371],
  [11.6, -43.5, -0.5414318903139299],
  [-62.2, -12.9, 2.221980470556721],
  [40, 40, -0.6348420102612421],
  [-120, 80, 0.05702356227160294],
  [150, -20, 0.9199784287019719],
  [55.4, 32, 0.5692740121243027],
  [-30, -60, 0.2655647650713602],
];

describe('world layout matches the prototype', () => {
  it('ground height', () => {
    for (const [x, z, h] of REF_HEIGHTS) expect(heightAt(x, z)).toBeCloseTo(h, 10);
  });
  it('named places', () => {
    expect(RABBIT).toEqual({ x: -62.2, z: -12.9 });
    expect(VIEW.x).toBeCloseTo(-68.92929517266555, 10);
    expect(VIEW.z).toBeCloseTo(12.214071483515776, 10);
    expect(T2.x).toBeCloseTo(-17.325023879093823, 10);
    expect(T2.z).toBeCloseTo(-59.808013263624325, 10);
    expect(P4.x).toBeCloseTo(51.105866657858826, 10);
    expect(P4.z).toBeCloseTo(-16.880740392011738, 10);
    expect(WALL_C.x).toBeCloseTo(52.91759997357647, 10);
    expect(WALL_C.z).toBeCloseTo(-23.642221176035218, 10);
  });
  it('permanent shadows', () => {
    expect(SHADOWZ.map((z) => [z.x, z.z, z.r])).toEqual([
      [28.3, -60.7, 10],
      [-8.8, 32.8, 10],
      [16.5, -93.6, 11],
      [VIEW.x, VIEW.z, 11],
      [50.2, -13.5, 9],
      [-95, -0, 11], // W(-95, 0) gives z = -0, as in the prototype
    ]);
  });
});
