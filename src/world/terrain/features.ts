// Authored terrain features: the shapes chapter 2 (and later chapters) add on top of the prototype's analytic ground.
// Each feature is built from plain data (src/areas/*, placed by world/macro.ts) into an evaluator
// `apply(x, z, h) -> h'` that reshapes the height `h` the earlier layers produced at (x, z). A feature must return
// `h` unchanged (bit for bit) outside its `bounds` circles: the spatial hash only calls it inside them.
// Pure: no DOM, no three.js. Coordinates are world metres (x east, z = -north); heights are world y
// (the plain around the rocket is about 0, the chapter-2 crater floor is -13).
import { noise2, smooth } from '../../core/math';
import type { Circle } from './hash';

export interface Feature {
  readonly id: string;
  /** zero effect outside all of these (world) */
  readonly bounds: readonly Circle[];
  apply(x: number, z: number, h: number): number;
}

/** A point on the ground in world coordinates. */
export interface XZ {
  x: number;
  z: number;
}

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** Polynomial smooth minimum: like min(a, b) but rounds the crease over a band k wide (lowers it by at most k/4). */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return a < b ? a : b;
  const hh = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - hh * hh * k * 0.25;
}
/** Polynomial smooth maximum (see smin). */
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Squared distance from (x, z) to segment a-b, and the clamped parameter t along it (written to out). */
function segDist2(x: number, z: number, ax: number, az: number, bx: number, bz: number, out: { t: number }): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.t = t;
  const px = ax + dx * t - x, pz = az + dz * t - z;
  return px * px + pz * pz;
}
const tmpT = { t: 0 };
/** Unit vector from a to b. */
function unit(a: XZ, b: XZ): XZ {
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
}

/** Bounding circles along a polyline, each covering one segment plus `reach`. */
function polyBounds(pts: readonly XZ[], reach: number): Circle[] {
  const out: Circle[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    out.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, r: Math.hypot(b.x - a.x, b.z - a.z) / 2 + reach });
  }
  return out;
}

/* ---------------------------------------------------------------- knob: a round hill (additive) */

export interface KnobSpec {
  id: string;
  x: number;
  z: number;
  /** height of the flat top above the ground around it (m) */
  top: number;
  /** radius of the flat top (m) */
  flatR: number;
  /** outer radius where the hill meets the ground (m) */
  radius: number;
  /** fraction (0..0.5) of the flank used by the rounded shoulder and toe */
  fillet: number;
  /**
   * optional knee: the flank runs at `upperDeg` from the flat top's edge down to `kneeR`, then straight on to the
   * outer radius (a steeper top and a gentler skirt). Without it the flank is one straight slope.
   */
  knee?: { r: number; upperDeg: number };
  /**
   * discs the hill must leave exactly as they are (e.g. a chapter-1 ruin): within `rIn` m of (x, z) it adds nothing;
   * outside, its height is capped by a cone rising from that disc at `towardDeg` on the side facing the hill's centre
   * and `awayDeg` on the far side (smoothly between), so the flank there is a slope, never a cliff
   */
  keepOut?: { x: number; z: number; rIn: number; towardDeg: number; awayDeg: number }[];
}

/** Steepest slope of a knob (degrees). */
export const knobMaxSlope = (k: KnobSpec): number =>
  k.knee ? k.knee.upperDeg : Math.atan(k.top / ((k.radius - k.flatR) * (1 - k.fillet))) / DEG;

/** Knob height profile 1 (flat top) .. 0 (outer radius) at distance d from its centre. */
export function knobProfile(k: KnobSpec, d: number): number {
  if (d <= k.flatR) return 1;
  if (d >= k.radius) return 0;
  if (k.knee) {
    // two straight runs (top edge -> knee -> foot) with rounded corners; the corner blends are placed so the top
    // stays exactly flat out to flatR and the profile is exactly 0 from `radius` on
    const cT = 0.5, cK = 1.0, cF = 0.8, s1 = Math.tan(k.knee.upperDeg * DEG), dt = cT / s1;
    const hk = k.top - (k.knee.r - k.flatR - dt) * s1, s2 = (hk + cF) / (k.radius - k.knee.r);
    const l1 = k.top - (d - k.flatR - dt) * s1, l2 = hk - (d - k.knee.r) * s2;
    const p = smax(smin(k.top, smax(l1, l2, cK), cT), 0, cF);
    return Math.min(1, Math.max(0, p / k.top));
  }
  const t = (d - k.flatR) / (k.radius - k.flatR), a = k.fillet, n = 2 * a * (1 - a);
  const g = t < a ? (t * t) / n : t <= 1 - a ? (t - a / 2) / (1 - a) : 1 - ((1 - t) * (1 - t)) / n;
  return 1 - g;
}

/** Rounding (m) where a knob's keep-out cone meets its flank. */
const KEEP_K = 1.0;

