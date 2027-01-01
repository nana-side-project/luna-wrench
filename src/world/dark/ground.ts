// The crater as it is seen from inside, in one mesh of two kinds of net. Where he can come near (both floors, the ridge, the ways cut
// into the rock, the band on the rim) a net of small squares that has the very heights his feet stand on (plan.ts: groundAt); the high
// walls and a skirt of land beyond the rim are rings round it, pushed outward into ledges and buttresses, since nobody walks there.
// To the north that land is the plain's own shape; where the still picture of it lies over it (home.ts), it sinks out of the way.
// What sun and open sky a point gets is worked out once, per corner.
import * as THREE from 'three';
import { smooth } from '../../core/math';
import { tier } from '../../render/quality';
import { ORIGIN, PLAN, RAD, alongWay, clamp, groundAt, outside, rimAt } from './plan';
import { beyond } from './home';
import { LIGHT_GLSL, TRACE_GLSL, U } from './shade';

const P = PLAN, PHONE = tier.name === 'phone', COLS = PHONE ? 208 : 256, WALL = PHONE ? 40 : 46, FAR = 14, CELL = PHONE ? 0.66 : 0.56;

const wave = (x: number, s: number): number => Math.sin(x * 1.7 + s) * 0.5 + Math.sin(x * 3.1 + s * 2.3) * 0.3 + Math.sin(x * 7.3 + s * 4.1) * 0.2;
/** How far the wall steps back at (a: along it in m, h: height, both m): ledges of old layers, cut by buttresses. */
function relief(a: number, h: number): number {
  const layer = h / 5.6 + 0.4 * wave(a / 19, 1), f = layer - Math.floor(layer), step = smooth(0.12, 0.5, f) - f; // a ledge, then a steep face
  return 1.9 + 2.1 * step + 1.3 * wave(a / 7.5, 2 + 0.05 * h) + 0.5 * wave(a / 2.6 + h * 0.21, 5);
}
/** How deep inside the fine net a place lies (m; negative: outside it). */
function fine(u: number, v: number): number {
  const b = P.rimBand, dx = Math.max(b.u0 - u, u - b.u1), dy = Math.max(b.v0 - 1 - v, v - b.v1);
  return Math.max(2.4 - outside(P.floor, u, v), 4.6 - alongWay(P.up, u, v).d, 8.4 - alongWay(P.chute, u, v).d, 5 - Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) * -1);
}
/** m the drawn wall stands further out at a place than the plan has it: nothing where he can come, and it begins gently there. Both nets ask it, so that they are one wall where they meet. */
function outAt(u: number, v: number, h: number): { s: number; c: number; m: number } {
  const C = P.floor, x = u - C.u, y = v - C.v, rr = Math.hypot(x, y), s = x / (rr || 1), c = y / (rr || 1), a = (Math.atan2(x, y) + 2 * Math.PI) % (2 * Math.PI), rf = 1 / Math.hypot(s / C.a, c / C.b);
  const wall = (rr - rf + 0.6) / (rimAt((a * 180) / Math.PI) / Math.tan(P.wallDeg * RAD) + 0.6);
  if (wall <= 0 || wall >= 1) return { s, c, m: 0 };
  const free = smooth(0.4, -2.6, fine(u, v)) * smooth(0, 0.07, wall) * (1 - smooth(0.93, 1, wall));
  return { s, c, m: free > 0 ? free * Math.max(0, relief(a * rf, h)) : 0 };
}
/** 0..1: how much of the sun a point sees, with the soft edge of its disc. */
export function sunOn(u: number, v: number, h: number, sun: THREE.Vector3): number {
  const flat = Math.hypot(sun.x, sun.z), rise = sun.y / flat, du = sun.x / flat, dv = -sun.z / flat;
  let clear = 1;
  for (let d = 0.8; d < 90 && clear > 0; d *= 1.16) clear = Math.min(clear, (h + 0.25 + rise * d - groundAt(u + du * d, v + dv * d)) / (0.03 * d + 0.35));
  return Math.max(0, clear);
}
/** 0..1: how much of the sky it sees over everything round it. */
function openTo(u: number, v: number, h: number): number {
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const s = Math.sin((i + 0.3) * 0.7854), c = Math.cos((i + 0.3) * 0.7854);
    let k = 0;
    for (const d of [1.3, 3.5, 9, 24]) k = Math.max(k, (groundAt(u + s * d, v + c * d) - h) / d);
    sum += 1 - k / Math.sqrt(1 + k * k);
  }
  return clamp(0.16 + 0.95 * (sum / 8) ** 1.25, 0, 1);
}

