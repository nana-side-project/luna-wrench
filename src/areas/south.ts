// The south area (chapter 2): the valley from the rabbit plain to the frozen crater, and the crater itself.
// Everything chapter 2 needs to know about the world lives here as typed data: terrain features, platforms, the ice
// polygon, prop placements, rock colliders, old tracks, Mira's-eye spots, puzzle anchors, comms shapes, relay rules
// and the light-relay beam nodes. Authored in the crater's local frame L(u, v) (docs/design/chapter2.md 0.1,
// 3.2, 4, Appendix D) and placed into the world by world/macro.ts. Pure data and pure helpers: no DOM, no three.js,
// no heightAt (so the terrain can import it). Player-facing lines do not live here (chapters/ch2/lines.ts).
import { Wp, azOfXZ, frame, type AreaBase, type BeamNodeSpec, type Collider, type CommsShape, type FeatureSpec, type GP, type IcePoly, type P3, type Platform, type SeeableSpec, type TrackSpec } from '../world/macro';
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

/** Ramp (the slope along the north wall): top L(0, 23.2) at +15, bottom L(-19, 5) on the floor, 5 m wide. */
export const RAMP = { top: L(0, 23.2), bottom: L(-19, 5), topY: fy(15), bottomY: fy(0), halfW: 2.5 };
/** The side of the ramp (sign of cross(top->bottom, p - top), world x/z) that rests against the crater's north wall. */
export const RAMP_WALL_SIDE = 1 as const;
/** Where the ramp's shadow starts at tau 0.73 (+12.8 m): below this the ramp freezes after 2-6. */
export const SHADOW_ENTRY = { ...L(-2.9, 20.5), y: fy(12.8) };

/** The coldest place: the pit at L(-6, -12), radius 4, 3 m deep. */
export const PIT = { ...L(-6, -12), r: 4, depth: 3 };

/** The NE shoulder (the rim exit of 2-7): L(22.6, 17.7), a flat 8 x 6 m at +18.3, sunlit, Earth visible. */
export const SHOULDER = { ...L(22.6, 17.7), hx: 4, hz: 3, y: fy(18.3) };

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
/** The Earth (az 15, el 10) from the NE shoulder: eye y 6.85; the ground ahead stays under 9 deg. */
export const EARTH_VIEW = { eyeY: fy(18.3) + 1.55, deg: 9, half: 5, start: 10, stop: 80 };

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
function earthViewCap(): FeatureSpec {
  const E = EARTH_VIEW, ux = Math.sin((15 * Math.PI) / 180), uz = -Math.cos((15 * Math.PI) / 180), t = Math.tan((E.deg * Math.PI) / 180);
  return {
    kind: 'cap',
    id: 'south.earthView',
    ax: SHOULDER.x + ux * E.start,
    az: SHOULDER.z + uz * E.start,
    bx: SHOULDER.x + ux * E.stop,
    bz: SHOULDER.z + uz * E.stop,
    ya: E.eyeY + t * E.start,
    yb: E.eyeY + t * E.stop,
    halfA: E.half,
    halfB: E.half + 3,
    edge: 4,
  };
}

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
  earthViewCap(),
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
  {
    kind: 'shelf',
    id: 'south.ramp',
    ax: RAMP.top.x,
    az: RAMP.top.z,
    ay: RAMP.topY,
    bx: RAMP.bottom.x,
    bz: RAMP.bottom.z,
    by: RAMP.bottomY,
    halfW: RAMP.halfW,
    sideDeg: 65,
    wallSide: RAMP_WALL_SIDE,
    wallExt: 4,
  },
  { kind: 'pit', id: 'south.pit', x: PIT.x, z: PIT.z, rimY: FLOOR_Y, depth: PIT.depth, radius: 4.2, round: 0.5, rimK: 0.6 },
  { kind: 'flat', id: 'south.shoulder', x: SHOULDER.x, z: SHOULDER.z, hx: SHOULDER.hx, hz: SHOULDER.hz, yaw: Math.atan2(0.787, -0.617), y: SHOULDER.y, margin: 3 },
];

