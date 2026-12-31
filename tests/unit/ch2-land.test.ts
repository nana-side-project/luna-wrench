// The ground from the mouth of the valley to the crater's rim (docs/design/ch2-run.md, package land): he gets there, and nowhere else.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GROOVE, GULLY, LAST_LOOK } from '../../src/areas/south';
import { MOVE } from '../../src/config/tuning';
import { losTest } from '../../src/game/los';
import { ORIGIN } from '../../src/world/dark/plan';
import { heightAt, heightDrawn } from '../../src/world/terrain';
import { drawnHeight } from '../../src/world/terrain/mesh-clip';
import { edgeDist, openSouth } from '../../src/world/terrain/region';
import { STEEP, alongWalls, intoValley, slidesOn, steepness, valleyDist } from '../../src/world/terrain/valley-walk';
import { valleyRocks } from '../../src/world/valley-rocks';
import { grooveWays, rowPrints, rowWays } from '../../src/world/valley-rows';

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
  it('out of the trench with one ordinary jump, on both sides, wherever he has fallen in', () => {
    const inside = (x: number, z: number): boolean => valleyDist(x, z) > 0 && heightAt(x, z) < Math.min(heightAt(x, 191), heightAt(x, 202)) - 1.2;
    const stuck: string[] = [];
    let tried = 0;
    for (let x = -51; x <= -7; x += 1)
      for (const z0 of [194, 196.5, 199])
        for (const way of [-1, 1]) {
          if (!inside(x, z0)) continue;
          tried++;
          // the stick held that way; he jumps when the wall has stopped him (src/actors/controller.ts, valley-rules.ts)
          let px = x, pz = z0, y = heightAt(x, z0), vz = 0, vy = 0, ground = true, t = 0, jumped = 0;
          for (const dt = 1 / 60; t < 10 && !(jumped && ground); t += dt) {
            vz += (way * MOVE.run - vz) * Math.min(1, (ground ? MOVE.accelGround : MOVE.accelAir) * dt);
            const w = alongWalls(px, pz, px, pz + vz * dt, y), p = intoValley(w.x, w.z, true);
            px = p.x;
            pz = p.z;
            const h = heightAt(px, pz);
            if (ground) {
              y = h;
              if (t > 1.2 && !jumped && !slidesOn(px, pz)) ((vy = MOVE.jump), (ground = false), jumped++);
            } else {
              vy -= (vy > 0 ? MOVE.gravityRise : MOVE.gravityFall) * dt;
              if ((y += vy * dt) <= h) ((y = h), (ground = true));
            }
          }
          if (way < 0 ? pz > 192.3 : pz < 200.7) stuck.push(`${x} ${z0} ${way < 0 ? 'north' : 'south'}: ${px.toFixed(1)} ${pz.toFixed(1)}`);
        }
    expect(tried).toBeGreaterThan(200);
    expect(stuck).toEqual([]);
    // and it is still a gap: as deep as he is tall, too wide to walk over
    for (let x = -42; x < -14; x += 2) for (const z of [190, 203]) expect(heightAt(x, z) - heightAt(x, -GROOVE.n), `${x} ${z}`).toBeGreaterThan(1.3);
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
    let over = 0; // as long as the south is closed the ground is drawn without the notch
    for (let t = 0.05; t < 0.99; t += 0.002) over = Math.max(over, heightDrawn(eye.x + (w.x - eye.x) * t, eye.z + (w.z - eye.z) * t) - (eye.y + (y - eye.y) * t));
    expect(over).toBeGreaterThan(0.3);
  });
});
describe('the old rows', () => {
  const pieces = (row: 'out' | 'back'): ReturnType<typeof rowWays> => rowWays(row).slice(row === 'out' ? 1 : 0);
  it('are told apart: 0.9 m between them wherever they run side by side', () => {
    const out = rowPrints('out'), back = rowPrints('back');
    // but where they cross, on either side of the slit's entrance
    const near = back.filter((b) => out.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 0.9 - 0.31)), far = near.filter((b) => Math.hypot(b.x + 22, b.z - 163) > 4 && Math.hypot(b.x + 16.8, b.z - 155.5) > 4);
    expect(far.map((b) => `${b.x.toFixed(1)} ${b.z.toFixed(1)}`)).toEqual([]);
  });
  it('steps of 0.6 m out, of 0.4 to 0.55 m back', () => {
    const mean = (row: 'out' | 'back', a: number, b: number): number => {
      const p = rowPrints(row).filter((q) => q.z > a && q.z < b);
      return p.slice(1).reduce((s, q, i) => s + Math.abs(q.z - p[i]!.z), 0) / (p.length - 1);
    };
    expect(mean('out', 224, 238)).toBeCloseTo(0.6, 1);
    expect(mean('back', 224, 238)).toBeGreaterThan(0.36);
    expect(mean('back', 224, 238)).toBeLessThan(0.5);
  });
  it('go nowhere steeper than 21 degrees, but for the trench and the last step over the edge', () => {
    let worst = 0;
    for (const row of ['out', 'back'] as const) for (const w of pieces(row)) for (const p of w) if (p.z < 238.5 && Math.abs(p.z - 196.5) > 5.2) worst = Math.max(worst, Math.hypot(heightAt(p.x + 0.3, p.z) - heightAt(p.x - 0.3, p.z), heightAt(p.x, p.z + 0.3) - heightAt(p.x, p.z - 0.3)) / 0.6);
    expect((Math.atan(worst) * 180) / Math.PI).toBeLessThan(21);
  });
  it('the groove ends where the one in the dark begins, the wheels under the fallen rocks', () => {
    const e = grooveWays()[1]!.at(-1)!, w = rowWays('rover3')[0]!.at(-1)!;
    expect(Math.hypot(e.x - (ORIGIN.x + 6), e.z - (ORIGIN.z - 46.4))).toBeLessThan(0.25);
    for (const off of [-0.55, 0, 0.55]) expect(valleyRocks().some((r) => r.kind === 'heap' && Math.hypot(r.x - w.x, r.z - w.z - off) < r.w + 0.4), `${off}`).toBe(true);
  });
});
describe('the stones', () => {
  it('lie on no print, and leave the way free', () => {
    const prints = [...rowPrints('out'), ...rowPrints('back')];
    for (const r of valleyRocks()) for (const p of prints) expect(Math.hypot(p.x - r.x, p.z - r.z), `${r.kind} ${r.x.toFixed(1)} ${r.z.toFixed(1)}`).toBeGreaterThan(r.w + 0.2);
    expect(['heap', 'slit', 'rubble', 'stray'].map((k) => valleyRocks().filter((r) => r.kind === k).length)).toEqual([9, 12, 40, 1]);
  });
  it('the heap closes the gully from wall to wall, and he stops before it', () => {
    const heap = valleyRocks().filter((r) => r.kind === 'heap');
    for (let z = 149; z < 157; z += 0.5) expect(heap.some((r) => Math.abs(r.z - z) < r.w), `${z}`).toBe(true);
    for (const r of heap) expect(r.x - r.w).toBeGreaterThan(GULLY.end - 0.1);
  });
});
describe('the ground as it is drawn', () => {
  afterEach(() => openSouth(false));
  it('is the one he walks on, along every row, once the south is open', () => {
    openSouth(true);
    const d = drawnHeight(heightDrawn);
    for (const row of ['out', 'back', 'rover3'] as const) for (const w of rowWays(row)) for (const p of w) if (p.z < 238.6 && p.x < GULLY.end) expect(Math.abs(d(p.x, p.z) - heightAt(p.x, p.z)), `${row} ${p.x} ${p.z}`).toBeLessThan(0.05);
    expect(edgeDist(-25, 238)).toBeGreaterThan(5);
  });
  it('and while it is closed that of chapter 1: exact to 130 m, a mean beyond', () => {
    const d = drawnHeight(heightDrawn);
    for (let a = 0; a < 6.28; a += 0.05) for (const r of [40, 100, 129]) expect(d(Math.cos(a) * r, Math.sin(a) * r)).toBe(heightDrawn(Math.cos(a) * r, Math.sin(a) * r));
    expect(heightDrawn(12, 153)).toBeGreaterThan(heightAt(12, 153) + 5); // no gully yet
  });
});
