// The chapter-2 world data: Appendix D coordinates, the relay sight lines (section 10 test 1), the rim band, comms
// coverage of every puzzle place (test 7), the platforms, and the line-of-sight function itself.
import { describe, expect, it, vi } from 'vitest';
import { COMMS, RELAY } from '../../src/config/tuning';
import {
  ANCHORS,
  BEAM_NODES,
  BEAM_SOLUTION,
  COLLIDERS,
  COMMS_ROCKET,
  F,
  FLOOR_A,
  FLOOR_B,
  FLOOR_Y,
  MIRRORS,
  PIT,
  PLATFORMS,
  PROPS,
  PUZZLE_ANCHORS,
  RAMP,
  RELAY_HILL,
  SEEABLES,
  SHADOW_ENTRY,
  SHOULDER,
  TRACKS,
  fy,
  relay1Wedge,
  relay2Disc,
  relay2Valid,
  relayTargets,
} from '../../src/areas/south';
import { LosCellCache, losClear, losHit, losTest } from '../../src/game/los';
import type { CommsShapeSave } from '../../src/game/save';
import { azOfXZ, toMap, Wp, type CommsShape, type GP } from '../../src/world/macro';
import { getFeature, heightAt, heightCh1Ref } from '../../src/world/terrain';
import type { CraterFeature } from '../../src/world/terrain/features';

// the scans below take a few seconds each (more when the files run in parallel)
vi.setConfig({ testTimeout: 60_000 });

const L = F.L, h = heightAt;
const crater = (): CraterFeature => {
  const c = getFeature<CraterFeature>('south.crater');
  if (!c) throw new Error('no crater feature');
  return c;
};
const near = (a: GP, x: number, n: number): void => {
  expect(a.x).toBeCloseTo(x, 6);
  expect(-a.z).toBeCloseTo(n, 6);
};
function inShape(s: CommsShape, x: number, z: number, margin = 0): boolean {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  if (d > s.r - margin) return false;
  if (s.shape === 'disc') return true;
  const off = Math.abs(((azOfXZ(dx, dz) - s.axisDeg + 540) % 360) - 180);
  return off <= s.halfDeg;
}