/* ================================================================ platforms and ice */

/** Floor ellipse half-axes (3.2): 22 m east-west, 15 m north-south. */
export const FLOOR_A = 22;
export const FLOOR_B = 15;

/** A ledge on the NE wall: 6 x 4.5 m, long side along the wall, local +z toward the wall (the floor ellipse's normal). */
function ledge(id: string, u: number, v: number, top: number): Platform {
  const p = L(u, v), nu = u / (FLOOR_A * FLOOR_A), nv = v / (FLOOR_B * FLOOR_B);
  return { id, cx: p.x, cz: p.z, hx: 3, hz: 2.25, yaw: Math.atan2(nu, -nv), top: fy(top), tiltDeg: 2 };
}
/** The climb ledges L1-L3 of 2-7 (Appendix D): tops +3.5, +7.0, +11.0 above the floor, in the shadow. */
export const PLATFORMS: readonly Platform[] = [ledge('L1', 7.3, 13.7, 3.5), ledge('L2', 14.5, 12.5, 7), ledge('L3', 20.8, 9.3, 11)];

/** The frozen ramp after 2-6 (5.5, 9 #11): the ramp's whole shadowed part, from the shadow entry (+12.8) to 1 m past its foot. */
export const ICE: readonly IcePoly[] = (() => {
  const a = { u: 0, v: 23.2 }, b = { u: -19, v: 5 }, len = Math.hypot(b.u - a.u, b.v - a.v);
  const du = (b.u - a.u) / len, dv = (b.v - a.v) / len, pu = -dv, pv = du, w = RAMP.halfW + 0.3;
  const t0 = (15 - 12.8) / 15; // the shadow entry, as a fraction of the ramp's drop
  const s = { u: a.u + (b.u - a.u) * t0, v: a.v + (b.v - a.v) * t0 }, e = { u: b.u + du, v: b.v + dv };
  return [{ id: 'ramp', pts: [L(s.u + pu * w, s.v + pv * w), L(e.u + pu * w, e.v + pv * w), L(e.u - pu * w, e.v - pv * w), L(s.u - pu * w, s.v - pv * w)], maxY: SHADOW_ENTRY.y }];
})();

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

/** Where the chapter's things stand (world; y is world height where it matters). */
export const PROPS = {
  relayBundle: Wp(0.8, -2.6), // both relays, leaning on the rocket's south leg
  relay2Example: Wp(-31, -238),
  thrusterPack: at(-10, 25, 15), // frosted, on the rim
  burnMark: at(-9, 23.5, 15), // the thruster's scorched ring
  reflectors: [
    { id: 'R1', ...at(-12, -1, 0), h: 0.5, next: L(-3, 6) },
    { id: 'R2', ...at(-3, 6, 0), h: 0.5, next: L(6, 0) },
    { id: 'R3', ...MIRRORS.B, h: 0.5, next: L(-3, -8) }, // on mirror B's head
    { id: 'R4', ...at(-3, -8, 0), h: 0.5, next: L(6, -12) },
    { id: 'R5', ...MIRRORS.C, h: 0.5, next: null }, // on mirror C's head
  ],
  guardianRock: { ...at(0, -6, 0), r: 2.2, h: 3 },
  cradleRock: { ...at(11, -1, 0), r: 1.6, h: 2.2 }, // split top, two humps
  kit: { ...at(12.5, 0, 0), size: [0.6, 0.4, 0.35] as const }, // on its side, east of the cradle rock
  photoSpot: { ...L(14, -9), yawDeg: 339, eye: 1.55, pitchDeg: 4 },
  similarRocks: [
    { ...at(16, 8, 0), r: 1.2, h: 2 },
    { ...at(-14, -8, 0), r: 1.2, h: 2 },
  ],
  frostPocket: { ...L(-2, 8), r: 3 },
  pit: PIT,
  kitDish: at(-6, -12, 0.6), // 2-6's end with the kit in the pit
  noKitEnd: L(-9.5, -12), // 2-6's end without the kit: the pit's west inner slope (on the ground there)
  strayStone: { ...Wp(-30, -146), r: 1.4, h: 2.5 },
  landingMark: Wp(-30.5, -202), // the old Bolt's deep landing on the groove's south edge, white grains round it
  /** the rocket's cracked tank (9 #22): ENE face, azimuth 74 deg, 1.5 m up (in the rocket's own shadow at tau 0.73) */
  rocketCrack: { az: 74, up: 1.5 },
} as const;

