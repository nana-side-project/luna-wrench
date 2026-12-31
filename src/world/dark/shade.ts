// How everything in the dark crater is lit. One set of numbers (U) and one piece of GLSL that the ground, the rocks, the ice and the
// motes share, so that light falls the same on all of them:
//   - starlight from above, a breath of the Earth's blue high on the south wall, the sun where it still reaches the rim
//   - his lamp, a warm cone, with soft shadows behind the rocks (worked out from spheres, no shadow map)
//   - the legs of the sun from mirror to mirror: a bright patch where one ends, and what it throws back into the dark around it
//   - the white globe, a lamp to all sides, whose shadows come from a table of what stands round it (globe.ts); and Bolt's own shadow in it
//   - the vein of clear ice, which shines inside the floor
// Light has no front and no journey here: whatever set.ts writes stands whole in the next picture.
// No light of three.js is used for these; Bolt, who has the usual materials, gets a few of his own in set.ts.
import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { ORIGIN, PLAN, ROCKS, flat, toWorld } from './plan';

const VEIN = flat(PLAN.M, PLAN.T);
export const BEAMS = 5, POOLS = 6, BALLS = ROCKS.length;
/** Starlight and the deep colour, before the player's own step of brightness (set.ts: brightness). */
export const STAR = [0.0215, 0.0285, 0.0700] as const, DEEP = [0.0040, 0.0058, 0.0205] as const;
const v4 = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(0, -1e3, 0, 0));
const v3 = (n: number): THREE.Vector3[] => Array.from({ length: n }, () => new THREE.Vector3(0, 0, 1));

/** Shared by all materials here; set.ts writes them once a frame. */
export const U = {
  uTile: { value: null as THREE.Texture | null },
  uT: { value: 0 },
  /** 0..1: seen from up on the rim. The far ice and the ways do not show from there yet: what glints is the mirror below */
  uAbove: { value: 0 },
  /** starlight: colour and strength */
  uStar: { value: new THREE.Color(...STAR) },
  /** the deep colour that far things sink into */
  uDeep: { value: new THREE.Color(...DEEP) },
  uEarth: { value: new THREE.Color(0.10, 0.22, 0.46) },
  uSun: { value: new THREE.Color(1, 0.55, 0.2) },
  /** the same sun on level ground up there: so that the sand of the rim is that of the plain he has come over (measured from one eye in both, see docs/design/dark-crater.md 1) */
  uRim: { value: new THREE.Color(0.357, 0.514, 0.728) },
  uSunDir: { value: new THREE.Vector3(0, 0.3, 1) },
  uLampAt: { value: new THREE.Vector3() },
  uLampDir: { value: new THREE.Vector3(0, 0, 1) },
  uLamp: { value: 0 },
  uGold: { value: new THREE.Color(1, 0.66, 0.31) },
  /** a beam: where it starts (w: how bright), which way (w: how far it goes) */
  uFrom: { value: v4(BEAMS) },
  uWay: { value: v4(BEAMS) },
  /** how much of each beam falls on the ground under it, once dust or a finished way shows it */
  uSpill: { value: new Array<number>(BEAMS).fill(0) },
  /** the light that a lit place throws back: where, how strong */
  uPool: { value: v4(POOLS) },
  /** the ice: how far its light has spread over the floor (m), how strong it glows */
  uIce: { value: new THREE.Vector4(0, 0, 0, 0) },
  uIceK: { value: 0 },
  /** 0..1: how much of its own colour the place has back */
  uWon: { value: 0 },
  uBall: { value: ROCKS.map((r) => { const p = toWorld({ u: r.u, v: r.v, h: r.foot + (r.top - r.foot) * 0.42 }); return new THREE.Vector4(p.x, p.y, p.z, r.r * 0.93); }) },
  /** his feet and hips on the ground: xyz, radius */
  uFoot: { value: v4(3) },
  /** frost, black ice, violet */
  uMood: { value: new THREE.Vector3(0.42, 1.2, 0.65) },
  /** the white globe: where, how bright; how its cage is turned (0..1), and how far its light carries (0 in play .. 1 at the end) */
  uGlobe: { value: new THREE.Vector4(0, -1e3, 0, 0) },
  uCage: { value: new THREE.Vector2(0, 0) },
  /** what stands round it: by direction and distance, how steeply up light still passes (r: rock and snow, g: ice) */
  uHorizon: { value: null as THREE.Texture | null },
  /** Bolt in its light: his feet, and how black his shadow is; how high his hand is */
  uHim: { value: new THREE.Vector4(0, -1e3, 0, 0) },
  uHail: { value: 0 },
  /** the clear vein: 0..1 sun in it, his lamp in it */
  uVein: { value: new THREE.Vector2(0, 0) },
  /** where light has rested the frost is gone: a map of the whole crater */
  uTrace: { value: null as THREE.Texture | null },
};