export function knob(k: KnobSpec): Feature {
  const r2 = k.radius * k.radius;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: k.radius }],
    apply(x, z, h) {
      const dx = x - k.x, dz = z - k.z, dd = dx * dx + dz * dz;
      if (dd >= r2) return h;
      let add = k.top * knobProfile(k, Math.sqrt(dd));
      if (k.keepOut)
        for (const o of k.keepOut) {
          const ox = x - o.x, oz = z - o.z, d = Math.hypot(ox, oz);
          if (d <= o.rIn) return h;
          // the cone's slope by direction: a + b cos(angle to the hill's centre), |gradient| <= tan(towardDeg)
          const cx = k.x - o.x, cz = k.z - o.z, cl = Math.hypot(cx, cz) || 1, cos = (ox * cx + oz * cz) / (d * cl);
          const ta = Math.tan(o.towardDeg * DEG), tb = Math.tan(o.awayDeg * DEG);
          const cone = (d - o.rIn) * ((ta + tb) / 2 + ((ta - tb) / 2) * cos);
          add = Math.max(0, smin(add, cone, KEEP_K));
        }
      return h + add;
    },
  };
}

/* ---------------------------------------------------------------- ridge: a sharp rocky ridge along a polyline (additive) */

export interface RidgeSpec {
  id: string;
  pts: XZ[];
  /** crest height above the ground (m); the jagged crest never exceeds it */
  height: number;
  /** optional crest height at each point of `pts` (m, linear between; replaces `height`) */
  heights?: number[];
  /** half-width of the crest (m) */
  crestHalf: number;
  /** horizontal run of each flank (m) */
  flank: number;
  /** 0..1: how much the crest height varies along the ridge (sharp rocks) */
  jag: number;
  /** heights are world y (the ridge raises the ground toward them, never lowers it) instead of heights above the ground */
  absolute?: boolean;
}

export function ridge(k: RidgeSpec): Feature {
  const reach = k.crestHalf + k.flank;
  const lens: number[] = [0];
  for (let i = 1; i < k.pts.length; i++) lens.push(lens[i - 1] + Math.hypot(k.pts[i].x - k.pts[i - 1].x, k.pts[i].z - k.pts[i - 1].z));
  return {
    id: k.id,
    bounds: polyBounds(k.pts, reach),
    apply(x, z, h) {
      let best = 1e18, s = 0, ht = k.height;
      for (let i = 0; i < k.pts.length - 1; i++) {
        const a = k.pts[i], b = k.pts[i + 1], d2 = segDist2(x, z, a.x, a.z, b.x, b.z, tmpT);
        if (d2 < best) {
          best = d2;
          s = lens[i] + tmpT.t * (lens[i + 1] - lens[i]);
          if (k.heights) ht = k.heights[i] + (k.heights[i + 1] - k.heights[i]) * tmpT.t;
        }
      }
      if (best >= reach * reach) return h;
      const e = Math.sqrt(best);
      const prof = e <= k.crestHalf ? 1 : smooth(reach, k.crestHalf, e);
      const jag = 1 - k.jag + k.jag * noise2(s * 0.45 + 17.3, 3.1);
      if (k.absolute) {
        const top = ht * jag;
        return top > h ? h + (top - h) * prof : h;
      }
      return h + ht * prof * jag;
    },
  };
}

/* ---------------------------------------------------------------- valley: a walled valley floor along a spline */

/** Valley parameters at one control point of its centre line. Heights are above the valley floor. */
export interface ValleyStation {
  x: number;
  z: number;
  /** half-width of the flat floor (m) */
  hw: number;
  /** wall height on the west (right-hand, heading down the valley) side (m) */
  hW: number;
  /** wall height on the east side (m) */
  hE: number;
  /**
   * optional height the west / east side keeps rising to beyond the wall face, at the valley's `backDeg` (m above the
   * floor; default: no back slope). It only fills (higher ground stays): a low face plus a back slope under the
   * evening sun's rays keeps the floor lit while the valley side still rises 12 m or more.
   */
  bW?: number;
  bE?: number;
}

export interface ValleySpec {
  id: string;
  /** control points from the mouth to the far end; the first one may lie before the mouth (negative s) */
  stations: ValleyStation[];
  /** index of the station where s = 0 (the mouth) */
  mouth: number;
  /** floor height (world y) at the mouth and at the far end */
  floorY0: number;
  floorY1: number;
  /** amplitude (m) and wavelength (m) of the gentle floor undulation */
  bumpAmp: number;
  bumpLen: number;
  /** wall face slope (deg, steeper than the 40 deg walking limit) and the outer slope down to the ground (deg) */
  wallDeg: number;
  outerDeg: number;
  /** flat crest on top of a built-up wall (m) */
  crest: number;
  /** slope of the optional back slopes (deg; see ValleyStation.bW) */
  backDeg?: number;
  /** the valley fades in over this length before s = 0 and out over this length past the last station (m) */
  fadeIn: number;
  fadeOut: number;
}