/** Rocks and ridges you cannot walk through (also beam and sight blockers where tall enough). */
export const COLLIDERS: readonly Collider[] = [
  { id: 'frontRidge', kind: 'capsule', ax: FRONT_RIDGE.a.x, az: FRONT_RIDGE.a.z, bx: FRONT_RIDGE.b.x, bz: FRONT_RIDGE.b.z, r: 1.6, h: 8 }, // too sharp to climb (2-1)
  { id: 'guardianRock', kind: 'circle', x: PROPS.guardianRock.x, z: PROPS.guardianRock.z, r: 2.2, h: 3 },
  { id: 'cradleRock', kind: 'circle', x: PROPS.cradleRock.x, z: PROPS.cradleRock.z, r: 1.6, h: 2.2 },
  { id: 'similarRock1', kind: 'circle', x: PROPS.similarRocks[0].x, z: PROPS.similarRocks[0].z, r: 1.2, h: 2 },
  { id: 'similarRock2', kind: 'circle', x: PROPS.similarRocks[1].x, z: PROPS.similarRocks[1].z, r: 1.2, h: 2 },
  { id: 'strayStone', kind: 'circle', x: PROPS.strayStone.x, z: PROPS.strayStone.z, r: 1.4, h: 2.5 },
  // the knee-high stone row along the ramp's open (crater) side
  { id: 'rampStones', kind: 'capsule', ...offsetSeg(0, 23.2, -19, 5, rampOpenSide() * (RAMP.halfW + 0.3)), r: 0.3, h: 0.5 },
];
/** The sign of offsetSeg's `side` that puts a point on the ramp's open side (away from the shelf's wallSide). */
function rampOpenSide(): 1 | -1 {
  const p = offsetSeg(0, 23.2, -19, 5, 1), a = RAMP.top, b = RAMP.bottom;
  const cr = (b.x - a.x) * (p.az - a.z) - (b.z - a.z) * (p.ax - a.x);
  return (cr >= 0 ? 1 : -1) === RAMP_WALL_SIDE ? -1 : 1;
}
function offsetSeg(u0: number, v0: number, u1: number, v1: number, side: number): { ax: number; az: number; bx: number; bz: number } {
  const len = Math.hypot(u1 - u0, v1 - v0), pu = -(v1 - v0) / len, pv = (u1 - u0) / len;
  const a = L(u0 + pu * side, v0 + pv * side), b = L(u1 + pu * side, v1 + pv * side);
  return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
}

/* ================================================================ tracks (2-2) */

/** Where the rover's tracks at n -184 end: just short of the valley's east wall (the floor's east edge there is x -16.8). */
export const ROVER3_X1 = -17.5;

