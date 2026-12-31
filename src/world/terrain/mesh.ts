// Draws the ground: the plain (nested grids round Bolt, mesh-clip.ts), and the rim landscape beyond it (rim.glb).
// Both draw only what a camera can see: the plain the blocks in its view, gathered into one index when the view has moved,
// the rim an arc of the compass, by moving one range over an index sorted by direction.
import * as THREE from 'three';
import { getModel, getNode } from '../../core/models';
import { shrinkTextures } from '../../render/shrink';
import type { HeightFn } from '../../game/los';
import { heightDrawn } from '../terrain';
import { CLIP_DEFINES, ClipField, LEVELS, N, STORE, cellOf, drawnHeight, levelTriangles, levelsNow, outsideCorridor, rimHeight, rimHorizon, seenHeight, settleRim, visibleArc } from './mesh-clip';
import { soilMaterial } from './mesh-material';
import { REACH_GLSL, beforeSouth, onSouth, southOpen, uSouth } from './region';

type Prepare = (camera: THREE.PerspectiveCamera, x: number, z: number) => void;
const prepares: Prepare[] = [];
/**
 * Run before every render of the scene, whichever camera it is for (the game's, a memory photo's): (x, z) is the point
 * the detail gathers round. Must not allocate.
 */
export function beforeRender(f: Prepare): void {
  prepares.push(f);
}

/* ---------- arcs of the compass ---------- */
const arc = { start: 0, count: 0 }, dir = new THREE.Vector3();
/** Horizontal view of a camera: position, unit direction, cosine of the half angle that can show ground (-1: all round). */
const view = { x: 0, z: 0, dx: 0, dz: 1, cos: -1 };
function readView(cam: THREE.PerspectiveCamera): void {
  cam.getWorldDirection(dir);
  const flat = Math.hypot(dir.x, dir.z), e = cam.matrixWorld.elements;
  view.x = e[12];
  view.z = e[14];
  view.dx = flat > 1e-4 ? dir.x / flat : 0;
  view.dz = flat > 1e-4 ? dir.z / flat : 1;
  // the frustum's corners spread sideways as the camera tilts; beyond 45 deg of tilt draw everything
  const v = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / cam.zoom, side = v * cam.aspect, near = flat - v * Math.abs(dir.y);
  view.cos = flat < 0.7 || near < 0.15 ? -1 : Math.cos(Math.min(3.1, Math.atan2(side, near) + 0.05));
}
const seen = (x: number, z: number): boolean => {
  const dx = x - view.x, dz = z - view.z, d = Math.sqrt(dx * dx + dz * dz);
  return d < 4 || (dx * view.dx + dz * view.dz) / d >= view.cos;
};

/** Draw the arc of `sectors` (index laid out in compass order, full circle twice) between two radii round (cx, cz). */
function drawArc(g: THREE.BufferGeometry, starts: Uint32Array, visible: Uint8Array, cx: number, cz: number, r0: number, r1: number): void {
  const n = visible.length;
  if (view.cos < -0.99) visible.fill(1);
  else {
    visible.fill(0);
    for (let s = 0; s <= n; s++) {
      const a = (s / n) * Math.PI * 2, sx = Math.sin(a), cz_ = -Math.cos(a);
      if (seen(cx + sx * r0, cz + cz_ * r0) || seen(cx + sx * r1, cz + cz_ * r1) || seen(cx + sx * r0 * 2, cz + cz_ * r0 * 2)) visible[s % n] = visible[(s + n - 1) % n] = 1;
    }
    // a camera standing outside r0 looks along the edge: the sector it stands in always counts
    const at = Math.floor((((Math.atan2(view.x - cx, cz - view.z) / (Math.PI * 2)) % 1) + 1) % 1 * n);
    if ((view.x - cx) ** 2 + (view.z - cz) ** 2 > r0 * r0 * 0.7) visible[at % n] = 1;
  }
  visibleArc(visible, arc);
  const from = starts[arc.start], end = arc.start + arc.count;
  const to = end <= n ? starts[end] : starts[n] + starts[end - n];
  g.setDrawRange(from, to - from);
}

