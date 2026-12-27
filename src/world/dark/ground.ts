// The crater as it is seen from inside: its floor, the way down, the walls and a skirt of land beyond the rim, in one mesh of rings
// round the middle. Heights are the game's own (heightAt), so his feet stand on what is drawn; only the walls, which nobody walks
// on, are pushed outward into ledges and buttresses. What sun and open sky a point gets is worked out once, per corner.
import * as THREE from 'three';
import { smooth } from '../../core/math';
import { heightAt } from '../terrain';
import { tier } from '../../render/quality';
import { F, FLOOR_Y, RAMP_FOOT, RAMP_TOP, floorR, rimAt, rimR } from './plan';
import { LIGHT_GLSL, U } from './shade';

const COLS = tier.name === 'phone' ? 208 : 256, FLOOR = 46, WALL = 34, BAND = 10, FAR = 9;

const wave = (x: number, s: number): number => Math.sin(x * 1.7 + s) * 0.5 + Math.sin(x * 3.1 + s * 2.3) * 0.3 + Math.sin(x * 7.3 + s * 4.1) * 0.2;
/** How far the wall steps back at (a: along it in m, h: height, both m): ledges of old layers, cut by buttresses. */
function relief(a: number, h: number): number {
  const layer = h / 3.4 + 0.35 * wave(a / 16, 1), f = layer - Math.floor(layer), step = smooth(0.12, 0.42, f) - f; // a ledge, then a steep face
  return 1.15 + 1.25 * step + 0.75 * wave(a / 5.2, 2 + 0.05 * h) + 0.35 * wave(a / 2.1 + h * 0.21, 5) + 0.2 * wave(h / 0.8 + a * 0.3, 7);
}
function toRamp(x: number, z: number): number {
  const dx = RAMP_FOOT.x - RAMP_TOP.x, dz = RAMP_FOOT.z - RAMP_TOP.z, t = Math.max(0, Math.min(1, ((x - RAMP_TOP.x) * dx + (z - RAMP_TOP.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - RAMP_TOP.x - dx * t, z - RAMP_TOP.z - dz * t);
}
/** 0..1: how much of the sun a point sees, with the soft edge of its disc. */
function sunOn(x: number, y: number, z: number, sun: THREE.Vector3): number {
  const flat = Math.hypot(sun.x, sun.z), rise = sun.y / flat, dx = sun.x / flat, dz = sun.z / flat;
  let clear = 1;
  for (let d = 0.8; d < 90 && clear > 0; d *= 1.16) clear = Math.min(clear, (y + 0.25 + rise * d - heightAt(x + dx * d, z + dz * d)) / (0.03 * d + 0.35));
  return Math.max(0, clear);
}

export function groundGeometry(sun: THREE.Vector3): THREE.BufferGeometry {
  const rows = FLOOR + WALL + BAND + FAR + 1, pos = new Float32Array(rows * COLS * 3), lit = new Float32Array(rows * COLS * 3), index: number[] = [];
  const cx = F.L(0, 0).x, cz = F.L(0, 0).z;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < COLS; i++) {
      const a = ((i + 0.5 * (j & 1)) / COLS) * 2 * Math.PI, rf = floorR(a), rr = rimR(a), s = Math.sin(a), c = Math.cos(a), top = rimAt((a * 180) / Math.PI);
      let r: number, wall = 0;
      if (j <= FLOOR) r = rf * (0.004 + 0.996 * Math.pow(j / FLOOR, 0.86));
      else if (j <= FLOOR + WALL) r = rf + (rr - rf) * (wall = (j - FLOOR) / WALL);
      else if (j <= FLOOR + WALL + BAND) r = rr + 9 * ((j - FLOOR - WALL) / BAND);
      else r = rr + 9 + 120 * ((j - FLOOR - WALL - BAND) / FAR) ** 1.7;
      let x = cx + s * r, z = cz - c * r;
      const y = heightAt(x, z), h = y - FLOOR_Y, free = smooth(3.4, 6.2, toRamp(x, z)) * smooth(0, 0.06, wall) * (1 - smooth(0.9, 1, wall));
      if (free > 0) {
        const out = free * Math.max(0, relief(a * rf, h));
        x += s * out;
        z -= c * out;
      }
      const n = j * COLS + i;
      pos.set([x, y, z], n * 3);
      // open sky: the foot of a high wall sees less of it
      const open = wall > 0 ? 0.42 + 0.58 * wall : j > FLOOR ? 1 : 0.42 + 0.5 * Math.min(1, ((rf - r) / 11) ** 0.8 || 0);
      const near = sun.y > 0 && h > 9.5 ? sunOn(x, y, z, sun) : 0;
      lit.set([near, open * (j <= FLOOR ? 1 - 0.55 * smooth(0, -2.6, h) : 1), Math.min(1, Math.max(0, h / top))], n * 3);
      if (!j) continue;
      const i1 = (i + 1) % COLS, a0 = (j - 1) * COLS + i, a1 = (j - 1) * COLS + i1, b0 = n, b1 = j * COLS + i1;
      if (j & 1) index.push(a0, a1, b0, a1, b1, b0);
      else index.push(a0, b1, b0, a0, a1, b1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aLit', new THREE.BufferAttribute(lit, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * rock: things that stand on the floor. They get no soft shadow from themselves and no frost flowers.
 * Colours: under starlight everything is violet and blue; the ground's own ochre and rose only show where warm light reaches it.
 */
export function darkMaterial(rock = false): THREE.ShaderMaterial {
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
        vLit = ${rock ? 'vec3(0., .8, clamp((w.y + 13.) / 30., 0., 1.))' : 'aLit'};
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vP, vN, vLit;
      ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), toEye = cameraPosition - vP; float dist = length(toEye); vec3 e = toEye / dist;
        // the tile from above on flat ground, from the side on walls
        float flat_ = smoothstep(.45, .8, abs(n.y));
        vec3 side = normalize(vec3(-n.z, .0001, n.x));
        vec2 qa = vP.xz;
        ${rock ? 'vec2 qb = vec2(vP.x + vP.z, vP.y * 1.15) * .075, qc = qb * 4.4;' : `// round the crater in whole tiles; where the angle jumps, the other way of counting it has no jump
        float a0 = atan(vP.x - ${F.L(0, 0).x.toFixed(1)}, vP.z - ${F.L(0, 0).z.toFixed(1)}) / 6.2831853, a1 = fract(a0), az = fwidth(a0) < fwidth(a1) + .0001 ? a0 : a1;
        vec2 qb = vec2(az * 11., vP.y * .080), qc = vec2(az * 48., vP.y * .36);`}
        vec4 big = mix(texture2D(uTile, qb), texture2D(uTile, qa * .085), flat_), fine = mix(texture2D(uTile, qc + .37), texture2D(uTile, qa * .41 + .37), flat_);
        float near = 1. - smoothstep(9., 38., dist);
        vec2 b = (big.rg - .5) * 1.3 + (fine.rg - .5) * (.35 + .75 * near);
        vec3 t1 = mix(side, vec3(1., 0., 0.), flat_), t2 = mix(vec3(0., 1., 0.), vec3(0., 0., 1.), flat_);
        vec3 m = normalize(n + (t1 * b.x + t2 * b.y) * ${rock ? '.8' : 'mix(1.15, .85, flat_)'});
        float h = big.b * .7 + fine.b * .4, up = max(m.y, 0.);

        // where frost lies: hollows, level places, thick round the pit and the cold pocket
        float cold = exp(-dot(vP.xz - uIce.xz, vP.xz - uIce.xz) * .012);
        float frost = clamp(uMood.x * 1.25 + cold * .55 - h * 1.05 + .32 * (up - .6), 0., 1.) * smoothstep(.30, .85, n.y) * (1. - vLit.x);
        frost = smoothstep(.12, .62, frost);
        // black ice between it: old, clear, with a net of white cracks deep in it
        float pool = ${rock ? '0.' : 'smoothstep(.50, .40, big.b + .10 * fine.b - .10 * cold) * flat_ * uMood.y * (1. - vLit.x) * step(vLit.z, .02)'};
        frost *= 1. - pool * .85;

        vec3 ground = mix(vec3(.105, .098, .118), vec3(.24, .185, .175), h); // what it is
        ground = mix(ground, vec3(.44, .40, .43), smoothstep(.55, .95, big.b) * .35);
        vec3 ice = vec3(.66, .74, .90);
        vec3 base = mix(ground, ice, frost * .86);
        base = mix(base, vec3(.012, .02, .045), pool * .93);

        // ---- starlight, the Earth, the sun on the rim
        float sky = (.30 + .70 * up) * vLit.y;
        vec3 star = uStar * mix(vec3(1.), vec3(1.22, .86, 1.12), uMood.z * (1. - up) + uMood.z * .25);
        vec3 c = base * star * sky * 3.4;
        // a few stars are stronger than the rest: from one side blue, from the other violet, so that a black wall still has a shape
        c += base * uStar * vLit.y * (vec3(.75, 1.05, 1.35) * max(0., dot(m, vec3(-.52, .62, -.58))) + vec3(1.35, .80, 1.15) * max(0., dot(m, vec3(.66, .30, .69)))) * 3.4;
        float ground3 = smoothstep(.0, 1., vLit.z);
        c += base * uEarth * ground3 * ground3 * max(0., dot(m, normalize(vec3(.26, .34, -.93)))) * 1.25;
        c += base * uSun * vLit.x * (max(0., dot(m, uSunDir)) * 9. + .25);
        c += base * uSun * exp(-pow(clamp(1. - vLit.z, 0., 1.) * 5.5, 2.)) * .03 * (.4 + .6 * vLit.y); // a breath of it over the upper wall

        // ---- what he and the mirrors bring
        float contact = 1.;
        ${rock ? '' : `for (int i = 0; i < 3; i++) { vec3 f = vP - uFoot[i].xyz; float r = uFoot[i].w; contact *= 1. - .62 * exp(-dot(f.xz, f.xz) / (r * r) * 1.1) * (1. - smoothstep(0., .8, abs(f.y))); }
        for (int i = 0; i < ${U.uBall.value.length}; i++) { vec2 f = vP.xz - uBall[i].xz; float d = length(f) - uBall[i].w; contact *= 1. - .6 * exp(-max(d, 0.) * 1.6) * step(vP.y, uBall[i].y + 1.5); }`}
        c *= contact;
        float lamp = lampAt(vP, m), beam = beamsAt(vP, m), back = backAt(vP, m) + spillAt(vP);
        vec3 warm = vec3(1., .80, .58) * lamp * 1.5 + uGold * (beam * 7.5 + back);
        vec3 own = mix(base, mix(vec3(.40, .27, .20), vec3(.62, .47, .44), h) * (1. - .5 * pool), .55 * (1. - frost)); // its own warm colour
        c += mix(base, own, .55 + .45 * uWon) * warm * mix(contact, 1., .4);
        c += mix(base, vec3(.5, .56, .72), .35) * iceAt(vP, m);

        // ---- grains of frost that catch a light, each at its own angle
        float glint = 0.;
        if (dist < 26. && frost + pool > .02) {
          vec2 q = vP.xz * 15. + (1. - flat_) * vP.yy * 11., g = floor(q), o = fract(q) - .5;
          float k = hash(g), turn = hash(g + 7.7), w = dot(e, normalize(vec3(turn - .5, .7, hash(g + 3.1) - .5)));
          glint = smoothstep(.80, 1., k) * smoothstep(.34, .06, length(o)) * smoothstep(.90, .995, abs(sin(w * 9. + turn * 40.))) * (1. - smoothstep(12., 26., dist));
          vec3 on = uStar * 7. * sky + vec3(1., .86, .66) * lamp * 5. + uGold * (beam * 6. + back * 6.) + iceAt(vP, m) * 4.;
          c += glint * frost * on;
        }
        // ---- the sky in the black ice
        ${rock ? '' : `if (pool > .01) {
          vec3 r = reflect(-e, normalize(n + vec3(fine.r - .5, 0., fine.g - .5) * .05)); r.y = abs(r.y);
          float fres = .06 + .94 * pow(clamp(1. - dot(n, e), 0., 1.), 4.), open_ = smoothstep(.22, .62, r.y);
          vec2 q = r.xz / (r.y + .30) * 10., g = floor(q), o = fract(q) - .5 - (vec2(hash(g + 1.3), hash(g + 9.1)) - .5) * .7;
          float s = step(.62, hash(g + 4.4)), big_ = hash(g + 2.2); s *= smoothstep(.05 + .09 * big_ * big_, .01, length(o)) * (.25 + 1.9 * big_ * big_);
          vec3 mir = vec3(.75, .84, 1.1) * s * open_ * 1.9 + uStar * (.8 + 2.2 * open_);
          c += pool * (mir * (fres * .7 + .32) + big.a * .10 * (uStar * 7. * sky + warm * .5 + iceAt(vP, m)));
          // his lamp and the light of the mirrors go down into it
          vec3 hl = normalize(normalize(uLampAt - vP) + e); c += pool * vec3(1., .82, .6) * uLamp * smoothstep(-.2, .6, dot(normalize(vP - uLampAt), uLampDir)) * pow(max(dot(n, hl), 0.), 220.) * 2.2;
        }`}
        // far things sink into the deep blue, never into nothing
        c = mix(c, uDeep * (1. + .8 * vLit.z), (1. - exp(-dist * .011)) * (1. - vLit.x * .9));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
