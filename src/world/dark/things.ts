// What stands in the dark crater: rocks, the three mirrors, the white globe in its cage, the flower of ice, the two ends of the clear
// vein, and the place where somebody once rested.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/math';
import { col, glowSprite } from '../../core/three-helpers';
import { tier } from '../../render/quality';
import { BLADES, DOWN, MOUTH, ORIGIN, PLAN, RAD, ROCKS, alongWay, azOf, groundAt, outside, toWorld, type Point, type Spot, type Way } from './plan';
import { darkMaterial } from './ground';
import { BEAMS, LIGHT_GLSL, U } from './shade';

/* ---------- rocks ---------- */
/** A stone with flat broken faces: a ball cut by planes, then roughened. */
function stone(seed: number, detail: number, cuts: number): THREE.BufferGeometry {
  const r = mulberry32(seed), g0 = new THREE.IcosahedronGeometry(1, detail);
  g0.deleteAttribute('uv');
  g0.deleteAttribute('normal');
  const g = mergeVertices(g0), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  const planes = Array.from({ length: cuts }, () => ({ n: new THREE.Vector3(r() * 2 - 1, r() * 1.5 - 0.6, r() * 2 - 1).normalize(), d: 0.66 + 0.24 * r() }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1.06;
    for (const c of planes) {
      const d = v.dot(c.n);
      if (d > 0.05) k = Math.min(k, c.d / d);
    }
    k += 0.04 * Math.sin(v.x * 3.1 + v.y * 4.3 + seed) * Math.sin(v.z * 5.2 - v.y * 2.7 + seed * 2) + 0.022 * Math.sin(v.x * 7.7 - v.z * 6.1 + 2 * Math.sin(v.y * 4 + seed)) + 0.012 * Math.sin(v.z * 15.1 + v.y * 11.3 + 3 * Math.sin(v.x * 5));
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
/** The same with every face flat: rubble. */
function broken(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return f;
}
const P = PLAN, W3 = (p: Point): THREE.Vector3 => { const w = toWorld(p); return new THREE.Vector3(w.x, w.y, w.z); };
const onGround = (u: number, v: number, up = 0): THREE.Vector3 => W3({ u, v, h: groundAt(u, v) + up });
/** Nothing lies where he has to stand or where something stands already. */
const taken = (u: number, v: number, pad: number): boolean =>
  [P.B, P.C, P.G, P.M].some((o) => Math.hypot(o.u - u, o.v - v) < 1.7 + pad) || ROCKS.some((o) => Math.hypot(o.u - u, o.v - v) < o.r * 0.95) || Math.hypot(P.flower.u - u, P.flower.v - v) < P.flower.r + 1.6 + pad;
function rocks(): THREE.Object3D[] {
  const mat = darkMaterial('rock'), big = ROCKS.map((k, i) => {
    const g = stone(11 + i * 7, 13, 14), h = k.top - k.foot, w = toWorld({ u: k.u, v: k.v, h: k.foot });
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.y + h * 0.38, w.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.9 + 0.4), new THREE.Vector3(k.r * 1.06, h * 0.68, k.r * 1.03)));
    return g;
  });
  const all = new THREE.Mesh(mergeGeometries(big), mat);
  // small ones: thick at the foot of every wall, a few over the floors, knee-high ones along the way up
  const N = Math.round(620 * (0.35 + 0.65 * tier.density)), EDGE = 120, small = new THREE.InstancedMesh(broken(stone(5, 2, 9)), mat, N + EDGE), r = mulberry32(31), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0;
  const lay = (u: number, v: number, size: number, deep: number): void => {
    m.compose(onGround(u, v, size * deep), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(size * (0.8 + 0.5 * r()), size * (0.6 + 0.4 * r()), size));
    small.setMatrixAt(n++, m);
  };
  for (let t = 0; n < N && t < 9000; t++) {
    const a = r() * 6.283, s = Math.sin(a), c = Math.cos(a), kind = r(), low = kind < 0.3, o = low ? P.bowl : P.floor, edge = kind < 0.75, k = edge ? 0.93 + 0.1 * r() : 0.9 * Math.sqrt(r());
    const u = o.u + s * o.a * k, v = o.v + c * o.b * k, size = edge ? 0.12 + (low ? 0.6 : 0.95) * r() ** 4 : 0.05 + 0.24 * r() ** 3, h = groundAt(u, v);
    if (h > (low ? DOWN : 0) + 0.5 + size * 0.6 || (!low && h < -0.5) || (!low && v < -9) || taken(u, v, size) || [P.slide, P.cleft, P.up, P.chute].some((w) => alongWay(w, u, v).d < w.half + size)) continue;
    lay(u, v, size, 0.2);
  }
  const side = (w: Way, gap: number, off: number): void => {
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const a = w.pts[i]!, b = w.pts[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = -(b[1] - a[1]) / l, nv = (b[0] - a[0]) / l;
      for (let t = 0.03; t < 0.97 && n < N + EDGE; t += gap / l) for (const x of [-1, 1]) {
        const u = a[0] + (b[0] - a[0]) * t + nu * x * (off + 0.3 * r()), v = a[1] + (b[1] - a[1]) * t + nv * x * (off + 0.3 * r());
        if (r() < 0.8) lay(u, v, 0.14 + 0.2 * r(), 0.25);
      }
    }
  };
  side(P.up, 1.1, P.up.half - 0.1);
  side(P.cleft, 1.6, P.cleft.half - 0.1);
  small.count = n;
  return [all, small, scratches(all)];
}
/** Five long scratches and a short one on the boulder beside the camp: five and a half days. */
function scratches(rock: THREE.Mesh): THREE.Mesh {
  const [u, v] = P.rocks.camp, az = azOf({ u, v }, P.G) + 14, s = Math.sin(az * RAD), c = Math.cos(az * RAD), ray = new THREE.Raycaster(), pos: number[] = [], w = 0.016;
  rock.updateMatrixWorld();
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.13 + (i === 5 ? 0.02 : 0), long = i === 5 ? 0.22 : 0.5, row: THREE.Vector3[] = [];
    for (let j = 0; j <= 4; j++) {
      const lean = (j / 4 - 0.5) * 0.09, from = W3({ u: u + s * 6 + c * (x + lean), v: v + c * 6 - s * (x + lean), h: groundAt(u, v) + 1.62 - long * (j / 4) });
      ray.set(from, new THREE.Vector3(-s, 0, c));
      const hit = ray.intersectObject(rock)[0];
      if (hit) row.push(hit.point.addScaledVector(ray.ray.direction, -0.012));
    }
    for (let j = 0; j + 1 < row.length; j++) {
      const a = row[j]!, b = row[j + 1]!, wa = w * (j ? 1 : 0.3), wb = w * (j + 2 < row.length ? 1 : 0.2);
      const at = (p: THREE.Vector3, k: number): number[] => [p.x + c * k, p.y, p.z + s * k];
      pos.push(...at(a, -wa), ...at(b, -wb), ...at(a, wa), ...at(a, wa), ...at(b, -wb), ...at(b, wb));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.length ? pos : [0, -99, 0, 0, -99, 0, 0, -99, 0], 3));
  const n = new Float32Array((pos.length || 9));
  for (let i = 0; i < n.length; i += 3) n.set([s, 0, -c], i);
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  const o = new THREE.Mesh(g, darkMaterial('snow'));
  (o.material as THREE.Material).side = THREE.DoubleSide;
  return o;
}

