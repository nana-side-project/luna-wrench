// The relay of chapter 2: a mast on three legs with three small ears, one over the other (ship, far, valley), each with a lamp; what runs out from it when it
// stands (three lines of light and the points where they end); and any other small point of light of the south. Three draw calls, no light
// of its own. Who carries it, where it stands and what it sees is the caller's to say (chapters/ch2/south/relay.ts).
import * as THREE from 'three';
import { RELAY } from '../config/relay';
import { HUE, box, hardwareMat, merge, paint, ring, rod } from '../core/hardware';
import { rigid, rigidDepth } from '../render/rigid';
import { scene } from '../render/renderer';

/** m over its foot: the hub its legs hang on, its ears (ship, valley, far), the lamp on its top. Its ears are round RELAY.head. */
const HUB = 0.9, FOOT = 0.44, EAR = [1.8, 1.2, 1.5] as const, TOP = 2.02, DISH = 0.17;
const LEG = Math.hypot(HUB, FOOT), OPEN = Math.atan2(FOOT, HUB);

/** All of one piece hangs on one bone. */
function on(bone: number, ...g: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  for (const q of g) {
    const n = q.getAttribute('position').count, a = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) a[i * 4] = bone;
    q.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(a, 4));
  }
  return g;
}
/** What throws its shadow, and what lies so close to that that its own shadow is not seen. */
interface Piece { solid: THREE.BufferGeometry[]; fine: THREE.BufferGeometry[] }
/** A shallow bowl that opens along +z, its back at the origin. */
function dish(): Piece {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 5; i++) p.push(new THREE.Vector2((DISH * i) / 5, 0.07 * (i / 5) ** 2 + 0.03));
  const face = paint(new THREE.LatheGeometry(p, 18).rotateX(Math.PI / 2), HUE.cream, 1), back = paint(new THREE.LatheGeometry(p.map((v) => new THREE.Vector2(v.x, v.y - 0.012)).reverse(), 18).rotateX(Math.PI / 2), HUE.orange);
  return { solid: [back, rod(0.008, 0.13, HUE.steel, 0, 0, 0.09, Math.PI / 2, 0, 5, 1)], fine: [face, ring(DISH, 0.012, HUE.dark, 0, 0, 0.1, 0, 0, 18), paint(new THREE.SphereGeometry(0.024, 8, 6).translate(0, 0, 0.16), HUE.copper), rod(0.03, 0.06, HUE.dark, 0, 0, 0.01, Math.PI / 2, 0, 7, 1)] };
}
function build(): { geo: THREE.BufferGeometry; casts: number } {
  const g: THREE.BufferGeometry[] = [], fine: THREE.BufferGeometry[] = [];
  // 0: the mast with its hub, its small pack, and a collar for every ear
  g.push(...on(0,
    rod(0.03, 0.62, HUE.steel, 0, HUB + 0.2, 0, 0, 0, 9, 1), rod(0.021, TOP - HUB - 0.36, HUE.cream, 0, (TOP + HUB + 0.36) / 2 - 0.02, 0, 0, 0, 8, 1),
    rod(0.075, 0.1, HUE.dark, 0, HUB, 0, 0, 0, 12, 1), box(0.15, 0.17, 0.1, HUE.orange, 0, HUB + 0.17, -0.07), paint(new THREE.SphereGeometry(0.05, 12, 8).translate(0, TOP, 0), '#f2ead8', 1),
  ));
  fine.push(...on(0,
    ring(0.077, 0.014, HUE.orange, 0, HUB + 0.045, 0), box(0.156, 0.03, 0.106, HUE.cream, 0, HUB + 0.2, -0.07), box(0.07, 0.022, 0.02, HUE.dark, 0, HUB + 0.13, -0.125),
    ...EAR.flatMap((y) => [rod(0.042, 0.07, HUE.dark, 0, y, 0, 0, 0, 10, 1), ring(0.043, 0.009, HUE.copper, 0, y + 0.036, 0)]),
    rod(0.034, 0.05, HUE.dark, 0, TOP - 0.06, 0, 0, 0, 10, 1),
  ));
  // 1..3: its legs, hanging straight down from their hinge
  for (let i = 0; i < 3; i++) g.push(...on(1 + i, rod(0.024, LEG * 0.56, HUE.orange, 0, -LEG * 0.28, 0, 0, 0, 7, 1), rod(0.016, LEG * 0.5, HUE.steel, 0, -LEG * 0.74, 0, 0, 0, 6, 1), rod(0.045, 0.025, HUE.dark, 0, -LEG + 0.01, 0, 0, 0, 9, 1), box(0.05, 0.035, 0.05, HUE.dark, 0, -LEG * 0.55, 0)));
  // 4..6: its ears
  for (let i = 0; i < 3; i++) {
    const d = dish();
    g.push(...on(4 + i, ...d.solid));
    fine.push(...on(4 + i, ...d.fine));
  }
  const geo = merge([...g, ...fine]), casts = g.reduce((n, q) => n + q.getAttribute('position').count, 0);
  for (const q of [...g, ...fine]) q.dispose();
  return { geo, casts };
}

