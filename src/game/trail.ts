// Bolt's own trail (chapter2.md 9 #12, player-trail part): his path recorded every 2 m as int16 decimetre deltas,
// base64 in the save (about 4 bytes a point, ~20 KB a whole game), and a graph of the points (within 3 m linked)
// that たどる walks back along. Pure: no DOM, no three.js. The footprint pool (fx/ground-marks) is separate.
import { RETRACE } from '../config/tuning';

/** A delta pair of (-32768, -32768) marks a break (a teleport, a restart): the points either side are not consecutive. */
const BREAK = -32768;

export interface Trail {
  /** x0, z0, x1, z1, ... in metres, quantised to decimetres */
  pts: number[];
  /** indices i (point index) where a new run starts after a break */
  breaks: number[];
}

export const trail: Trail = { pts: [], breaks: [] };

const q = (v: number): number => Math.round(v * 10);

/** Points in the trail. */
export const trailLength = (t: Trail = trail): number => t.pts.length / 2;

/** Forget the trail (a new game). */
export function resetTrail(t: Trail = trail): void {
  t.pts.length = 0;
  t.breaks.length = 0;
}

/** The next point starts a new run (Bolt was moved, not walked). */
export function breakTrail(t: Trail = trail): void {
  const n = trailLength(t);
  if (n && t.breaks[t.breaks.length - 1] !== n) t.breaks.push(n);
}

/** Record Bolt at x,z: a point is added once he is `step` metres from the last one. Returns true when added. */
export function recordTrail(x: number, z: number, t: Trail = trail, step: number = RETRACE.record): boolean {
  const n = trailLength(t);
  if (n) {
    const lx = t.pts[n * 2 - 2], lz = t.pts[n * 2 - 1];
    const d = Math.hypot(x - lx, z - lz);
    if (d < step) return false;
    if (d > step * 8) breakTrail(t); // a jump far beyond a stride: he was moved
  }
  if (n >= RETRACE.maxPoints) {
    t.pts.splice(0, 2);
    for (let i = 0; i < t.breaks.length; i++) t.breaks[i]--;
    while (t.breaks.length && t.breaks[0] <= 0) t.breaks.shift();
  }
  t.pts.push(q(x) / 10, q(z) / 10);
  return true;
}

/* ---------- base64 of int16 ---------- */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return s;
}
function fromB64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/**
 * Encode: the first point absolute, then each point as a delta from the previous quantised point, all int16
 * decimetres little-endian; a break is the pair (-32768, -32768). A delta too big for int16 is split by a break and
 * an absolute restart, so nothing is ever lost or drifts.
 */
export function encodeTrail(t: Trail = trail): string {
  const n = trailLength(t);
  if (!n) return '';
  const vals: number[] = [];
  let px = 0, pz = 0, bi = 0;
  for (let i = 0; i < n; i++) {
    const x = q(t.pts[i * 2]), z = q(t.pts[i * 2 + 1]);
    const isBreak = i > 0 && bi < t.breaks.length && t.breaks[bi] === i;
    if (isBreak) bi++;
    const dx = x - px, dz = z - pz;
    if (i === 0) vals.push(x, z);
    else if (isBreak || Math.abs(dx) > 32767 || Math.abs(dz) > 32767) vals.push(BREAK, BREAK, x, z);
    else vals.push(dx, dz);
    px = x;
    pz = z;
  }
  const bytes = new Uint8Array(vals.length * 2);
  const dv = new DataView(bytes.buffer);
  vals.forEach((v, i) => dv.setInt16(i * 2, Math.max(-32768, Math.min(32767, v)), true));
  return toB64(bytes);
}