/** Sort triangles (flat index list + a direction per triangle) into sectors; returns the doubled index and sector starts. */
function sectorIndex(tris: ArrayLike<number>, az: (t: number) => number, sectors: number): { index: Uint16Array | Uint32Array; starts: Uint32Array } {
  const n = tris.length / 3, of = new Uint16Array(n), starts = new Uint32Array(sectors + 1);
  for (let t = 0; t < n; t++) {
    of[t] = Math.min(sectors - 1, Math.floor((((az(t) / (Math.PI * 2)) % 1) + 1) % 1 * sectors));
    starts[of[t] + 1] += 3;
  }
  for (let s = 0; s < sectors; s++) starts[s + 1] += starts[s];
  let top = 0;
  for (let i = 0; i < tris.length; i++) top = Math.max(top, tris[i]);
  const index = top < 65535 ? new Uint16Array(tris.length * 2) : new Uint32Array(tris.length * 2), at = starts.slice();
  for (let t = 0; t < n; t++) for (let j = 0; j < 3; j++) index[at[of[t]]++] = tris[t * 3 + j];
  index.copyWithin(tris.length, 0, tris.length);
  return { index, starts };
}

/* ---------- the plain ---------- */
/** Cells along the side of a block: the plain is drawn block by block, those the camera can see. */
const BLOCK = 6;
interface Block {
  level: number;
  /** its middle, in cells from the centre of its level */
  i: number;
  k: number;
  index: Uint16Array;
}
function clipGeometry(): { g: THREE.BufferGeometry; blocks: Block[] } {
  const pos: number[] = [], ids = new Map<number, number>(), of = new Map<number, number[]>(), side = N / BLOCK;
  let n = 0;
  for (let L = 0; L < LEVELS; L++) {
    const t = levelTriangles(L), at = (v: number): number => Math.floor((v + N / 2) / BLOCK);
    for (let q = 0; q < t.length; q += 6) {
      const b = (L * side + at(Math.min(t[q + 1], t[q + 3], t[q + 5]))) * side + at(Math.min(t[q], t[q + 2], t[q + 4]));
      let list = of.get(b);
      if (!list) of.set(b, (list = []));
      for (let j = q; j < q + 6; j += 2) {
        const key = (L * 256 + t[j] + 128) * 256 + t[j + 1] + 128;
        let id = ids.get(key);
        if (id === undefined) {
          ids.set(key, (id = pos.length / 3));
          pos.push(t[j], L, t[j + 1]);
        }
        list.push(id);
      }
      n += 3;
    }
  }
  const g = new THREE.BufferGeometry(), index = new THREE.BufferAttribute(new Uint16Array(n), 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(pos), 3));
  index.setUsage(THREE.DynamicDrawUsage);
  g.setIndex(index);
  const mid = (v: number): number => (v + 0.5) * BLOCK - N / 2;
  return { g, blocks: [...of].map(([b, list]) => ({ level: Math.floor(b / side / side), k: mid(Math.floor(b / side) % side), i: mid(b % side), index: Uint16Array.from(list) })) };
}

// the same arithmetic as ClipField.vertexHeight()
const CLIP_PARS = `${REACH_GLSL}
varying vec3 vSlope;
varying vec2 vGrad;
uniform highp sampler2DArray uHeights;
uniform ivec2 uCentre[LW_LEVELS];
uniform vec2 uFocus;
float clipH(ivec2 g, int L) { return texelFetch(uHeights, ivec3(ivec2(mod(vec2(g), float(LW_STORE)) + .5), L), 0).r; }`;
const CLIP_VERTEX = `
  int cL = int(position.y + .5);
  float cC = LW_CELL0 * exp2(float(cL));
  ivec2 cG = uCentre[cL] + ivec2(floor(position.xz + .5));
  vec2 cP = vec2(cG) * cC;
  float cH = clipH(cG, cL);
  if (cL < (uSouth > .5 ? LW_LEVELS : LW_LEVELS - 1) - 1) {
    vec2 cF = abs(cP - uFocus);
    float cM = clamp((max(cF.x, cF.y) / cC - LW_M0) / (LW_M1 - LW_M0), 0., 1.);
    ivec2 cO = cG & 1;
    if (cM > 0. && (cO.x | cO.y) == 1) cH = mix(cH, .5 * (clipH(cG + ivec2(cO.x, -cO.y), cL) + clipH(cG - ivec2(cO.x, -cO.y), cL)), cM);
  }
  if (cL > 0) {
    vec2 cD = abs(vec2(cG) - vec2(uCentre[cL - 1]) * .5);
    if (max(cD.x, cD.y) < float(LW_N) / 4. - .5) cH -= 1.5 * cC;
  }
  cH -= LW_DIP * max(0., reachOf(cP) - float(LW_EDGE));
  vec3 transformed = vec3(cP.x, cH, cP.y);
  // out by the cliffs, for the rock faces (mesh-material.ts): the drawn slope towards the steeper side, so that the foot
  // and the lip count as face, and how far the point stands above its lowest neighbour (0 at the foot)
  vSlope = vec3(0.);
  vGrad = vec2(0.); // the slope itself, smooth over a metre
  if (dot(cP, cP) > 6400.) {
    int sL = max(cL, 4);
    float sC = LW_CELL0 * exp2(float(sL));
    ivec2 sA = uCentre[sL] - LW_N / 2, sB = uCentre[sL] + LW_N / 2;
    // with the south open he walks beside those walls: there from the four points round it, or the face would lie on them in squares
    bool sFine = uSouth > .5 && cL < sL;
    vec2 sP = sFine ? cP / sC : floor(cP / sC + .5), sF = fract(sP);
    for (int q = 0; q < 4; q++) {
      ivec2 sQ = ivec2(q & 1, q >> 1), sG = ivec2(floor(sP)) + sQ;
      float sW = (sQ.x == 1 ? sF.x : 1. - sF.x) * (sQ.y == 1 ? sF.y : 1. - sF.y);
      if (sW <= 0.) continue;
      float s0 = clipH(sG, sL);
      vec2 up = vec2(clipH(ivec2(min(sG.x + 1, sB.x), sG.y), sL), clipH(ivec2(sG.x, min(sG.y + 1, sB.y)), sL)) - s0;
      vec2 dn = s0 - vec2(clipH(ivec2(max(sG.x - 1, sA.x), sG.y), sL), clipH(ivec2(sG.x, max(sG.y - 1, sA.y)), sL));
      vSlope += sW * vec3(mix(dn, up, step(abs(dn), abs(up))) / sC, max(max(dn.x, dn.y), max(-up.x, -up.y)));
      vGrad += sW * (up + dn) / (2. * sC);
    }
  }`;

