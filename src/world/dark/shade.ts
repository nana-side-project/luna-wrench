// How everything on the dark floor is lit. One set of numbers (U) and one piece of GLSL that the ground, the rocks, the ice and the
// motes share, so that light falls the same on all of them:
//   - starlight from above, a breath of the Earth's blue high on the south wall, the sun where it still reaches the rim
//   - his lamp, a warm cone, with soft shadows behind the rocks (worked out from spheres, no shadow map)
//   - up to three beams from the mirrors: a bright patch where one ends, and what it throws back into the dark around it
// No light of three.js is used for these; Bolt, who has the usual materials, gets a few of his own in set.ts.
import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { BOULDER, FLOOR_Y, ROCKS } from './plan';

export const BEAMS = 3, POOLS = 5, BALLS = ROCKS.length;
const v4 = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(0, -1e3, 0, 0));
const v3 = (n: number): THREE.Vector3[] => Array.from({ length: n }, () => new THREE.Vector3(0, 0, 1));

/** Shared by all materials here; set.ts writes them once a frame. */
export const U = {
  uTile: { value: null as THREE.Texture | null },
  uT: { value: 0 },
  /** starlight: colour and strength */
  uStar: { value: new THREE.Color(0.026, 0.034, 0.088) },
  /** the deep colour that far things sink into */
  uDeep: { value: new THREE.Color(0.0045, 0.0060, 0.022) },
  uEarth: { value: new THREE.Color(0.10, 0.22, 0.46) },
  uSun: { value: new THREE.Color(1, 0.55, 0.2) },
  uSunDir: { value: new THREE.Vector3(0, 0.3, 1) },
  uLampAt: { value: new THREE.Vector3() },
  uLampDir: { value: new THREE.Vector3(0, 0, 1) },
  uLamp: { value: 0 },
  uGold: { value: new THREE.Color(1, 0.66, 0.31) },
  /** a beam: where it starts (w: how bright), which way (w: how far it goes) */
  uFrom: { value: v4(BEAMS) },
  uWay: { value: v4(BEAMS) },
  /** how much of each beam falls on the ground under it, once dust or a finished way shows it */
  uSpill: { value: new THREE.Vector3() },
  /** the light that a lit place throws back: where, how strong */
  uPool: { value: v4(POOLS) },
  /** the ice: how far its light has spread over the floor (m), how strong it glows */
  uIce: { value: new THREE.Vector4(0, 0, 0, 0) },
  uIceK: { value: 0 },
  /** 0..1: how much of its own colour the place has back */
  uWon: { value: 0 },
  uBall: { value: ROCKS.map((r) => new THREE.Vector4(r.x, r.y + r.h * 0.42, r.z, r.r * 0.93)) },
  /** his feet and hips on the ground: xyz, radius */
  uFoot: { value: v4(3) },
  /** frost, black ice, violet */
  uMood: { value: new THREE.Vector3(0.42, 1.2, 0.65) },
  uBoulder: { value: new THREE.Vector4(BOULDER.x, BOULDER.y, BOULDER.z, BOULDER.r) },
};

/** One tile of old ground, made here: normal in rg, height in b, a net of fine cracks in a. */
export function groundTile(size = 256): THREE.DataTexture {
  const r = mulberry32(77), n = size, H = new Float32Array(n * n), C = new Float32Array(n * n);
  const lattice = (k: number): Float32Array => Float32Array.from({ length: k * k }, () => r());
  for (const [cells, amp] of [[4, 0.5], [9, 0.26], [21, 0.15], [47, 0.09], [96, 0.05]] as const) {
    const g = lattice(cells);
    for (let y = 0; y < n; y++) {
      const v = (y / n) * cells, y0 = Math.floor(v), fy = v - y0, sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < n; x++) {
        const u = (x / n) * cells, x0 = Math.floor(u), fx = u - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        const a = g[y0 * cells + x0]!, b = g[y0 * cells + x1]!, c = g[y1 * cells + x0]!, d = g[y1 * cells + x1]!;
        H[y * n + x]! += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
  }
  // small round craters and grains pressed into it
  for (let i = 0; i < 150; i++) {
    const cx = r() * n, cy = r() * n, R = 2 + 13 * r() ** 4, deep = 0.05 + 0.11 * r();
    for (let y = -Math.ceil(R * 1.5); y <= R * 1.5; y++)
      for (let x = -Math.ceil(R * 1.5); x <= R * 1.5; x++) {
        const d = Math.hypot(x, y) / R;
        if (d > 1.5) continue;
        const i2 = ((((cy + y) | 0) + n) % n) * n + ((((cx + x) | 0) + n) % n);
        H[i2]! += deep * (d < 1 ? d * d - 0.8 : 0.2 * (1.5 - d) * 2) * Math.min(1, R / 6);
      }
  }
  // the net: how near the border between two cells of ice is
  const K = 7, pts = Array.from({ length: K * K }, () => [r(), r()] as const);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * K, v = (y / n) * K, cu = Math.floor(u), cv = Math.floor(v);
      let a = 9, b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = pts[((cv + j + K) % K) * K + ((cu + i + K) % K)]!, d = Math.hypot(cu + i + p[0] - u, cv + j + p[1] - v);
          if (d < a) (b = a), (a = d);
          else if (d < b) b = d;
        }
      C[y * n + x] = Math.max(0, 1 - (b - a) * 9);
    }
  const px = new Uint16Array(n * n * 4), at = (x: number, y: number): number => H[((y + n) % n) * n + ((x + n) % n)]!, byte = (v: number): number => THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(1, v))); // half floats: eight bits show as rings on a dark wall
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, k = 6;
      px[i] = byte(0.5 - (at(x + 1, y) - at(x - 1, y)) * k);
      px[i + 1] = byte(0.5 - (at(x, y + 1) - at(x, y - 1)) * k);
      px[i + 2] = byte(at(x, y) * 0.95);
      px[i + 3] = byte(C[y * n + x]!);
    }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Uniforms and functions for a fragment shader. p: a point, n: its normal, both in the world. */
