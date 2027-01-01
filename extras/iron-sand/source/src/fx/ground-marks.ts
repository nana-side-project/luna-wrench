// Marks Bolt leaves on the ground: boot prints and dig holes. No wind on the Moon, so they stay. Both lie along the
// slope, take the ground's own colour at that spot, and get their depth from the light on their normals.
import * as THREE from 'three';
import { FX } from '../config/tuning';
import { clamp01, mulberry32, noise2, smooth } from '../core/math';
import { getTexture } from '../core/models';
import { tier } from '../render/quality';
import { scene } from '../render/renderer';
import { ironNow } from '../world/iron-dug';
import { albedo, heightAt } from '../world/terrain';
import { MACRO_HALF, SOIL_GLSL } from '../world/terrain/mesh-material';
import { STEEP, steepness } from '../world/terrain/valley-walk';

const m4 = new THREE.Matrix4(), qSlope = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const at = new THREE.Vector3(), nrm = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();

/** The soil's colour at a place, as SOIL_GLSL makes it. */
export function soilTint(x: number, z: number): THREE.Color {
  const [r, g, b] = albedo(x, z), l = (0.3 * r + 0.55 * g + 0.15 * b) * 0.78;
  return tint.setRGB(l + 0.22 * r, l + 0.22 * g, l + 0.22 * b);
}