export interface ValleyQuery {
  /** signed distance from the centre line: positive on the west side */
  e: number;
  /** arc length from the mouth (m) */
  s: number;
}

/** Catmull-Rom spline through the stations, sampled every `step` m, with cumulative arc length. */
function sampleSpline(pts: readonly XZ[], step: number): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

export interface ValleyFeature extends Feature {
  /** nearest point on the centre line: signed distance and arc length (null beyond reach) */
  query(x: number, z: number): ValleyQuery | null;
  /** like query(), with the arc length smoothed over nearby segments (what the ground uses; reuses one result object) */
  smoothQuery(x: number, z: number): ValleyQuery | null;
  /** floor height (world y) at arc length s, without the micro relief */
  floorAt(s: number): number;
  /** interpolated station parameters at arc length s */
  paramsAt(s: number): { hw: number; hW: number; hE: number; bW: number; bE: number };
  /** the sampled centre line (world) and arc length of each sample */
  line: readonly XZ[];
  lineS: readonly number[];
  /** arc length at each station */
  stationS: readonly number[];
}

/** Valley arc-length smoothing: weight fall-off (m) and how much further than the nearest segment it looks (m). */
const SMOOTH_S = 2;
const SMOOTH_BAND = 13;

export function valley(k: ValleySpec): ValleyFeature {
  const line = sampleSpline(k.stations, 1.5);
  const cum: number[] = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
  // arc length of each station (nearest sample), shifted so the mouth is s = 0
  const stS = k.stations.map((p) => {
    let bi = 0, bd = 1e18;
    line.forEach((q, i) => {
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    return cum[bi];
  });
  const s0 = stS[k.mouth];
  const lineS = cum.map((c) => c - s0);
  const stationS = stS.map((c) => c - s0);
  const sEnd = stationS[stationS.length - 1], sStart = stationS[0];
  const tW = Math.tan(k.wallDeg * DEG), tO = Math.tan(k.outerDeg * DEG), tB = Math.tan((k.backDeg ?? 15) * DEG);

  const params = { hw: 0, hW: 0, hE: 0, bW: 0, bE: 0 };
  const bWof = (p: ValleyStation): number => Math.max(p.hW, p.bW ?? 0), bEof = (p: ValleyStation): number => Math.max(p.hE, p.bE ?? 0);
  function setParams(a: ValleyStation, b: ValleyStation, u: number): typeof params {
    params.hw = a.hw + (b.hw - a.hw) * u;
    params.hW = a.hW + (b.hW - a.hW) * u;
    params.hE = a.hE + (b.hE - a.hE) * u;
    params.bW = bWof(a) + (bWof(b) - bWof(a)) * u;
    params.bE = bEof(a) + (bEof(b) - bEof(a)) * u;
    return params;
  }
  function paramsAt(s: number): typeof params {
    const S = k.stations;
    if (s <= stationS[0]) return setParams(S[0], S[0], 0);
    for (let i = 0; i < S.length - 1; i++) if (s <= stationS[i + 1]) return setParams(S[i], S[i + 1], smooth(stationS[i], stationS[i + 1], s));
    const L = S[S.length - 1];
    return setParams(L, L, 0);
  }
  const floorAt = (s: number): number => {
    const base = k.floorY0 + (k.floorY1 - k.floorY0) * smooth(0, sEnd, s);
    const win = smooth(0, 12, s) * smooth(sEnd, sEnd - 12, s);
    return base + k.bumpAmp * Math.sin((s * 2 * Math.PI) / k.bumpLen) * win;
  };

  // worst-case reach from the centre line (floor + wall + crest + outer slope)
  let reach = 0;
  for (const p of k.stations)
    for (const [H, B] of [
      [p.hW, bWof(p)],
      [p.hE, bEof(p)],
    ])
      reach = Math.max(reach, p.hw + H / tW + (B - H) / tB + B / tO + k.crest + 2);

  // The centre line carried on straight past both ends (EXT m each way): s keeps running there, so the end fades are
  // continuous, and the smoothed arc length below has samples on both sides of every point it can reach.
  const EXT = reach + 2 * SMOOTH_BAND;
  const ext: XZ[] = [], extS: number[] = [];
  const nExt = Math.ceil(EXT / 1.5), last = line.length - 1;
  const ua = unit(line[0], line[1]), ub = unit(line[last - 1], line[last]);
  for (let j = nExt; j >= 1; j--) {
    const d = (EXT * j) / nExt;
    ext.push({ x: line[0].x - ua.x * d, z: line[0].z - ua.z * d });
    extS.push(lineS[0] - d);
  }
  for (let i = 0; i <= last; i++) {
    ext.push(line[i]);
    extS.push(lineS[i]);
  }
  for (let j = 1; j <= nExt; j++) {
    const d = (EXT * j) / nExt;
    ext.push({ x: line[last].x + ub.x * d, z: line[last].z + ub.z * d });
    extS.push(lineS[last] + d);
  }
  // the stretch of it where the valley has an effect (start of the fade-in to the end of the fade-out)
  const sOn = sStart, sOff = sEnd + k.fadeOut;
  const live: XZ[] = [];
  for (let i = 0; i < ext.length; i++) if (extS[i] >= sOn - 1e-9 && extS[i - 1 < 0 ? 0 : i - 1] <= sOff) live.push(ext[i]);

  // segment index: 8 m cells near the live stretch, each listing the segments that can be nearest to a point in it
  // and those up to SMOOTH_BAND m further (their weight in the smoothed arc length below is still above about 0.002)
  const GC = 8;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const q of live) {
    minX = Math.min(minX, q.x - reach);
    maxX = Math.max(maxX, q.x + reach);
    minZ = Math.min(minZ, q.z - reach);
    maxZ = Math.max(maxZ, q.z + reach);
  }
  const gx0 = Math.floor(minX / GC), gz0 = Math.floor(minZ / GC), gnx = Math.floor(maxX / GC) - gx0 + 1, gnz = Math.floor(maxZ / GC) - gz0 + 1;
  const cand: (Int16Array | null)[] = new Array(gnx * gnz).fill(null);
  const half = (GC * Math.SQRT2) / 2;
  for (let ix = 0; ix < gnx; ix++)
    for (let iz = 0; iz < gnz; iz++) {
      const cx = (gx0 + ix + 0.5) * GC, cz = (gz0 + iz + 0.5) * GC;
      const ds: number[] = [];
      let minMax = 1e18, liveMin = 1e18;
      for (let i = 0; i < ext.length - 1; i++) {
        const d = Math.sqrt(segDist2(cx, cz, ext[i].x, ext[i].z, ext[i + 1].x, ext[i + 1].z, tmpT));
        ds.push(d);
        minMax = Math.min(minMax, d + half);
        if (extS[i + 1] > sOn && extS[i] < sOff) liveMin = Math.min(liveMin, d);
      }
      if (liveMin - half > reach) continue;
      const keep: number[] = [];
      ds.forEach((d, i) => {
        if (d - half <= minMax + SMOOTH_BAND) keep.push(i);
      });
      cand[ix * gnz + iz] = Int16Array.from(keep);
    }

  /** Nearest segment of the extended line to (x, z) among the cell's candidates (-1: none in reach); fills segD/segS. */
  const segD = new Float64Array(ext.length), segS = new Float64Array(ext.length);
  let cur: Int16Array | null = null;
  function nearest(x: number, z: number): number {
    const ix = Math.floor(x / GC) - gx0, iz = Math.floor(z / GC) - gz0;
    if (ix < 0 || iz < 0 || ix >= gnx || iz >= gnz) return -1;
    const c = (cur = cand[ix * gnz + iz]);
    if (!c) return -1;
    let best = 1e18, bj = 0;
    for (let j = 0; j < c.length; j++) {
      const i = c[j], d2 = segDist2(x, z, ext[i].x, ext[i].z, ext[i + 1].x, ext[i + 1].z, tmpT);
      segD[j] = d2;
      segS[j] = extS[i] + tmpT.t * (extS[i + 1] - extS[i]);
      if (d2 < best) {
        best = d2;
        bj = j;
      }
    }
    return best > reach * reach ? -1 : bj;
  }
  /** Signed distance: positive to the right of the direction of travel (heading south that is west). */
  function signedE(x: number, z: number, i: number, d: number): number {
    const a = ext[i], b = ext[i + 1], cr = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
    return cr >= 0 ? d : -d;
  }

  const qOut: ValleyQuery = { e: 0, s: 0 };
  function query(x: number, z: number): ValleyQuery | null {
    const bj = nearest(x, z);
    if (bj < 0 || !cur) return null;
    qOut.e = signedE(x, z, cur[bj], Math.sqrt(segD[bj]));
    qOut.s = segS[bj];
    return qOut;
  }

  /**
   * Like query(), but the arc length is a weighted mean over the nearby segments (weight exp(-(d - dmin) / SMOOTH_S),
   * d = distance to the segment). On straight stretches the weights are symmetric and s is unchanged; inside a bend,
   * further out than its radius, where the nearest point jumps from one branch to the other, s (and with it the
   * floor height and the walls) now changes smoothly instead of jumping (the ground jumped up to 10 m there).
   */
  const sq: ValleyQuery = { e: 0, s: 0 };
  function smoothQuery(x: number, z: number): ValleyQuery | null {
    const bj = nearest(x, z), c = cur;
    if (bj < 0 || !c) return null;
    const dmin = Math.sqrt(segD[bj]);
    let ws = 0, ss = 0;
    for (let j = 0; j < c.length; j++) {
      const w = Math.exp(-(Math.sqrt(segD[j]) - dmin) / SMOOTH_S);
      if (w < 2e-3) continue;
      ws += w;
      ss += w * segS[j];
    }
    sq.e = signedE(x, z, c[bj], dmin);
    sq.s = ss / ws;
    return sq;
  }

  return {
    id: k.id,
    bounds: polyBounds(live, reach),
    line,
    lineS,
    stationS,
    query,
    smoothQuery,
    floorAt,
    paramsAt,
    apply(x, z, h) {
      const q = smoothQuery(x, z);
      if (!q) return h;
      const s = q.s, ae = Math.abs(q.e);
      // fades: in from the first station, out past the last one, and to nothing at the reach (the outer slope can
      // still be above ground there where the ground is low, e.g. on the crater rim)
      const kk = smooth(sStart, sStart + k.fadeIn, s) * smooth(sEnd + k.fadeOut, sEnd, s) * smooth(reach, reach - 3, ae);
      if (kk <= 0) return h;
      const P = paramsAt(s), F = floorAt(s);
      const ee = ae - P.hw;
      let v: number;
      if (ee <= 0) {
        // the floor keeps a little of the ground's relief, fading out toward the wall foot
        v = F + clamp(0.15 * (h - F), -0.35, 0.35) * smooth(0, -2, ee);
      } else {
        const H = q.e > 0 ? P.hW : P.hE, B = q.e > 0 ? P.bW : P.bE, run = H / tW;
        const upper = F + ee * tW;
        let lower: number;
        if (B > H + 1e-6) {
          // face, then the back slope up to B, then the crest and the outer slope (fill only: higher ground stays)
          const e2 = run + (B - H) / tB;
          lower = ee <= run ? upper : ee <= e2 ? F + H + (ee - run) * tB : ee <= e2 + k.crest ? F + B : F + B - (ee - e2 - k.crest) * tO;
        } else lower = ee <= run ? upper : ee <= run + k.crest ? F + H : F + H - (ee - run - k.crest) * tO;
        v = Math.min(Math.max(h, lower), upper);
      }
      return kk >= 1 ? v : h + (v - h) * kk;
    },
  };
}

/* ---------------------------------------------------------------- crater: bowl, rim table, band, apron, basin (override) */

export interface CraterSpec {
  id: string;
  /** centre (world) */
  x: number;
  z: number;
  /** floor height (world y) */
  floorY: number;
  /** floor ellipse semi-axes: east-west a, north-south b (m) */
  a: number;
  b: number;
  /** rim height above the floor by azimuth (deg, 0 = north, ascending), smoothly interpolated and periodic */
  rimAz: number[];
  rimH: number[];
  /** inner wall slope (deg) */
  wallDeg: number;
  /** flat band on top of the rim, outward from the inner edge (m) */
  band: number;
  /** outer slope (deg) down to the surround height */
  apronDeg: number;
  /** surround height above the floor (the valley's level) */
  surround: number;
  /** the ground beyond the band is lowered to the surround height out to `basin` m past the band, then blends back over `basinBlend` m */
  basin: number;
  basinBlend: number;
  /** floor micro relief amplitude (m) */
  floorRelief: number;
}

export interface CraterFeature extends Feature {
  /** rim height above the floor at azimuth az (deg) */
  rimAt(az: number): number;
  /** floor ellipse radius at azimuth az (deg) */
  floorR(az: number): number;
  /** radius of the inner rim edge (top of the wall) at azimuth az */
  innerR(az: number): number;
  /** height above the floor of the bare bowl at local polar (r, az), ignoring the surroundings */
  bowl(r: number, az: number): number;
}

/** Periodic monotone cubic interpolation of a table over [0, 360) (the crater rim table). */
export function periodicCurve(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  const X = (i: number): number => xs[((i % n) + n) % n] + 360 * Math.floor(i / n);
  const Y = (i: number): number => ys[((i % n) + n) % n];
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    const d0 = (Y(i) - Y(i - 1)) / (X(i) - X(i - 1)), d1 = (Y(i + 1) - Y(i)) / (X(i + 1) - X(i));
    m.push(d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1)); // harmonic mean: no overshoot
  }
  return (x: number) => {
    x = ((x % 360) + 360) % 360;
    let i = n - 1;
    for (let j = 0; j < n; j++)
      if (xs[j] > x) {
        i = j - 1;
        break;
      }
    // xs[0] is 0, so i >= 0 for x in [0, 360); past the last entry the segment wraps to xs[0] + 360
    const x0 = X(i), x1 = X(i + 1), y0 = Y(i), y1 = Y(i + 1), hh = x1 - x0;
    const t = (x - x0) / hh, t2 = t * t, t3 = t2 * t;
    const m0 = m[((i % n) + n) % n], m1 = m[(i + 1) % n];
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * hh * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * hh * m1;
  };
}