/* ---------- the mirrors ---------- */
export interface Mirror {
  /** at the foot of its post; turn it with `aim` */
  root: THREE.Group;
  /** the plate, turning about its middle */
  plate: THREE.Group;
  /** half its height (m) */
  half: number;
  /** 0..1 how much sun lies on it */
  lit: { value: number };
  /** his face in it: a small picture (set.ts draws it), and how clearly it shows */
  face: { map: { value: THREE.Texture | null }; k: { value: number }; m: { value: THREE.Matrix4 } };
}
/** The iron of posts and frames, lit like the ground, so that it stands in the same dark. */
function ironMaterial(tint: string, shine: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uTint: { value: col(tint) }, uShine: { value: shine } },
    vertexShader: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; uniform vec3 uTint; uniform float uShine; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), e = normalize(cameraPosition - vP); float d = length(cameraPosition - vP), lamp = lampAt(vP, n), beam = beamsAt(vP, n);
        float h = smoothstep(${(ORIGIN.y + 30).toFixed(1)}, ${(ORIGIN.y + 36).toFixed(1)}, vP.y);
        vec3 warm = vec3(1., .80, .58) * lamp + uGold * (beam * 6. + backAt(vP, n) + spillAt(vP)) + uSun * h * (max(0., dot(n, uSunDir)) * 5. + .1);
        vec3 c = uTint * (uStar * (1.2 + 2.6 * max(n.y, 0.)) + warm + iceAt(vP, n) + globeOn(vP, n) * 1.4);
        vec3 hl = normalize(normalize(uLampAt - vP) + e);
        c += uShine * (vec3(1., .85, .65) * uLamp * pow(max(dot(n, hl), 0.), 40.) * smoothstep(20., 3., length(uLampAt - vP)) + uStar * 5. * pow(clamp(1. - dot(n, e), 0., 1.), 3.));
        c = mix(c, uDeep, 1. - exp(-d * .008));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** S: half its height; post: m from its foot to its middle. */
