// What lies behind her skin and what goes over it: the dark holes with their ribs, Bolt's 24 iron plates, the stump under the
// hanging nose with its hinge and cables. All of it is one mesh (Hull_Mend), one draw call near and far: every piece is a
// range of the index that is there or not, and the few that move are moved on the processor. It casts no shadow.
// Which plate comes when is a matter of ship-plates.ts; the poses come from ship-stance.ts.
import * as THREE from 'three';
import { CRACK, PATCH } from '../config/ch2-ship';
import { HOLES, PLATES, POSE, TEAR } from '../config/ship';
import { mulberry32 } from '../core/math';
import { camera } from '../render/renderer';
import { rocket } from './rocket';
import { plateBox, quarter } from './plate-grid';
import { hullR, pol } from './ship-stance';

type RGB = readonly [number, number, number];
const DARK: RGB = [0.007, 0.0065, 0.007], RIB: RGB = [0.2, 0.175, 0.145], PIPE: RGB = [0.075, 0.066, 0.058], COPPER: RGB = [0.2, 0.085, 0.03], RUBBER: RGB = [0.022, 0.021, 0.022];
const SKIN: RGB = [0.27, 0.245, 0.21], BRIGHT: RGB = [0.42, 0.4, 0.37], CHROME: RGB = [0.5, 0.5, 0.5];

