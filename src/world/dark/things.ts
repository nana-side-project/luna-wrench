// What stands on the dark floor: rocks, the mirrors on their posts, the plates that answer a lamp, the old ice in its pit.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/math';
import { col, glowSprite } from '../../core/three-helpers';
import { tier } from '../../render/quality';
import { heightAt } from '../terrain';
import { F, FLOOR_Y, ICE, MIRROR, PLATES, RAMP_FOOT, RAMP_TOP, ROCKS, floorR } from './plan';
import { RAMP } from '../../areas/south';
import { darkMaterial } from './ground';
import { LIGHT_GLSL, U } from './shade';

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
function rocks(): THREE.Object3D[] {
  const mat = darkMaterial(true), big = ROCKS.map((k, i) => {
    const g = stone(11 + i * 7, i ? 9 : 16, 14);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(k.x, k.y + k.h * 0.36, k.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.9 + 0.4), new THREE.Vector3(k.r * 1.02, k.h * 0.66, k.r * 0.98)));
    return g;
  });
  if (big[1]) split(big[1]);
  const all = new THREE.Mesh(mergeGeometries(big), mat);
  // small ones: thick at the foot of the wall, some over the floor, none where he walks from thing to thing
  const N = Math.round(420 * (0.35 + 0.65 * tier.density)), EDGE = 110, small = new THREE.InstancedMesh(broken(stone(5, 2, 9)), mat, N + EDGE), r = mulberry32(31), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0;
  for (let t = 0; n < N && t < 9000; t++) {
    const a = r() * 6.283, edge = r() < 0.72, rf = floorR(a), k = edge ? rf * (0.9 + 0.13 * r()) : rf * 0.88 * Math.sqrt(r()), size = edge ? 0.12 + 0.75 * r() ** 4 : 0.05 + 0.22 * r() ** 3;
    const p = F.L(Math.sin(a) * k, Math.cos(a) * k), y = heightAt(p.x, p.z);
    if (y > FLOOR_Y + 2.2 || y < FLOOR_Y - 0.4) continue;
    if (Math.hypot(p.x - F.L(-19, 5).x, p.z - F.L(-19, 5).z) < 4.5) continue;
    if ([MIRROR.near, MIRROR.far, ...PLATES].some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.6 + size)) continue;
    m.compose(new THREE.Vector3(p.x, y + size * 0.2, p.z), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(size * (0.8 + 0.5 * r()), size * (0.6 + 0.4 * r()), size));
    small.setMatrixAt(n++, m);
  }
  // a row of knee-high stones along the open side of the way down, and rubble below its edge
  const dx = RAMP_FOOT.x - RAMP_TOP.x, dz = RAMP_FOOT.z - RAMP_TOP.z, l = Math.hypot(dx, dz), sx = -dz / l, sz = dx / l, inward = Math.sign((F.L(0, 0).x - RAMP_TOP.x) * sx + (F.L(0, 0).z - RAMP_TOP.z) * sz);
  for (let t = 0.10; t < 0.96 && n < N + EDGE; t += 0.0085) {
    const low = r() < 0.4, off = inward * (RAMP.halfW + (low ? 0.7 + 0.9 * r() : 0.02 + 0.25 * r())), x = RAMP_TOP.x + dx * t + sx * off, z = RAMP_TOP.z + dz * t + sz * off, size = low ? 0.35 + 0.45 * r() : 0.17 + 0.2 * r();
    m.compose(new THREE.Vector3(x, heightAt(x, z) + size * 0.22, z), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(size * 1.25, size * (0.8 + 0.4 * r()), size * 1.1));
    small.setMatrixAt(n++, m);
  }
  small.count = n;
  return [all, small];
}
/** The split boulder in the east: a cleft down its middle. */
function split(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute, c = ROCKS[1];
  for (let i = 0; i < p.count; i++) {
    const d = (p.getX(i) - c.x) / 0.34, up = Math.max(0, (p.getY(i) - c.y) / c.h);
    p.setY(i, p.getY(i) - 0.95 * up * Math.exp(-d * d));
  }
  g.computeVertexNormals();
}