function mirror(iron: THREE.Material, post: number, S: number): Mirror {
  const root = new THREE.Group(), plate = new THREE.Group(), lit = { value: 0 }, face = { map: { value: null as THREE.Texture | null }, k: { value: 0 }, m: { value: new THREE.Matrix4() } };
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0): void => void parts.push(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z)));
  add(new THREE.CylinderGeometry(0.05, 0.07, post - 0.1, 10), 0, (post - 0.1) / 2, -0.1);
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.5;
    add(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 7), Math.sin(a) * 0.3, 0.16, -0.1 + Math.cos(a) * 0.3, Math.cos(a) * 1.15, -Math.sin(a) * 1.15);
  }
  root.add(new THREE.Mesh(mergeGeometries(parts), iron));
  const frame: THREE.BufferGeometry[] = [], bar = (w: number, h: number, x: number, y: number): void => void frame.push(new THREE.BoxGeometry(w, h, 0.09).translate(x, y, -0.01));
  bar(2 * S + 0.12, 0.07, 0, S + 0.02);
  bar(2 * S + 0.12, 0.07, 0, -S - 0.02);
  bar(0.07, 2 * S, S + 0.02, 0);
  bar(0.07, 2 * S, -S - 0.02, 0);
  frame.push(new THREE.BoxGeometry(2 * S, 2 * S, 0.02).translate(0, 0, -0.045), new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12).rotateX(Math.PI / 2).translate(0, 0, -0.09));
  plate.add(new THREE.Mesh(mergeGeometries(frame), iron));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, 2 * S), new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U, uLit: lit, uFace: face.map, uFaceK: face.k, uFaceM: face.m },
    vertexShader: 'varying vec3 vP, vN; varying vec2 vQ; varying vec4 vF; uniform mat4 uFaceM; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vQ = uv; vN = normalize(mat3(modelMatrix) * normal); vF = uFaceM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; varying vec2 vQ; varying vec4 vF; uniform float uLit, uFaceK; uniform sampler2D uFace; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), e = normalize(cameraPosition - vP), r = reflect(-e, n); float d = length(cameraPosition - vP);
        float dust = texture2D(uTile, vQ * .5).b, scratch = texture2D(uTile, vQ * vec2(.7, .22) + .3).a;
        vec3 c = mix(uStar * .5, uStar * 2.4, smoothstep(-.1, .7, r.y)); // the sky it sees
        vec2 q = r.xz / (abs(r.y) + .3) * 9.; vec2 g = floor(q);
        c += vec3(.7, .8, 1.) * step(.86, hash(g)) * smoothstep(.12, .03, length(fract(q) - .5)) * smoothstep(0., .3, r.y) * .8;
        c += vec3(1., .85, .66) * uLamp * pow(max(dot(normalize(uLampAt - vP), r), 0.), 60.) * 3.;
        if (uFaceK > .001 && vF.w > 0.) { vec4 f = texture2D(uFace, vF.xy / vF.w * .5 + .5); c = mix(c, f.rgb * 1.5 + c * .15, f.a * uFaceK); }
        // the sun in it: gold all over, white where it looks at you; the rim of the glass stays darker, so that it stays a thing. Near by it is calmer: a glass that fills a
        // corner of the picture would else veil all of it
        float edge = smoothstep(0., .10, min(min(vQ.x, 1. - vQ.x), min(vQ.y, 1. - vQ.y)));
        float to = 0.; for (int i = 0; i < ${BEAMS}; i++) to = max(to, uFrom[i].w * step(length(uFrom[i].xyz - vP), 1.2) * max(dot(e, uWay[i].xyz), 0.));
        c = mix(c, uGold * ((1.5 + 1.1 * dust) * mix(.42, 1., smoothstep(2., 9., d)) + 9. * pow(to, 24.)), uLit * edge * (.62 + .38 * dust) * (1. - uFaceK * .97));
        c += (uStar * 2. + uGold * uLit * .8 + vec3(1., .8, .6) * lampAt(vP, n) * .25 + globeOn(vP, n) * .25) * (dust * .22 + scratch * .16) * (1. - .75 * uFaceK);
        c = mix(c, uDeep, 1. - exp(-d * .008));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  plate.add(glass);
  plate.position.y = post;
  root.add(plate);
  return { root, plate, half: S, lit, face };
}