const arc = (pts: GP[], upTo: number): number => {
  let s = 0;
  for (let i = 1; i <= upTo; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return s;
};
const loop = (c: GP, r: number, turns: number, n: number, a0: number): GP[] =>
  Array.from({ length: Math.round(turns * n) }, (_, i) => {
    const a = a0 + (i / n) * 2 * Math.PI;
    return { x: c.x + r * Math.sin(a), z: c.z - r * Math.cos(a) };
  });

/**
 * What chapter 1 shows of his first journey (docs/design/second-waking.md): out from her south foot past the crater there, over the front
 * ridge, and on to where TRACKS begins; the way back runs beside it. And his last steps, from the ship to where he lay down.
 * Smoothed, and set with prints, in world/old-way.ts.
 */
export const PLAIN_OUT: readonly GP[] = [
  Wp(2.5, -9), Wp(1.7, -19), Wp(1.5, -30), Wp(1.1, -38), Wp(1.7, -49), Wp(1, -57), Wp(-2.7, -66), Wp(-6.4, -76), Wp(-6.8, -88), Wp(-7.2, -95), Wp(-6.6, -104), Wp(-3.8, -111), Wp(1, -113.2),
  Wp(5, -114.8), Wp(7.3, -117), Wp(7.6, -120), Wp(5.8, -123), Wp(2.4, -125), Wp(-1.6, -126.2), Wp(-5.4, -128), Wp(-7.4, -130),
];
export const TO_REST: readonly GP[] = [Wp(2.2, 4.2), Wp(3.5, 13), Wp(5.8, 21.7), Wp(7.5, 27), Wp(9, 34), Wp(11.35, 42.6)];

const OUT_PTS: GP[] = [
  Wp(-8, -132), Wp(-11, -141), Wp(-14, -150), Wp(-20, -160), Wp(-27, -165), Wp(-34, -170), Wp(-36, -176), Wp(-34, -184),
  Wp(-31, -192), // the groove's north edge: the prints stop
  Wp(-30.5, -201), // the south edge: a deep landing, then the prints again
  Wp(-28, -210), Wp(-25, -222), Wp(-25, -232), Wp(-25, -236), L(0, 23.2), L(-9.5, 14.1), L(-19, 5), L(-17, 2),
];
const BACK_PTS: GP[] = [
  Wp(-24, -235), Wp(-24, -222), Wp(-27, -210), Wp(-29.5, -201), Wp(-30, -192), Wp(-33, -184), Wp(-35, -176), Wp(-33, -170),
  Wp(-26, -164), Wp(-20, -158), Wp(-18, -152), Wp(-24, -147),
  ...loop(PROPS.strayStone, 4, 2, 12, (100 * Math.PI) / 180), // twice round the stray stone, from its east side
  Wp(-16, -143), Wp(-11, -137), Wp(-9, -131),
];
export const TRACKS: readonly TrackSpec[] = [
  { id: 'out', style: 'bolt', drag: true, pts: OUT_PTS, gaps: [[arc(OUT_PTS, 8), arc(OUT_PTS, 9)]], wobble: 0, wobbleLen: 0, stops: [], contrast: 1 },
  { id: 'back', style: 'bolt', drag: false, pts: BACK_PTS, gaps: [[arc(BACK_PTS, 3), arc(BACK_PTS, 4)]], wobble: 1.5, wobbleLen: 9, stops: [14, 41, 77, 96], contrast: 1 },
  // the old three-wheeled rover's tracks across the valley floor, heading east (3.2: n -184 from x -45; they end
  // at the foot of the east wall, x -17.5, since the tracks are drawn on the ground and the wall is a cliff)
  { id: 'rover3', style: 'rover3', drag: false, pts: [Wp(-45, -184), Wp(ROVER3_X1, -184)], gaps: [], wobble: 0, wobbleLen: 0, stops: [], contrast: 1 },
  // the crater floor's tangle (not followable; half contrast)
  { id: 'floor1', style: 'bolt', drag: false, pts: [L(-17, 2), L(-12, -1), L(-3, 6), L(6, 0), L(-3, -8), L(6, -12), L(-6, -12)], gaps: [], wobble: 0.6, wobbleLen: 6, stops: [], contrast: 0.5 },
  { id: 'floor2', style: 'bolt', drag: true, pts: [L(-16, 3), L(-6, 2), L(4, -3), L(12.5, 0), L(11, 4), L(4, 8), L(-4, 4), L(-6, -6), L(-6, -11)], gaps: [], wobble: 0.6, wobbleLen: 7, stops: [], contrast: 0.5 },
  { id: 'floor3', style: 'bolt', drag: false, pts: [L(-15, 0), L(-8, -6), L(2, -9), L(6, -11), L(10, -4), L(14, -9), L(9, 6), L(-1, 10), L(-12, 6)], gaps: [], wobble: 0.6, wobbleLen: 5, stops: [], contrast: 0.5 },
];

/* ================================================================ Mira's eye */

const seen = (id: string, p: GP, y: number, radius: number, range: number, needsLight: boolean, priority: number, onGround = true): SeeableSpec => ({ id, x: p.x, y, z: p.z, onGround, radius, range, needsLight, priority });
/** The crater's inner wall half way up at azimuth az (deg): a point and its world height, for things seen on the walls. */
function wallPoint(az: number, upFrac: number): { p: GP; y: number } {
  const a = (az * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a), rf = 1 / Math.sqrt((s / FLOOR_A) ** 2 + (c / FLOOR_B) ** 2);
  const rim = RIM_CURVE(az), r = rf + (rim * upFrac) / Math.tan((65 * Math.PI) / 180);
  return { p: L(r * s, r * c), y: fy(rim * upFrac) };
}
const CRESCENT = wallPoint(70, 0.75), SOUTH_WALL = wallPoint(180, 0.5);
/**
 * Mira's eye (3.6): every placed thing in the table, with its size and how far it can be noticed (30 m ordinary
 * things, 60 m landmarks; the far rocket is seen from the valley and the rim, 130-240 m away). The sky things (the
 * Earth, the sun, the north sky, the stars) and frost in the headlight are directions or materials, not places: the
 * gaze system handles them. Which ones count at which time (2-1, from the floor, after 2-6) is the chapter's business.
 */
export const SEEABLES: readonly SeeableSpec[] = [
  seen('relayHill', Wp(RELAY_HILL.x, -RELAY_HILL.z), 9, 12, 60, false, 1),
  seen('frontRidge', Wp((FRONT_RIDGE.a.x + FRONT_RIDGE.b.x) / 2, -FRONT_RIDGE.a.z), 3, 13.5, 60, false, 1),
  seen('ruin', RUIN_KEEP, 2, 6, 30, false, 0),
  seen('valley.mouth', Wp(-8, -132), 2, 9, 60, false, 1),
  seen('rocket.far', { x: 0, z: 0 }, 8, 5, 400, false, 0),
  seen('crater.crescent', CRESCENT.p, CRESCENT.y, 14, 80, false, 0, false), // the golden crescent (NE-E wall above +13)
  seen('crater.southWall', SOUTH_WALL.p, SOUTH_WALL.y, 20, 80, false, 1, false),
  seen('ramp.ice', L(-11, 13), 0.2, 8, 30, true, 1), // the frozen ramp (after 2-6)
  seen('tracks.mouth', Wp(-8, -133), 0, 1.5, 30, false, 2),
  seen('tracks.stray', PROPS.strayStone, 0, 5, 30, false, 1),
  seen('tracks.shadowPath', Wp(-27, -165), 0, 2, 20, true, 1),
  seen('tracks.rover3', Wp(-30, -184), 0, 2, 25, false, 1),
  seen('groove.landing', PROPS.landingMark, 0, 1.5, 25, false, 2),
  seen('groove.ice', Wp(-30.5, -203), 0, 2, 15, false, 1),
  seen('rim.thruster', PROPS.thrusterPack, 0.3, 0.6, 30, false, 2),
  seen('rim.burn', PROPS.burnMark, 0, 1.2, 20, false, 1),
  seen('ramp.frost', SHADOW_ENTRY, 0, 3, 20, true, 1),
  seen('floor.tangle', L(-15, 3), 0, 4, 25, true, 0),
  seen('cradleRock', PROPS.cradleRock, 1.1, 1.6, 30, true, 1),
  seen('kit', PROPS.kit, 0.2, 0.5, 20, true, 2),
  seen('similarRock1', PROPS.similarRocks[0], 1, 1.2, 30, true, 0),
  seen('similarRock2', PROPS.similarRocks[1], 1, 1.2, 30, true, 0),
  seen('mirrorA', MIRRORS.A, MIRRORS.A.y, 0.9, 40, false, 1, false),
  seen('mirrorB', MIRRORS.B, MIRRORS.B.y, 0.9, 40, true, 1, false),
  seen('mirrorC', MIRRORS.C, MIRRORS.C.y, 0.9, 40, true, 1, false),
  seen('guardianRock', PROPS.guardianRock, 1.5, 2.2, 30, true, 0),
  seen('pit', PIT, 0, 4, 30, true, 1),
  seen('frostPocket', PROPS.frostPocket, 0, 3, 30, true, 1),
  seen('rocket.crack', { x: 1.2 * Math.sin((74 * Math.PI) / 180), z: -1.2 * Math.cos((74 * Math.PI) / 180) }, 1.5, 0.4, 15, false, 2),
  seen('tower.light', TOWER_LIGHT, TOWER_LIGHT.y, 2, 700, false, 3, false),
];

/* ================================================================ anchors, comms, relays, beams */

/** Puzzle and hint anchors (world ground points; consumers add the ground height). */
export const ANCHORS = {
  relayPickup: PROPS.relayBundle,
  relayAnswer: Wp(RELAY_HILL.x, -RELAY_HILL.z),
  valleyPin: Wp(-8, -132), // 2-1's target pin (2 m above the ground) and the start of 2-2
  mouth: Wp(-8, -132),
  fork: Wp(-14, -150),
  stray: Wp(-30, -146),
  shadowPath: Wp(-20, -160),
  corner: Wp(-36, -176),
  grooveNorth: Wp(-31, -192),
  grooveSouth: Wp(-30.5, -201),
  rim: Wp(-25, -236),
  thruster: L(-10, 25),
  rampTop: RAMP.top,
  shadowEntry: L(-2.9, 20.5),
  rampBottom: RAMP.bottom,
  reflector1: L(-12, -1),
  floorCentre: L(0, 0), // 2-5's anchor (3.8: 「2-5＝床の中心」)
  photoSpot: L(14, -9),
  kit: L(12.5, 0),
  pit: L(-6, -12),
  mirrorA: L(6, 22.8),
  mirrorB: L(6, 0),
  mirrorC: L(6, -12),
  climbStart: L(9, 8),
  L1: L(7.3, 13.7),
  L2: L(14.5, 12.5),
  L3: L(20.8, 9.3),
  shoulder: L(22.6, 17.7),
} as const satisfies Record<string, GP>;

/** Each chapter-2 puzzle's widget anchor (3.8), by puzzle key. */
export const PUZZLE_ANCHORS: Readonly<Record<string, GP>> = {
  'c2-relay': ANCHORS.relayAnswer,
  'c2-tracks': ANCHORS.mouth,
  'c2-photo': ANCHORS.photoSpot,
  'c2-reflectors': ANCHORS.reflector1,
  'c2-cold': ANCHORS.floorCentre,
  'c2-mirrors': ANCHORS.mirrorA,
  'c2-climb': ANCHORS.L1,
};

/** Comms (3.4): the rocket's disc (chapter 1), relay 1's wedge, relay 2's disc. Radii from config/tuning.ts COMMS. */
export const COMMS_ROCKET = (r: number): CommsShape => ({ shape: 'disc', x: 0, z: 0, r });
/** Relay 1's wedge from where it stands: aimed at the north rim's middle W(-25, -236) (198.6 deg from the hill top's middle). */
export function relay1Wedge(x: number, z: number, r: number, halfDeg: number, aim: GP = Wp(-25, -236)): CommsShape {
  return { shape: 'wedge', x, z, r, axisDeg: azOfXZ(aim.x - x, aim.z - z), halfDeg };
}
export const relay2Disc = (x: number, z: number, r: number): CommsShape => ({ shape: 'disc', x, z, r });

/** 2-1's sight targets: the rocket's beacon 12 m above the ground at the rocket, the valley pin 2 m above its ground. */
export function relayTargets(ground: (x: number, z: number) => number, beaconUp = 12, pinUp = 2): { beacon: P3; pin: P3 } {
  const pin = ANCHORS.valleyPin;
  return { beacon: { x: 0, y: ground(0, 0) + beaconUp, z: 0 }, pin: { x: pin.x, y: ground(pin.x, pin.z) + pinUp, z: pin.z } };
}

/**
 * Relay 2's valid site (2-2): on the north rim's flat band, L radius 22-28 m, azimuth 300-60 deg, and up on the band
 * itself (ground at least the rim height there minus 0.5 m, so not on the ramp or the wall). `rimAt(az)` is the rim
 * height above the floor (the crater feature's table), `ground` the ground height.
 */
export function relay2Valid(x: number, z: number, ground: (x: number, z: number) => number, rimAt: (az: number) => number): boolean {
  const { u, v } = F.toLocal({ x, z }), r = Math.hypot(u, v), az = ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
  if (r < 22 || r > 28 || (az > 60 && az < 300)) return false;
  return ground(x, z) >= fy(rimAt(az)) - 0.5;
}

/** 2-6's light relay: mirror A takes the sun; B and C pass light on; the pit receives it. dir8 = initial aim. */
export const BEAM_NODES: readonly BeamNodeSpec[] = [
  { id: 'A', kind: 'source', x: MIRRORS.A.x, z: MIRRORS.A.z, y: MIRRORS.A.y, r: 0.9, dir8: 0 }, // north (out of the crater)
  { id: 'B', kind: 'mirror', x: MIRRORS.B.x, z: MIRRORS.B.z, y: MIRRORS.B.y, r: 0.9, dir8: 6 }, // west (no light yet)
  { id: 'C', kind: 'mirror', x: MIRRORS.C.x, z: MIRRORS.C.z, y: MIRRORS.C.y, r: 0.9, dir8: 0 }, // north (no light yet)
  { id: 'pit', kind: 'receiver', x: PIT.x, z: PIT.z, y: PROPS.kitDish.y, r: 1.4 },
  { id: 'guardianRock', kind: 'blocker', x: PROPS.guardianRock.x, z: PROPS.guardianRock.z, y: fy(3), r: 2.2 },
  { id: 'cradleRock', kind: 'blocker', x: PROPS.cradleRock.x, z: PROPS.cradleRock.z, y: fy(2.2), r: 1.6 },
  { id: 'similarRock1', kind: 'blocker', x: PROPS.similarRocks[0].x, z: PROPS.similarRocks[0].z, y: fy(2), r: 1.2 },
  { id: 'similarRock2', kind: 'blocker', x: PROPS.similarRocks[1].x, z: PROPS.similarRocks[1].z, y: fy(2), r: 1.2 },
];
/** The one answer (2-6): A south, B south, C west. */
export const BEAM_SOLUTION: Readonly<Record<string, number>> = { A: 4, B: 4, C: 6 };

export interface SouthArea extends AreaBase {
  floorY: number;
}

/** Light bake boxes (8.5): the crater 120 x 120 m centred on L(0, 0), and the valley 60 x 120 m. */
export const BAKE_BOXES: readonly BakeBoxSpec[] = [
  { id: 'crater', x0: -85, z0: 202, x1: 35, z1: 322, layers: ['horizon', 'sunVis', 'earth', 'w', 'wT'], sink: { x: PIT.x, z: PIT.z } },
  { id: 'valley', x0: -58, z0: 122, x1: 2, z1: 242, layers: ['sunVis'] },
];

export const SOUTH: SouthArea = {
  id: 'south',
  frame: F,
  features,
  floorY: FLOOR_Y,
  bounds: { x0: -110, z0: 100, x1: 60, z1: 330 },
  bake: BAKE_BOXES,
  thermal: [{ id: 'south.crater', crater: 'south.crater', pit: { x: PIT.x, z: PIT.z, r: PIT.r } }],
};

export type { GP, P3 };