interface Piece {
  /** its vertices, and its own index (vertex numbers of the whole) */
  v0: number;
  v1: number;
  index: number[];
  on: boolean;
  /** so much of it is drawn, from its beginning on: 0..1 */
  part: number;
  /** small things that are only drawn near by */
  fine: boolean;
}
const pos: number[] = [], nor: number[] = [], tint: number[] = [];
const pieces: Record<string, Piece> = {};
let now: Piece | null = null;
function piece(name: string, on: boolean, make: () => void, fine = false): void {
  now = pieces[name] = { v0: pos.length / 3, v1: 0, index: [], on, part: 1, fine };
  make();
  now.v1 = pos.length / 3;
}
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
/** Four corners counter-clockwise as seen from outside, one flat normal (or the ones given). */
function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: RGB, normals?: readonly THREE.Vector3[]): void {
  const n = pos.length / 3, flat = e1.subVectors(c, a).cross(e2.subVectors(d, b)).normalize();
  [a, b, c, d].forEach((p, i) => {
    pos.push(p.x, p.y, p.z);
    const q = normals?.[i] ?? flat;
    nor.push(q.x, q.y, q.z);
    tint.push(...color);
  });
  now!.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
/** Straight out of a sheet: from its under side to its upper one. */
const away = (at: (u: number, v: number, deep: number) => THREE.Vector3, u: number, v: number): THREE.Vector3 => at(u, v, 0).sub(at(u, v, 1)).setY(0.12).normalize();
/** A sheet on the hull, `at(u, v)` for u, v in 0..1 (u to the right as seen from outside), with an edge `t` deep. */
function sheet(at: (u: number, v: number, deep: number) => THREE.Vector3, nu: number, nv: number, t: number, color: RGB, edge: RGB = color, round = false): void {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) quad(at(i / nu, j / nv, 0), at((i + 1) / nu, j / nv, 0), at((i + 1) / nu, (j + 1) / nv, 0), at(i / nu, (j + 1) / nv, 0), color, round ? [away(at, i / nu, j / nv), away(at, (i + 1) / nu, j / nv), away(at, (i + 1) / nu, (j + 1) / nv), away(at, i / nu, (j + 1) / nv)] : undefined);
  if (!t) return;
  for (let i = 0; i < nu; i++) {
    quad(at(i / nu, 0, t), at((i + 1) / nu, 0, t), at((i + 1) / nu, 0, 0), at(i / nu, 0, 0), edge);
    quad(at(i / nu, 1, 0), at((i + 1) / nu, 1, 0), at((i + 1) / nu, 1, t), at(i / nu, 1, t), edge);
  }
  for (let j = 0; j < nv; j++) {
    quad(at(0, j / nv, t), at(0, j / nv, 0), at(0, (j + 1) / nv, 0), at(0, (j + 1) / nv, t), edge);
    quad(at(1, j / nv, 0), at(1, j / nv, t), at(1, (j + 1) / nv, t), at(1, (j + 1) / nv, 0), edge);
  }
}
/** The points of a tube along a curve; the same count for the same `seg`, so that it can be bent later. */
const SIDES = 5;
function tubePoints(points: readonly THREE.Vector3[], r: number, seg: number, out: (p: THREE.Vector3, n: THREE.Vector3) => void): void {
  const c = new THREE.CatmullRomCurve3([...points], false, 'centripetal'), side = new THREE.Vector3(), up = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
  side.set(0.31, 0.17, 0.93);
  for (let i = 0; i <= seg; i++) {
    c.getPoint(i / seg, p);
    c.getTangent(i / seg, t);
    up.crossVectors(t, side).normalize();
    side.crossVectors(up, t).normalize();
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      out(e1.copy(p).addScaledVector(n, r), n);
    }
  }
}
function tube(points: readonly THREE.Vector3[], r: number, color: RGB, seg = 8): void {
  const n = pos.length / 3;
  tubePoints(points, r, seg, (p, q) => {
    pos.push(p.x, p.y, p.z);
    nor.push(q.x, q.y, q.z);
    tint.push(...color);
  });
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < SIDES; k++) {
      const a = n + i * SIDES + k, b = n + i * SIDES + ((k + 1) % SIDES);
      now!.index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
    }
}
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/* ---------- the holes ---------- */
const DEEP = 0.34;
HOLES.forEach(([a0, a1, y0, y1], i) => {
  const rng = mulberry32(71 + i), on = (a: number, y: number, inside: number): THREE.Vector3 => pol(a, hullR(y) - inside, y);
  piece(`hole${i}`, true, () => {
    // the dark behind it: a shallow room with walls, so that the ribs stand before some depth
    const da = 0.7, dy = 0.02, room = (u: number, v: number, d: number): THREE.Vector3 => on(mix(a0 - da, a1 + da, u), mix(y0 - dy, y1 + dy, v), d);
    const nu = Math.ceil((a1 - a0) / 12);
    for (let k = 0; k < nu; k++) {
      const u = k / nu, w = (k + 1) / nu;
      quad(room(u, 0, DEEP), room(w, 0, DEEP), room(w, 1, DEEP), room(u, 1, DEEP), DARK);
      quad(room(u, 0, 0.045), room(w, 0, 0.045), room(w, 0, DEEP), room(u, 0, DEEP), shade(DARK, 1.6));
      quad(room(u, 1, DEEP), room(w, 1, DEEP), room(w, 1, 0.045), room(u, 1, 0.045), DARK);
    }
    quad(room(0, 0, 0.045), room(0, 0, DEEP), room(0, 1, DEEP), room(0, 1, 0.045), DARK);
    quad(room(1, 0, DEEP), room(1, 0, 0.045), room(1, 1, 0.045), room(1, 1, DEEP), DARK);
    // ribs up and down, one ring across; one rib is broken
    const ribs = i === 0 ? [0.2, 0.52, 0.8] : [0.18, 0.5, 0.82], w = 1.5;
    ribs.forEach((t, k) => {
      const a = mix(a0, a1, t), broken = k === (i % 3), top = broken ? 0.62 : 1;
      sheet((u, v, d) => on(a + (u * 2 - 1) * w, mix(y0, y1, v * top), 0.02 + d - (broken ? 0.09 * v * v : 0)), 1, 3, 0.055, RIB, shade(RIB, 0.45));
    });
    const ym = mix(y0, y1, 0.52);
    sheet((u, v, d) => on(mix(a0, a1, u), ym + (v - 0.5) * 0.09, 0.035 + d), Math.ceil((a1 - a0) / 9), 1, 0.05, shade(RIB, 0.85), shade(RIB, 0.4));
    // pipes in the half dark
    const y2 = mix(y0, y1, 0.24), y3 = mix(y0, y1, 0.78);
    tube([on(a0, y2, 0.2), on(mix(a0, a1, 0.35), y2 + 0.05, 0.17), on(mix(a0, a1, 0.7), y2 - 0.04, 0.19), on(a1, y2, 0.2)], 0.045, PIPE, 5);
    tube([on(a0, y3, 0.22), on(mix(a0, a1, 0.4), y3 - 0.14, 0.15), on(mix(a0, a1, 0.75), y3 + 0.05, 0.2), on(a1, y3, 0.22)], 0.022, COPPER, 5);
    // rags of the lost plate, bent outwards
    for (let k = 0; k < 5; k++) {
      const low = k < 3, at = mix(a0, a1, (low ? [0.12, 0.47, 0.86][k]! : [0.3, 0.72][k - 3]!) + (rng() - 0.5) * 0.12), y = low ? y0 : y1, h = (low ? 1 : -1) * (0.1 + 0.2 * rng()), out = 0.05 + 0.13 * rng(), half = (2.4 + 3 * rng()) * (low ? 1 : 0.8);
      const p = on(at - half, y, 0), q = on(at + half, y, 0), tip = pol(at + (rng() - 0.5) * half, hullR(y) + out, y + h), tip2 = pol(at + half * 0.55, hullR(y) + out * 0.8, y + h * 0.8), paint = shade(SKIN, 0.7 + 0.5 * rng());
      if (low) quad(p, q, tip2, tip, paint), quad(tip, tip2, q, p, shade(paint, 0.35));
      else quad(q, p, tip, tip2, paint), quad(tip2, tip, p, q, shade(paint, 0.35));
    }
  });
});
// the torn line in hole 0: two ends that nearly meet
piece('line', true, () => {
  const [a, y] = TEAR.at, [a0, a1] = HOLES[0], r = (q: number): number => hullR(q);
  tube([pol(a0 + 2, r(y) - 0.12, y + 0.42), pol(a - 11, r(y) - 0.03, y + 0.3), pol(a - 5.5, r(y) + 0.05, y + 0.02), pol(a - 2.2, r(y) + 0.1, y - 0.06)], 0.026, RUBBER, 9);
  tube([pol(a1 - 2, r(y) - 0.12, y - 0.34), pol(a + 10, r(y) - 0.02, y - 0.3), pol(a + 5, r(y) + 0.06, y - 0.16), pol(a + 1.9, r(y) + 0.11, y - 0.06)], 0.026, RUBBER, 9);
});
piece('ends', true, () => {
  const [a, y] = TEAR.at, r = hullR(y);
  for (const s of [-1, 1]) tube([pol(a + s * 2.3, r + 0.1, y - 0.06), pol(a + s * 1.5, r + 0.115, y - 0.055), pol(a + s * 0.8, r + 0.12, y - 0.03 * s - 0.05)], 0.028, COPPER, 3);
});
// the spark that stands between them for a moment
piece('arc', false, () => {
  const [a, y] = TEAR.at, r = hullR(y) + 0.13;
  tube([pol(a - 1.1, r, y - 0.02), pol(a - 0.5, r + 0.03, y + 0.09), pol(a - 0.1, r + 0.02, y - 0.1), pol(a + 0.4, r + 0.04, y + 0.02), pol(a + 1, r, y - 0.09)], 0.018, COPPER, 9);
});