export function crater(k: CraterSpec): CraterFeature {
  const tWall = Math.tan(k.wallDeg * DEG), tApron = Math.tan(k.apronDeg * DEG);
  const rimCurve = periodicCurve(k.rimAz, k.rimH);
  // tabulate per 0.5 deg for speed
  const N = 720, RIM = new Float64Array(N + 1), RF = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const az = (i * 360) / N, s = Math.sin(az * DEG), c = Math.cos(az * DEG);
    RIM[i] = rimCurve(az);
    RF[i] = 1 / Math.sqrt((s / k.a) ** 2 + (c / k.b) ** 2);
  }
  const look = (T: Float64Array, az: number): number => {
    const f = ((((az % 360) + 360) % 360) * N) / 360, i = Math.floor(f), t = f - i;
    return T[i] + (T[i + 1] - T[i]) * t;
  };
  const rimAt = (az: number): number => look(RIM, az);
  const floorR = (az: number): number => look(RF, az);
  const innerR = (az: number): number => floorR(az) + rimAt(az) / tWall;
  const KF = 0.8, KR = 0.8, KA = 1.5;
  function bowl(r: number, az: number): number {
    const R = rimAt(az), rf = floorR(az), rb = rf + R / tWall + k.band;
    const inner = smin(smax(0, (r - rf) * tWall, KF), R, KR);
    return smin(inner, R - (r - rb) * tApron, KA);
  }
  let bound = 0;
  for (let i = 0; i < 360; i++) {
    const R = rimAt(i), rb = innerR(i) + k.band;
    bound = Math.max(bound, rb + Math.max((R - k.surround) / tApron, k.basin + k.basinBlend) + 2);
  }
  const V = k.floorY + k.surround;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: bound }],
    rimAt,
    floorR,
    innerR,
    bowl,
    apply(x, z, h) {
      const u = x - k.x, v = k.z - z, r2 = u * u + v * v;
      if (r2 >= bound * bound) return h;
      const r = Math.sqrt(r2), az = (Math.atan2(u, v) / DEG + 360) % 360;
      const R = rimAt(az), rf = floorR(az), rb = rf + R / tWall + k.band;
      const B = bowl(r, az);
      if (r < rb) {
        const relief = r < rf ? k.floorRelief * (noise2(u * 0.35 + 40, v * 0.35 - 7) - 0.5) * 2 * smooth(rf, rf - 2, r) : 0;
        return k.floorY + B + relief;
      }
      const basin = V + (h - V) * smooth(rb + k.basin, rb + k.basin + k.basinBlend, r);
      const ap = k.floorY + B;
      return ap > basin ? ap : basin;
    },
  };
}