describe('Appendix D: crater coordinates', () => {
  it('local L(u, v) <-> world W(x, n)', () => {
    near(L(0, 0), -25, -262);
    near(L(0, 26), -25, -236);
    expect(F.toLocal(Wp(-19, -239.2)).u).toBeCloseTo(6, 6);
    expect(F.toLocal(Wp(-19, -239.2)).v).toBeCloseTo(22.8, 6);
  });

  it('every named place and height', () => {
    near(MIRRORS.A, -19, -239.2);
    // Appendix D's +17 is rounded: the band there is +15.29 (the rim table at az 14.7) and the post 2.0 m
    expect(Math.abs(MIRRORS.A.y - fy(17))).toBeLessThan(0.35);
    near(ANCHORS.rampTop, -25, -238.8);
    near(SHADOW_ENTRY, -27.9, -241.5);
    expect(SHADOW_ENTRY.y).toBeCloseTo(fy(12.8), 6);
    near(ANCHORS.rampBottom, -44, -257);
    near(ANCHORS.thruster, -35, -237);
    near(ANCHORS.reflector1, -37, -263);
    near(PROPS.reflectors[1], -28, -256);
    near(PROPS.reflectors[3], -28, -270);
    near(MIRRORS.B, -19, -262);
    near(MIRRORS.C, -19, -274);
    near(PROPS.guardianRock, -25, -268);
    expect(PROPS.guardianRock.h).toBe(3);
    near(PIT, -31, -274);
    near(PROPS.frostPocket, -27, -254);
    near(PROPS.cradleRock, -14, -263);
    near(ANCHORS.kit, -12.5, -262);
    near(ANCHORS.photoSpot, -11, -271);
    near(ANCHORS.L1, -17.7, -248.3);
    near(ANCHORS.L2, -10.5, -249.5);
    near(ANCHORS.L3, -4.2, -252.7);
    near(ANCHORS.shoulder, -2.4, -244.3);
    expect(SHOULDER.y).toBeCloseTo(fy(18.3), 6);
  });

  it('the ground matches the table heights', () => {
    const above = (p: GP): number => h(p.x, p.z) - FLOOR_Y;
    expect(Math.abs(above(L(0, 0)))).toBeLessThan(0.1);
    expect(above(L(0, 26))).toBeCloseTo(15, 0);
    expect(above(ANCHORS.mirrorA)).toBeCloseTo(15, 0);
    expect(above(ANCHORS.rampTop)).toBeCloseTo(15, 0);
    expect(Math.abs(above(SHADOW_ENTRY) - 12.8)).toBeLessThan(0.3);
    expect(Math.abs(above(ANCHORS.rampBottom))).toBeLessThan(0.3);
    expect(above(ANCHORS.thruster)).toBeCloseTo(15, 0);
    for (const p of [ANCHORS.reflector1, ANCHORS.mirrorB, ANCHORS.kit, ANCHORS.photoSpot, PROPS.frostPocket]) expect(Math.abs(above(p))).toBeLessThan(0.3);
    expect(above(PIT)).toBeCloseTo(-3, 0);
    expect(Math.abs(above(SHOULDER) - 18.3)).toBeLessThan(0.05);
    expect(crater().rimAt(0)).toBe(15);
    // the relay hill's flat top stands +9 over the chapter-1 plain under it (3.2)
    expect(h(RELAY_HILL.x, RELAY_HILL.z) - heightCh1Ref(RELAY_HILL.x, RELAY_HILL.z)).toBeCloseTo(RELAY_HILL.top, 6);
  });

  it('platforms L1-L3: approved tops, 6 x 4.5 m, at least 7 m apart in plan', () => {
    expect(PLATFORMS.map((p) => p.id)).toEqual(['L1', 'L2', 'L3']);
    const tops = [3.5, 7, 11];
    PLATFORMS.forEach((p, i) => {
      expect(p.top).toBeCloseTo(fy(tops[i]), 6);
      expect(p.hx * 2).toBe(6);
      expect(p.hz * 2).toBe(4.5);
    });
    for (let i = 0; i < PLATFORMS.length; i++)
      for (let j = i + 1; j < PLATFORMS.length; j++) {
        const a = PLATFORMS[i], b = PLATFORMS[j];
        expect(Math.hypot(a.cx - b.cx, a.cz - b.cz), `${a.id}-${b.id}`).toBeGreaterThanOrEqual(7);
      }
  });

  it('the beam puzzle data: the one answer A south, B south, C west; nodes in place', () => {
    expect(BEAM_SOLUTION).toEqual({ A: 4, B: 4, C: 6 });
    expect(BEAM_NODES.find((n) => n.id === 'pit')?.r).toBe(1.4);
    expect(BEAM_NODES.filter((n) => n.kind === 'mirror').map((n) => n.id)).toEqual(['B', 'C']);
  });

  it('tracks and colliders are well formed', () => {
    for (const t of TRACKS) {
      expect(t.pts.length, t.id).toBeGreaterThan(1);
      let len = 0;
      for (let i = 1; i < t.pts.length; i++) len += Math.hypot(t.pts[i].x - t.pts[i - 1].x, t.pts[i].z - t.pts[i - 1].z);
      for (const [a, b] of t.gaps) expect(a < b && a >= 0 && b <= len, t.id).toBe(true); // arc lengths (m)
      for (const s of t.stops) expect(s > 0 && s < len, t.id).toBe(true);
    }
    for (const c of COLLIDERS) expect(c.h).toBeGreaterThan(0);
  });

  it('every track sample (0.5 m) is on ground of 40 deg or less (9 #11), the jump gaps aside; the stray stone stands on the valley floor', () => {
    const e = 0.25, slope = (x: number, z: number): number => (Math.atan(Math.hypot((h(x + e, z) - h(x - e, z)) / (2 * e), (h(x, z + e) - h(x, z - e)) / (2 * e))) * 180) / Math.PI;
    for (const t of TRACKS) {
      let arc = 0, worst = 0, at = '';
      for (let i = 0; i < t.pts.length - 1; i++) {
        const a = t.pts[i], b = t.pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
        for (let d = 0; d < len; d += 0.5) {
          const sa = arc + d;
          if (t.gaps.some(([g0, g1]) => sa >= g0 - 1 && sa <= g1 + 1)) continue; // the groove (jumped)
          const x = a.x + ((b.x - a.x) * d) / len, z = a.z + ((b.z - a.z) * d) / len, g = slope(x, z);
          if (g > worst) [worst, at] = [g, `${toMap({ x, z }).x.toFixed(1)},${toMap({ x, z }).n.toFixed(1)}`];
        }
        arc += len;
      }
      expect(worst, `track ${t.id} at W(${at})`).toBeLessThanOrEqual(40);
    }
    // the stone, its two loops (r 4, wandering 1.5 m) and a margin: floor-flat ground (3.2: slopes under 10 deg)
    const st = PROPS.strayStone;
    let worst = 0;
    for (let a = 0; a < 64; a++)
      for (const r of [st.r + 0.5, 3, 4, 5, 6]) worst = Math.max(worst, slope(st.x + r * Math.cos(a / 10.2), st.z + r * Math.sin(a / 10.2)));
    expect(worst).toBeLessThanOrEqual(10);
    expect(Math.abs(h(st.x, st.z) - h(ANCHORS.fork.x, ANCHORS.fork.z))).toBeLessThan(1);
  });

  it("puzzle anchors: 2-5's widget stands on the crater floor's centre (3.8)", () => {
    expect(PUZZLE_ANCHORS['c2-cold']).toEqual(L(0, 0));
    expect(Math.abs(h(PUZZLE_ANCHORS['c2-cold'].x, PUZZLE_ANCHORS['c2-cold'].z) - FLOOR_Y)).toBeLessThan(0.1);
  });

  it("the ramp's knee-high stones run along its open (crater) side, not the wall", () => {
    const st = COLLIDERS.find((c) => c.id === 'rampStones');
    if (!st || st.kind !== 'capsule') throw new Error('no ramp stones');
    // halfway down: the ramp's middle, the stones' line, and the ground further out on that side and on the other
    const mx = (RAMP.top.x + RAMP.bottom.x) / 2, mz = (RAMP.top.z + RAMP.bottom.z) / 2;
    const sx = (st.ax + st.bx) / 2 - mx, sz = (st.az + st.bz) / 2 - mz, sl = Math.hypot(sx, sz), ux = sx / sl, uz = sz / sl;
    expect(sl).toBeCloseTo(RAMP.halfW + 0.3, 6);
    const ramp = h(mx, mz), out = h(mx + ux * (RAMP.halfW + 2), mz + uz * (RAMP.halfW + 2)), wall = h(mx - ux * (RAMP.halfW + 2), mz - uz * (RAMP.halfW + 2));
    expect(out, 'beyond the stones the ground falls away').toBeLessThan(ramp - 1);
    expect(wall, 'the other side is the crater wall').toBeGreaterThan(ramp + 1);
  });

  it("Mira's eye (3.6): every place in the table is there", () => {
    const ids = new Set(SEEABLES.map((s) => s.id));
    expect(ids.size).toBe(SEEABLES.length);
    for (const id of [
      'relayHill', 'frontRidge', 'ruin', 'valley.mouth', 'rocket.far', 'crater.crescent', 'crater.southWall', 'ramp.ice',
      'tracks.mouth', 'tracks.stray', 'tracks.shadowPath', 'tracks.rover3', 'groove.landing', 'groove.ice', 'rim.thruster',
      'rim.burn', 'ramp.frost', 'floor.tangle', 'cradleRock', 'kit', 'similarRock1', 'similarRock2', 'mirrorA', 'mirrorB',
      'mirrorC', 'guardianRock', 'pit', 'frostPocket', 'rocket.crack', 'tower.light',
    ])
      expect(ids.has(id), id).toBe(true);
    for (const s of SEEABLES) expect(s.radius > 0 && s.range > s.radius, s.id).toBe(true);
  });

  it("mirror A's light leaves 2.0 m above the band it stands on (its post)", () => {
    expect(MIRRORS.A.y - h(MIRRORS.A.x, MIRRORS.A.z)).toBeCloseTo(MIRRORS.A.post, 1);
  });
});