/* ---------- the plates ---------- */
for (let n = 0; n < PLATES.all; n++) {
  const { hole, right, up } = quarter(n), { a0: b0, a1: b1, y0: c0, y1: c1, scale } = plateBox(n), rng = mulberry32(900 + n * 7);
  // cut by hand: it laps over the edge of the hole and over its neighbour, and no corner is quite square
  const j = Array.from({ length: 4 }, () => [(rng() - 0.5) * 0.07 * scale, (rng() - 0.5) * 0.06] as const), lift = 0.032 + 0.022 * ((right + up + hole) % 2);
  const color = shade(PLATES.color as RGB, [1, 1.45, 0.72, 1.2][(hole * 3 + right * 2 + up) % 4]!);
  const at = (u: number, v: number, d: number): THREE.Vector3 => {
    const w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], a = mix(b0, b1, u) + w.reduce((s, x, k) => s + x * j[k]![0], 0), y = mix(c0, c1, v) + w.reduce((s, x, k) => s + x * j[k]![1], 0);
    return pol(a, hullR(y) + lift - d, y);
  };
  piece(`plate${n}`, false, () => sheet(at, 4, 2, 0.04, color, shade(color, 2.6), true));
  piece(`bolts${n}`, false, () => {
    // in pairs, as his blows bring them: beside him, in the middle, at the far edge
    for (const [u, v] of [[0.91, 0.11], [0.9, 0.9], [0.5, 0.07], [0.5, 0.93], [0.09, 0.1], [0.1, 0.89]] as const) {
      const c = at(u, v, 0), o = pol(Math.atan2(c.x, c.z) * 57.29578, 1, 0), s = new THREE.Vector3(o.z, 0, -o.x), t = new THREE.Vector3(0, 1, 0), q = (x: number, y: number, z: number): THREE.Vector3 => c.clone().addScaledVector(s, x).addScaledVector(t, y).addScaledVector(o, z), r = 0.024, h = 0.02;
      const low = [q(-r, -r, 0), q(r, -r, 0), q(r, r, 0), q(-r, r, 0)], top = [q(-r * 0.6, -r * 0.6, h), q(r * 0.6, -r * 0.6, h), q(r * 0.6, r * 0.6, h), q(-r * 0.6, r * 0.6, h)];
      for (let k = 0; k < 4; k++) quad(low[k]!, low[(k + 1) % 4]!, top[(k + 1) % 4]!, top[k]!, BRIGHT);
      quad(top[0]!, top[1]!, top[2]!, top[3]!, BRIGHT);
    }
  }, true);
}

