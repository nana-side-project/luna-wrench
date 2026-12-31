// The south area (chapter 2): the relay hill, the valley from the rabbit plain to the frozen crater, and the crater as the plain's world knows
// it: a hole (what is in it is a place of its own, world/dark/plan.ts, which also owns the ground along its rim).
// Terrain features, colliders, anchors and the relay's sight targets as typed data. Authored in the crater's local frame L(u, v)
// (docs/design/chapter2.md 0.1, 3.2) and placed into the world by world/macro.ts. Pure data and pure helpers: no DOM, no three.js,
// no heightAt (so the terrain can import it). Player-facing lines do not live here.
import { Wp, frame, type AreaBase, type Collider, type FeatureSpec, type GP, type P3 } from '../world/macro';
import type { BakeBoxSpec } from '../world/terrain/bake-compute';
import { knob, knobProfile, periodicCurve, type KnobSpec } from '../world/terrain/features';
import { TOWER_LIGHT } from './east';

/** The crater's local frame: L(0, 0) = W(-25, -262). */
export const F = frame(-25, -262);
const L = F.L;

/** Crater floor height (world y): 13 m below the plain around the rocket. */
export const FLOOR_Y = -13;
/** World y of a height given "above the crater floor". */
export const fy = (aboveFloor: number): number => FLOOR_Y + aboveFloor;

/* ================================================================ terrain */

/** Rim height above the floor by azimuth (3.2 table). */
export const RIM_AZ = [0, 30, 50, 75, 100, 125, 150, 180, 210, 235, 255, 280, 310, 340];
export const RIM_H = [15, 16, 18, 24, 31, 40, 46, 48, 46, 40, 32, 24, 18, 15];

/**
 * The front ridge (3.2): 4 m wide, 5.5 m of sharp rocks along n -119 (a collider keeps Bolt off it). The table puts its
 * west end at x -24; it runs on to x -32 because from the west half of the plain (e.g. W(-114, -58)) the line to the
 * valley pin passes just west of x -24 and relay 1 would pass there too (10 test 1).
 */
export const FRONT_RIDGE = { a: Wp(-32, -119), b: Wp(3, -119), height: 5.5, halfW: 2 };
/** The relay hill (2-1's answer): W(18, -108), +9 m, flat top r 3 m, slopes at most 20 deg. */
export const RELAY_HILL = { x: 18, z: 108, top: 9, flatR: 3, radius: 36, fillet: 0.12, knee: { r: 16, upperDeg: 20 } };
/**
 * The chapter-1 base ruin (layout.ts BASES[1]) 24.1 m from the hill's centre. A +9 m hill with slopes of 20 deg needs
 * 24.7 m of run beyond its 3 m top, so the hill cannot reach the plain at 20 deg before the ruin: within 6 m of the
 * ruin the ground stays exactly as in chapter 1, and on the side facing the hill the flank rises from there at up to
 * 32 deg (still walkable, under the 40 deg limit), 6 deg on the far side (docs/ARCHITECTURE.md, WP-A1 deviations).
 */
export const RUIN_KEEP = { ...Wp(0, -92), rIn: 6, towardDeg: 32, awayDeg: 6 };
/**
 * The hill's rocky crown (2-1): low rocks round the north side of the top, 4-13 m from its middle (crest heights
 * above the 20 deg hill per point: 2 m rocks, lower in the middle where the top's own beacon line crosses). From the
 * top the rocket's beacon line passes just over them; a few metres down the flank it is behind them, so the two relay
 * lamps light together only near the top (10 test 1). The ruin's keep-out cone (RUIN_KEEP) lowers the hill under the
 * crown's west half by up to 0.9 m; the rocks there are that much taller (computed below, every 1 m along the crown),
 * so the crest stays where test 1 needs it.
 */
