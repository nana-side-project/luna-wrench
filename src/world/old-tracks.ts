// What Bolt left on the plain before the game begins (docs/design/second-waking.md): the prints and the groove of world/old-way.ts,
// lying there from the first picture to the last of chapter 1, and named by nothing. One mesh, one draw call, one small picture
// made here: his own tread, and a drawn box's groove beside it. They are weeks old in a place without wind, so they are his
// prints as they always look, only a little paler and softer than the ones he makes now. What happens to the ground happens to
// them: the shader reads the maps of the rake and of the digging, and the test fire blows the soil clean round the ship.
import * as THREE from 'three';
import { noise2, smooth } from '../core/math';
import { TREAD, flatShadow, reliefMaps, soilTint, treadRelief, type Relief } from '../fx/ground-marks';
import { scene } from '../render/renderer';
import { IRON_HALF, ironAt } from './iron';
import { OLD_WAY, backPrints, grooveK, oldBack, oldOut, oldRest, outPrints, restPrints, type OldPrint, type WayPoint } from './old-way';
import { stones } from './props';
import { heightAt } from './terrain';
import { combUniforms } from './terrain/comb-map';
import { ironUniforms, sinceLanding } from './terrain/iron-map';
import { groundAt } from './terrain/mesh';
import { WALK_EDGE } from './terrain/mesh-clip';

/**
 * The picture, in three columns: his tread, a piece of the groove, and a piece of the soil he has stirred up in walking, both of
 * which go on over their ends. wide, long: of such a piece, in m.
 */
const W = 3 * TREAD.w, H = TREAD.h, GROOVE = { wide: 0.72, long: 1.5 } as const, STIRRED = { wide: 1.15, long: 3.1 } as const;
const around = (y: number, f: (y: number) => number): number => {
  const t = y / H; // the noise at the lower edge flows into that of the upper one
  return f(y) * (1 - t) + f(y - H) * t;
};
const relief: Relief = (x, y) => {
  if (x < TREAD.w) return treadRelief(x, y);
  if (x >= 2 * TREAD.w) {
    const u = (x - 2 * TREAD.w + 0.5) / TREAD.w - 0.5, n = around(y, (k) => noise2(x * 0.17 + 60, k * 0.17)) * 0.6 + around(y, (k) => noise2(x * 0.4 + 9, k * 0.4)) * 0.4;
    return [0, 0.6, Math.exp(-((u / 0.2) ** 2)) * smooth(0.5, 0.36, Math.abs(u)) * (0.35 + 0.9 * n)];
  }
  const u = ((x - TREAD.w + 0.5) / TREAD.w - 0.5) * GROOVE.wide, half = OLD_WAY.groove / 2;
  const wob = around(y, (k) => noise2(k * 0.09 + 7, u > 0 ? 3 : 8) - 0.5) * 0.09, d = Math.abs(u) - half + wob, crumb = around(y, (k) => noise2(x * 0.4, k * 0.4 + 50));
  // a shallow bed with a few long scratches, soft at its sides, and the soil it has pushed aside in small heaps
  const floor = 1 - smooth(-0.1, 0.03, d), bank = Math.exp(-(((d - 0.045) / 0.035) ** 2)) * (0.3 + crumb), line = smooth(0.55, 0.8, noise2(x * 0.55 + 20, 2.5 + 0.6 * around(y, (k) => noise2(4, k * 0.05))));
  return [-floor * (1.1 + 0.35 * line + 0.3 * crumb) + 0.55 * bank, 1 - (0.12 + 0.07 * line + 0.05 * crumb) * floor + 0.04 * bank, Math.max(0.92 * floor, bank * 0.7) * (1 - smooth(0.04, 0.13, d))];
};