/** In steps of a few milliseconds (set.ts: prepareCrater). */
export function* groundGeometry(sun: THREE.Vector3): Generator<void, THREE.BufferGeometry> {
  const pos: number[] = [], nor: number[] = [], lit: number[] = [], index: number[] = [], C = P.floor;
  const put = (u: number, v: number, h: number, sink = 0): number => {
    pos.push(ORIGIN.x + u, ORIGIN.y + h - sink, ORIGIN.z - v);
    // the sun is a hem along the rim: a lone ledge lit far below it would hang in the dark like something flying
    const rim = rimAt((Math.atan2(u - C.u, v - C.v) / RAD + 360) % 360);
    lit.push(h > 30 ? sunOn(u, v, h, sun) * smooth(30, 35, h) * smooth(rim - 5, rim - 2, h) : 0, openTo(u, v, h), clamp(h / rim, 0, 1));
    return pos.length / 3 - 1;
  };
  // ---- the small squares
  const u0 = -48, v0 = -55, nu = Math.ceil(96 / CELL), nv = Math.ceil(109 / CELL), corner = new Int32Array((nu + 1) * (nv + 1)).fill(-1);
  const at = (i: number, j: number): number => {
    const k = j * (nu + 1) + i;
    if (corner[k]! < 0) {
      const u = u0 + i * CELL, v = v0 + j * CELL, e = 0.3;
      const b = beyond(u, v), y = (u: number, v: number): number => (b.h === groundAt(u0 + i * CELL, v0 + j * CELL) ? groundAt(u, v) : beyond(u, v).h);
      const o = outAt(u, v, b.h);
      corner[k] = put(u + o.s * o.m, v + o.c * o.m, b.h);
      if (o.m > 0) { // it faces as the wall it hands over to
        const p = (u: number, v: number): [number, number, number] => { const h = groundAt(u, v), o = outAt(u, v, h); return [u + o.s * o.m, h, -(v + o.c * o.m)]; };
        const a = p(u - e, v), c = p(u + e, v), f = p(u, v - e), g = p(u, v + e), x = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const, z = [f[0] - g[0], f[1] - g[1], f[2] - g[2]] as const;
        const n = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]] as const, l = Math.hypot(...n) || 1;
        nor.push(n[0] / l, n[1] / l, n[2] / l);
        return corner[k]!;
      }
      const x = y(u - e, v) - y(u + e, v), z = y(u, v + e) - y(u, v - e), l = Math.hypot(x, 2 * e, z);
      nor.push(x / l, (2 * e) / l, z / l);
    }
    return corner[k]!;
  };
  for (let j = 0; j < nv; j++) {
    yield;
    for (let i = 0; i < nu; i++) {
      if (i === nu >> 1) yield;
      if (fine(u0 + (i + 0.5) * CELL, v0 + (j + 0.5) * CELL) < 0) continue;
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), y = (n: number): number => pos[n * 3 + 1]!;
      // cut along the diagonal that bends less: a steep face then does not become a saw
      if (Math.abs(y(a) - y(d)) < Math.abs(y(b) - y(c))) index.push(a, b, d, a, d, c);
      else index.push(a, b, c, b, d, c);
    }
  }
  // ---- the rings
  const first = pos.length / 3, rows = WALL + FAR + 1, ring: number[] = [];
  for (let j = 0; j < rows; j++) {
    yield;
    for (let i = 0; i < COLS; i++) {
      if (i === COLS >> 1) yield;
      const a = ((i + 0.5 * (j & 1)) / COLS) * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a), rf = 1 / Math.hypot(s / C.a, c / C.b), top = rimAt((a * 180) / Math.PI), high = top / Math.tan(P.wallDeg * RAD), wall = j / WALL;
      const r = wall <= 1 ? rf - 0.6 + (high + 0.6) * wall : rf + high + 9 * Math.min(1, (j - WALL) / 7) + 130 * (Math.max(0, j - WALL - 7) / 7) ** 1.7;
      let u = C.u + s * r, v = C.v + c * r;
      const { h, sunk } = beyond(u, v), deep = fine(u, v), out = outAt(u, v, h).m;
      (u += s * out), (v += c * out);
      ring.push(put(u, v, h, 1.6 * smooth(0.7, 2.2, deep) + sunk));
      nor.push(0, 1, 0);
      if (!j) continue;
      const i1 = (i + 1) % COLS, n = first + j * COLS, m = n - COLS, a0 = m + i, a1 = m + i1, b0 = n + i, b1 = n + i1;
      if (j & 1) index.push(a0, a1, b0, a1, b1, b0);
      else index.push(a0, b1, b0, a0, a1, b1);
    }
  }
  yield;
  // the squares know which way they face; the rings are asked
  const normal = new Float32Array(nor), t = [0, 0, 0, 0, 0, 0];
  for (let k = first * 3; k < normal.length; k++) normal[k] = 0;
  for (let k = 0; k < index.length; k += 3) {
    const a = index[k]!, b = index[k + 1]!, c = index[k + 2]!;
    if (a < first) continue;
    for (let x = 0; x < 3; x++) (t[x] = pos[b * 3 + x]! - pos[a * 3 + x]!), (t[x + 3] = pos[c * 3 + x]! - pos[a * 3 + x]!);
    const n = [t[1]! * t[5]! - t[2]! * t[4]!, t[2]! * t[3]! - t[0]! * t[5]!, t[0]! * t[4]! - t[1]! * t[3]!];
    for (const q of [a, b, c]) for (let x = 0; x < 3; x++) normal[q * 3 + x]! += n[x]!;
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aLit', new THREE.Float32BufferAttribute(lit, 3));
  g.setIndex(index);
  yield;
  g.normalizeNormals();
  return g;
}

