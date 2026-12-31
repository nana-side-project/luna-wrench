// The ground from the mouth of the valley to the crater's rim (docs/design/ch2-run.md, package land): he gets there, and nowhere else.
import { beforeAll, describe, expect, it } from 'vitest';
import { GROOVE, LAST_LOOK } from '../../src/areas/south';
import { losTest } from '../../src/game/los';
import { heightAt } from '../../src/world/terrain';
import { STEEP, alongWalls, intoValley, steepness, valleyDist } from '../../src/world/terrain/valley-walk';
import { rowWays } from '../../src/world/valley-rows';

const X0 = -90, Z0 = 95, W = 280, H = 310;
const id = (x: number, z: number): number => Math.round((z - Z0) * 2) * W + Math.round((x - X0) * 2);
const h = new Float32Array(W * H), steep = new Uint8Array(W * H), free = new Uint8Array(W * H);
/** The ground half a metre by half a metre. */
function survey(): void {
  for (let i = 0; i < W * H; i++) {
    const x = X0 + (i % W) / 2, z = Z0 + Math.floor(i / W) / 2;
    // the front ridge and the stone are colliders in the game
    free[i] = (valleyDist(x, z) >= 0 || Math.hypot(x, z) <= 128) && !(z > 116.4 && z < 121.6 && x > -34.6 && x < 5.6) && Math.hypot(x + 30, z - 146) > 1.4 ? 1 : 0;
    if (free[i]) h[i] = heightAt(x, z);
    if (free[i]) steep[i] = steepness(x, z).k > STEEP ? 1 : 0;
  }
}
/** Every place he reaches from here on foot, and with jumps of 2.25 m if `jumps`. */
function flood(from: { x: number; z: number }, jumps: boolean): (x: number, z: number) => boolean {
  const seen = new Uint8Array(W * H), todo = [id(from.x, from.z)];
  seen[todo[0]!] = 1;
  while (todo.length) {
    const i = todo.pop()!, cx = i % W, cz = Math.floor(i / W);
    const step = (dx: number, dz: number, up: number): void => {
      const x = cx + dx, z = cz + dz, j = z * W + x;
      if (x < 1 || z < 1 || x >= W - 1 || z >= H - 1 || seen[j] || !free[j] || h[j]! > h[i]! + up) return;
      if (up < 1 && steep[j] && h[j]! > h[i]!) return;
      seen[j] = 1;
      todo.push(j);
    };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) step(dx, dz, 0.5);
    // a jump: up to 22 m, looked at every 2 m on the way (the walls between lie in the way of the last steps, not of the first)
    if (jumps && !steep[i]) for (let a = 0; a < 16; a++) for (let r = 4; r <= 44; r += 4) step(Math.round(Math.cos(a * Math.PI / 8) * r), Math.round(Math.sin(a * Math.PI / 8) * r), 2.25);
  }
  return (x, z) => seen[id(x, z)] === 1;
}

describe('the way to the rim', () => {
  let walk: ReturnType<typeof flood>, jump: ReturnType<typeof flood>;
  beforeAll(() => {
    survey();
    walk = flood({ x: 7.5, z: 100 }, false);
    jump = flood({ x: 7.5, z: 100 }, true);
  }, 60000);
  it('on foot to the trench, with a jump to the rim', () => {
    for (const [x, z] of [[-8, 132], [-12, 146], [-30, 141], [-20, 160], [-36, 176], [-31, 190], [16, 152]] as const) expect(walk(x, z), `${x} ${z}`).toBe(true);
    expect(walk(-30, 205)).toBe(false);
    expect(walk(-20.5, 238.5)).toBe(false);
    expect(jump(-30, 205)).toBe(true);
    expect(jump(-20.5, 238.5)).toBe(true);
    expect(jump(-22, 238.5)).toBe(true);
  });
  it('out of the trench again on foot, to the north', () => {
    const up = flood({ x: -30, z: 196.5 }, false);
    expect(up(-31, 190)).toBe(true);
    expect(heightAt(-30, -GROOVE.n)).toBeLessThan(heightAt(-30, 190) - 2.5);
  });
  it('and over no wall, not with a jump either', () => {
    let worst = 0;
    for (let x = -80; x < 55; x += 0.5) for (let z = 128; z < 245; z += 0.5) if (jump(x, z) && Math.hypot(x, z) > 128) worst = Math.max(worst, steepness(x, z).k > STEEP ? 0 : heightAt(x, z));
    expect(worst).toBeLessThan(4.5); // the floor never rises higher; the lowest wall that hems it in does
  });
  it('the wide bright way has an end', () => {
    for (let z = 140; z < 166; z += 0.5) for (let x = 19.5; x < 45; x += 0.5) if (Math.hypot(x, z) > 128.5) expect(jump(x, z), `${x} ${z}`).toBe(false);
  });
});
describe('walls and edges', () => {
  it('a wall does not let him up, but he goes along it', () => {
    // the west wall of the slit
    let x = -27, z = 165;
    for (let i = 0; i < 200; i++) ({ x, z } = alongWalls(x, z, x - 0.1, z + 0.03, heightAt(x, z)));
    expect(steepness(x, z).k).toBeLessThan(STEEP * 1.6);
    expect(heightAt(x, z)).toBeLessThan(3);
    expect(z).toBeGreaterThan(166);
  });
  it('the plain keeps its rilles and craters as free as they were', () => {
    for (let a = 0; a < 6.28; a += 0.02) for (let r = 5; r < 70; r += 3) expect(steepness(Math.cos(a) * r, Math.sin(a) * r).k).toBe(0);
  });
  it('sets him back to the nearest free place', () => {
    for (let i = 0; i < 2000; i++) {
      const x = -90 + ((i * 7.31) % 150), z = 100 + ((i * 3.77) % 160);
      for (const open of [false, true]) {
        const p = intoValley(x, z, open);
        expect(Math.max(128 - Math.hypot(p.x, p.z), open ? valleyDist(p.x, p.z) : -9), `${x} ${z}`).toBeGreaterThan(-0.15);
        if (!p.out) expect(p.x).toBe(x);
      }
    }
  });
  it('every place of the two rows is one', () => {
    for (const row of ['out', 'back'] as const) for (const w of rowWays(row).slice(row === 'out' ? 1 : 0)) for (const p of w) if (p.z < 239) expect(valleyDist(p.x, p.z), `${row} ${p.x} ${p.z}`).toBeGreaterThan(0.5);
  });
});
describe('the last look back', () => {
  it("sees the ship's window from over the crater, which the wall would hide without the notch", () => {
    const { eye, window: w } = LAST_LOOK, y = heightAt(0, 0) + w.y;
    for (const up of [-0.65, 0, 0.65]) expect(losTest(eye.x, eye.y, eye.z, w.x, y + up, w.z).clear).toBe(true);
  });
});