/* ---------------------------------------------------------------- shelf: a sloped road (the crater ramp), carve and fill */

export interface ShelfSpec {
  id: string;
  /** top end (world) and its height (world y) */
  ax: number;
  az: number;
  ay: number;
  /** bottom end and its height */
  bx: number;
  bz: number;
  by: number;
  /** half-width of the flat road (m) */
  halfW: number;
  /** cut and fill slope on the open side (deg) */
  sideDeg: number;
  /** side of the road (sign of cross(a->b, p-a)) that rests against the wall: the fill there stays flat for `wallExt` m */
  wallSide: 1 | -1;
  wallExt: number;
}

export interface ShelfFeature extends Feature {
  /** road height (world y) at parameter t (0 = top, 1 = bottom) */
  yAt(t: number): number;
}

export function shelf(k: ShelfSpec): ShelfFeature {
  const tS = Math.tan(k.sideDeg * DEG);
  const reach = k.halfW + k.wallExt + Math.abs(k.ay - k.by) / tS + 1;
  return {
    id: k.id,
    bounds: polyBounds([{ x: k.ax, z: k.az }, { x: k.bx, z: k.bz }], reach),
    yAt: (t) => k.ay + (k.by - k.ay) * t,
    apply(x, z, h) {
      const d2 = segDist2(x, z, k.ax, k.az, k.bx, k.bz, tmpT);
      if (d2 >= reach * reach) return h;
      const t = tmpT.t, y = k.ay + (k.by - k.ay) * t, d = Math.sqrt(d2);
      const cr = (k.bx - k.ax) * (z - k.az) - (k.bz - k.az) * (x - k.ax);
      const onWall = (cr >= 0 ? 1 : -1) === k.wallSide && t > 0 && t < 1;
      const e = Math.max(0, d - k.halfW);
      const eFill = onWall ? Math.max(0, e - k.wallExt) : e;
      const lower = y - eFill * tS, upper = y + e * tS;
      return Math.min(Math.max(h, lower), upper);
    },
  };
}