describe('test 1: relay 1 sees both the beacon and the valley pin only from the hill top', () => {
  const { beacon, pin } = relayTargets(h, RELAY.beaconUp, RELAY.pinUp);
  /** Every 2 m point of the plain inside the rocket's comms disc (Bolt cannot carry relay 1 further) and of the valley. */
  function passing(): { x: number; n: number; d: number; g: number }[] {
    const out: { x: number; n: number; d: number; g: number }[] = [];
    const hit = losHit();
    for (let x = -120; x <= 110; x += 2)
      for (let n = -240; n <= 0; n += 2) {
        const z = -n;
        if (Math.hypot(x, z) > COMMS.rocket) continue;
        if (COLLIDERS.some((c) => c.kind === 'capsule' && c.id === 'frontRidge' && z >= c.az - c.r - 0.7 && z <= c.az + c.r + 0.7 && x >= c.ax - c.r - 0.7 && x <= c.bx + c.r + 0.7)) continue;
        const y = h(x, z) + RELAY.headH;
        if (!losTest(x, y, z, beacon.x, beacon.y, beacon.z, hit).clear) continue;
        if (!losTest(x, y, z, pin.x, pin.y, pin.z, hit).clear) continue;
        out.push({ x, n, d: Math.hypot(x - RELAY_HILL.x, z - RELAY_HILL.z), g: h(x, z) });
      }
    return out;
  }
  const pts = passing();

  it('the hill top passes both', () => {
    const y = h(RELAY_HILL.x, RELAY_HILL.z) + RELAY.headH;
    expect(losTest(RELAY_HILL.x, y, RELAY_HILL.z, beacon.x, beacon.y, beacon.z).clear).toBe(true);
    expect(losTest(RELAY_HILL.x, y, RELAY_HILL.z, pin.x, pin.y, pin.z).clear).toBe(true);
    expect(pts.some((p) => p.d < 3)).toBe(true);
  });

  it('every passing 2 m point is within 6 m of the top (the rocky crown hides the beacon from lower down)', () => {
    console.log(`test 1: ${pts.length} passing 2 m points, furthest ${Math.max(...pts.map((p) => p.d)).toFixed(1)} m from the top`);
    for (const p of pts) expect(p.d, `(${p.x}, ${p.n})`).toBeLessThanOrEqual(6);
  });

  it('on a 0.5 m grid round the hill: nothing further than 7.5 m (standing on the crown rocks reaches about 7)', () => {
    const hit = losHit();
    let far = 0;
    for (let x = 0; x <= 36; x += 0.5)
      for (let z = 90; z <= 126; z += 0.5) {
        if (z >= 116.5 && z <= 121.5 && x <= 5) continue; // the front ridge (not walkable)
        const y = h(x, z) + RELAY.headH;
        if (!losTest(x, y, z, beacon.x, beacon.y, beacon.z, hit).clear || !losTest(x, y, z, pin.x, pin.y, pin.z, hit).clear) continue;
        far = Math.max(far, Math.hypot(x - RELAY_HILL.x, z - RELAY_HILL.z));
      }
    console.log(`test 1 (0.5 m): furthest passing point ${far.toFixed(1)} m from the top`);
    expect(far).toBeLessThanOrEqual(7.5);
  });
});