/* ---------- the neck: stump, underside of the nose, hinge, cables ---------- */
const NECK = POSE.nose.hinge.y;
/** A dished disc with a rim, facing up (1) or down (-1). */
function dish(y: number, r: number, face: 1 | -1): void {
  const N = 20, c = new THREE.Vector3(0, y - face * 0.16, 0);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 360, b = ((i + 1) / N) * 360, [p, q] = face > 0 ? [a, b] : [b, a];
    quad(pol(p, r, y), pol(q, r, y), pol(q, r * 0.86, y), pol(p, r * 0.86, y), RIB);
    quad(pol(p, r * 0.86, y), pol(q, r * 0.86, y), pol(q, r * 0.8, y - face * 0.16), pol(p, r * 0.8, y - face * 0.16), shade(RIB, 0.3));
    if (i % 2 === 0) quad(c, pol(p, r * 0.8, y - face * 0.16), pol(q, r * 0.8, y - face * 0.16), pol(q + (face > 0 ? 18 : -18), r * 0.8, y - face * 0.16), DARK);
  }
}
piece('stump', true, () => {
  dish(NECK, hullR(NECK) - 0.015, 1);
  for (const a of [10, 82, 150, 222, 300]) tube([pol(a, 0.62, NECK - 0.1), pol(a, 0.6, NECK + 0.1), pol(a + 6, 0.55 + 0.08 * ((a >> 1) % 2), NECK + 0.24 + 0.05 * (a % 3))], 0.03, RIB, 2);
});
piece('under', true, () => dish(NECK - 0.012, hullR(NECK) - 0.02, -1));
const CABLES = [-20, 150, 250].map((az) => ({ az, r: 0.028 })), CSEG = 9;
/** The cables and the hinge from her stump to the hanging nose. */
function neckLines(nose: THREE.Matrix4): { points: THREE.Vector3[]; r: number }[] {
  const h = POSE.nose.hinge.az, lines = CABLES.map(({ az, r }) => ({ points: [pol(az, 0.5, NECK - 0.1), pol(az, 0.56, NECK + 0.42), pol(az, 0.42, NECK - 0.3).applyMatrix4(nose), pol(az, 0.45, NECK + 0.12).applyMatrix4(nose)], r }));
  lines.push({ points: [pol(h, hullR(NECK) - 0.14, NECK - 0.08), pol(h, hullR(NECK) + 0.05, NECK), pol(h, hullR(NECK) - 0.12, NECK + 0.1).applyMatrix4(nose)], r: 0.05 });
  return lines;
}
piece('neck', true, () => neckLines(new THREE.Matrix4()).forEach((l, i) => tube(l.points, l.r, i < CABLES.length ? RUBBER : RIB, CSEG)));
/** The leg she needs at the end of the story: the bright rod that comes out of the shoulder. */
piece('rod', false, () => {
  const a = POSE.leg, up = pol(a.az, a.shoulder.r, a.shoulder.y), low = pol(a.az, a.ankle.r, a.ankle.y), d = low.clone().sub(up).normalize();
  tube([low.clone().addScaledVector(d, -0.55), low.clone().addScaledVector(d, 0.6)], 0.11, CHROME, 1);
});