/* ---------------------------------------------------------------- pit: a round cold trap (carve) */

export interface PitSpec {
  id: string;
  x: number;
  z: number;
  /** the ground height around it (world y) */
  rimY: number;
  depth: number;
  /** radius where the cone meets rimY (m) */
  radius: number;
  /** bottom rounding (m) and rim rounding (smooth-min band, m) */
  round: number;
  rimK: number;
}

/** How fast a pit's cone bends up beyond its rim (m per m squared). */
const PIT_BEND = 0.6;

export function pit(k: PitSpec): Feature {
  const b = k.round, denom = Math.sqrt(k.radius * k.radius + b * b) - b;
  const reach = k.radius * 2.2;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: reach }],
    apply(x, z, h) {
      const dx = x - k.x, dz = z - k.z, dd = dx * dx + dz * dz;
      if (dd >= reach * reach) return h;
      // beyond the rim the cone bends up (so where the pit meets a steep wall it cuts a short face into it, not a
      // notch that ends in a cliff at the fade below)
      const out = Math.max(0, Math.sqrt(dd) - k.radius);
      const cone = k.rimY - k.depth + (k.depth * (Math.sqrt(dd + b * b) - b)) / denom + PIT_BEND * out * out;
      const v = smin(h, cone, k.rimK);
      // fade the rounding band out before the bound so the edge is exact
      return h + (v - h) * smooth(reach, reach * 0.8, Math.sqrt(dd));
    },
  };
}