/** One tile of old ground, made here a little at a time: normal in rg, height in b, a net of fine cracks in a. */
export function* groundTile(size = 256): Generator<void, THREE.DataTexture> {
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
      if (y % 64 === 63) yield;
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
    if (i % 50 === 49) yield;
  }
  // the net: how near the border between two cells of ice is
  const K = 7, pts = Array.from({ length: K * K }, () => [r(), r()] as const);
  for (let y = 0; y < n; y++) {
    if (y % 16 === 15) yield;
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
  }
  const px = new Uint16Array(n * n * 4), at = (x: number, y: number): number => H[((y + n) % n) * n + ((x + n) % n)]!, byte = (v: number): number => THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(1, v))); // half floats: eight bits show as rings on a dark wall
  for (let y = 0; y < n; y++) {
    if (y % 32 === 31) yield;
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, k = 6;
      px[i] = byte(0.5 - (at(x + 1, y) - at(x - 1, y)) * k);
      px[i + 1] = byte(0.5 - (at(x, y + 1) - at(x, y - 1)) * k);
      px[i + 2] = byte(at(x, y) * 0.95);
      px[i + 3] = byte(C[y * n + x]!);
    }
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
  uniform sampler2D uTile, uHorizon; uniform float uT, uAbove, uLamp, uWon, uIceK, uHail, uSpill[${BEAMS}]; uniform vec2 uCage; uniform vec3 uStar, uDeep, uEarth, uSun, uRim, uSunDir, uLampAt, uLampDir, uGold, uMood;
  uniform vec4 uFrom[${BEAMS}], uWay[${BEAMS}], uPool[${POOLS}], uBall[${BALLS}], uFoot[3], uIce, uGlobe, uHim;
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
    float far = 1. - smoothstep(9., 20., l), near = smoothstep(.2, 1.4, l);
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
    return uFrom[i].w * smoothstep(i == 0 ? 4. : .3, i == 0 ? 9. : 1.1, t) * (1. - smoothstep(.70 - e, .70 + e, q.x)) * (1. - smoothstep(.70 - e, .70 + e, q.y));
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
  /** the cool light that wells up out of the flower */
  vec3 iceAt(vec3 p, vec3 n){
    if (uIceK < .001) return vec3(0.);
    vec3 d = uIce.xyz - p; float l = length(d);
    float k = uIceK * (.30 + .70 * max(0., dot(n, d / max(l, .01)))) * 13. / (9. + l * l * uIce.w);
    return mix(vec3(.55, .86, 1.15), vec3(.62, .52, 1.05), smoothstep(5., 26., l)) * k;
  }
  /** Bolt, seen from the globe, x aside and y over his feet: how far outside his outline (m) */
  float box(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .05; }
  float rod(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
  float himAt(vec2 p){
    float d = min(min(box(p, vec2(0., 1.55), vec2(.22, .13)) - .08, length(vec2(abs(p.x) - .35, p.y - 1.55)) - .10), box(p, vec2(0., .95), vec2(.24, .30)));
    vec2 q = vec2(abs(p.x), p.y); d = min(d, box(q, vec2(.17, .32), vec2(.07, .27)));
    d = min(d, rod(p, vec2(.22, 1.78), vec2(.24, 2.12), .025));
    d = min(d, rod(p, vec2(-.32, 1.15), vec2(-.46, .70), .085));
    vec2 el = mix(vec2(.45, .92), vec2(.58, 1.32), uHail), ha = mix(vec2(.47, .68), vec2(.66, 2.02), uHail);
    return min(d, min(rod(p, vec2(.32, 1.15), el, .10), min(rod(p, el, ha, .095), length(p - ha) - .15)));
  }
  /** the globe: x what comes free, y what comes through the ice */
  vec2 globeAt(vec3 p, vec3 n){
    if (uGlobe.w < .001) return vec2(0.);
    vec3 d = p - uGlobe.xyz; float l = length(d), r = max(length(d.xz), .05), a = atan(d.x, d.z) / 6.2831853, s = d.y / r;
    float k = uGlobe.w * (.22 + .78 * max(0., dot(n, -d / l))) * mix(9. / (3.4 + .22 * l * l) * (1. - smoothstep(20., 42., l)), 7. / (4.6 + .15 * l * l * (1. - .90 * smoothstep(5., 24., l))), uCage.y);
    if (k < .0004) return vec2(0.);
    vec2 h = texture2D(uHorizon, vec2(a, pow(clamp((r - .9) / 64., 0., 1.), .625))).rg;
    k *= smoothstep(h.x - .05, h.x + .04, s);
    float bar = abs(fract(a * 6. + uCage.x * 6.) - .5), free = smoothstep(h.y - .06, h.y + .06, s);
    k *= 1. - .42 * smoothstep(.055, .02, bar) * smoothstep(.3, .9, l) * smoothstep(1.6, .8, abs(s));
    if (uHim.w > .01) {
      vec2 b = uHim.xz - uGlobe.xz; float bl = max(length(b), .2); b /= bl; float t = dot(d.xz, b);
      if (t > bl) { vec3 q = d * (bl / t); vec2 c = vec2(q.z * b.x - q.x * b.y, uGlobe.y + q.y - uHim.y); float soft = .012 + .0016 * (t - bl); if (abs(c.x) < 1. && c.y < 2.4) k *= 1. - uHim.w * (1. - smoothstep(-soft, soft, himAt(c))); }
    }
    return vec2(k * free, k * (1. - free));
  }
  vec3 globeOn(vec3 p, vec3 n){ vec2 g = globeAt(p, n); return vec3(1., .80, .56) * g.x + vec3(.30, .52, .86) * g.y * .55; }`;

/** For the ground alone: the frost that is gone, and the clear vein that runs in it. */
export const TRACE_GLSL = `
  uniform sampler2D uTrace; uniform vec2 uVein;
  float traceAt(vec3 p){ return texture2D(uTrace, (p.xz - vec2(${(ORIGIN.x - 64).toFixed(1)}, ${(ORIGIN.z - 64).toFixed(1)})) / 128.).r; }
  /** clear ice in a strip, sunk into the floor: it changes what the floor is, and gives the light that runs in it */
  vec3 veinAt(vec3 p, vec4 big, inout vec3 base, inout float pool, inout float frost){
    vec2 m = vec2(${(ORIGIN.x + PLAN.M.u).toFixed(2)}, ${(ORIGIN.z - PLAN.M.v).toFixed(2)}), w = vec2(${((PLAN.T.u - PLAN.M.u) / VEIN).toFixed(5)}, ${((PLAN.M.v - PLAN.T.v) / VEIN).toFixed(5)}), d = p.xz - m;
    float t = dot(d, w), s = d.x * w.y - d.y * w.x + .35 * sin(t * .7) * smoothstep(0., 3., t) + (big.b - .5) * .9, h = p.y - (${ORIGIN.y.toFixed(1)});
    if (abs(h) > .9 || t < -21. || p.z > ${(ORIGIN.z - PLAN.ridge.v0 + 2.2).toFixed(1)}) return vec3(0.); // under the ridge it is out of sight, and does not hang on its far side
    float strip = smoothstep(.95, .70, abs(s) + .5 * smoothstep(1., -.6, t)) * step(-.8, t);
    frost *= 1. - strip; pool = max(pool, strip); base = mix(base, vec3(.010, .026, .050), strip);
    float lamp = uVein.y * smoothstep(8.5, 1., t), sun = uVein.x + lamp * .22;
    // the line itself, deep in the ice; what it lights round itself; and the net of cracks that takes it on through the whole floor
    float core = exp(-s * s * 60.), near = exp(-s * s * 2.2), l = length(d - w * clamp(t, 0., 12.)), net = big.a * big.a * exp(-l * .17) * smoothstep(20., 9., l);
    vec3 glow = (vec3(1., .86, .60) * core * 3.4 + vec3(.95, .62, .34) * near * strip * .55 + vec3(.28, .58, .95) * near * .20) * step(-.4, t);
    return sun * (glow + mix(vec3(1., .74, .46), vec3(.42, .62, 1.05), smoothstep(2., 10., l)) * net * .85) + strip * uStar * (.5 + 1.6 * big.a);
  }`;