/* ---------- the mesh ---------- */
const pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
const ground = (x: number, z: number): number => (x * x + z * z < (WALK_EDGE - 1) ** 2 ? heightAt(x, z) : groundAt(x, z));
const n = new THREE.Vector3();
/** A corner lying on the soil, in its colour there. bare: how much of the dark sand is left on it: it lies on top, and box and boots have carried it off. */
function corner(x: number, z: number, u: number, v: number, a: number, bare: number): void {
  const e = 0.2, c = soilTint(x, z), iron = ironAt(x, z) * bare, k = 1 - 0.83 * iron;
  pos.push(x, ground(x, z) + 0.012, z);
  uv.push(u, v);
  n.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize().toArray(nor, nor.length);
  col.push(c.r * k * (1 + 0.12 * iron), c.g * k, c.b * k * (1 - 0.14 * iron), a);
}
{
  /** A band along a way, `column` of the picture. */
  const band = (way: readonly WayPoint[], column: number, wide: number, long: number, bare: number, k: (s: number) => number): void => {
    const rows = way.filter((_, i) => i % 5 === 0), first = pos.length / 3;
    rows.forEach((p, i) => {
      for (const t of [-0.5, -0.17, 0.17, 0.5]) corner(p.x - p.dz * t * wide, p.z + p.dx * t * wide, (column + 0.5 + t) / 3, p.s / long, k(p.s), bare);
      if (i) for (let j = 0; j < 3; j++) {
        const b = first + i * 4 + j, a = b - 4;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    });
  };
  const ends = (way: readonly WayPoint[], last: number) => (s: number): number => Math.min(1, s / 1.5, Math.max(0, way[way.length - 1]!.s - s) / last);
  // what lies under the others comes first
  for (const w of [oldOut, oldBack]) band(w, 2, STIRRED.wide, STIRRED.long, 1, ends(w, OLD_WAY.fades));
  band(oldRest, 2, STIRRED.wide, STIRRED.long, 1, ends(oldRest, 1));
  band(oldOut, 1, GROOVE.wide, GROOVE.long, 0.72, grooveK);
  const covered = (p: OldPrint): boolean => stones.some((s) => s.s > 0.06 && (s.x - p.x) ** 2 + (s.z - p.z) ** 2 < (s.s * 0.9 + 0.1) ** 2);
  for (const p of [...outPrints, ...backPrints, ...restPrints]) {
    if (covered(p)) continue; // he stepped past it, or it hides the print
    const base = pos.length / 3, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    // as the plane of the fresh prints: 0.3 by 0.42 m, the toe towards yaw
    for (const [a, b] of [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const) corner(p.x + a * 0.3 * c - b * 0.42 * s, p.z - a * 0.3 * s - b * 0.42 * c, (a + 0.5) / 3, b + 0.5, p.k, 0.85);
    index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
geo.setIndex(index);

/* ---------- how it is drawn ---------- */
/** m round the ship that the test fire has blown clean; 0 before it. */
const uSwept = { value: 0 };
export function sweepTracks(r: number): void {
  uSwept.value = r;
}
/** How much of the prints and the groove is seen: 0 nothing, 1 as in chapter 1, 2 the evening of chapter 2, in which the player must read them at a glance: every sole and the bed of the groove lie in their own shadow. */
const uFaint = { value: 1 };
/** ... and in the evening of chapter 2. To be tuned beside the approved drawings, link-prints and south-valley. */
export const EVENING_TRACKS = 1.5;
export const faintTracks = (k: number): void => void (uFaint.value = Math.min(2, Math.max(0, k)));
export const sweptNow = (): number => uSwept.value;

/** How much of the light a sole takes from afar: under a high sun, more under a low one, and by the light of the Earth. */
const DARK = { high: '.2', low: '.75', night: '.5' } as const;
const mat = new THREE.MeshStandardMaterial({ ...reliefMaps(W, H, relief, true), vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
mat.name = 'OldTracks';
mat.onBeforeCompile = (sh) => {
  flatShadow(sh);
  Object.assign(sh.uniforms, combUniforms, { uDug: ironUniforms().uDug, uSwept, uFaint });
  // the drawn ground is coarser far away: each point comes a hair nearer to the eye along its own ray, which moves nothing on the screen
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vG;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvG = transformed.xz; mvPosition.xyz *= .997; gl_Position = projectionMatrix * mvPosition;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform sampler2D uComb, uDug; uniform float uSwept, uFaint;')
    .replace('#include <map_fragment>', `vec4 tread = texture2D(map, vMapUv);
      vec2 gUv = clamp(vG / ${(2 * IRON_HALF).toFixed(1)} + .5, 0., 1.);
      float gone = max(smoothstep(.10, .5, texture2D(uComb, gUv).r), smoothstep(.04, .3, texture2D(uDug, gUv).r));
      gone = max(gone, 1. - smoothstep(uSwept - 1.5, uSwept + 1.5, length(vG) + sin(atan(vG.y, vG.x) * 9.) * .8));
      diffuseColor.a *= tread.a * (vMapUv.x < .667 ? 1. : .85 * smoothstep(6., 24., length(vViewPosition))) * (1. - gone);
      diffuseColor.a = min(1., diffuseColor.a * (uFaint < 1. || vMapUv.x < .667 ? uFaint : 1.));`)
    // how dark the tread is: as in fx/ground-marks.ts, where the sun does most of it. From further off its bars melt into one pale
    // grey, so there the sole itself goes darker, as it lies in its own shadow when the light comes low
    .replace('#include <aomap_fragment>', `float sole = clamp((.93 - tread.r) * 9., 0., 1.) * (vMapUv.x < .334 ? 1. : .35);
      float deep = sole * smoothstep(1.5, 15., length(vViewPosition)) * (${DARK.high} + ${DARK.low} * uHaze.y + ${DARK.night} * (1. - uHaze.w));
      if (uFaint > 1.) deep = mix(deep, min(.92, sole * (vMapUv.x < .334 ? 1.1 : 2.6)), uFaint - 1.);
      reflectedLight.directDiffuse *= tread.r * (1. - deep);
      float open = mix(1., tread.r, .4) * (1. - .7 * deep); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;`);
};
export const oldTracks = new THREE.Mesh(geo, mat);
oldTracks.name = 'OldTracks';
oldTracks.receiveShadow = true;
oldTracks.matrixAutoUpdate = false;
oldTracks.renderOrder = -1; // under everything the player does to the ground
scene.add(oldTracks);
sinceLanding.push(oldTracks); // not in her memories: she saw the plain before