export const LIGHT_GLSL = `
  uniform sampler2D uTile; uniform float uT, uLamp, uWon, uIceK; uniform vec3 uSpill, uStar, uDeep, uEarth, uSun, uSunDir, uLampAt, uLampDir, uGold, uMood;
  uniform vec4 uFrom[${BEAMS}], uWay[${BEAMS}], uPool[${POOLS}], uBall[${BALLS}], uFoot[3], uIce;
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // how much of a light at q a ball lets past to p, with a soft edge
  float past(vec3 p, vec3 q){
    float k = 1.; vec3 d = q - p; float l = length(d); d /= l;
    for (int i = 0; i < ${BALLS}; i++) {
      vec3 o = uBall[i].xyz - p; float t = dot(o, d), r = uBall[i].w;
      if (t > .02 && t < l && dot(o, o) > r * r * .98) k *= smoothstep(-.12, .20, (length(o - d * t) - r) / (.6 + .35 * t) );
    }
    return k;
  }
  /** his lamp: warm, bright in the middle, soft at the edge; a little of it spills round his feet */
  float lampAt(vec3 p, vec3 n){
    vec3 d = p - uLampAt; float l = length(d); d /= max(l, .01);
    float c = dot(d, uLampDir), cone = smoothstep(.80, .985, c);
    float far = 1. - smoothstep(13., 27., l), near = smoothstep(.2, 1.4, l);
    float k = cone * (.55 + .9 * smoothstep(.95, .999, c)) * 7.5 / (2.2 + .16 * l * l) * far * near;
    k += .55 / (1. + l * l * .8) * smoothstep(-.6, .7, c);
    if (k * uLamp < .003) return 0.;
    return uLamp * k * max(0., dot(n, -d) * .8 + .2) * mix(1., past(p, uLampAt), smoothstep(1., 3., l));
  }
  /** a square of sunlight, soft at its edges: 0..1 across one beam */
  float inBeam(int i, vec3 p, float soft){
    vec3 d = p - uFrom[i].xyz, w = uWay[i].xyz; float t = dot(d, w);
    if (t < 0. || t > uWay[i].w + 1.6) return 0.;
    vec3 s = normalize(cross(w, vec3(0., 1., 0.))), u = cross(s, w);
    vec2 q = abs(vec2(dot(d, s), dot(d, u))); float e = .10 + .014 * t + soft;
    return uFrom[i].w * (1. - smoothstep(.70 - e, .70 + e, q.x)) * (1. - smoothstep(.70 - e, .70 + e, q.y));
  }
  /** direct light of the beams on a face */
  float beamsAt(vec3 p, vec3 n){
    float k = 0.;
    for (int i = 0; i < ${BEAMS}; i++) if (uFrom[i].w > .001) k += inBeam(i, p, 0.) * (.25 + .75 * max(0., dot(n, -uWay[i].xyz)));
    return k;
  }
  /** the gold on the ground along under a beam that can be seen */
  float spillAt(vec3 p){
    float k = 0.;
    for (int i = 0; i < ${BEAMS}; i++) if (uSpill[i] * uFrom[i].w > .001) {
      vec3 d = p - uFrom[i].xyz, w = uWay[i].xyz; float t = dot(d.xz, w.xz) / max(dot(w.xz, w.xz), .01), up = uFrom[i].y + w.y * t - p.y;
      if (t < -.5 || t > uWay[i].w + 1.) continue;
      float side = abs(d.x * w.z - d.z * w.x);
      k += uSpill[i] * exp(-side * side * .9) * exp(-max(0., up - .9) * .9) * smoothstep(-.5, .8, t) * smoothstep(1., -.6, t - uWay[i].w);
    }
    return k;
  }
  /** and what the lit places throw back into the dark */
  float backAt(vec3 p, vec3 n){
    float k = 0.;
    for (int i = 0; i < ${POOLS}; i++) if (uPool[i].w > .001) {
      vec3 d = uPool[i].xyz - p; float l2 = dot(d, d);
      k += uPool[i].w * (.35 + .65 * max(0., dot(n, d) / sqrt(l2 + .01))) / (1.2 + .55 * l2);
    }
    return k;
  }
  /** the cool light that wells up out of the ice: a front that runs outward, then stays */
  vec3 iceAt(vec3 p, vec3 n){
    if (uIceK < .001) return vec3(0.);
    vec3 d = uIce.xyz - p; float l = length(d), reach = 1. - smoothstep(uIce.w * .55, uIce.w + .01, l), rim = (l - uIce.w * .93) * .55, edge = exp(-rim * rim);
    float k = uIceK * reach * (.30 + .70 * max(0., dot(n, d / max(l, .01)))) * 13. / (6. + l * l * .42);
    return mix(vec3(.55, .86, 1.15), vec3(.62, .52, 1.05), smoothstep(5., 20., l)) * k + vec3(1., .78, .50) * edge * uIceK * .10 / (1. + l * .06);
  }`;
