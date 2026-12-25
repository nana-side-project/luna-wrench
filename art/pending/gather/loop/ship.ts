// What changes on the ship: 24 torn places in the hull that close one by one, and the port that catches the balls, with the lamp
// that says "now".
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/math';
import { getNode } from '../core/models';
import { col } from '../core/three-helpers';
import { emit, sparks } from '../fx/particles';
import { scene } from '../render/renderer';
import { halo } from '../world/halo';
import { rocket } from '../world/rocket';
import { PANELS } from './table';

/** Bearing (atan2(z, x)) of the stands' middle, towards where Bolt starts. */
export const FRONT = Math.atan2(-9, 8);

/* ---------- hull panels ---------- */
const spots: { p: THREE.Vector3; q: THREE.Quaternion; s: number; w: number }[] = [];
{
  const hull = getNode<THREE.Mesh>(rocket.inner, 'Rocket_Hull'), ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(), x = new THREE.Vector3(), m = new THREE.Matrix4(), r = mulberry32(5);
  rocket.outer.updateMatrixWorld(true);
  const side = hull.material as THREE.Material;
  side.side = THREE.DoubleSide;
  const base = rocket.outer.position.y;
  for (let tries = 0; spots.length < PANELS && tries < 220; tries++) {
    // mostly on the side the player comes home to, low enough to be seen up close
    const a = FRONT + (r() - 0.5) * (tries % 5 === 0 ? 6.2 : 2.7), y = base + 2.4 + r() * 5.2, dir = d.set(-Math.cos(a), 0, -Math.sin(a));
    ray.set(o.set(Math.cos(a) * 6 - (y - base) * 0.0, y, Math.sin(a) * 6), dir);
    const hit = ray.intersectObject(hull, false)[0];
    if (!hit || !hit.face || Math.hypot(hit.point.x, hit.point.z) > 2.9) continue;
    n.copy(hit.face.normal).transformDirection(hull.matrixWorld);
    if (n.dot(dir) > 0) n.negate();
    if (n.dot(dir) > -0.75 || Math.abs(n.y) > 0.55) continue;
    if (spots.some((s) => s.p.distanceTo(hit.point) < 0.8)) continue;
    x.crossVectors(up.set(0, 1, 0), n).normalize();
    up.crossVectors(n, x);
    m.makeBasis(x, up, n);
    spots.push({ p: hit.point.clone().addScaledVector(n, 0.012), q: new THREE.Quaternion().setFromRotationMatrix(m), s: 0.78 + r() * 0.3, w: r() });
  }
  side.side = THREE.FrontSide;
  spots.sort((a, b) => a.p.y + a.w * 1.4 - (b.p.y + b.w * 1.4)); // closes from the bottom up, not too neatly
}
export const panelSpots = spots.length;
/** Where a panel is missing: an opening the shape of the plate, a lip of bare metal, a rib and pipes in the dark. */
const holeMesh = (() => {
  const g: THREE.BufferGeometry[] = [], add = (w: number, h: number, x: number, y: number, z: number, lo: [number, number, number], hi = lo): void => {
    const q = new THREE.PlaneGeometry(w, h).translate(x, y, z), c = new Float32Array(16);
    for (let i = 0; i < 4; i++) c.set([...(i < 2 ? hi : lo), 1], i * 4);
    q.setAttribute('color', new THREE.BufferAttribute(c, 4));
    g.push(q);
  };
  add(0.7, 0.58, 0, 0, 0, [0.12, 0.1, 0.085], [0.05, 0.043, 0.038]);
  add(0.65, 0.53, 0, 0, 0.002, [0.03, 0.017, 0.01], [0.004, 0.004, 0.005]);
  add(0.035, 0.53, -0.12, 0, 0.004, [0.075, 0.05, 0.035], [0.012, 0.01, 0.01]);
  add(0.65, 0.028, 0, -0.1, 0.005, [0.16, 0.07, 0.025], [0.09, 0.04, 0.016]);
  add(0.65, 0.016, 0, -0.045, 0.005, [0.05, 0.045, 0.04]);
  return new THREE.InstancedMesh(mergeGeometries(g), new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), Math.max(1, spots.length));
})();
/** The new plate: a slightly domed square with bolts, bare metal and paint in turns. */
const plateMesh = (() => {
  const s = new THREE.Shape(), w = 0.36, h = 0.3, k = 0.07;
  s.moveTo(-w + k, -h).lineTo(w - k, -h).lineTo(w, -h + k).lineTo(w, h - k).lineTo(w - k, h).lineTo(-w + k, h).lineTo(-w, h - k).lineTo(-w, -h + k);
  const g: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 })];
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.push(new THREE.CylinderGeometry(0.022, 0.028, 0.02, 6).rotateX(Math.PI / 2).translate(x * 0.29, y * 0.23, 0.04).toNonIndexed());
  const m = new THREE.InstancedMesh(mergeGeometries(g), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.35 }), Math.max(1, spots.length));
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
})();
const tones = ['#c9bda6', '#c4b8a2', '#9b9a97', '#cc6a2c', '#bdb09a'].map((h) => col(h).multiplyScalar(0.8));
const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), NIL = new THREE.Matrix4().makeScale(0, 0, 0);
holeMesh.frustumCulled = plateMesh.frustumCulled = false;
scene.add(holeMesh, plateMesh);
const grow: { i: number; t: number }[] = [];
let shut = 0;
export function resetPanels(): void {
  shut = 0;
  grow.length = 0;
  spots.forEach((s, i) => {
    holeMesh.setMatrixAt(i, m4.compose(s.p, s.q, sc.set(s.s, s.s, 1)));
    plateMesh.setMatrixAt(i, NIL);
    plateMesh.setColorAt(i, tones[Math.floor(s.w * 97) % tones.length]!);
  });
  holeMesh.instanceMatrix.needsUpdate = plateMesh.instanceMatrix.needsUpdate = true;
  plateMesh.instanceColor!.needsUpdate = true;
}
resetPanels();
/** Close hole i (0..): the plate lands with a click and a few sparks. */
export function closePanel(i: number): void {
  const s = spots[i];
  if (!s) return;
  shut++;
  grow.push({ i, t: 0 });
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(s.q);
  for (let k = 0; k < 9; k++) emit(sparks, s.p.x, s.p.y, s.p.z, n.x * 1.2 + (Math.random() - 0.5) * 1.4, 0.3 + Math.random() * 0.9, n.z * 1.2 + (Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 0.6, 1.4, 0.8, 0.3);
}
const lift = new THREE.Vector3();
function stepPanels(dt: number): void {
  for (let j = grow.length - 1; j >= 0; j--) {
    const g = grow[j]!, s = spots[g.i]!;
    g.t = Math.min(1, g.t + dt / 0.35);
    const k = 1 - (1 - g.t) ** 3;
    plateMesh.setMatrixAt(g.i, m4.compose(lift.set(0, 0, 1).applyQuaternion(s.q).multiplyScalar(0.5 * (1 - k)).add(s.p), s.q, sc.set(s.s * k, s.s * k, 1)));
    plateMesh.instanceMatrix.needsUpdate = true;
    if (g.t >= 1) grow.splice(j, 1);
  }
}

/* ---------- the port: a warm ring that opens where a ball comes in ---------- */
const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: col('#ffb35c').multiplyScalar(2.4), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
const ringGlow = halo('#ffa040', 5, 0);
ring.frustumCulled = false;
scene.add(ring, ringGlow);
let ringK = 0, runK = 0;
/** Where a ball from bearing (x, z) goes in. */
export function portFrom(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const d = Math.hypot(x, z) || 1;
  return out.set((x / d) * 2.8, rocket.outer.position.y + 3.1, (z / d) * 2.8);
}
export function openPort(p: THREE.Vector3): void {
  ringK = 1;
  ring.position.copy(p);
  ring.lookAt(p.x * 3, p.y, p.z * 3);
  ringGlow.position.copy(p);
}
/** While sand runs in: only a soft, steady light. Called every step. */
export function lightPort(p: THREE.Vector3): void {
  runK = 1;
  ringGlow.position.copy(p);
}

/* ---------- lined up: a warm lamp in a black ring at the port ---------- */
const uLamp = { uOn: { value: 0 }, uFull: { value: 0 } };
const aimLamp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: uLamp,
  vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy * 2.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); float s = max(length(modelMatrix[0].xyz), -p.z * .034); p.xy += position.xy * s; p.z += .5; gl_Position = projectionMatrix * p; }',
  // the lamp, a black ring round it, and on the very middle a second, lit ring
  fragmentShader: `varying vec2 vQ; uniform float uOn, uFull;
    void main(){
      float r = length(vQ), w = fwidth(r) * 1.2, lamp = 1. - smoothstep(.42 - w, .42 + w, r), black = 1. - smoothstep(.94 - w, .94 + w, r);
      float full = smoothstep(.60 - w, .60 + w, r) * (1. - smoothstep(.80 - w, .80 + w, r)) * uFull;
      gl_FragColor = vec4(vec3(3.2, 1.75, .62) * max(lamp * (.8 + .5 * uFull), full), max(black, lamp) * uOn);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
aimLamp.scale.setScalar(0.95);
aimLamp.frustumCulled = false;
aimLamp.renderOrder = 6;
aimLamp.visible = false;
scene.add(aimLamp);
/** on: lined up and in reach; full: on the very middle; (x, z): where he stands. */
export function setAimLamp(dt: number, on: boolean, mid: boolean, x: number, z: number): void {
  uLamp.uOn.value = Math.max(0, Math.min(1, uLamp.uOn.value + (on ? dt : -dt) / 0.12));
  uLamp.uFull.value = Math.max(0, Math.min(1, uLamp.uFull.value + (on && mid ? dt : -dt) / 0.12));
  aimLamp.visible = uLamp.uOn.value > 0.01;
  if (aimLamp.visible) portFrom(x, z, aimLamp.position);
}
export const aimLampOn = (): number => uLamp.uOn.value + uLamp.uFull.value;

export function updateShip(dt: number): void {
  stepPanels(dt);
  holeMesh.visible = shut < spots.length || grow.length > 0; // every plate is in: nothing shows behind them
  ringK = Math.max(0, ringK - dt / 0.9);
  runK = Math.max(0, runK - dt / 0.35);
  ring.visible = ringK > 0;
  ringGlow.visible = ringK > 0 || runK > 0;
  if (ringK > 0) {
    const k = 1 - ringK;
    ring.scale.setScalar(0.8 + 1.8 * Math.sqrt(k));
    (ring.material as THREE.MeshBasicMaterial).opacity = ringK * ringK;
  }
  ringGlow.material.opacity = Math.max(0.7 * ringK * ringK, 0.3 * runK);
}