/* ---------- the white globe ---------- */
export interface Lantern {
  /** the middle of the ball; its legs hang under it */
  root: THREE.Group;
  /** the cage, which turns; the legs, folded while it is carried */
  cage: THREE.Group;
  legs: THREE.Group;
  halo: THREE.Sprite;
}
/** The milk-glass cover of a ship's work light, in a light cage of six bars on three legs. */
function globe(iron: THREE.Material): Lantern {
  const root = new THREE.Group(), cage = new THREE.Group(), legs = new THREE.Group(), R = P.G.r;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R * 0.9, 24, 16), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), e = normalize(cameraPosition - vP); float f = max(dot(n, e), 0.), d = length(cameraPosition - vP);
        vec3 milk = vec3(.30, .32, .38), c = milk * (.5 + .9 * pow(1. - f, 2.)) * (uStar * (2.2 + 3. * max(n.y, 0.)) + vec3(1., .8, .58) * lampAt(vP, n) * .34 + uGold * (backAt(vP, n) + spillAt(vP)) + iceAt(vP, n));
        // a thread of old gold in its middle: a lamp, not a ball. It glints in his light, and drowns in its own
        { vec3 w = -e, o = cameraPosition - uGlobe.xyz; float b = dot(w.xz, w.xz), t = -dot(o.xz, w.xz) / max(b, .001), y = o.y + w.y * t;
          float off = length(o.xz + w.xz * t) - .012 * sin(y * 95.); c += vec3(1., .62, .26) * smoothstep(.024, .006, abs(off)) * smoothstep(.17, .13, abs(y)) * (uStar * 16. + lampAt(vP, n) * 2.6 + uGlobe.w * 2.); }
        c += uGlobe.w * mix(vec3(1.1, .74, .42), mix(vec3(1.7, .92, .36), vec3(2.6, 2.15, 1.6), smoothstep(.1, .6, uGlobe.w)), pow(f, .8)); // lit, all of it shines, its middle most
        gl_FragColor = vec4(mix(c, uDeep, 1. - exp(-d * .004)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(R * 0.55, 0.018, 6, 20).rotateX(Math.PI / 2).translate(0, R * 0.95, 0), new THREE.TorusGeometry(R * 0.55, 0.022, 6, 20).rotateX(Math.PI / 2).translate(0, -R * 0.95, 0), new THREE.TorusGeometry(R * 1.12, 0.014, 6, 28).rotateX(Math.PI / 2)];
  for (let i = 0; i < 6; i++) parts.push(new THREE.TorusGeometry(R * 1.12, 0.014, 5, 12, 2.1).rotateZ(-1.05).rotateY((i / 6) * 2 * Math.PI));
  for (const up of [0, 1]) parts.push(new THREE.SphereGeometry(R * 0.95, 18, 5, 0, 2 * Math.PI, 0, 0.86).rotateX(up * Math.PI), new THREE.CylinderGeometry(R * 0.28, R * 0.42, 0.09, 12).translate(0, (up ? -1 : 1) * (R * 0.95 + 0.01), 0)); // iron over and under it, as on every lamp
  parts.push(new THREE.TorusGeometry(0.09, 0.016, 6, 14).translate(0, R * 0.95 + 0.12, 0)); // the handle
  cage.add(new THREE.Mesh(mergeGeometries(parts), iron));
  const leg: THREE.BufferGeometry[] = [], down = P.G.h - R;
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.4;
    leg.push(new THREE.CylinderGeometry(0.022, 0.03, Math.hypot(down, 0.4), 7).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36)).setPosition(Math.sin(a) * 0.36, -R - down / 2 + 0.02, Math.cos(a) * 0.36)));
  }
  legs.add(new THREE.Mesh(mergeGeometries(leg), iron));
  const halo = glowSprite('#ffe0b0', 1, 0);
  root.add(ball, cage, legs, halo);
  return { root, cage, legs, halo };
}