/** Where a wing has sat: the dark behind the seam it covered, and what is left of its three brackets. */
const WINGS = [['fin110', 110], ['finL', -42], ['fin222', 222]] as const;
for (const [name, az] of WINGS)
  piece(`scar_${name}`, false, () => {
    for (const [y0, y1] of [[3.9, 5.05], [5.05, 6.12], [6.12, 7.5]] as const) quad(pol(az - 4, hullR(y0) - 0.085, y0), pol(az + 4, hullR(y0) - 0.085, y0), pol(az + 4, hullR(y1) - 0.085, y1), pol(az - 4, hullR(y1) - 0.085, y1), DARK);
    for (const [k, y] of [5.35, 6.05, 6.75].entries()) {
      const h = 0.09 + 0.05 * k, at = (u: number, v: number, d: number): THREE.Vector3 => pol(az + (u - 0.5) * 6, hullR(y) + 0.02 + (0.07 + 0.09 * u * v) * (d ? 0 : 1), y + (v - 0.5) * h);
      sheet(at, 1, 1, 1, shade(BRIGHT, 0.55), shade(BRIGHT, 0.3));
    }
  });

/* ---------- what his blows leave on her: bright steel that stays (config/mend.ts says which blow brings which piece) ---------- */
const STEEL: RGB = [0.4, 0.375, 0.33];
{
  // three cuffs round the low leg, one below the other
  const a = POSE.leg, up = pol(a.az, a.shoulder.r, a.shoulder.y), d = pol(a.az, a.ankle.r, a.ankle.y).sub(up).normalize(), on = (k: number): THREE.Vector3 => up.clone().addScaledVector(d, k);
  for (let i = 0; i < 3; i++)
    piece(`cuff${i}`, false, () => {
      const m = 1.42 + 0.27 * i;
      tube([on(m - 0.075), on(m + 0.075)], 0.29, STEEL, 1);
      tube([on(m - 0.05), on(m + 0.05)], 0.31, BRIGHT, 1);
    });
}
/** A block: its middle, half as long to the right, up and out at azimuth az. */
function block(c: THREE.Vector3, az: number, hx: number, hy: number, hz: number, color: RGB): void {
  const o = pol(az, 1, 0), s = pol(az + 90, 1, 0), q = (x: number, y: number, z: number): THREE.Vector3 => c.clone().addScaledVector(s, x * hx).add(e2.set(0, y * hy, 0)).addScaledVector(o, z * hz);
  quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), color);
  quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), shade(color, 0.8));
  quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), shade(color, 0.8));
  quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), color);
  quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), shade(color, 0.6));
}
// three lugs at the root of each wing, over its old brackets, the lowest first
for (const [name, az] of WINGS)
  [4.35, 5.5, 6.65].forEach((y, i) =>
    piece(`lug_${name}_${i}`, false, () => {
      const r = hullR(y);
      for (const s of [-1, 1]) {
        block(pol(az + s * 6.5, r + 0.05, y), az + s * 6.5, 0.12, 0.105, 0.03, STEEL);
        block(pol(az + s * 2.9, r + 0.13, y), az, 0.028, 0.13, 0.15, STEEL);
        for (const v of [-1, 1]) block(pol(az + s * 7.2, r + 0.095, y + v * 0.07), az, 0.03, 0.03, 0.025, BRIGHT);
      }
    }),
  );