/**
 * rock: things that stand on the floor. They get no soft shadow from themselves and no black ice. snow: the same, white all over.
 * Colours: under starlight everything is violet and blue; the ground's own ochre and rose only show where warm light reaches it.
 */
export function darkMaterial(kind: 'ground' | 'rock' | 'snow' = 'ground'): THREE.ShaderMaterial {
  const rock = kind !== 'ground', [a, b] = [P.slide.pts[0]!, P.slide.pts[1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = (x: number): string => x.toFixed(4);
  const sl = { ax: f(ORIGIN.x + a[0]), az: f(ORIGIN.z - a[1]), wx: f((b[0] - a[0]) / l), wz: f(-(b[1] - a[1]) / l), l: f(l), half: f(P.slide.half) };
  return new THREE.ShaderMaterial({
    uniforms: U,
    defines: rock ? { ROCK: 1 } : {},
    vertexShader: `
      ${rock ? '' : 'attribute vec3 aLit;'} varying vec3 vP, vN, vLit;
      void main(){
        #ifdef USE_INSTANCING
          mat4 m = modelMatrix * instanceMatrix;
        #else
          mat4 m = modelMatrix;
        #endif
        vec4 w = m * vec4(position, 1.);
        vP = w.xyz; vN = normalize(mat3(m) * normal);
        vLit = ${rock ? 'vec3(0., .8, clamp((w.y + 32.) / 40., 0., 1.))' : 'aLit'};
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vP, vN, vLit;
      ${LIGHT_GLSL} ${rock ? '' : TRACE_GLSL}
      void main(){
        vec3 n = normalize(vN), toEye = cameraPosition - vP; float dist = length(toEye); vec3 e = toEye / dist;
        // the tile from above on flat ground, from the side on walls
        float flat_ = smoothstep(.45, .8, abs(n.y));
        vec3 side = normalize(vec3(-n.z, .0001, n.x));
        vec2 qa = vP.xz;
vec4 big, fine;
        ${rock ? `vec2 qb = vec2(vP.x + vP.z, vP.y * 1.15) * .075;
        big = mix(texture2D(uTile, qb), texture2D(uTile, qa * .085), flat_); fine = mix(texture2D(uTile, qb * 4.4 + .37), texture2D(uTile, qa * .41 + .37), flat_);` : `// a wall is looked at from the two sides, each as much as it faces there; old layers lie flat in it
        float ns = smoothstep(.25, .75, n.z * n.z / max(n.x * n.x + n.z * n.z, .0001)), y = vP.y + .8 * sin(vP.x * .11) + .8 * sin(vP.z * .13);
        vec4 b1 = mix(texture2D(uTile, vec2(vP.z * .034, y * .080)), texture2D(uTile, vec2(vP.x * .034, y * .080)), ns), f1 = mix(texture2D(uTile, vec2(vP.z * .15, y * .36) + .37), texture2D(uTile, vec2(vP.x * .15, y * .36) + .37), ns);
        big = mix(b1, texture2D(uTile, qa * .085), flat_); fine = mix(f1, texture2D(uTile, qa * .41 + .37), flat_);`}
        // the level sand of the rim is still the plain he has come over: softer in its grain, and its shadows are brown, not blue
        float plain_ = ${rock ? '0.' : 'flat_ * smoothstep(.75, .93, vLit.z)'};
        float near = 1. - smoothstep(9., 38., dist);
        vec2 b = (big.rg - .5) * 1.3 + (fine.rg - .5) * (.35 + .75 * near);
        vec3 t1 = mix(side, vec3(1., 0., 0.), flat_), t2 = mix(vec3(0., 1., 0.), vec3(0., 0., 1.), flat_);
        vec3 m = normalize(n + (t1 * b.x + t2 * b.y) * ${rock ? '.8' : 'mix(1.15, .85, flat_) * (1. - .42 * plain_)'});
        float h = big.b * .7 + fine.b * .4, up = max(m.y, 0.);

        // where frost lies: hollows, level places, thick round the pit and the cold pocket
        // south of a line no sun ever fell: there the ground is frost and black ice, north of it grey dust; and a cold ring round the flower
        float v = ${ORIGIN.z.toFixed(1)} - vP.z, south = smoothstep(${(P.frost + 5.5).toFixed(1)}, ${(P.frost + 0.5).toFixed(1)}, v + (big.b - .5) * 14. + (fine.b - .5) * 5.) * smoothstep(.55, .12, vLit.z);
        float cold = exp(-dot(vP.xz - uIce.xz, vP.xz - uIce.xz) * .012);
        ${rock ? 'float rubbed = 0.;' : 'float rubbed = traceAt(vP) * south;'}
        float frost = clamp(uMood.x * 1.25 + cold * .55 - h * 1.05 + .32 * (up - .6), 0., 1.) * smoothstep(.30, .85, n.y) * (1. - vLit.x);
        frost = smoothstep(.12, .62, frost) * south * (1. - .93 * rubbed);${kind === 'snow' ? ' frost = .72 + .28 * h;' : ''}
        float hoar = 0., tread = 0.;
        ${rock ? '' : `// cold air has always run down through the cleft: hoar lies thick along its floor, a pale way in the dark, in and out
        { float w = 9.; ${P.cleft.pts.slice(1).map((q, i) => { const p = P.cleft.pts[i]!; return `{ vec2 a = vec2(${f(ORIGIN.x + p[0])}, ${f(ORIGIN.z - p[1])}), d = vec2(${f(q[0] - p[0])}, ${f(p[1] - q[1])}); w = min(w, length(vP.xz - a - d * clamp(dot(vP.xz - a, d) / dot(d, d), ${i ? '0.' : '-.35'}, ${i ? '1.25' : '1.'}))); }`; }).join(' ')}
          hoar = smoothstep(2.1, .9, w + (big.b - .5) * 1.6) * smoothstep(.55, .85, n.y) * step(vLit.z, .3) * (1. - .85 * uAbove); frost = max(frost, hoar * (.75 + .25 * h)); }`}
        // black ice between it: old, clear, with a net of white cracks deep in it
        float pool = ${rock ? '0.' : 'smoothstep(.50, .40, big.b + .10 * fine.b - .10 * cold) * flat_ * uMood.y * (1. - vLit.x) * step(vLit.z, .03) * south; pool = max(pool, rubbed * flat_ * step(vLit.z, .03) * .92)'};
        ${rock ? '' : `// the slope one can walk is soft dust that has come down between the crags, paler than they are
        { float w = 9.; ${P.up.pts.slice(1).map((q, i) => { const p = P.up.pts[i]!; return `{ vec2 a = vec2(${f(ORIGIN.x + p[0])}, ${f(ORIGIN.z - p[1])}), d = vec2(${f(q[0] - p[0])}, ${f(p[1] - q[1])}); w = min(w, length(vP.xz - a - d * clamp(dot(vP.xz - a, d) / dot(d, d), 0., 1.))); }`; }).join(' ')}
          tread = smoothstep(2.9, 1.5, w + (big.b - .5) * 1.4); }`}
        pool *= 1. - hoar; frost *= 1. - pool * .85;
        ${rock ? '' : `// the smooth way down into the bowl: one tongue of clear ice, bare from top to bottom, so that it never looks like steps
        { vec2 a = vec2(${sl.ax}, ${sl.az}), w = vec2(${sl.wx}, ${sl.wz}), d = vP.xz - a; float t = dot(d, w), s = abs(d.x * w.y - d.y * w.x) + (fine.b - .5) * .8, way = smoothstep(${sl.half}, ${sl.half} - .5, s) * smoothstep(-.6, .8, t) * smoothstep(${sl.l} + .8, ${sl.l} - .4, t) * step(vLit.z, .2);
          pool = max(pool, way); frost *= 1. - way; m = normalize(mix(m, n, way * .85)); }`}

        vec3 ground = mix(vec3(.105, .098, .118), vec3(.24, .185, .175), h); // what it is
        ground = mix(ground, vec3(.44, .40, .43), smoothstep(.55, .95, big.b) * .35);
        vec3 ice = vec3(.66, .74, .90); ground = mix(ground * vec3(.86, .90, 1.02), ground, south);
        vec3 base = mix(ground, ice, frost * .86);
        base = mix(base, vec3(.012, .02, .045), pool * .93);
        ${rock ? '' : 'vec3 vein = veinAt(vP, big, base, pool, frost);'}

        // ---- starlight, the Earth, the sun on the rim
        float sky = (.30 + .70 * up) * vLit.y;
        vec3 star = uStar * mix(vec3(1.), vec3(1.22, .86, 1.12), uMood.z * (1. - up) + uMood.z * .25);
        vec3 c = base * star * sky * 3.4;
        // a few stars are stronger than the rest: from one side blue, from the other violet, so that a black wall still has a shape
        c += base * uStar * vLit.y * (vec3(.75, 1.05, 1.35) * max(0., dot(m, vec3(-.52, .62, -.58))) + vec3(1.35, .80, 1.15) * max(0., dot(m, vec3(.66, .30, .69)))) * 3.4;
        float ground3 = smoothstep(.0, 1., vLit.z);
        c += base * uEarth * ground3 * ground3 * max(0., dot(m, normalize(vec3(.26, .34, -.93)))) * 1.25;
        c *= mix(vec3(1.), vec3(.80, .50, .24), plain_);
        c += base * uSun * mix(vec3(1.), uRim, plain_) * vLit.x * (max(0., dot(m, uSunDir)) * 9. + .25); // level ground as the plain up there shows it
        c += base * uSun * exp(-pow(clamp(1. - vLit.z, 0., 1.) * 5.5, 2.)) * .03 * (.4 + .6 * vLit.y); // a breath of it over the upper wall

        c += (ice * hoar * .4 + vec3(.5, .52, .6) * tread * 1.8) * uStar;
        // ---- what he and the mirrors bring
        float contact = 1.;
        ${rock ? '' : `for (int i = 0; i < 3; i++) { vec3 f = vP - uFoot[i].xyz; float r = uFoot[i].w; contact *= 1. - .62 * exp(-dot(f.xz, f.xz) / (r * r) * 1.1) * (1. - smoothstep(0., .8, abs(f.y))); }
        for (int i = 0; i < ${U.uBall.value.length}; i++) { vec2 f = vP.xz - uBall[i].xz; float d = length(f) - uBall[i].w; contact *= 1. - .6 * exp(-max(d, 0.) * 1.6) * step(vP.y, uBall[i].y + 1.5); }`}
        c *= contact;
        float lamp = lampAt(vP, m), beam = beamsAt(vP, m), back = backAt(vP, m) + spillAt(vP);
        vec3 warm = vec3(1., .80, .58) * lamp * 1.5 + uGold * (beam * 7.5 + back);
        vec3 own = mix(base, mix(vec3(.40, .27, .20), vec3(.62, .47, .44), h) * (1. - .5 * pool), .55 * (1. - frost)); // its own warm colour
        c += mix(base, own, .55 + .45 * uWon) * warm * mix(contact, 1., .4);
        c += mix(base, vec3(.5, .56, .72), .35) * iceAt(vP, m) + mix(base, own, .7) * globeOn(vP, m) * 1.5;
        ${rock ? '' : 'c += vein;'}

        // ---- grains of frost that catch a light, each at its own angle
        float glint = 0.;
        if (dist < 26. && frost + pool > .02) {
          vec2 q = vP.xz * 15. + (1. - flat_) * vP.yy * 11., g = floor(q), o = fract(q) - .5;
          float k = hash(g), turn = hash(g + 7.7), w = dot(e, normalize(vec3(turn - .5, .7, hash(g + 3.1) - .5)));
          glint = smoothstep(.80, 1., k) * smoothstep(.34, .06, length(o)) * smoothstep(.90, .995, abs(sin(w * 9. + turn * 40.))) * (1. - smoothstep(12., 26., dist));
          vec3 on = uStar * 7. * sky + vec3(1., .86, .66) * lamp * 5. + uGold * (beam * 6. + back * 6.) + iceAt(vP, m) * 4. + globeOn(vP, m) * 3.;
          c += glint * frost * on;
        }
        // ---- the sky in the black ice
        ${rock ? '' : `if (pool > .01) {
          vec3 r = reflect(-e, normalize(n + vec3(fine.r - .5, 0., fine.g - .5) * .05)); r.y = abs(r.y);
          float fres = .06 + .94 * pow(clamp(1. - dot(n, e), 0., 1.), 4.), open_ = smoothstep(.22, .62, r.y);
          vec2 q = r.xz / (r.y + .30) * 10., g = floor(q), o = fract(q) - .5 - (vec2(hash(g + 1.3), hash(g + 9.1)) - .5) * .7;
          float s = step(.62, hash(g + 4.4)), big_ = hash(g + 2.2); s *= smoothstep(.05 + .09 * big_ * big_, .01, length(o)) * (.25 + 1.9 * big_ * big_);
          vec3 mir = vec3(.75, .84, 1.1) * s * open_ * 1.9 + uStar * (.8 + 2.2 * open_);
          c += pool * (mir * (fres * .7 + .32) + big.a * .10 * (uStar * 7. * sky + warm * .5 + iceAt(vP, m) + globeOn(vP, m)));
          { vec3 toGl = uGlobe.xyz - vP; float dGl = length(toGl); c += pool * vec3(1., .82, .58) * uGlobe.w * pow(max(dot(n, normalize(toGl / dGl + e)), 0.), 160.) * 2.6 / (1. + dGl * .16) * step(.001, globeAt(vP, n).x); }
          // his lamp and the light of the mirrors go down into it
          vec3 hl = normalize(normalize(uLampAt - vP) + e); c += pool * vec3(1., .82, .6) * uLamp * smoothstep(-.2, .6, dot(normalize(vP - uLampAt), uLampDir)) * pow(max(dot(n, hl), 0.), 220.) * 2.2;
        }`}
        // far things sink into the deep blue, never into nothing
        c = mix(c, uDeep * (1. + .8 * vLit.z), (1. - exp(-dist * .0075)) * (1. - vLit.x * .9));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