/** Put instance i of a mark at (x, z), lying on the slope and turned by yaw. */
function place(mesh: THREE.InstancedMesh, i: number, x: number, z: number, lift: number, yaw: number, reach: number): void {
  const dx = heightAt(x + reach, z) - heightAt(x - reach, z), dz = heightAt(x, z + reach) - heightAt(x, z - reach);
  nrm.set(-dx, 2 * reach, -dz).normalize();
  qSlope.setFromUnitVectors(UP, nrm).multiply(qYaw.setFromAxisAngle(UP, yaw));
  at.set(x, heightAt(x, z), z).addScaledVector(nrm, lift);
  mesh.setMatrixAt(i, m4.compose(at, qSlope, ONE));
  tintMark(mesh, i, x, z);
  mesh.instanceMatrix.needsUpdate = true;
}
/** The colour of the soil under a mark. Holes read the ground's own maps; the dark sand is laid over both, as the ground's shader does it. */
function tintMark(mesh: THREE.InstancedMesh, i: number, x: number, z: number): void {
  const c = mesh === holes ? tint.setRGB(1, 1, 1) : soilTint(x, z), iron = mesh === holes ? ironNow(x, z) : ironShown(x, z), k = 1 - 0.83 * iron;
  mesh.setColorAt(i, c.setRGB(c.r * k * (1 + 0.12 * iron), c.g * k, c.b * k * (1 - 0.14 * iron)));
  mesh.instanceColor!.needsUpdate = true;
}
/** The iron one sees at (x, z): a hole lies over the ground there, all of it as pale as its middle. */
function ironShown(x: number, z: number): number {
  let iron = ironNow(x, z);
  const m = holes.instanceMatrix.array;
  for (let i = 0; iron > 0 && i < holes.count; i++) {
    const px = m[i * 16 + 12]!, pz = m[i * 16 + 14]!, d = Math.hypot(px - x, pz - z);
    if (d < 1) iron += (Math.min(iron, ironNow(px, pz)) - iron) * (1 - smooth(0.6, 1, d));
  }
  return iron;
}
/** Dark sand was dug up at (x, z): prints within r are gone with it, and the marks round it take the colour the ground has now. */
export function turnSoil(x: number, z: number, r: number): void {
  for (const mesh of [holes, prints]) {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const px = m[i * 16 + 12]!, pz = m[i * 16 + 14]!, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d > (r + 1) ** 2) continue;
      tintMark(mesh, i, px, pz);
      if (mesh === holes || d > r * r) continue;
      for (let k = 0; k < 12; k++) m[i * 16 + k] = 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
/** The rake has passed: prints and holes under its bar (half m to each side of (x, z), `reach` m along its way) take the colour the ground has now. The prints stay on top of its lines. */
export function tintUnder(x: number, z: number, hx: number, hz: number, half: number, reach: number): void {
  for (const mesh of [holes, prints]) {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const dx = m[i * 16 + 12]! - x, dz = m[i * 16 + 14]! - z;
      if (Math.abs(dx * hz - dz * hx) < half && Math.abs(dx * hx + dz * hz) < reach) tintMark(mesh, i, x + dx, z + dz);
    }
  }
}
/** Marks cast nothing, so they read the sun's shadow where they lie, as the soil does: no gap, no speckle at its edge. */
export const flatShadow = (sh: THREE.WebGLProgramParametersWithUniforms): void => {
  sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('directionalLightShadows[ i ].shadowNormalBias', '0.'));
};
function marks(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.setColorAt(0, tint.setRGB(1, 1, 1)); // allocates the colours before the first compile
  m.count = 0;
  m.receiveShadow = true;
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

/* ---------- footprints ---------- */
const FP_N = FX.footprints;
export const TREAD = { w: 64, h: 96 } as const;
/** One texel of a relief pressed into the dust: its height, how light it is, how much of it there is. */
export type Relief = (x: number, y: number) => readonly [h: number, shade: number, alpha: number];
/** A tread pressed into the dust, with a low bank round it. */
export const treadRelief: Relief = (x, y) => {
  const { w: W, h: H } = TREAD, u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H - 0.5, k = noise2(x * 0.16, y * 0.16) - 0.5, crumb = noise2(x * 0.45 + 40, y * 0.45);
  // distance outside a rounded rectangle, in shares of the width
  const qx = Math.abs(u) - 0.13 + k * 0.05, qy = Math.abs(v) * 1.5 - 0.36 + k * 0.07, d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(0, Math.max(qx, qy)) - 0.16;
  const sole = 1 - smooth(-0.05, 0.02, d), bank = Math.exp(-Math.pow((d - 0.06) / 0.05, 2));
  const bars = smooth(-0.6, 0.7, Math.sin((v + Math.abs(u) * 0.3) * 36)) * (0.35 + 0.65 * crumb); // tread bars, half crumbled
  return [-sole * (1 - 0.32 * bars) + (0.3 + 0.35 * crumb) * bank, 1 - 0.24 * sole * (1 - 0.5 * bars) + 0.05 * bank, clamp01(Math.max(sole, bank * 0.8)) * (1 - smooth(0.04, 0.2, d))];
};
/** The two pictures of a relief: colour + alpha, and its normals. tiled: it goes on over its lower and upper edge. */
export function reliefMaps(W: number, H: number, of: Relief, tiled = false): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
  const h = new Float32Array(W * H), col = new Uint8Array(W * H * 4), nor = new Uint8Array(W * H * 4);
  const wrap = (x: number, y: number): number => h[(tiled ? (y + H) % H : Math.min(H - 1, Math.max(0, y))) * W + Math.min(W - 1, Math.max(0, x))]!;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [up, shade, alpha] = of(x, y);
      h[y * W + x] = up;
      col.fill(Math.min(255, 240 * shade), (y * W + x) * 4, (y * W + x) * 4 + 3);
      col[(y * W + x) * 4 + 3] = 255 * alpha;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = (wrap(x - 1, y) - wrap(x + 1, y)) * 1.5, ny = (wrap(x, y - 1) - wrap(x, y + 1)) * 1.5, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
      nor.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, 127 / l + 128, 255], i);
    }
  const tex = (d: Uint8Array<ArrayBuffer>): THREE.DataTexture => {
    const t = new THREE.DataTexture(d, W, H);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = tier.anisotropy;
    if (tiled) t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col), normalMap: tex(nor) };
}
const printMat = new THREE.MeshStandardMaterial({ ...reliefMaps(TREAD.w, TREAD.h, treadRelief), roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
printMat.onBeforeCompile = (sh) => {
  flatShadow(sh);
  // The map holds only how dark the tread is. That is mostly the sun's doing: in shadow a print may be at most a little
  // darker than the soil round it, or it looks like a hole.
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', 'vec4 tread = texture2D(map, vMapUv); diffuseColor.a *= tread.a;')
    .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= tread.r; float open = mix(1., tread.r, .4); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;');
};
export const prints = marks(new THREE.PlaneGeometry(0.3, 0.42).rotateX(-Math.PI / 2), printMat, FP_N);
prints.name = 'Prints';
prints.renderOrder = 1;

let printI = 0; // ring-buffer cursor

/** A boot print where a boot has just come down (boltHooks.onStep), its toe towards `yaw` (radians). */
export function addPrint(x: number, z: number, yaw: number): void {
  if (steepness(x, z).k > STEEP || steepness(x + Math.sin(yaw) * 0.2, z + Math.cos(yaw) * 0.2).k > STEEP) return; // against a wall there is nothing to stand on
  place(prints, printI, x, z, 0.02, yaw, 0.15);
  printI = (printI + 1) % FP_N;
  prints.count = Math.min(FP_N, prints.count + 1);
}

/** The soil is blown clean within r of the ship: no print is left there but under his own feet. */
export function blowPrints(r: number, x: number, z: number): void {
  const m = prints.instanceMatrix.array;
  for (let i = 0; i < prints.count; i++) {
    const px = m[i * 16 + 12]!, pz = m[i * 16 + 14]!;
    if (px * px + pz * pz < r * r && (px - x) ** 2 + (pz - z) ** 2 > 0.36) for (let k = 0; k < 12; k++) m[i * 16 + k] = 0;
  }
  prints.instanceMatrix.needsUpdate = true;
}
/** No print and no hole from (x0, z0) to (x1, z1). */
export function clearMarks(x0: number, z0: number, x1: number, z1: number): void {
  for (const mesh of [prints, holes]) {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const px = m[i * 16 + 12]!, pz = m[i * 16 + 14]!;
      if (px >= x0 && px <= x1 && pz >= z0 && pz <= z1) for (let k = 0; k < 12; k++) m[i * 16 + k] = 0;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
export function resetPrints(): void {
  prints.count = 0;
  printI = 0;
}

/* ---------- dig holes: a pit with a bank of thrown-out dust and a few clods ---------- */
const SIMPLE = tier.name === 'phone';
export const HOLE_N = SIMPLE ? FX.digHolesPhone : FX.digHoles;
/**
 * The ground mesh cannot be opened, so the pit itself is painted: its floor lies flat on the ground, but has the normals
 * and the darkness of a bowl 0.3 m deep. The bank and the clods are real, which is what the low sun catches.
 */
function holeGeometry(): THREE.BufferGeometry {
  const SEG = SIMPLE ? 12 : 28, RINGS = SIMPLE ? [0.2, 0.37, 0.46, 0.54, 0.7, 1.0] : [0.12, 0.26, 0.37, 0.46, 0.54, 0.63, 0.78, 1.0], CLODS = SIMPLE ? 4 : 22, r = mulberry32(31);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
  const relief = (d: number): number => (d < 0.45 ? -0.3 * (1 - (d / 0.45) ** 2) : 0) + 0.085 * Math.exp(-(((d - 0.54) / 0.13) ** 2));
  const put = (d: number, a: number): void => {
    const lump = 1 + 0.5 * (noise2(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + d * 3) - 0.5), y = relief(d) * lump, slope = (relief(d + 0.02) - relief(d - 0.02)) / 0.04;
    const wob = d * (0.85 + 0.3 * noise2(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7));
    pos.push(Math.cos(a) * wob, Math.max(y, 0) + 0.004, Math.sin(a) * wob);
    const l = Math.hypot(slope, 1);
    nor.push((-slope * Math.cos(a)) / l, 1 / l, (-slope * Math.sin(a)) / l);
    const shade = 0.3 + 0.68 * smooth(0.1, 0.5, d);
    col.push(shade, shade, shade, 1 - smooth(0.6, 1.0, d));
  };
  put(0, 0);
  RINGS.forEach((d, k) => {
    for (let i = 0; i < SEG; i++) {
      put(d, (i / SEG) * Math.PI * 2);
      const a = 1 + k * SEG + i, b = 1 + k * SEG + ((i + 1) % SEG);
      if (k === 0) index.push(0, b, a);
      else index.push(a - SEG, b - SEG, a, b - SEG, b, a);
    }
  });
  for (let i = 0; i < CLODS; i++) {
    const a = r() * Math.PI * 2, d = 0.46 + 0.5 * r() * r() + 0.06 * r(), s = 0.014 + 0.04 * r() * r() * r(), base = pos.length / 3, y = Math.max(0, relief(d)), turn = r() * 6;
    const g = new THREE.OctahedronGeometry(s * 1.4).scale(1, 0.6 + 0.4 * r(), 0.65 + 0.35 * r()).rotateY(turn).rotateX(turn * 0.7), p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let j = 0; j < p.count; j++) {
      pos.push(Math.cos(a) * d + p.getX(j), y + s * 0.6 + p.getY(j) * 0.8, Math.sin(a) * d + p.getZ(j));
      nor.push(n.getX(j), n.getY(j), n.getZ(j));
      col.push(1, 1, 1, 1);
      index.push(base + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  return g;
}
const holeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
holeMat.onBeforeCompile = (sh) => {
  flatShadow(sh);
  // the same colour map and grain as the soil round it, read in world space
  sh.uniforms.uMacro = { value: getTexture('groundMacro') };
  sh.uniforms.uFine = { value: getTexture('regolithFine') };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vG;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvG = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vG; uniform sampler2D uMacro, uFine;${SOIL_GLSL}`)
    .replace('#include <map_fragment>', `vec3 gA = texture2D(uFine, vG / 1.6).xyz, gB = texture2D(uFine, mat2(.8, .6, -.6, .8) * vG / .7).xyz;
      diffuseColor.rgb = soilColor(uMacro, vG / ${(2 * MACRO_HALF).toFixed(1)} + .5) * mix(1., gA.z * 2., .55) * mix(1., gB.z * 2., .5);`)
    .replace('#include <normal_fragment_maps>', `vec2 gN = (gA.xy * 2. - 1.) * .9 + mat2(.8, -.6, .6, .8) * (gB.xy * 2. - 1.) * .8;
      normal = normalize(normal + (viewMatrix * vec4(gN.x, 0., gN.y, 0.)).xyz);`);
};
export const holes: THREE.InstancedMesh = marks(holeGeometry(), holeMat, HOLE_N);
holes.name = 'Holes';
const holeMarks = { i: 0 };

/** share: a hole that is there already, near enough, will do (dark sand, where he digs many times on one spot and the ground itself shows the hollow). */
export function addHole(x: number, z: number, share = false): void {
  if (share) {
    const m = holes.instanceMatrix.array;
    for (let i = 0; i < holes.count; i++) if (Math.hypot(m[i * 16 + 12]! - x, m[i * 16 + 14]! - z) < FX.digHoleApart) return;
  }
  place(holes, holeMarks.i, x, z, 0.02, Math.random() * 6.28, 0.45);
  holeMarks.i = (holeMarks.i + 1) % HOLE_N;
  holes.count = Math.min(HOLE_N, holes.count + 1);
}

export function resetHoles(): void {
  holes.count = 0;
  holeMarks.i = 0;
}