/** Decode what encodeTrail wrote (an empty or broken string gives an empty trail). */
export function decodeTrail(s: string): Trail {
  const out: Trail = { pts: [], breaks: [] };
  if (!s) return out;
  const bytes = fromB64(s);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const cnt = Math.floor(bytes.length / 2);
  let px = 0, pz = 0, i = 0, abs = true;
  while (i + 1 < cnt) {
    const a = dv.getInt16(i * 2, true), b = dv.getInt16(i * 2 + 2, true);
    i += 2;
    if (a === BREAK && b === BREAK) {
      abs = true;
      if (out.pts.length) out.breaks.push(out.pts.length / 2);
      continue;
    }
    if (abs) {
      px = a;
      pz = b;
      abs = false;
    } else {
      px += a;
      pz += b;
    }
    out.pts.push(px / 10, pz / 10);
  }
  return out;
}

/** Replace the live trail with a decoded one (loading a save). */
export function loadTrail(s: string): void {
  let d: Trail = { pts: [], breaks: [] };
  try {
    d = decodeTrail(s);
  } catch {
    /* damaged: the way so far is forgotten, the game goes on */
  }
  trail.pts = d.pts;
  trail.breaks = d.breaks;
}

/* ---------- graph for たどる ---------- */

export interface TrailGraph {
  pts: number[]; // x0, z0, ...
  adj: number[][]; // neighbours of each point (within `link` metres)
}

/** Link every pair of points within `link` metres (a 3 m hash grid keeps it near linear). */
export function buildTrailGraph(t: Trail = trail, link: number = RETRACE.link): TrailGraph {
  const n = trailLength(t), adj: number[][] = Array.from({ length: n }, () => []);
  const cell = new Map<string, number[]>();
  const key = (cx: number, cz: number): string => cx + ',' + cz;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(t.pts[i * 2] / link), cz = Math.floor(t.pts[i * 2 + 1] / link);
    for (let ox = -1; ox <= 1; ox++)
      for (let oz = -1; oz <= 1; oz++) {
        const list = cell.get(key(cx + ox, cz + oz));
        if (!list) continue;
        for (const j of list) {
          if (Math.hypot(t.pts[i * 2] - t.pts[j * 2], t.pts[i * 2 + 1] - t.pts[j * 2 + 1]) <= link) {
            adj[i].push(j);
            adj[j].push(i);
          }
        }
      }
    const k = key(cx, cz);
    const l = cell.get(k);
    if (l) l.push(i);
    else cell.set(k, [i]);
  }
  return { pts: t.pts.slice(), adj };
}

/** Index of the graph point nearest to x,z (-1 when empty). */
export function nearestPoint(g: TrailGraph, x: number, z: number): number {
  let best = -1, bd = Infinity;
  for (let i = 0; i < g.pts.length / 2; i++) {
    const d = Math.hypot(g.pts[i * 2] - x, g.pts[i * 2 + 1] - z);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/** Shortest walk along the graph from the point nearest `from` to the point nearest `to` (A*); point indices, or []. */
export function trailPath(g: TrailGraph, fx: number, fz: number, tx: number, tz: number): number[] {
  const s = nearestPoint(g, fx, fz), e = nearestPoint(g, tx, tz);
  if (s < 0 || e < 0) return [];
  const n = g.pts.length / 2, gs = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const h = (i: number): number => Math.hypot(g.pts[i * 2] - g.pts[e * 2], g.pts[i * 2 + 1] - g.pts[e * 2 + 1]);
  gs[s] = 0;
  const open = new Set<number>([s]);
  while (open.size) {
    let cur = -1, cf = Infinity;
    for (const i of open) {
      const f = gs[i] + h(i);
      if (f < cf) {
        cf = f;
        cur = i;
      }
    }
    if (cur === e) break;
    open.delete(cur);
    done[cur] = 1;
    for (const j of g.adj[cur]) {
      if (done[j]) continue;
      const ng = gs[cur] + Math.hypot(g.pts[cur * 2] - g.pts[j * 2], g.pts[cur * 2 + 1] - g.pts[j * 2 + 1]);
      if (ng < gs[j]) {
        gs[j] = ng;
        prev[j] = cur;
        open.add(j);
      }
    }
  }
  if (s !== e && prev[e] < 0) return [];
  const path: number[] = [];
  for (let i = e; i >= 0; i = prev[i]) {
    path.push(i);
    if (i === s) break;
  }
  return path.reverse();
}