/* ---------- the mirrors ---------- */
export interface Mirror {
  /** at the foot of its post; turn it with `aim` */
  root: THREE.Group;
  /** the plate, turning about its middle */
  plate: THREE.Group;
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
        float h = smoothstep(${(FLOOR_Y + 6).toFixed(1)}, ${(FLOOR_Y + 15).toFixed(1)}, vP.y);
        vec3 warm = vec3(1., .80, .58) * lamp + uGold * (beam * 6. + backAt(vP, n) + spillAt(vP)) + uSun * h * (max(0., dot(n, uSunDir)) * 5. + .1);
        vec3 c = uTint * (uStar * (1.2 + 2.6 * max(n.y, 0.)) + warm + iceAt(vP, n));
        vec3 hl = normalize(normalize(uLampAt - vP) + e);
        c += uShine * (vec3(1., .85, .65) * uLamp * pow(max(dot(n, hl), 0.), 40.) * smoothstep(20., 3., length(uLampAt - vP)) + uStar * 5. * pow(clamp(1. - dot(n, e), 0., 1.), 3.));
        c = mix(c, uDeep, 1. - exp(-d * .011));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
const S = MIRROR.half;
function mirror(iron: THREE.Material, post: number): Mirror {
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
        // the sun in it: gold all over, white where it looks at you; the rim of the glass stays darker, so that it stays a thing
        float edge = smoothstep(0., .10, min(min(vQ.x, 1. - vQ.x), min(vQ.y, 1. - vQ.y)));
        float to = 0.; for (int i = 0; i < 3; i++) to = max(to, uFrom[i].w * step(length(uFrom[i].xyz - vP), 1.2) * max(dot(e, uWay[i].xyz), 0.));
        c = mix(c, uGold * (1.5 + 1.1 * dust + 9. * pow(to, 24.)), uLit * edge * (.62 + .38 * dust) * (1. - uFaceK * .97));
        c += (uStar * 2. + uGold * uLit * .8 + vec3(1., .8, .6) * lampAt(vP, n) * .25) * (dust * .22 + scratch * .16) * (1. - .75 * uFaceK);
        c = mix(c, uDeep, 1. - exp(-d * .008));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  plate.add(glass);
  plate.position.y = post;
  root.add(plate);
  return { root, plate, lit, face };
}

/* ---------- the plates ---------- */
export interface Plate {
  root: THREE.Group;
  /** how much light it sends back just now, and what stays with it once it is found */
  shine: { value: number };
  kept: { value: number };
}
/** A broad arrow head, its tip along +x of the plate. */
function arrow(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.46, 0);
  s.lineTo(0.06, 0.3);
  s.lineTo(0.06, 0.15);
  s.lineTo(-0.4, 0.15);
  s.lineTo(-0.4, -0.15);
  s.lineTo(0.06, -0.15);
  s.lineTo(0.06, -0.3);
  s.closePath();
  return s;
}
function plate(iron: THREE.Material, to: number): Plate {
  const root = new THREE.Group(), shine = { value: 0 }, kept = { value: 0 };
  root.rotation.y = to - Math.PI / 2; // +x along the way
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.62, 8).translate(0, -0.3, 0), iron));
  const body = new THREE.ExtrudeGeometry(arrow(), { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -0.025);
  // it lies back a little, so that its face can be read from where he stands, whichever side he comes from
  body.rotateX(-0.95).translate(0, 0.08, 0);
  root.add(new THREE.Mesh(body, new THREE.ShaderMaterial({
    uniforms: { ...U, uShine: shine, uKept: kept },
    vertexShader: 'varying vec3 vP, vN; varying vec2 vQ; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vQ = position.xy; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; varying vec2 vQ; uniform float uShine, uKept; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN); vec2 q = vQ * 30.; q.x += .5 * mod(floor(q.y), 2.);
        float cell = smoothstep(.55, .2, length(fract(q) - .5)), tip = smoothstep(-.4, .46, vQ.x);
        float run = .5 + .5 * sin(vQ.x * 8. - uT * 2.6); // the glow walks towards the tip
        vec3 c = vec3(.10, .12, .16) * (uStar * 4. + vec3(1., .8, .6) * lampAt(vP, n) + iceAt(vP, n) + uGold * backAt(vP, n));
        c += vec3(1., .72, .42) * uShine * (.5 + cell) * (1.1 + 1.6 * tip) + mix(vec3(.36, .52, 1.), vec3(1., .74, .46), .55) * uKept * (.16 + .30 * cell) * (.45 + .55 * run) * (.5 + tip);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  // to whoever lights it, it is a small star
  const flare = glowSprite('#ffd9a6', 1, 0);
  flare.position.y = 0.12;
  flare.onBeforeRender = () => {
    const k = Math.min(2, shine.value) + 0.16 * kept.value;
    flare.material.opacity = Math.min(0.9, 0.55 * k);
    flare.scale.setScalar(0.5 + 1.5 * Math.min(1.6, k));
  };
  root.add(flare);
  return { root, shine, kept };
}

/* ---------- the old ice ---------- */
/** Long clear crystals that stand out of the pit, all leaning from its middle; and frost flowers round it and in the cold pocket. */
function ice(): THREE.Object3D[] {
  const r = mulberry32(8), long: THREE.BufferGeometry[] = [], prism = (h: number, w: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(w * 0.72, w, h, 6, 1).translate(0, h / 2, 0), tip = new THREE.ConeGeometry(w * 0.72, w * 1.5, 6, 1).translate(0, h + w * 0.75, 0);
    return mergeGeometries([g.toNonIndexed(), tip.toNonIndexed()]);
  };
  const Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, k = i < 9 ? 0.9 * r() : 0.7 + 2.5 * r() ** 0.8, out = k * 0.28 + 0.15 * r(), h = (i < 9 ? 3.6 + 1.5 * r() : (3.6 - 0.85 * k) * (0.5 + 0.5 * r())), w = 0.10 + 0.17 * r() * (i < 9 ? 1.5 : 1);
    const x = ICE.x + Math.sin(a) * k, z = ICE.z + Math.cos(a) * k, y = heightAt(x, z) - 0.25;
    q.setFromUnitVectors(Y, dir.set(Math.sin(a) * out, 1, Math.cos(a) * out).normalize());
    long.push(prism(Math.max(0.4, h), w).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1))));
  }
  const crystals = new THREE.Mesh(mergeGeometries(long), iceMaterial());
  // frost flowers: small fans of thin blades
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.BufferGeometry(), a = (i / 5) * 6.283, s = Math.sin(a), c = Math.cos(a), w = 0.045, h = 0.13 + 0.07 * (i % 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute([s * 0.02, 0, c * 0.02, s * 0.30 + c * w, h * 0.62, c * 0.30 - s * w, s * 0.42, h, c * 0.42, s * 0.02, 0, c * 0.02, s * 0.42, h, c * 0.42, s * 0.30 - c * w, h * 0.62, c * 0.30 + s * w], 3));
    blades.push(g);
  }
  const fan = mergeGeometries(blades);
  fan.computeVertexNormals();
  const N = Math.round(900 * (0.4 + 0.6 * tier.density)), flowers = new THREE.InstancedMesh(fan, iceMaterial(true), N), m = new THREE.Matrix4(), e = new THREE.Euler(), pocket = F.L(-2, 8);
  let n = 0;
  for (let t = 0; n < N && t < 9000; t++) {
    const a = r() * 6.283, spot = r(), k = spot < 0.55 ? 3.7 + 4.5 * r() ** 1.6 : spot < 0.8 ? 3.4 * Math.sqrt(r()) : -1;
    const p = k < 0 ? F.L(Math.sin(a) * 20 * Math.sqrt(r()), Math.cos(a) * 13.6 * Math.sqrt(r())) : { x: (spot < 0.55 ? ICE.x : pocket.x) + Math.sin(a) * k, z: (spot < 0.55 ? ICE.z : pocket.z) + Math.cos(a) * k };
    const l = F.toLocal(p), y = heightAt(p.x, p.z);
    if (Math.hypot(l.u / 21, l.v / 14.2) > 1 || y < FLOOR_Y - 0.5 || y > FLOOR_Y + 0.8 || ROCKS.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r)) continue;
    const s = (k < 0 ? 0.16 : 0.24) + 0.5 * r() ** 3;
    flowers.setMatrixAt(n++, m.compose(new THREE.Vector3(p.x, y - 0.02, p.z), q.setFromEuler(e.set(0.2 * r(), r() * 6.283, 0.2 * r())), new THREE.Vector3(s, s, s)));
  }
  flowers.count = n;
  return [crystals, flowers];
}
/** Ice: dark and clear with bright edges; the light that reaches it runs through all of it. */
function iceMaterial(flower = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: flower ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: U,
    vertexShader: `varying vec3 vP, vN; varying float vH; void main(){
      ${flower ? 'mat4 m = modelMatrix * instanceMatrix; vH = position.y * 2.;' : `mat4 m = modelMatrix; vH = clamp((position.y - ${(FLOOR_Y - 3).toFixed(1)}) / 5., 0., 1.);`}
      vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP, vN; varying float vH; ${LIGHT_GLSL}
      void main(){
        vec3 n = normalize(vN), e = normalize(cameraPosition - vP); if (dot(n, e) < 0.) n = -n;
        float rim = pow(clamp(1. - dot(n, e), 0., 1.), 2.2), d = length(cameraPosition - vP), crack = texture2D(uTile, vec2(dot(vP.xz, vec2(.31, .22)), vP.y * .24)).a;
        vec3 star = uStar * vec3(.9, 1.02, 1.15), lamp = vec3(1., .84, .64) * lampAt(vP, n);
        float beam = beamsAt(vP, n), back = backAt(vP, n) + spillAt(vP);
        vec3 c = (vec3(.10, .16, .30) * star * (3. + 5. * max(n.y, 0.)) + star * rim * 4. * (.3 + .7 * vH)) * (${flower ? '.45' : '.6'} + .7 * uWon);
        c += vec3(.60, .72, .85) * (lamp * (.35 + .8 * rim) + uGold * (beam * 5. + back)) + crack * .10 * (star * 6. + lamp);
        // lit from within
        float in_ = uIceK * smoothstep(0., 1., uIce.w * .5) * ${flower ? '.10' : '1.'};
        c += in_ * (mix(vec3(.10, .34, .75), vec3(.55, 1.05, 1.25), vH) * (.42 + 1.0 * rim + .5 * crack) + vec3(1., .74, .42) * pow(vH, 3.) * .5 * max(0., .4 + n.x));
        c += vec3(.62, .74, .95) * iceAt(vP, ${flower ? 'vec3(0., 1., 0.)' : 'n'}) * ${flower ? '.55' : '.12'};
        c = mix(c, uDeep, 1. - exp(-d * .010));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/* ---------- all of it ---------- */
export function darkThings(): { group: THREE.Group; mirrors: { rim: Mirror; near: Mirror; far: Mirror }; plates: Plate[]; still: THREE.Object3D[] } {
  const group = new THREE.Group(), iron = ironMaterial('#7d808a', 0.35), post = (m: { x: number; y: number; z: number }): number => m.y - heightAt(m.x, m.z);
  const make = (m: { x: number; y: number; z: number }): Mirror => {
    const o = mirror(iron, post(m));
    o.root.position.set(m.x, heightAt(m.x, m.z), m.z);
    group.add(o.root);
    return o;
  };
  const mirrors = { rim: make(MIRROR.rim), near: make(MIRROR.near), far: make(MIRROR.far) };
  const plates = PLATES.map((p) => {
    const o = plate(iron, p.to);
    o.root.position.set(p.x, p.y, p.z);
    group.add(o.root);
    return o;
  });
  const still = [...rocks(), ...ice()];
  group.add(...still);
  return { group, mirrors, plates, still };
}