describe('the rim band (relay 2, 2-2)', () => {
  const band: { u: number; v: number; x: number; z: number }[] = [];
  for (let u = -30; u <= 30; u++)
    for (let v = 10; v <= 30; v++) {
      const p = L(u, v);
      if (relay2Valid(p.x, p.z, h, crater().rimAt)) band.push({ u, v, ...p });
    }

  it('relay2Valid: L radius 22-28, azimuth 300-60, up on the band', () => {
    expect(band.length).toBeGreaterThan(150);
    const ex = L(0, 25);
    expect(relay2Valid(ex.x, ex.z, h, crater().rimAt)).toBe(true);
    for (const [u, v] of [[0, 20], [0, 29], [25, 0], [-20, 15], [0, 0]]) {
      const p = L(u, v);
      expect(relay2Valid(p.x, p.z, h, crater().rimAt), `L(${u},${v})`).toBe(false);
    }
    expect(relay2Valid(PROPS.relay2Example.x, PROPS.relay2Example.z, h, crater().rimAt)).toBe(true);
  });

  it('relay 1 on the hill top is in sight from every band point (head 1.2 m both ends)', () => {
    const r1 = { x: RELAY_HILL.x, y: h(RELAY_HILL.x, RELAY_HILL.z) + RELAY.headH, z: RELAY_HILL.z };
    for (const p of band) expect(losClear(p.x, h(p.x, p.z) + RELAY.headH, p.z, r1.x, r1.y, r1.z), `L(${p.u},${p.v})`).toBe(true);
  });

  it('the crater floor is in sight (eye 1.55 m) from every band point up to L radius 27 (measured: 210 of 214 points)', () => {
    const floor: GP[] = [];
    for (let u = -20; u <= 20; u += 4)
      for (let v = -13; v <= 13; v += 4) {
        const q = L(u, v);
        if ((u / FLOOR_A) ** 2 + (v / FLOOR_B) ** 2 <= 0.9 && h(q.x, q.z) <= FLOOR_Y + 0.5) floor.push(q);
      }
    let none = 0;
    for (const p of band) {
      const y = h(p.x, p.z) + 1.55, sees = floor.some((q) => losClear(p.x, y, p.z, q.x, h(q.x, q.z), q.z));
      if (!sees) none++;
      if (Math.hypot(p.u, p.v) <= 27) expect(sees, `L(${p.u},${p.v})`).toBe(true);
    }
    console.log(`band: ${band.length} points, ${none} on the outer edge see no floor ground`);
    expect(none / band.length).toBeLessThan(0.03);
  });
});