/* ---------------------------------------------------------------- flat: an oriented rectangle levelled to a height */

export interface FlatSpec {
  id: string;
  x: number;
  z: number;
  /** half sizes along the local x / z axes (m) */
  hx: number;
  hz: number;
  /** rotation about +y (radians, as THREE.Object3D.rotation.y) */
  yaw: number;
  /** height (world y) */
  y: number;
  /** blend margin around the rectangle (m) */
  margin: number;
}

export function flat(k: FlatSpec): Feature {
  const c = Math.cos(k.yaw), s = Math.sin(k.yaw), reach = Math.hypot(k.hx, k.hz) + k.margin;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: reach }],
    apply(x, z, h) {
      const dx = x - k.x, dz = z - k.z;
      if (dx * dx + dz * dz >= reach * reach) return h;
      // world -> local (inverse of rotation.y)
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ox = Math.max(0, Math.abs(lx) - k.hx), oz = Math.max(0, Math.abs(lz) - k.hz), o = Math.hypot(ox, oz);
      if (o >= k.margin) return h;
      return h + (k.y - h) * smooth(k.margin, 0, o);
    },
  };
}

/* ---------------------------------------------------------------- trench: a straight groove with steep sides and ramped ends (relative carve) */

export interface TrenchSpec {
  id: string;
  x: number;
  z: number;
  /** rotation of the long (local x) axis about +y (radians) */
  yaw: number;
  /** half length along local x and half width along local z at the top (m) */
  halfLen: number;
  halfW: number;
  depth: number;
  /** side wall slope (deg) and end ramp slope (deg) */
  sideDeg: number;
  endDeg: number;
  /**
   * Exit ramps inside the trench along one long side (the local z sign `side`), `w` m wide: each rises at endDeg from
   * the bottom to the ground, toward the trench's -x end (top at local x `tops[0]`) and its +x end (`tops[1]`). Beyond
   * its top the strip stays at ground level; toward the trench's middle a `sideDeg` face drops from it to the bottom.
   */
  exits?: { side: 1 | -1; w: number; tops: [number, number] };
}

export function trench(k: TrenchSpec): Feature {
  const c = Math.cos(k.yaw), s = Math.sin(k.yaw), tS = Math.tan(k.sideDeg * DEG), tE = Math.tan(k.endDeg * DEG);
  const ex = k.exits;
  const reach = Math.hypot(k.halfLen, k.halfW) + 1;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: reach }],
    apply(x, z, h) {
      const dx = x - k.x, dz = z - k.z;
      if (dx * dx + dz * dz >= reach * reach) return h;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const inSide = k.halfW - Math.abs(lz), inEnd = k.halfLen - Math.abs(lx);
      if (inSide <= 0 || inEnd <= 0) return h;
      let D = Math.min(k.depth, inSide * tS, inEnd * tE);
      if (ex) {
        const u = Math.min(lx - ex.tops[0], ex.tops[1] - lx), off = k.halfW - ex.w - lz * ex.side;
        D = Math.min(D, Math.max(0, u) * tE + Math.max(0, off) * tS);
      }
      return h - D;
    },
  };
}

/* ---------------------------------------------------------------- cut: a flat-bottomed bay with steep sides (only lowers) */

export interface CutSpec {
  id: string;
  /** centre (world) and rotation of the local x axis about +y (radians) */
  x: number;
  z: number;
  yaw: number;
  /** half sizes of the flat bottom along local x / z, and its corner radius (m) */
  hx: number;
  hz: number;
  round: number;
  /** bottom height (world y): ground above it is cut down to it inside, and to a `wallDeg` face outside */
  y: number;
  wallDeg: number;
  /** the highest ground the face has to reach (world y): beyond that the cut has no effect, so the bounds stay exact */
  topY: number;
}