let rimData: { src: THREE.Mesh; pos: Float32Array } | null = null;
/** The rim's model and its vertices in metres, settled under the plain. */
function rimMeshData(): { src: THREE.Mesh; pos: Float32Array } {
  if (rimData) return rimData;
  const src = getNode<THREE.Mesh>(getModel('rim'), 'Rim'), q = src.geometry.attributes.position, pos = new Float32Array(q.count * 3), v = new THREE.Vector3();
  src.updateWorldMatrix(true, false);
  for (let i = 0; i < q.count; i++) v.fromBufferAttribute(q, i).applyMatrix4(src.matrixWorld).toArray(pos, i * 3); // unpacked to metres
  settleRim(pos, drawnHeight(heightDrawn));
  return (rimData = { src, pos });
}
let seenAt: HeightFn | null = null;
/** Height of the drawn ground, also out where it is not heightAt's: for things that lie on it. */
export function groundAt(x: number, z: number): number {
  return (seenAt ??= seenHeight(heightDrawn, rimHeight(rimMeshData().pos)))(x, z);
}

/** The rendered plain (for tests and the debug hooks). */
export let plain: ClipField | null = null;
/** A movie's camera: the finest ground lies here meanwhile, wherever he stands. */
export const groundFocus = { at: null as { x: number; z: number } | null };

/**
 * Build the ground and add it to the scene. `follow` is the point (world x, z; Bolt's position, read live) the finest
 * grid stays under; without it, or while a camera looks from somewhere else, the detail gathers in front of the camera.
 */