describe('test 7: every puzzle place is inside the comms area of its time', () => {
  const top: GP = { x: RELAY_HILL.x, z: RELAY_HILL.z };

  it("relay 1's wedge from the hill top's middle points at 198.6 deg", () => {
    const w = relay1Wedge(top.x, top.z, COMMS.relay1.r, COMMS.relay1.halfDeg, Wp(COMMS.relay1.aimX, COMMS.relay1.aimN));
    expect(w.shape).toBe('wedge');
    if (w.shape === 'wedge') expect(w.axisDeg).toBeCloseTo(198.6, 1);
  });

  it('a comms shape is stored in save v2 as { id, ...shape } (SaveV2.comms, chapter2.md 8.5) and reads back unchanged', () => {
    const shapes: [string, CommsShape][] = [
      ['rocket', COMMS_ROCKET(COMMS.rocket)],
      ['relay1', relay1Wedge(top.x, top.z, COMMS.relay1.r, COMMS.relay1.halfDeg, Wp(COMMS.relay1.aimX, COMMS.relay1.aimN))],
      ['relay2', relay2Disc(PROPS.relay2Example.x, PROPS.relay2Example.z, COMMS.relay2)],
    ];
    // compile-time: the runtime shape spreads straight into the save record (one discriminant name, `shape`)
    const saved: CommsShapeSave[] = shapes.map(([id, s]) => ({ id, ...s }));
    const back = JSON.parse(JSON.stringify(saved)) as CommsShapeSave[];
    expect(back.map((c) => c.shape)).toEqual(['disc', 'wedge', 'disc']);
    for (let i = 0; i < shapes.length; i++) {
      const { id, ...rest } = back[i];
      expect(id).toBe(shapes[i][0]);
      expect(rest).toEqual(shapes[i][1]);
    }
  });

  it("2-1 (the hill) is in the rocket's disc; 2-2's route (mouth to the rim) in relay 1's wedge from wherever relay 1 can stand", () => {
    const rocket = { shape: 'disc', x: 0, z: 0, r: COMMS.rocket } as const;
    expect(inShape(rocket, PUZZLE_ANCHORS['c2-relay'].x, PUZZLE_ANCHORS['c2-relay'].z, COMMS.edge)).toBe(true);
    // every place relay 1 can stand (both sight lines clear, 0.5 m grid round the hill)
    const { beacon, pin } = relayTargets(h, RELAY.beaconUp, RELAY.pinUp), hit = losHit(), stands: GP[] = [];
    for (let x = 0; x <= 36; x += 0.5)
      for (let z = 90; z <= 126; z += 0.5) {
        if (z >= 116.5 && z <= 121.5 && x <= 5) continue;
        const y = h(x, z) + RELAY.headH;
        if (losTest(x, y, z, beacon.x, beacon.y, beacon.z, hit).clear && losTest(x, y, z, pin.x, pin.y, pin.z, hit).clear) stands.push({ x, z });
      }
    expect(stands.length).toBeGreaterThan(20);
    const route = [ANCHORS.mouth, ANCHORS.fork, ANCHORS.stray, ANCHORS.shadowPath, ANCHORS.corner, ANCHORS.grooveNorth, ANCHORS.grooveSouth, ANCHORS.rim, PUZZLE_ANCHORS['c2-tracks']];
    // the old Bolt's tracks up to the north rim (beyond it they are inside the crater, relay 2's area); the stray
    // stone's 4 m loop is checked apart below
    const stone = PROPS.strayStone, offLoop = (p: GP): boolean => Math.hypot(p.x - stone.x, p.z - stone.z) > 4.5;
    for (const t of TRACKS) if (t.style === 'bolt') route.push(...t.pts.filter((p) => p.z <= ANCHORS.rim.z + 0.5 && offLoop(p)));
    const loop: GP[] = [];
    for (let a = 0; a < 64; a++) loop.push({ x: stone.x + 4 * Math.cos((a * Math.PI) / 32), z: stone.z + 4 * Math.sin((a * Math.PI) / 32) });
    let loopOut = 0;
    for (const s of stands) {
      const w = relay1Wedge(s.x, s.z, COMMS.relay1.r, COMMS.relay1.halfDeg, Wp(COMMS.relay1.aimX, COMMS.relay1.aimN));
      for (const p of route) expect(inShape(w, p.x, p.z), `from ${s.x},${s.z} to ${toMap(p).x},${toMap(p).n}`).toBe(true);
      const nearTop = Math.hypot(s.x - top.x, s.z - top.z) <= 4;
      for (const p of loop)
        if (!inShape(w, p.x, p.z)) {
          loopOut++;
          expect(nearTop, `stray loop outside the wedge from ${s.x},${s.z}`).toBe(false);
        }
    }
    // known (report): from stands 5-7 m south of the top the loop's far side is up to 0.5 deg outside the wedge
    console.log(`test 7: ${stands.length} relay-1 stands; stray-loop points outside the wedge: ${loopOut}`);
  });

  it("2-3 to 2-7 (the crater) are inside relay 2's disc from every valid band point", () => {
    const places = ['c2-photo', 'c2-reflectors', 'c2-cold', 'c2-mirrors', 'c2-climb'].map((k) => PUZZLE_ANCHORS[k]);
    places.push(ANCHORS.shoulder, ANCHORS.L3, PIT, ANCHORS.mirrorC, ANCHORS.thruster, ANCHORS.rampBottom);
    for (let u = -30; u <= 30; u += 2)
      for (let v = 10; v <= 30; v += 2) {
        const s = L(u, v);
        if (!relay2Valid(s.x, s.z, h, crater().rimAt)) continue;
        const d = relay2Disc(s.x, s.z, COMMS.relay2);
        for (const p of places) expect(inShape(d, p.x, p.z, COMMS.edge), `relay 2 at L(${u},${v})`).toBe(true);
      }
  });
});