// three clamps round her neck
[30, -12, 118].forEach((az, i) =>
  piece(`clamp${i}`, false, () => {
    const r = hullR(NECK);
    block(pol(az, r + 0.05, NECK), az, 0.13, 0.2, 0.05, STEEL);
    for (const v of [-1, 1]) block(pol(az, r + 0.12, NECK + v * 0.12), az, 0.035, 0.035, 0.03, BRIGHT);
  }),
);
// the axle of the hinge in her neck, and the nut on its end that his wrench turns: always there
piece('nut', true, () => {
  const { az } = POSE.nose.hinge, c = pol(az, hullR(NECK) + 0.05, NECK), ax = pol(az - 90, 1, 0), at = (k: number): THREE.Vector3 => c.clone().addScaledVector(ax, k);
  tube([at(-0.45), at(0.5)], 0.055, RIB, 1);
  tube([at(0.42), at(0.62)], 0.13, STEEL, 1);
  tube([at(0.58), at(0.66)], 0.07, BRIGHT, 1);
});
// chapter 2: the crack low in her white skirt with the frost at its lips, and the plate that closes it (chapters/ch2/ship/crack.ts)
{
  const FROST: RGB = [0.95, 1.15, 1.35], rng = mulberry32(415), on = (s: number, t: number, out: number): THREE.Vector3 => pol(CRACK.az + (s / 1.96) * 57.3, hullR(CRACK.y + t) + CRACK.lift + out, CRACK.y + t);
  type Line = readonly (readonly [number, number, number])[];
  /** A band along a line, `wide(i)` to each side of it. */
  const band = (line: Line, wide: (w: number, i: number) => readonly [number, number], out: number, color: RGB): void => {
    const edge = line.map(([x, y, w], i) => {
      const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[1] - b[1]) / d, ny = (b[0] - a[0]) / d, [l, r] = wide(w, i);
      return [on(x - nx * l, y - ny * l, out), on(x + nx * r, y + ny * r, out)] as const;
    });
    for (let i = 1; i < edge.length; i++) quad(edge[i - 1]![0], edge[i]![0], edge[i]![1], edge[i - 1]![1], color);
  };
  /** The same line in short pieces, so that the frost has a ragged edge. */
  const fine = (line: Line, n: number): Line => line.flatMap((a, i) => (i ? Array.from({ length: n }, (_, k) => [0, 1, 2].map((j) => mix(line[i - 1]![j]!, a[j]!, (k + 1) / n)) as unknown as readonly [number, number, number]) : [a]));
  piece('crack', false, () => {
    for (const line of [CRACK.line, ...CRACK.twigs] as Line[]) {
      band(fine(line, 4), (w) => [w * 1.1 + 0.004 + 0.022 * rng(), w * 1.1 + 0.004 + 0.022 * rng()], 0, FROST);
      band(line, (w) => [w, w], 0.004, DARK);
    }
    // needles of frost that stand out from it
    for (let i = 0; i < 26; i++) {
      const l = fine(CRACK.line, 5), p = l[Math.floor(rng() * l.length)]!, side = rng() < 0.5 ? -1 : 1, x = p[0] + side * (p[2] + 0.012), a = (rng() - 0.5) * 1.6, h = 0.02 + 0.035 * rng();
      const root = on(x, p[1], 0), low = on(x, p[1] - 0.011, 0), tip = on(x + side * Math.cos(a) * h, p[1] + Math.sin(a) * h, 0.012);
      quad(root, low, tip, tip, FROST), quad(low, root, tip, tip, FROST);
    }
  });
  const { w, h } = PATCH, color = shade(PLATES.color as RGB, 1.7);
  piece('patch', false, () => sheet((u, v, d) => on((u * 2 - 1) * (w + 0.012 * (v - 0.5)), (v * 2 - 1) * (h - 0.014 * (u - 0.5)), 0.045 - d), 3, 4, 0.035, color, shade(color, 2.4), true));
  PATCH.rivets.forEach(([x, y], i) => piece(`rivet${i}`, false, () => block(on(x, y, 0.055), CRACK.az + (x / 1.96) * 57.3, 0.034, 0.034, 0.02, shade(BRIGHT, 1.3))));
}
const lugs = (wing: string): string[] => [0, 1, 2].map((i) => `lug_${wing}_${i}`);
/** The new steel of each repair, in the order in which he makes it. */
export const NEW_STEEL: Readonly<Record<1 | 2 | 3 | 4, readonly string[]>> = { 1: ['cuff0', 'cuff1', 'cuff2'], 2: [...lugs('fin110'), ...lugs('finL')], 3: ['clamp0', 'clamp1', 'clamp2'], 4: lugs('fin222') };
/** What a piece of new steel sits on: her hull, or the low leg. */
export const steelOn = (name: string): 'leg' | null => (name.startsWith('cuff') ? 'leg' : null);