/* ---------- the ice ---------- */
/** One crystal: six sides and a slanting tip. aIce: which of the things that shine (0..6 blades, 7 the vein), 0..1 how clear, 0..1 how high in it. */
const prism = (h: number, w: number, id: number, clear: number, m: THREE.Matrix4, high = 1): THREE.BufferGeometry => {
  const g = mergeGeometries([new THREE.CylinderGeometry(w * 0.74, w, h, 6, h > 6 ? 5 : 2, true).toNonIndexed(), new THREE.ConeGeometry(w * 0.74, w * 1.8, 6, 1, true).translate(0, h / 2 + w * 0.9, 0).toNonIndexed()]).translate(0, h / 2, 0);
  g.deleteAttribute('uv');
  const p = g.getAttribute('position'), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) a.set([id, clear, (p.getY(i) / (h + w * 1.8)) * high], i * 3);
  g.setAttribute('aIce', new THREE.BufferAttribute(a, 3));
  return g.applyMatrix4(m);
};
const Y = new THREE.Vector3(0, 1, 0);
const stood = (at: THREE.Vector3, lean: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(Y, lean.clone().normalize()), new THREE.Vector3(1, 1, 1));
function flower(): THREE.Object3D[] {
  const r = mulberry32(8), out: THREE.BufferGeometry[] = [];
  for (const b of BLADES) {
    const s = Math.sin(b.az * RAD), c = Math.cos(b.az * RAD), all = P.flower.top[b.i]!, tall = all > 10, n = tall ? 46 : 26;
    for (let i = 0; i < n; i++) {
      // three rows: the inner ones clear, the outer ones old and dull; in the middle of the blade they stand highest
      const row = i % 3, k = ((i + 0.5 * r()) / n) * 2 - 1, x = k * (P.flower.wide / 2 - 0.12), mid = 1 - k * k, w = (tall ? 0.24 + 0.2 * r() : 0.15 + 0.13 * r()) * (row === 1 ? 1.25 : 1), deep = (row - 1) * (tall ? 0.34 : 0.22);
      const u = b.m.u + s * (deep + (tall ? 0.25 : 0.12)) + c * x, v = b.m.v + c * (deep + (tall ? 0.25 : 0.12)) - s * x;
      const h = tall ? (row === 1 ? all * (0.42 + 0.58 * mid ** 1.5) * (0.80 + 0.2 * r()) : (5 + 9 * mid * r()) * (0.7 + 0.5 * r())) : all * (0.62 + 0.38 * mid) * (row === 1 ? 0.86 + 0.14 * r() : 0.45 + 0.4 * r());
      const lean = tall ? 0.012 * (r() - 0.5) + 0.01 * (row - 1) : 0.05 * (r() - 0.5) + 0.07 * (row - 1) + 0.03;
      out.push(prism(h, w, b.i, row === 0 ? 1 : row === 1 ? 0.72 : 0.12, stood(onGround(u, v, -0.25), new THREE.Vector3(s * lean + c * (0.07 * k), 1, -c * lean + s * (0.07 * k))), Math.min(1, h / all)));
    }
  }
  // the two ends of the clear vein: broken plates of the same clear ice that stand out of the floor, one broad face to the great mirror,
  // and a broken face in the side of the bowl
  const face = azOf(P.M, P.B) * RAD, fx = Math.sin(face), fz = -Math.cos(face), M0 = W3({ ...P.M, h: 0 });
  for (const [aside, off, wide, high, thick, lean, turn] of [[0, 0.05, 0.92, 1.3, 0.34, 0.24, 0], [-0.78, -0.12, 0.5, 0.78, 0.26, 0.34, 0.5], [0.74, -0.2, 0.44, 0.95, 0.24, 0.16, -0.42], [0.2, 0.5, 0.5, 0.34, 0.3, 0.5, 0.2], [-0.15, -0.5, 0.6, 0.62, 0.34, -0.1, 0.1]] as const) {
    const g = new THREE.CylinderGeometry(wide * 0.62, wide, high, 5, 2).toNonIndexed().scale(1, 1, thick / wide).translate(0, high / 2 - 0.12, 0), p = g.getAttribute('position'), a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + (p.getY(i) > high * 0.6 ? 0.42 * p.getX(i) * (aside < 0 ? -1 : 1) : 0)); // broken off aslant
      a.set([7, 1, 0.35 + 0.65 * Math.max(0, Math.min(1, p.getY(i) / 1.2))], i * 3);
    }
    g.deleteAttribute('uv');
    g.setAttribute('aIce', new THREE.BufferAttribute(a, 3));
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-lean, Math.atan2(fx, fz) + turn, 0, 'YXZ')).setPosition(M0.x + fx * off - fz * aside, M0.y, M0.z + fz * off + fx * aside));
    g.computeVertexNormals();
    out.push(g);
  }
  const to = azOf(P.T, { u: P.rocks.end[0], v: P.rocks.end[1] }) * RAD, way = new THREE.Vector3(Math.sin(to), 0, -Math.cos(to)), T = W3(P.T);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * 2 * Math.PI, d = i === 6 ? 0 : 0.52, q = new THREE.Quaternion().setFromUnitVectors(Y, way), at = T.clone().addScaledVector(way, i === 6 ? -3.4 : -3.6 - 0.5 * r()).add(new THREE.Vector3(-way.z * Math.cos(a) * d, Math.sin(a) * d, way.x * Math.cos(a) * d));
    const g = new THREE.CylinderGeometry(i === 6 ? 0.62 : 0.34, 0.7, 3.4, 6, 1).toNonIndexed().translate(0, 1.7, 0), p = g.getAttribute('position'), x = new Float32Array(p.count * 3);
    for (let j = 0; j < p.count; j++) x.set([7, i === 6 ? 1 : 0.5, i === 6 && p.getY(j) > 3.3 ? 1 : 0.4 * (p.getY(j) / 3.4)], j * 3);
    g.deleteAttribute('uv');
    g.setAttribute('aIce', new THREE.BufferAttribute(x, 3));
    out.push(g.applyMatrix4(new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1))));
  }
  return [new THREE.Mesh(mergeGeometries(out), iceMaterial()), snow()];
}
/** Old snow grown up between the blades and against them: closed all round but for the mouth. */
function snow(): THREE.Mesh {
  const A = 110, R = 9, pos: number[] = [], idx: number[] = [], from = MOUTH[1], to = 360 + MOUTH[0], F = P.flower;
  for (let i = 0; i <= A; i++)
    for (let j = 0; j <= R; j++) {
      const k = i / A, az = from + (to - from) * k, x = j / R, end = Math.min(1, Math.min(k, 1 - k) * 16), wob = Math.sin(az * 0.21) + 0.6 * Math.sin(az * 0.53 + 1) + 0.4 * Math.sin(az * 1.3 + x * 5);
      const r = F.r + 0.12 + 1.75 * x + 0.07 * wob, h = (F.snow + 0.24 * wob) * Math.sqrt(end) * (j === 0 ? 0 : Math.sin(Math.PI * Math.min(1, 0.30 + x * 0.72)) ** 0.7) * (j === R ? 0 : 1);
      const u = F.u + Math.sin(az * RAD) * r, v = F.v + Math.cos(az * RAD) * r, w = onGround(u, v, h - (j === 0 || j === R ? 0.3 : 0));
      pos.push(w.x, w.y, w.z);
      if (i < A && j < R) { const n = i * (R + 1) + j; idx.push(n, n + 1, n + R + 1, n + 1, n + R + 2, n + R + 1); }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const o = new THREE.Mesh(g, darkMaterial('snow'));
  (o.material as THREE.Material).side = THREE.DoubleSide;
  return o;
}
/** Frost flowers: small fans of thin blades, round the great one, in the pocket, about the camp, and here and there. */
function frost(): THREE.InstancedMesh {
  const blades: THREE.BufferGeometry[] = [], r = mulberry32(9);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.BufferGeometry(), a = (i / 5) * 6.283, s = Math.sin(a), c = Math.cos(a), w = 0.045, h = 0.13 + 0.07 * (i % 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute([s * 0.02, 0, c * 0.02, s * 0.30 + c * w, h * 0.62, c * 0.30 - s * w, s * 0.42, h, c * 0.42, s * 0.02, 0, c * 0.02, s * 0.42, h, c * 0.42, s * 0.30 - c * w, h * 0.62, c * 0.30 + s * w], 3));
    blades.push(g);
  }
  const fan = mergeGeometries(blades);
  fan.computeVertexNormals();
  const N = Math.round(1100 * (0.4 + 0.6 * tier.density)), o = new THREE.InstancedMesh(fan, iceMaterial(true), N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0;
  for (let t = 0; n < N && t < 12000; t++) {
    const a = r() * 6.283, spot = r(), at: Spot | null = spot < 0.34 ? P.flower : spot < 0.5 ? P.C : spot < 0.6 ? P.G : null, k = at === P.flower ? 6.8 + 5 * r() ** 1.6 : at === P.C ? 0.7 + 3.4 * r() : 1.3 + 4 * r();
    const u = at ? at.u + Math.sin(a) * k : -42 + 84 * r(), v = at ? at.v + Math.cos(a) * k : 3 - 52 * r(), h = groundAt(u, v);
    const level = Math.abs(h) < 0.5 && v > -9.4 && outside(P.floor, u, v) < -0.5 ? true : Math.abs(h - DOWN) < 0.5 && outside(P.bowl, u, v) < -0.5;
    if (!level || Math.hypot(u - P.flower.u, v - P.flower.v) < P.flower.r + 1.7 || ROCKS.some((x) => Math.hypot(x.u - u, x.v - v) < x.r) || Math.hypot(u - P.M.u, v - P.M.v) < 1.2) continue;
    const s = (at ? 0.26 : 0.17) + 0.55 * r() ** 3;
    o.setMatrixAt(n++, m.compose(onGround(u, v, -0.02), q.setFromEuler(e.set(0.2 * r(), r() * 6.283, 0.2 * r())), new THREE.Vector3(s, s, s)));
  }
  o.count = n;
  return o;
}
/** The snow the old mirror stands in: one heap over its post and the lowest part of its glass. It sinks away while light lies on it (set.ts scales it). */
export const HEAP = { wide: 1.15, high: 0.98 } as const;
function heap(): THREE.Mesh {
  const A = 30, R = 9, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= R; j++)
    for (let i = 0; i < A; i++) {
      const a = (i / A) * 2 * Math.PI, x = j / R, r = HEAP.wide * x * (1 + 0.10 * Math.sin(a * 2 + 0.7) + 0.06 * Math.sin(a * 5 + 2)), lump = 0.055 * Math.sin(a * 3 + x * 7) + 0.04 * Math.sin(a * 7 - x * 9 + 1);
      pos.push(Math.sin(a) * r, HEAP.high * (1 - x * x) ** 1.35 * (1 + 0.12 * Math.sin(a + 0.4) * x) + lump * Math.sin(Math.PI * x) - 0.05 * x, Math.cos(a) * r);
      if (j < R) { const n = j * A + i, m = j * A + ((i + 1) % A); idx.push(n, n + A, m, m, n + A, m + A); }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, darkMaterial('snow'));
}
/**
 * The print of a hand in the frost on the old mirror: where somebody once took hold of its right upright, three broad fingers side by
 * side, and the dark iron shows. Nobody says whose it was; when he takes hold there, his own lie in it exactly. y: its middle in the
 * plate, m. The fingers are as wide, as long and as far apart as his (art/blender/game_bolt.py: fingers).
 */