describe('line of sight (game/los.ts)', () => {
  const flat = (): number => 0;
  const wall = (x: number): number => (x > 4 && x < 6.5 ? 3 : 0);

  it('flat ground: clear; a wall in the way: blocked at the wall', () => {
    expect(losClear(0, 1.2, 0, 10, 1.2, 0, flat)).toBe(true);
    const r = losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), wall, 1);
    expect(r.clear).toBe(false);
    expect(r.x).toBeCloseTo(5, 6);
    expect(r.t).toBeCloseTo(0.5, 6);
    expect(r.minClear).toBeCloseTo(-1.8, 6);
  });

  it('blocked only when the ground is 0.3 m or more above the line', () => {
    const bump = (k: number) => (x: number): number => (Math.abs(x - 5) < 0.6 ? 1.2 + k : 0);
    expect(losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), bump(0.29), 1).clear).toBe(true);
    expect(losTest(0, 1.2, 0, 10, 1.2, 0, losHit(), bump(0.3), 1).clear).toBe(false);
  });

  it('samples every 2 m and never the end points', () => {
    const calls: number[] = [];
    losTest(0, 1, 0, 10, 1, 0, losHit(), (x) => (calls.push(x), 0));
    expect(calls).toEqual([2, 4, 6, 8]);
    const ends = (x: number): number => (x < 0.5 || x > 9.5 ? 50 : 0);
    expect(losClear(0, 1, 0, 10, 1, 0, ends)).toBe(true);
  });

  it('the cell cache answers per 1 m cell from its centre, and re-targets', () => {
    let n = 0;
    const counted = (x: number, z: number): number => (n++, wall(x) + 0 * z);
    const c = new LosCellCache(10, 1.2, 0.5, 1.2, counted);
    const a = c.test(0.1, 0.2);
    const calls = n;
    expect(c.test(0.9, 0.7)).toBe(a);
    expect(n).toBe(calls);
    expect(a.clear).toBe(false);
    c.test(6.2, 0.5);
    expect(c.hit.clear).toBe(true);
    c.setTarget(20, 1.2, 0.5);
    expect(c.test(6.2, 0.5).clear).toBe(true);
    expect(c.test(0.2, 0.5).clear).toBe(false);
  });
});