/* ---------- the mesh ---------- */
const g = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(new Float32Array(pos), 3), normal = new THREE.BufferAttribute(new Float32Array(nor), 3), heat = new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1);
const index = new THREE.BufferAttribute(new Uint16Array(Object.values(pieces).reduce((a, p) => a + p.index.length, 0)), 1);
g.setAttribute('position', position);
g.setAttribute('normal', normal);
g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tint), 3));
g.setAttribute('aHeat', heat);
g.setIndex(index);
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: PLATES.roughness, metalness: PLATES.metalness });
material.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat;\nvarying float vHeat;\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;\nvAt = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying float vHeat;
varying vec3 vAt;
float rustAt( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
float rust( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  vec2 e = vec2( 0., 1. );
  return mix( mix( mix( rustAt( i ), rustAt( i + e.yxx ), f.x ), mix( rustAt( i + e.xyx ), rustAt( i + e.yyx ), f.x ), f.y ),
    mix( mix( rustAt( i + e.xxy ), rustAt( i + e.yxy ), f.x ), mix( rustAt( i + e.xyy ), rustAt( i + e.yyy ), f.x ), f.y ), f.z );
}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float n = rust( vAt * 3.4 ) * .6 + rust( vAt * vec3( 11., 7., 11. ) ) * .3 + rust( vAt * 34. ) * .22 - .56;
    diffuseColor.rgb *= 1. + 1.1 * n;
    // hot steel is dark under its glow, else the glow turns pink (the plates are dark already)
    diffuseColor.rgb *= 1. - .8 * min( 1., vHeat * 2.6 ) * smoothstep( .14, .28, dot( vColor.rgb, vec3( .33 ) ) );
  }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float crust = rust( vAt * vec3( 5., 8., 5. ) ) * .65 + rust( vAt * 17. ) * .35; // hot iron: a dark crust, and light where it is thin\n  totalEmissiveRadiance += vHeat * ( .12 + 5. * crust * crust * crust * crust ) * mix( vec3( 1.7, .2, .01 ), vec3( 3.6, 1.5, .3 ), min( 1., vHeat * vHeat + crust * crust * vHeat ) );');
};
export const mend = new THREE.Mesh(g, material);
mend.name = 'Hull_Mend';
mend.receiveShadow = true;
g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 9);
rocket.inner.add(mend);