const CROWN_DESIGN = { pts: [Wp(26, -105.5), Wp(21, -103.8), Wp(15, -103.8), Wp(10, -105.5), Wp(5, -108.5)], heights: [2, 2, 1.3, 2.5, 2] };
export const HILL_CROWN: { pts: GP[]; heights: number[] } = (() => {
  const spec: KnobSpec = { id: 'crown-ref', ...RELAY_HILL, keepOut: [RUIN_KEEP] }, hill = knob(spec);
  const pts: GP[] = [], heights: number[] = [];
  const D = CROWN_DESIGN;
  for (let i = 0; i < D.pts.length - 1; i++) {
    const a = D.pts[i], b = D.pts[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    for (let j = 0; j < n || (i === D.pts.length - 2 && j === n); j++) {
      const t = j / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const lowered = spec.top * knobProfile(spec, Math.hypot(x - spec.x, z - spec.z)) - hill.apply(x, z, 0);
      pts.push({ x, z });
      heights.push(D.heights[i] + (D.heights[i + 1] - D.heights[i]) * t + lowered);
    }
  }
  return { pts, heights };
})();

/**
 * The groove the old Bolt crossed with the thruster: north edge n = -192, south edge n = -201, 3 m deep. It runs wall to
 * wall across the valley floor (3.2: 回りこめない): it is cut on into both walls (x -58 .. +2), past where the floor
 * meets them (x -51.2 .. -7.9 between its edges), so nothing walks round its ends. The two 30 deg slopes out
 * (「両端は30°の坂（落ちても出られる）」) run along its north side, one at each end, up to the north floor (tops at
 * x -47.8 and -9.3, 0.8 m inside the floor's edges): a fall leads back to the north side, and the far side is still a
 * jump (tests/unit/ch2-terrain.test.ts floods both).
 */
export const GROOVE = { n: -196.5, halfW: 4.5, depth: 3, x0: -58, x1: 2, exitTops: [-47.8, -9.3] as [number, number], exitW: 2.5 };

/**
 * Valley centre line (3.2), one station per control point. hw = half floor width; hW/hE = west/east wall face height;
 * bW = the height the west side keeps rising to beyond a low face (the back slope, VALLEY_BACK_DEG). From the mouth to
 * the fork the evening sun (az 254, el 16) comes over the west side, so that side is a 3-5 m face and a back slope
 * that rises to 12-14 m under the sun's rays (test 5: the mouth to the fork is lit).
 */
export const VALLEY_STATIONS = [
  { ...Wp(-5, -123), hw: 9, hW: 0, hE: 0 }, // before the mouth: the walls rise out of the plain
  { ...Wp(-8, -132), hw: 9, hW: 3, hE: 12 }, // the mouth (valley entrance pin), 18 m
  { ...Wp(-14, -150), hw: 20, hW: 5, hE: 14, bW: 14 }, // the fork, 40 m
  { ...Wp(-27, -165), hw: 6, hW: 20, hE: 12 }, // the shadow path: 20 m cliff to the west, rocks to the east, 12 m
  { ...Wp(-36, -176), hw: 9, hW: 20, hE: 16 }, // the corner
  { ...Wp(-30, -196), hw: 22, hW: 12, hE: 18 }, // the groove, 44 m: it runs wall to wall
  { ...Wp(-25, -215), hw: 18, hW: 12, hE: 10 },
  { ...Wp(-25, -232), hw: 15, hW: 0, hE: 0 }, // the north rim, 30 m; walls gone so the rim and the shoulder see out
];
/** Valley floor height at the mouth (the plain there) and at the rim (crater floor + 15). */
export const VALLEY_FLOOR = { mouth: 0.4, rim: fy(15) };
/** Slope of the valley's back slopes (deg): under the evening sun's 16 deg. */
export const VALLEY_BACK_DEG = 14;
/**
 * The stray stone's bay (3.2: 「迷い石が谷底に入る」): the stone W(-30, -146) stands where the 40 m floor of the fork
 * narrows into the shadow path, against the west wall. A flat-bottomed bay cut into the wall round it keeps the stone,
 * the old Bolt's two loops round it (radius 4 m, wandering 1.5 m) and a margin on walkable floor.
 */
export const STRAY_BAY = { ...Wp(-31.5, -145.5), hx: 8, hz: 7.5, round: 6, y: 0.3 };
/** The floor round the stone: levelled at y 0.45 over its loops, blending over 3 m into the valley floor's relief (0.3-0.9). */
export const STRAY_FLOOR = { ...Wp(-30, -146), half: 5.5, y: 0.45, margin: 3 };

/*
 * Sight corridors (caps: the ground is lowered to a sloping ceiling inside a strip, never raised). Ceiling heights
 * are the sight lines measured on this terrain (heads and eyes above the ground there) minus the 0.3 m clearance;
 * tests/unit/ch2-world.test.ts checks the sight lines themselves.
 */
/** The north rim band sees relay 1 on the hill top (test 1): band head y 3.2 at L(0, 25) -> hill head y 10.94. */
export const RELAY_VIEW = { from: L(0, 25), to: Wp(18, -108), yFrom: 3.2 - 0.3, yTo: 10.94 - 0.3, bandMid: 3.5, bandHalf: 19.5, start: 12, stop: 15 };
/**
 * The east notch (8.4): the rim band sees the chapter-3 tower light W(420, 20), y 52 (areas/east.ts). The ceiling is a
 * plane under the line from L(0, 25) (eye y 3.55), `drop` m below it: the lines from the band's eastern points run up
 * to 0.53 m lower than that one, so with 0.6 m no band point's line is blocked (worst on a 0.5 m grid: the ground 0.07 m
 * above the line, against the 0.3 m rule; tests/unit/ch2-light.test.ts test 8).
 */
export { TOWER_LIGHT };
export const EAST_NOTCH = { from: L(0, 25), eyeY: 3.55, drop: 0.6, perpMid: -9.15, half: 13.5, start: 25, stop: 200 };
/**
 * The evening sun on the valley floor from the mouth to the fork (test 5, 2-2 section 1): the ground the sun's rays
 * cross on their way to that stretch of floor (the back of the shadow path's west cliff) stays under them.
 * Floor heights measured on this terrain; sun az 254.25, el 15.96 at tau 0.73, kept 1.5 deg clear (the sun's disc and
 * the soft shadow edge).
 */
export const SUN_SLOT = { pts: [Wp(-8, -132), Wp(-10, -140), Wp(-14, -150)], ys: [0.4, 0.69, 0.77], az: 254.25, el: 15.96 - 1.5 };
/**
 * The wide bright way at the fork, which looks like the best one and ends under fallen rock (docs/design/ch2-parts/south.md 6). Nobody
 * gets past x `end`: the heap (world/valley-rocks.ts) lies there.
 */
export const GULLY = { ...Wp(15, -153), yaw: 0.12, hx: 12, hz: 4.5, round: 4, y: 0.75, end: 19 };
/**
 * The last look back: from the eye out over the crater to the ship's round window a line has to go through the valley's east wall. The wall
 * is lowered to `under` m below that line, from 14 to 150 m from the eye.
 */
export const LAST_LOOK = { eye: { x: -21, y: 7.2, z: 246 }, window: { x: 0, y: 8.44, z: 0 }, under: 0.6, start: 14, stop: 150 };
function notchCap(): FeatureSpec {
  const { eye: e, window: w } = LAST_LOOK, len = Math.hypot(w.x - e.x, w.z - e.z);
  const at = (d: number): P3 => ({ x: e.x + ((w.x - e.x) * d) / len, y: e.y + ((w.y - e.y) * d) / len - LAST_LOOK.under, z: e.z + ((w.z - e.z) * d) / len });
  const a = at(LAST_LOOK.start), b = at(LAST_LOOK.stop);
  return { kind: 'cap', id: 'south.notch', ax: a.x, az: a.z, bx: b.x, bz: b.z, ya: a.y, yb: b.y, halfA: 3, halfB: 3, edge: 4 };
}
function relayViewCap(): FeatureSpec {
  // lines from every band point (sideways -16 .. +23 m from L(0, 25), east positive) converge on the hill top
  const R = RELAY_VIEW, dx = R.to.x - R.from.x, dz = R.to.z - R.from.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const px = -uz, pz = ux; // sideways, to the east of the travel direction
  const at = (d: number): GP => {
    const off = (R.bandMid * (len - d)) / len;
    return { x: R.from.x + ux * d + px * off, z: R.from.z + uz * d + pz * off };
  };
  const y = (d: number): number => R.yFrom + ((R.yTo - R.yFrom) * d) / len;
  const a = at(R.start), b = at(len - R.stop);
  return { kind: 'cap', id: 'south.relayView', ax: a.x, az: a.z, bx: b.x, bz: b.z, ya: y(R.start), yb: y(len - R.stop), halfA: (R.bandHalf * (len - R.start)) / len, halfB: (R.bandHalf * R.stop) / len + 1, edge: 4 };
}
function eastNotchCap(): FeatureSpec {
  const E = EAST_NOTCH, dx = TOWER_LIGHT.x - E.from.x, dz = TOWER_LIGHT.z - E.from.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const slope = (TOWER_LIGHT.y - E.eyeY) / len;
  // the strip's axis: offset sideways (to the left of the direction of travel) so it covers the whole band
  const ox = E.from.x + uz * E.perpMid, oz = E.from.z - ux * E.perpMid;
  return {
    kind: 'cap',
    id: 'south.eastNotch',
    ax: ox + ux * E.start,
    az: oz + uz * E.start,
    bx: ox + ux * E.stop,
    bz: oz + uz * E.stop,
    ya: E.eyeY - E.drop + slope * E.start,
    yb: E.eyeY - E.drop + slope * E.stop,
    halfA: E.half,
    halfB: E.half,
    edge: 5,
  };
}
/** The strip along the crater's edge, where his boots, the groove and the mirror stand: the crater's own ground (world/dark/plan.ts), and a little way down into it. */
export const RIM_EDGE = { x0: -34, x1: -12, z0: 235, z1: 250, margin: 5 };

/* features, in the order they apply */
const features: FeatureSpec[] = [
  {
    kind: 'knob',
    id: 'south.relayHill',
    x: RELAY_HILL.x,
    z: RELAY_HILL.z,
    top: RELAY_HILL.top,
    flatR: RELAY_HILL.flatR,
    radius: RELAY_HILL.radius,
    fillet: RELAY_HILL.fillet,
    knee: RELAY_HILL.knee,
    keepOut: [RUIN_KEEP],
  },
  { kind: 'ridge', id: 'south.frontRidge', pts: [FRONT_RIDGE.a, FRONT_RIDGE.b], height: FRONT_RIDGE.height, crestHalf: 0.6, flank: FRONT_RIDGE.halfW - 0.6, jag: 0.25 },
  { kind: 'ridge', id: 'south.hillCrown', pts: HILL_CROWN.pts, height: 2, heights: HILL_CROWN.heights, crestHalf: 0.6, flank: 1.2, jag: 0.15 },
  {
    kind: 'crater',
    id: 'south.crater',
    ...L(0, 0),
    floorY: FLOOR_Y,
    a: 22,
    b: 15,
    rimAz: RIM_AZ,
    rimH: RIM_H,
    wallDeg: 65,
    band: 6,
    apronDeg: 15,
    surround: 15,
    basin: 8,
    basinBlend: 25,
    floorRelief: 0.12,
  },
  {
    kind: 'valley',
    id: 'south.valley',
    stations: VALLEY_STATIONS,
    mouth: 1,
    floorY0: VALLEY_FLOOR.mouth,
    floorY1: VALLEY_FLOOR.rim,
    bumpAmp: 0.5,
    bumpLen: 47,
    wallDeg: 65,
    outerDeg: 45,
    crest: 2,
    backDeg: VALLEY_BACK_DEG,
    fadeIn: 9,
    fadeOut: 6,
  },
  { kind: 'cut', id: 'south.strayBay', x: STRAY_BAY.x, z: STRAY_BAY.z, yaw: 0, hx: STRAY_BAY.hx, hz: STRAY_BAY.hz, round: STRAY_BAY.round, y: STRAY_BAY.y, wallDeg: 65, topY: 30 },
  { kind: 'flat', id: 'south.strayFloor', x: STRAY_FLOOR.x, z: STRAY_FLOOR.z, yaw: 0, hx: STRAY_FLOOR.half, hz: STRAY_FLOOR.half, y: STRAY_FLOOR.y, margin: STRAY_FLOOR.margin },
  { kind: 'sunSlot', id: 'south.sunSlot', pts: SUN_SLOT.pts, ys: SUN_SLOT.ys, az: SUN_SLOT.az, el: SUN_SLOT.el, margin: 0.3, from: 4, reach: 70, edge: 4 },
  { kind: 'cut', id: 'south.brightGully', x: GULLY.x, z: GULLY.z, yaw: GULLY.yaw, hx: GULLY.hx, hz: GULLY.hz, round: GULLY.round, y: GULLY.y, wallDeg: 60, topY: 16 },
  notchCap(),
  relayViewCap(),
  eastNotchCap(),
  {
    kind: 'trench',
    id: 'south.groove',
    x: (GROOVE.x0 + GROOVE.x1) / 2,
    z: -GROOVE.n,
    yaw: 0,
    halfLen: (GROOVE.x1 - GROOVE.x0) / 2,
    halfW: GROOVE.halfW,
    depth: GROOVE.depth,
    sideDeg: 70,
    endDeg: 30,
    // local x is world x - centre; the north edge (n -192, world z 192) is local z -halfW
    exits: { side: -1, w: GROOVE.exitW, tops: [GROOVE.exitTops[0] - (GROOVE.x0 + GROOVE.x1) / 2, GROOVE.exitTops[1] - (GROOVE.x0 + GROOVE.x1) / 2] },
  },
  { kind: 'edge', id: 'south.edge', ...RIM_EDGE },
];

/* ================================================================ props */

const at = (u: number, v: number, aboveFloor: number): P3 => F.L3(u, v, fy(aboveFloor));

/**
 * The rim height above the floor at the azimuth of a local point (the crater's rim table; the band is flat at it).
 * Mirror A stands on the band at L(6, 22.8), az 14.7, where the table gives +15.29 (Appendix D rounds it to +15).
 */
const rimAtL = (u: number, v: number): number => RIM_CURVE(((Math.atan2(u, v) * 180) / Math.PI + 360) % 360);
const RIM_CURVE = periodicCurve(RIM_AZ, RIM_H);
/**
 * Mirrors (2-6): post height, mirror centre (world), 1.4 m square faces. A stands on the rim, in the sun; its light
 * leaves 2.0 m above the band (Appendix A MIRROR: 「光の高さ…Aは2.0m」), so its centre is +17.29 (Appendix D: +17).
 */
export const MIRRORS = {
  A: { ...at(6, 22.8, rimAtL(6, 22.8) + 2.0), post: 2.0, size: 1.4 },
  B: { ...at(6, 0, 1.2), post: 1.2, size: 1.4 },
  C: { ...at(6, -12, 1.2), post: 1.2, size: 1.4 },
} as const;

/** Where the chapter's things stand (world). */
export const PROPS = {
  relayBundle: Wp(0.8, -2.6), // the folded mast, leaning on the rocket's south leg
  strayStone: { ...Wp(-30, -146), r: 1.4, h: 2.5 },
  landingMark: Wp(-30.5, -202), // the old Bolt's deep landing on the groove's south edge
  /** the rocket's cracked tank: ENE face, azimuth 74 deg, 1.5 m up (in the rocket's own shadow at tau 0.73) */
  rocketCrack: { az: 74, up: 1.5 },
} as const;

/** Rocks and ridges you cannot walk through (world/valley-rules.ts). */
export const COLLIDERS: readonly Collider[] = [
  { id: 'frontRidge', kind: 'capsule', ax: FRONT_RIDGE.a.x, az: FRONT_RIDGE.a.z, bx: FRONT_RIDGE.b.x, bz: FRONT_RIDGE.b.z, r: 1.6, h: 8 }, // too sharp to climb (2-1)
  { id: 'strayStone', kind: 'circle', x: PROPS.strayStone.x, z: PROPS.strayStone.z, r: 1.4, h: 2.5 },
];

/* ================================================================ tracks (2-2) */

/**
 * What chapter 1 shows of his first journey (docs/design/second-waking.md): out from her south foot past the crater there, over the front
 * ridge, and into the valley (from here on: world/valley-rows.ts); the way back runs beside it. And his last steps, from the ship to where he lay down.
 * Smoothed, and set with prints, in world/old-way.ts.
 */
export const PLAIN_OUT: readonly GP[] = [
  Wp(2.5, -9), Wp(1.7, -19), Wp(1.5, -30), Wp(1.1, -38), Wp(1.7, -49), Wp(1, -57), Wp(-2.7, -66), Wp(-6.4, -76), Wp(-6.8, -88), Wp(-7.2, -95), Wp(-6.6, -104), Wp(-3.8, -111), Wp(1, -113.2),
  Wp(5, -114.8), Wp(7.3, -117), Wp(7.6, -120), Wp(5.8, -123), Wp(2.4, -125), Wp(-1.6, -126.2), Wp(-5.4, -128), Wp(-7.4, -130),
  Wp(-8, -132), Wp(-11, -141), Wp(-14, -150),
];
export const TO_REST: readonly GP[] = [Wp(2.2, 4.2), Wp(3.5, 13), Wp(5.8, 21.7), Wp(7.5, 27), Wp(9, 34), Wp(11.35, 42.6)];

/* ================================================================ anchors and the relay's targets */

/** Places of the way (world ground points; consumers add the ground height). */
export const ANCHORS = {
  relayPickup: PROPS.relayBundle,
  relayAnswer: Wp(RELAY_HILL.x, -RELAY_HILL.z),
  valleyPin: Wp(-8, -132), // 2-1's target pin, 2 m above the ground
  mouth: Wp(-8, -132),
  fork: Wp(-14, -150),
  stray: Wp(-30, -146),
  shadowPath: Wp(-20, -160),
  corner: Wp(-36, -176),
  grooveNorth: Wp(-31, -192),
  grooveSouth: Wp(-30.5, -201),
  rim: Wp(-25, -236),
  mirrorA: L(6, 22.8),
} as const satisfies Record<string, GP>;

/** 2-1's sight targets: the rocket's beacon 12 m above the ground at the rocket, the valley pin 2 m above its ground. */
export function relayTargets(ground: (x: number, z: number) => number, beaconUp = 12, pinUp = 2): { beacon: P3; pin: P3 } {
  const pin = ANCHORS.valleyPin;
  return { beacon: { x: 0, y: ground(0, 0) + beaconUp, z: 0 }, pin: { x: pin.x, y: ground(pin.x, pin.z) + pinUp, z: pin.z } };
}

export interface SouthArea extends AreaBase {
  floorY: number;
}

/** The light bake: where the evening sun reaches the ground, from the mouth to the rim. */
export const BAKE_BOXES: readonly BakeBoxSpec[] = [{ id: 'valley', x0: -58, z0: 122, x1: 24, z1: 242, layers: ['sunVis'] }];

export const SOUTH: SouthArea = {
  id: 'south',
  frame: F,
  features,
  floorY: FLOOR_Y,
  bounds: { x0: -110, z0: 100, x1: 60, z1: 330 },
  bake: BAKE_BOXES,
};

export type { GP, P3 };