export const PRINT = { y: -0.08, finger: 0.04, long: 0.125, step: 0.046 } as const;
function print(S: number): THREE.Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(31), WIDE = 0.3, HIGH = 0.86, W = 180, H = 516, k = W / WIDE;
  c.width = W;
  c.height = H;
  // frost: it has grown in from the upright, thick there, and ends in feathers
  for (let i = 0; i < 5200; i++) {
    const y = r() * H, end = (0.34 + 0.20 * Math.sin(y * 0.021 + 1) + 0.12 * Math.sin(y * 0.067) + 0.08 * Math.sin(y * 0.19)) * Math.min(1, Math.min(y, H - y) / 70), x = r() ** 1.3 * end * 1.5;
    g.fillStyle = `rgba(${196 + 40 * r()},${212 + 30 * r()},252,${(0.10 + 0.34 * r()) * Math.max(0, 1 - x / (end * 1.5 + 0.01)) ** 0.6})`;
    g.save();
    g.translate(W - x * W, y);
    g.rotate((r() - 0.5) * 1.2);
    g.fillRect(-3 - 7 * r(), -0.8, 6 + 12 * r(), 1.2 + 1.4 * r());
    g.restore();
  }
  // the marks: the frost is gone there, and the iron under it is dark from the hand
  g.filter = 'blur(1px)';
  for (const how of ['destination-out', 'source-over'] as const) for (const n of [-1, 0, 1]) {
    g.globalCompositeOperation = how;
    g.fillStyle = how === 'source-over' ? 'rgba(14,16,26,.86)' : '#000';
    g.beginPath();
    g.roundRect(W - (PRINT.long + 0.02) * k, H / 2 + (n * PRINT.step - PRINT.finger / 2) * k + 1.5, (PRINT.long + 0.06) * k, PRINT.finger * k - 3, 9);
    g.fill();
  }
  const map = new THREE.CanvasTexture(c), o = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, HIGH), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { ...U, uMap: { value: map } },
    vertexShader: 'varying vec3 vP, vN; varying vec2 vQ; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vQ = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; varying vec2 vQ; uniform sampler2D uMap; ${LIGHT_GLSL}
      void main(){
        vec4 t = texture2D(uMap, vQ); vec3 n = normalize(vN);
        vec3 c = t.rgb * t.rgb * (uStar * 5.5 + vec3(1., .84, .66) * min(lampAt(vP, n), 1.1) * .62 + uGold * (backAt(vP, n) + spillAt(vP)) + iceAt(vP, n) + globeOn(vP, n));
        gl_FragColor = vec4(c, t.a * .95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  o.rotation.y = Math.PI; // seen from behind the glass
  o.position.set(-S - 0.055 + WIDE / 2, PRINT.y, -0.0575);
  return o;
}
/** 0..6 the blades, 7 the ends of the vein, 8 other ice. x: how much light runs through it, y: from which height up (world). */
export const GLOW = { value: Array.from({ length: 9 }, () => new THREE.Vector2(0, -1e3)) };
/** Ice: dark and clear with bright edges; the light that reaches it runs through all of it. */
function iceMaterial(small = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: small ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { ...U, uGlow: GLOW },
    vertexShader: `${small ? '' : 'attribute vec3 aIce; uniform vec2 uGlow[9];'} varying vec3 vP, vN, vI; varying vec2 vG; void main(){
      ${small ? 'mat4 m = modelMatrix * instanceMatrix; vI = vec3(8., .5, position.y * 2.); vG = vec2(0.);' : 'mat4 m = modelMatrix; vI = aIce; vG = uGlow[int(aIce.x + .5)];'}
      vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP, vN, vI; varying vec2 vG; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), e = normalize(cameraPosition - vP); if (dot(n, e) < 0.) n = -n;
        float rim = pow(clamp(1. - dot(n, e), 0., 1.), 2.2), d = length(cameraPosition - vP), clear = vI.y, high = clamp(vI.z, 0., 1.);
        vec4 t = texture2D(uTile, vec2(dot(vP.xz, vec2(.31, .22)), vP.y * .10)); float crack = t.a;
        ${small ? '' : 'float plate = step(6.5, vI.x) * step(vI.x, 7.5); if (plate > 0.) { vec4 w = texture2D(uTile, vec2(vP.x + vP.z, vP.y * 1.3) * .21); n = normalize(n + (w.rgb - .5) * .9); crack = max(crack, w.a); clear = 1.; }'}
        vec3 star = uStar * vec3(.9, 1.02, 1.15) * (1. - .8 * uAbove), lamp = vec3(1., .84, .64) * lampAt(vP, n);
        float beam = beamsAt(vP, n), back = backAt(vP, n) + spillAt(vP);
        // unlit it is black glass before the stars: a dark body with a thin bright edge
        vec3 body = mix(vec3(.16, .19, .27), vec3(.05, .09, .19), clear);
        vec3 c = body * star * (2.2 + 5. * max(n.y, 0.)) + star * rim * (${small ? '1.6' : '3.4'} + 2. * high);
        c += vec3(.60, .72, .85) * (lamp * (.30 + .8 * rim) + uGold * (beam * 3. + back) * (.5 + .5 * rim)) + crack * .10 * (star * 5. + lamp);
        c += vec3(.62, .74, .95) * iceAt(vP, ${small ? 'vec3(0., 1., 0.)' : 'n'}) * ${small ? '.55' : '.07'} + globeOn(vP, n) * ${small ? '.6' : '.10'};
        ${small ? '' : `c = mix(c, c * vec3(.42, .62, .95), plate) + plate * uStar * vec3(.5, 1.5, 3.2) * (.35 + rim) * high * (1. - uAbove); // the clear ice of the floor holds a little of the deep
        // lit from within: gold at its heart, blue at its edges, white where the ice has old cracks; a straight edge where the light does not come down
        float on = vG.x * smoothstep(vG.y - .12, vG.y + .12, vP.y);
        float heart = pow(clamp(dot(n, e), 0., 1.), 1.4), through = .30 + .70 * clear;
        float deep = smoothstep(.15, .85, texture2D(uTile, vec2(dot(vP.xz, vec2(.17, .13)) + .4, vP.y * .035)).b), low = exp(-max(0., vP.y - ${(ORIGIN.y + DOWN).toFixed(1)}) * .11);
        vec3 in_ = mix(vec3(.05, .20, .62), vec3(.26, .55, .92), high * .6 + .4 * t.b) * (.30 + 1.05 * rim) + vec3(1.45, .82, .34) * heart * (.22 + .80 * deep) * (.45 + .55 * low) + vec3(1., .88, .66) * crack * (.16 + .34 * deep);
        c += in_ * on * through * (1.15 - .15 * uWon);`}
        c = mix(c, uDeep, 1. - exp(-d * .006));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/* ---------- all of it ---------- */
export interface Things {
  group: THREE.Group;
  A: Mirror;
  B: Mirror;
  C: Mirror;
  G: Lantern;
  heap: THREE.Mesh;
}
export function darkThings(): Things {
  const group = new THREE.Group(), iron = ironMaterial('#7d808a', 0.35);
  const make = (m: Point, S: number): Mirror => {
    const o = mirror(iron, m.h - groundAt(m.u, m.v), S);
    o.root.position.copy(onGround(m.u, m.v));
    group.add(o.root);
    return o;
  };
  const A = make(P.A, 0.7), B = make(P.B, P.B.r), C = mirror(iron, P.C.h, P.C.r), G = globe(iron), hold = heap();
  hold.position.copy(onGround(P.C.u, P.C.v));
  C.plate.add(print(P.C.r));
  group.add(C.root, G.root, hold, ...rocks(), ...flower(), frost());
  return { group, A, B, C, G, heap: hold };
}