export function buildTerrain(scene: THREE.Scene, follow?: { readonly x: number; readonly z: number }): THREE.Group {
  const ground = new THREE.Group();
  ground.name = 'Ground';
  const field = (plain = new ClipField(drawnHeight(heightDrawn)));
  const heights = new THREE.DataArrayTexture(field.data, STORE, STORE, LEVELS);
  heights.format = THREE.RedFormat;
  heights.type = THREE.FloatType;
  const focus = new THREE.Vector2();
  const mat = soilMaterial('plain', {
    vertex: CLIP_VERTEX, pars: CLIP_PARS, defines: { ...CLIP_DEFINES },
    uniforms: { uHeights: { value: heights }, uCentre: { value: field.centre }, uFocus: { value: focus }, uSouth },
  });
  const { g: pg, blocks } = clipGeometry(), plainMesh = new THREE.Mesh(pg, mat);
  plainMesh.name = 'Plain';
  plainMesh.receiveShadow = true;
  plainMesh.frustumCulled = false;
  plainMesh.matrixAutoUpdate = false;
  ground.add(plainMesh);
  const drawn = { x: 1e9, z: 1e9, dx: 0, dz: 0, cos: 2 };
  /** Gather the index of the blocks in view anew, unless hardly anything has moved since. */
  const gatherBlocks = (moved: boolean): void => {
    if (!moved && (view.x - drawn.x) ** 2 + (view.z - drawn.z) ** 2 < 0.09 && view.dx * drawn.dx + view.dz * drawn.dz > 0.99985 && Math.abs(view.cos - drawn.cos) < 0.002) return;
    Object.assign(drawn, view);
    const index = pg.index!, a = index.array as Uint16Array;
    let n = 0;
    for (const b of blocks) {
      if (b.level >= levelsNow()) continue;
      const c = cellOf(b.level);
      if (!inView((field.centre[b.level * 2] + b.i) * c, (field.centre[b.level * 2 + 1] + b.k) * c, BLOCK * c * 0.75)) continue;
      a.set(b.index, n);
      n += b.index.length;
    }
    index.clearUpdateRanges();
    index.addUpdateRange(0, n);
    index.needsUpdate = true;
    pg.setDrawRange(0, n);
  };

  /* ---------- the rim landscape ---------- */
  const { src, pos } = rimMeshData(), sm = src.material as THREE.MeshStandardMaterial, idx = src.geometry.index!;
  shrinkTextures(src, 1024);
  sm.map!.anisotropy = sm.normalMap!.anisotropy = 4;
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  rg.setAttribute('uv', src.geometry.attributes.uv);
  rg.setAttribute('aHorizon', new THREE.BufferAttribute(rimHorizon(pos), 4, true));
  const cx = (t: number, of: ArrayLike<number> = idx.array): number => {
    let x = 0, z = 0;
    for (let j = t * 3; j < t * 3 + 3; j++) {
      x += pos[of[j] * 3];
      z += pos[of[j] * 3 + 2];
    }
    return Math.atan2(x, -z);
  };
  const RIM_SECTORS = 48, whole = sectorIndex(idx.array, (t) => cx(t), RIM_SECTORS), rimSeen = new Uint8Array(RIM_SECTORS);
  // with the south open: without what stands in its corridor, where the plain's own mesh goes on
  let rim = whole, open: typeof whole | null = null;
  const wholeIndex = new THREE.BufferAttribute(whole.index, 1);
  let openIndex: THREE.BufferAttribute | null = null, turned = false;
  rg.setIndex(wholeIndex);
  beforeSouth(() => {
    const left = outsideCorridor(idx.array, pos);
    open = sectorIndex(left, (t) => cx(t, left), RIM_SECTORS);
    openIndex = new THREE.BufferAttribute(open.index, 1);
  });
  onSouth(() => {
    rim = southOpen() ? open! : whole;
    rg.setIndex(southOpen() ? openIndex : wholeIndex);
    field.refresh(110);
    turned = true;
  });
  const rimMesh = new THREE.Mesh(rg, soilMaterial('rim', { map: sm.map, normalMap: sm.normalMap }));
  rimMesh.name = 'Rim';
  rimMesh.frustumCulled = false;
  ground.add(rimMesh);
  scene.add(ground);

  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (this: THREE.Scene, ...a): void {
    prev.apply(this, a);
    const cam = a[2] as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    readView(cam);
    let x = view.x + view.dx * 7, z = view.z + view.dz * 7;
    if (groundFocus.at) ({ x, z } = groundFocus.at);
    else if (follow && (follow.x - view.x) ** 2 + (follow.z - view.z) ** 2 < 24 * 24) {
      x = follow.x;
      z = follow.z;
    }
    let far = turned;
    if (turned) {
      turned = false;
      for (let L = 0; L < LEVELS; L++) heights.addLayerUpdate(L);
      heights.needsUpdate = true;
    }
    if (field.moveTo(x, z)) {
      for (let L = 0; L < LEVELS; L++) {
        if (!field.dirty[L]) continue;
        heights.addLayerUpdate(L);
        far ||= L > 2; // the finest grids move in small steps, close to the camera, where nothing is left out
      }
      heights.needsUpdate = true;
    }
    focus.set(x, z);
    gatherBlocks(far);
    drawArc(rg, rim.starts, rimSeen, 0, 0, 140, 640);
    for (const f of prepares) f(cam, x, z);
  };
  return ground;
}

/** True when a circle on the ground may be in the current camera's view (valid inside a beforeRender callback). */
export function inView(x: number, z: number, r: number): boolean {
  const dx = x - view.x, dz = z - view.z, along = dx * view.dx + dz * view.dz, d2 = dx * dx + dz * dz;
  if (view.cos < -0.99 || d2 < (r + 5) * (r + 5)) return true;
  // move the test point r towards the camera's back, which only ever widens the cone
  const d = Math.sqrt(d2);
  return along + r * 1.2 >= view.cos * d;
}