export function cut(k: CutSpec): Feature {
  const c = Math.cos(k.yaw), s = Math.sin(k.yaw), tW = Math.tan(k.wallDeg * DEG);
  const oMax = (k.topY - k.y) / tW, reach = Math.hypot(k.hx, k.hz) + oMax + 1;
  const ix = k.hx - k.round, iz = k.hz - k.round;
  return {
    id: k.id,
    bounds: [{ x: k.x, z: k.z, r: reach }],
    apply(x, z, h) {
      const dx = x - k.x, dz = z - k.z;
      if (dx * dx + dz * dz >= reach * reach) return h;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      // distance outside the rounded rectangle (0 inside)
      const o = Math.max(0, Math.hypot(Math.max(0, Math.abs(lx) - ix), Math.max(0, Math.abs(lz) - iz)) - k.round);
      const ceil = k.y + o * tW;
      return h > ceil ? ceil : h;
    },
  };
}

/* ---------------------------------------------------------------- cap: lower the ground under a sloping ceiling along a corridor */

export interface CapSpec {
  id: string;
  /** corridor axis from a to b (world) */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** ceiling height (world y) at a and at b, linear in between */
  ya: number;
  yb: number;
  /** half-width of the fully capped corridor at a and at b, and the soft edge outside it (m) */
  halfA: number;
  halfB: number;
  edge: number;
}

export function cap(k: CapSpec): Feature {
  const L = Math.hypot(k.bx - k.ax, k.bz - k.az), ux = (k.bx - k.ax) / L, uz = (k.bz - k.az) / L;
  const reach = Math.max(k.halfA, k.halfB) + k.edge;
  return {
    id: k.id,
    bounds: polyBounds([{ x: k.ax, z: k.az }, { x: k.bx, z: k.bz }], reach),
    apply(x, z, h) {
      const px = x - k.ax, pz = z - k.az, along = px * ux + pz * uz;
      if (along < -k.edge || along > L + k.edge) return h;
      const t = clamp(along / L, 0, 1), across = Math.abs(px * uz - pz * ux), half = k.halfA + (k.halfB - k.halfA) * t;
      if (across >= half + k.edge) return h;
      const y = k.ya + (k.yb - k.ya) * t;
      if (h <= y) return h;
      const w = smooth(half + k.edge, half, across) * smooth(-k.edge, 0, along) * smooth(L + k.edge, L, along);
      return h - (h - y) * w;
    },
  };
}

/* ---------------------------------------------------------------- sun slot: keep a line of ground sunlit (cap) */

/**
 * Keeps the sun on a line of ground (e.g. a valley floor in the evening): every point whose ray toward the sun starts
 * on the polyline `pts` (heights `ys`, world y) is capped at that ray's height minus `margin`, out to `reach` m from
 * the line. Only lowers ground. Fades over `edge` m past the polyline's ends.
 */
export interface SunSlotSpec {
  id: string;
  pts: XZ[];
  ys: number[];
  /** sun azimuth and elevation (deg) */
  az: number;
  el: number;
  margin: number;
  /** distance along the sun ray (m) where the cap starts (leaves the line's own ground alone) and where it ends */
  from: number;
  reach: number;
  edge: number;
}

export function sunSlot(k: SunSlotSpec): Feature {
  // the ray toward the sun is (sx, sz); a point Q traces back toward the line along -(sx, sz)
  const sx = Math.sin(k.az * DEG), sz = -Math.cos(k.az * DEG), tEl = Math.tan(k.el * DEG);
  const bounds: Circle[] = [];
  for (let i = 0; i < k.pts.length - 1; i++) {
    const a = k.pts[i], b = k.pts[i + 1];
    const mx = (a.x + b.x) / 2 + (sx * k.reach) / 2, mz = (a.z + b.z) / 2 + (sz * k.reach) / 2;
    bounds.push({ x: mx, z: mz, r: Math.hypot(b.x - a.x, b.z - a.z) / 2 + k.reach / 2 + k.edge + 1 });
  }
  return {
    id: k.id,
    bounds,
    apply(x, z, h) {
      let out = h;
      for (let i = 0; i < k.pts.length - 1; i++) {
        const a = k.pts[i], b = k.pts[i + 1];
        // solve Q - d (sx, sz) = a + u (b - a) for d (distance along the sun ray) and u (position on the segment)
        const ex = b.x - a.x, ez = b.z - a.z, det = -sx * ez + sz * ex;
        if (Math.abs(det) < 1e-9) continue;
        const qx = x - a.x, qz = z - a.z;
        const d = (ex * qz - ez * qx) / det, u = (qx * sz - qz * sx) / det;
        if (d < k.from || d > k.reach + k.edge) continue;
        const len = Math.hypot(ex, ez), ue = k.edge / len;
        if (u < -ue || u > 1 + ue) continue;
        const uc = u < 0 ? 0 : u > 1 ? 1 : u;
        const ceil = k.ys[i] + (k.ys[i + 1] - k.ys[i]) * uc + d * tEl - k.margin;
        if (out <= ceil) continue;
        const w = smooth(-ue, 0, u) * smooth(1 + ue, 1, u) * smooth(k.reach + k.edge, k.reach, d);
        out = out - (out - ceil) * w;
      }
      return out;
    },
  };
}