let rough = 0, all = 0;
function fill(): void {
  let w = 0;
  const a = index.array;
  for (const fine of [false, true]) {
    for (const p of Object.values(pieces)) if (p.on && p.fine === fine) {
      const i = p.part < 1 ? p.index.slice(0, Math.round(p.index.length * p.part)) : p.index;
      a.set(i, w);
      w += i.length;
    }
    if (!fine) rough = w;
  }
  all = w;
  index.needsUpdate = true;
  g.setDrawRange(0, all);
}
fill();
const eye = new THREE.Vector3();
mend.onBeforeRender = () => {
  const far = eye.setFromMatrixPosition(camera.matrixWorld).distanceToSquared(e1.set(0, 7, 0).applyMatrix4(mend.matrixWorld)) > 20 ** 2;
  g.setDrawRange(0, far ? rough : all);
};

/** Show or hide pieces by name; nothing happens where nothing changes. */
export function showPieces(what: Readonly<Record<string, boolean>>): void {
  let changed = false;
  for (const [n, on] of Object.entries(what)) {
    const p = pieces[n]!;
    changed ||= p.on !== on;
    p.on = on;
  }
  if (changed) fill();
}
/** Only the first part of a piece (0..1): the bolts of a plate come in pairs. */
export function partPiece(name: string, k: number): void {
  const p = pieces[name]!;
  if (p.part === k) return;
  p.part = k;
  if (p.on) fill();
}
export const shownPiece = (name: string): boolean => pieces[name]!.on;
const v = new THREE.Vector3(), nm = new THREE.Matrix3();
const touch = (p: Piece, a: THREE.BufferAttribute): void => {
  a.addUpdateRange(p.v0 * a.itemSize, (p.v1 - p.v0) * a.itemSize);
  a.needsUpdate = true;
};
/** A piece moved by m from where it belongs (the ship's frame); null: home. */
export function movePiece(name: string, m: THREE.Matrix4 | null): void {
  const p = pieces[name]!;
  if (m) nm.setFromMatrix4(m);
  for (let i = p.v0; i < p.v1; i++) {
    v.fromArray(pos, i * 3);
    position.setXYZ(i, ...(m ? v.applyMatrix4(m) : v).toArray());
    v.fromArray(nor, i * 3);
    normal.setXYZ(i, ...(m ? v.applyMatrix3(nm) : v).toArray());
  }
  touch(p, position);
  touch(p, normal);
}
/** How hot a piece glows, 0..1 and more. */
export function heatPiece(name: string, k: number): void {
  const p = pieces[name]!;
  if (heat.getX(p.v0) === k) return;
  for (let i = p.v0; i < p.v1; i++) heat.setX(i, k);
  touch(p, heat);
}
const middle = new THREE.Vector3(), grown = new THREE.Matrix4();
/** A piece that snaps shut round its place: `size` times as large as it is, about its own middle, and moved by m with the joint it sits on. */
export function snapPiece(name: string, m: THREE.Matrix4 | null, size: number): void {
  if (size === 1) return movePiece(name, m);
  const p = pieces[name]!;
  middle.set(0, 0, 0);
  for (let i = p.v0; i < p.v1; i++) middle.add(v.fromArray(pos, i * 3));
  middle.multiplyScalar(1 / (p.v1 - p.v0));
  grown.makeScale(size, size, size).setPosition(middle.multiplyScalar(1 - size));
  movePiece(name, m ? grown.premultiply(m) : grown);
}
/** The steel of the repairs up to `stage` is on her, cold and at its place; the rest is not. */
export function showSteel(stage: number): void {
  for (const [n, names] of Object.entries(NEW_STEEL))
    for (const name of names) {
      showPieces({ [name]: stage >= +n });
      movePiece(name, null);
      heatPiece(name, 0);
    }
}
/** The neck as the nose hangs: null when it sits on her. */
export function bendNeck(nose: THREE.Matrix4 | null): void {
  showPieces({ stump: !!nose, under: !!nose, neck: !!nose });
  if (!nose) return;
  movePiece('under', nose);
  let i = pieces.neck!.v0;
  for (const l of neckLines(nose)) tubePoints(l.points, l.r, CSEG, (p, n) => (position.setXYZ(i, p.x, p.y, p.z), normal.setXYZ(i++, n.x, n.y, n.z)));
  touch(pieces.neck!, position);
  touch(pieces.neck!, normal);
}