/* ---------- small lights: round, always towards the eye ---------- */
const MOTES = 12;
/** 0..2 the lamps, 3 its top, 4..6 where a line ends, 7 anything far off that glints (as large as asked for, on the screen), 8..11 free. */
export type Mote = number;
export const GLINT: Mote = 7;
const moteMat = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uH: { value: 390 } },
    vertexShader: `attribute vec4 aAt; attribute vec4 aHue; attribute vec2 aKind; varying vec2 vQ; varying vec4 vHue; varying float vRay; void main(){
      vec4 c = viewMatrix * vec4(aAt.xyz, 1.); float d = -c.z, r = max(aAt.w, aKind.x * d / projectionMatrix[1][1]);
      c.xyz *= 1. - min(.5, aKind.y / max(d, .1)); // it lies on what carries it, not in it
      vQ = position.xy * 2.; vHue = aHue; vRay = step(.001, aKind.x); c.xy += position.xy * 2. * r * (1. - min(.5, aKind.y / max(d, .1)));
      gl_Position = projectionMatrix * c; if (aHue.a <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vHue; varying float vRay; void main(){
      float r = min(1., length(vQ)), core = smoothstep(.24, .15, r), haze = pow(1. - r, 3.) * .75, ray = vRay * (pow(max(0., 1. - abs(vQ.y) * 14.), 2.) + pow(max(0., 1. - abs(vQ.x) * 14.), 2.)) * pow(1. - r, 2.);
      vec3 c = vHue.rgb * (core * 1.5 + haze + ray) + core * vHue.a * vec3(.55); 
      gl_FragColor = vec4(c * vHue.a, min(1., core * .9 + haze * .15) * vHue.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });

/* ---------- the lines of light ---------- */
const PIECES = 24;
function lineMesh(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const p: number[] = [], idx: number[] = [];
  for (let l = 0; l < 3; l++) for (let i = 0; i <= PIECES; i++) for (const s of [-1, 1]) {
    const n = p.length / 3;
    p.push(l, (i / PIECES) ** 1.6, s); // finer near its foot, where one stands beside it
    if (i < PIECES && s < 0) idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uA: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uB: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uK: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uC: { value: new THREE.Color(RELAY.color.line) }, uT: { value: 0 } },
    // uK: how far it has run (0..1), how much of it is seen, how long it is (m), m it is lifted on its way: a sight that just passes over a crest is not to be drawn through it
    vertexShader: `uniform vec3 uA[3], uB[3]; uniform vec4 uK[3]; varying float vS, vU; varying vec4 vK; void main(){
      int l = int(position.x + .5); vec3 a = uA[l], b = uB[l]; vK = uK[l]; vU = position.y; vS = position.z;
      vec3 p = mix(a, b, position.y); p.y += vK.w * smoothstep(1., 9., position.y * vK.z) * smoothstep(1., 9., (1. - position.y) * vK.z); vec3 e = cameraPosition - p; float d = length(e); vec3 side = cross(b - a, e); float n = length(side); side = n > 1e-4 ? side / n : vec3(0., 1., 0.);
      p += side * position.z * max(.03, d * .0042); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (vK.y <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying float vS, vU; varying vec4 vK; uniform vec3 uC; uniform float uT; void main(){
      float m = vU * vK.z, head = vK.x * vK.z, gone = step(m, head), x = clamp(1. - abs(vS), 0., 1.), thin = smoothstep(.45, .8, x), haze = x * x * .42;
      float lead = vK.x < 1. ? exp(-max(0., head - m) * .22) : 0., run = .85 + .15 * sin(m * .9 - uT * 9.);
      float a = gone * vK.y * run; vec3 c = uC * (thin * 1.25 + haze * .9) + vec3(.7) * thin * lead + uC * lead * haze * 2.;
      gl_FragColor = vec4(c * a, clamp(thin * .8 + haze * .25, 0., 1.) * a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.name = 'RelayLines';
  return m;
}

export interface Mast {
  root: THREE.SkinnedMesh;
  /** 0: folded together, 1: on its legs */
  open(k: number): void;
  /** its ear turns to a point (world), its share of the way there k; call it when the mast itself is where it belongs */
  aim(i: number, at: THREE.Vector3, k: number): void;
  /** the middle of an ear (world) */
  ear(i: number, o: THREE.Vector3): THREE.Vector3;
  /** set a light: at, m its halo reaches (or, with px, that share of the picture's height at least), colour, 0..1. near: m it comes towards the eye */
  mote(i: Mote, at: THREE.Vector3, r: number, hex: THREE.Color, k: number, px?: number, near?: number): void;
  /** a line from an ear: to its end, how far it has run, how much of it is seen */
  line(i: number, to: THREE.Vector3, run: number, k: number, lift?: number): void;
  step(t: number): void;
  dispose(): void;
}
/** A new one, in the scene, folded at the origin. */
export function makeMast(): Mast {
  const { geo, casts } = build(), bones: THREE.Bone[] = Array.from({ length: 7 }, () => new THREE.Bone());
  for (let i = 1; i < 7; i++) bones[0]!.add(bones[i]!);
  const root = new THREE.SkinnedMesh(geo, rigid(hardwareMat()));
  root.name = 'RelayMast';
  root.add(bones[0]!);
  root.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  root.customDepthMaterial = rigidDepth;
  root.castShadow = root.receiveShadow = true;
  root.onBeforeShadow = () => geo.setDrawRange(0, casts);
  root.onAfterShadow = () => geo.setDrawRange(0, Infinity);
  root.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.05, 0), 1.6);
  const turnTo = [0, 0, 0], tilt = [0, 0, 0];
  const pose = (k: number): void => {
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 + 0.5, b = bones[1 + i]!;
      b.position.set(Math.sin(a) * 0.05, HUB, Math.cos(a) * 0.05);
      b.rotation.set(0, a, 0);
      b.rotateX(-OPEN * k * (1 - 0.05 / FOOT) - 0.02);
    }
  };
  const ears = (): void => {
    for (let i = 0; i < 3; i++) {
      const b = bones[4 + i]!, y = turnTo[i]!;
      b.position.set(Math.sin(y) * 0.055, EAR[i]!, Math.cos(y) * 0.055);
      b.rotation.set(-tilt[i]!, y, 0, 'YXZ');
    }
  };
  pose(0);
  ears();

  const quad = new THREE.PlaneGeometry(1, 1), many = new THREE.InstancedBufferGeometry();
  many.index = quad.index;
  many.setAttribute('position', quad.getAttribute('position'));
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 4), 4), hue = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 4), 4), kind = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 2), 2);
  many.setAttribute('aAt', at).setAttribute('aHue', hue).setAttribute('aKind', kind);
  many.instanceCount = MOTES;
  const motes = new THREE.Mesh(many, moteMat());
  motes.frustumCulled = false;
  motes.renderOrder = 4;
  motes.name = 'RelayMotes';
  const lines = lineMesh(), u = lines.material.uniforms;
  scene.add(root, motes, lines);

  const v = new THREE.Vector3();
  return {
    root,
    open: pose,
    aim(i, p, k) {
      root.updateWorldMatrix(true, false);
      v.copy(p).applyMatrix4(inv.copy(root.matrixWorld).invert());
      const dy = v.y - EAR[i]!, y = Math.atan2(v.x, v.z), d = Math.atan2(Math.sin(y - turnTo[i]!), Math.cos(y - turnTo[i]!));
      turnTo[i]! += d * k;
      tilt[i]! += (Math.atan2(dy, Math.hypot(v.x, v.z)) - tilt[i]!) * k;
      ears();
    },
    ear: (i, o) => root.localToWorld(o.set(Math.sin(turnTo[i]!) * 0.12, EAR[i]!, Math.cos(turnTo[i]!) * 0.12)),
    mote(i, p, r, c, k, px = 0, near = 0.16) {
      at.setXYZW(i, p.x, p.y, p.z, r);
      hue.setXYZW(i, c.r, c.g, c.b, Math.max(0, k));
      kind.setXY(i, px, near);
      at.needsUpdate = hue.needsUpdate = kind.needsUpdate = true;
    },
    line(i, to, run, k, lift = 0) {
      const a = (u.uA!.value as THREE.Vector3[])[i]!;
      this.ear(i, a);
      (u.uB!.value as THREE.Vector3[])[i]!.copy(to);
      (u.uK!.value as THREE.Vector4[])[i]!.set(run, k, a.distanceTo(to), lift);
    },
    step(t) {
      u.uT!.value = t % 1000;
      lines.visible = (u.uK!.value as THREE.Vector4[]).some((k) => k.y > 0);
      motes.visible = (hue.array as Float32Array).some((a, i) => i % 4 === 3 && a > 0);
    },
    dispose() {
      for (const o of [root, motes, lines]) {
        o.removeFromParent();
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      root.skeleton.dispose();
    },
  };
}
const inv = new THREE.Matrix4();
/** Where its lamps are, over its foot (world, when it stands or hangs as `root` does). */
export const lampAt = (m: Mast, i: number, o: THREE.Vector3): THREE.Vector3 => m.root.localToWorld(o.set(0, i < 3 ? EAR[i]! + 0.075 : TOP, 0));
