// The ship as she flies in the movies' pictures from outside: her lit windows, the red light at her nose, the fire of her engine, breaths of
// cold gas, chips, and the plate the stone tears off. One ship for two sets: space (world/space.ts) and the plain she comes down on
// (world/landing.ts); whoever shows her takes her into his scene with takeShip() and says anew in every picture how she looks.
import * as THREE from 'three';
import { mulberry32, rad } from '../core/math';
import { V, canvasTex, col } from '../core/three-helpers';
import { halo } from './halo';
import { PANES, paneAz } from './mira-panes';
import { pastShip, type PastShip } from './ship-past';
import { hullR, pol } from './ship-stance';
import { ship as plainShip } from './rocket';

const q1 = new THREE.Quaternion(), v1 = V(0, 0, 0), v2 = V(0, 0, 0), UP = V(0, 1, 0);
/** She turns about this height of hers (m over her feet). */
export const MIDDLE = 6;
/** Turns about her middle; `body` is her own frame, feet at y = 0. */
export const ship = new THREE.Group(), body = new THREE.Group();
body.position.y = -MIDDLE;
ship.add(body);
export let past: PastShip | null = null;
let screen: THREE.Object3D | null = null;
/** Her windows, as world/mira-lights.ts draws them, but with no voice behind them. */
const RING = { y: 8.44, r: 1.258, off: 0.056, glowOff: 0.09, tilt: rad(14.2) };
const AMBER = col('#FFA64D').multiplyScalar(2.6), GLOW = col('#FF8A2E').multiplyScalar(0.6), tint = new THREE.Color();
const softTex = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(Math.exp(-2.2 * (i / 12)) * (1 - i / 12) ** 1.3).toFixed(4)})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
const quad = new THREE.PlaneGeometry(1, 1);
const ring = (material: THREE.MeshBasicMaterial, off: number, w: number, h: number): THREE.InstancedMesh => {
  const m = new THREE.InstancedMesh(quad, material, PANES);
  for (let i = 0; i < PANES; i++) {
    const az = paneAz(i), r = RING.r + off, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-RING.tilt, az, 0, 'YXZ'));
    m.setMatrixAt(i, new THREE.Matrix4().compose(V(Math.sin(az) * r, RING.y, Math.cos(az) * r), q, V(w, h, 1)));
    m.setColorAt(i, tint.setScalar(0));
  }
  m.frustumCulled = false;
  body.add(m);
  return m;
};
const panes = ring(new THREE.MeshBasicMaterial({ color: AMBER }), RING.off, 0.24, 0.32);
const glows = ring(new THREE.MeshBasicMaterial({ color: GLOW, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), RING.glowOff, 1.3, 1.5);
const port = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), new THREE.MeshBasicMaterial());
port.position.set(0, 7, 1.55);
/** The small red light at her nose: the one thing that is alive in the fall, and what Bolt sees first from far away. */
export const beacon = halo('#ff3b2f', 1.5, 0);
beacon.position.set(0, 12, 0);
body.add(port, beacon);

/** Exhaust: two soft shells in the frame of the bell, thin as gas is where there is no air. */
export const burn = { value: 0 }, plume = new THREE.Group();
{
  const shell = (p: [number, number][], f: string): THREE.Mesh => new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve(p.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(20), 40),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uK: burn },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vUv; varying float vF; uniform float uK; void main(){ ${f} }`,
    }),
  );
  plume.add(
    shell([[0.5, 0.2], [1, -1.2], [2, -4.5], [3.4, -10], [4.6, -16]], 'gl_FragColor = vec4(vec3(1., .62, .32) * .5 * uK * pow(vF, 1.6) * pow(max(0., 1. - vUv.y), 2.2) * smoothstep(0., .05, vUv.y), 0.);'),
    shell([[0.34, 0.3], [0.5, -0.6], [0.6, -2.2], [0.5, -4.5], [0.2, -6.5]], 'gl_FragColor = vec4(vec3(2.6, 1.7, .95) * uK * pow(vF, 2.) * pow(max(0., 1. - vUv.y), 1.5), 0.);'),
  );
  plume.position.set(-0.24, 1, -0.04);
  body.add(plume);
}

/* ---------- small things: gas and dust, chips, the stone, the panel that is torn off ---------- */
const SOFT = 180;
const softAt = new THREE.InstancedBufferAttribute(new Float32Array(SOFT * 4), 4), softC = new THREE.InstancedBufferAttribute(new Float32Array(SOFT * 3), 3);
/** Soft light in the ship's own frame, one draw call: place and size, colour. */
const soft = ((): THREE.Mesh => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('aP', softAt);
  g.setAttribute('aC', softC);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy * 2.; vC = aC; vec4 p = modelViewMatrix * vec4(aP.xyz, 1.); p.xy += position.xy * aP.w; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float t = min(1., length(vQ)); gl_FragColor = vec4(vC * exp(-2.2 * t) * pow(1. - t, 1.3), 0.); }',
  }));
  m.frustumCulled = false;
  body.add(m);
  return m;
})();
let softN = 0;
export const puffAt = (p: THREE.Vector3, size: number, r: number, g: number, b: number): void => {
  if (softN >= SOFT) return;
  softAt.setXYZW(softN, p.x, p.y, p.z, size);
  softC.setXYZ(softN++, r, g, b);
};
/** Before and after a picture is set: as she is when nothing is said about her; then what was put into it goes to the GPU. */
export function beginShip(): void {
  softN = 0;
  chips.visible = false;
  burn.value = 0;
  beacon.material.opacity = 0;
  if (skin) {
    skin.position.copy(HOLE);
    skin.quaternion.identity();
  }
}
export function endShip(): void {
  (soft.geometry as THREE.InstancedBufferGeometry).instanceCount = softN;
  softAt.needsUpdate = softC.needsUpdate = true;
  soft.visible = softN > 0;
  plume.visible = burn.value > 0.004;
  beacon.visible = beacon.material.opacity > 0;
  ship.updateMatrixWorld(true);
}
const CHIPS = 150;
export const chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }), CHIPS);
chips.frustumCulled = false;
body.add(chips);
export const chipSeed = ((): { v: THREE.Vector3; axis: THREE.Vector3; turn: number; from: number; size: number }[] => {
  const r = mulberry32(3), pal = ['#ff7a24', '#e9dfcc', '#e9dfcc', '#8c8880'].map(col);
  return Array.from({ length: CHIPS }, (_, i) => {
    chips.setColorAt(i, pal[Math.floor(r() * 4)]!);
    return {
      // most of them straight out of the hole, each at its own pace, so that the cloud opens slowly and stays open
      v: V(r() - 0.5, r() - 0.5, 0).multiplyScalar(1.7).add(V(0, 0, -0.35 - 1.1 * r())).multiplyScalar(0.25 + 0.95 * r()),
      axis: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), turn: 0.5 + 2.5 * r(), from: r() * 6.28, size: 0.018 + 0.075 * r() ** 3,
    };
  });
})();
export let skin: THREE.Object3D | null = null;
/** The hole in her tail, in her own frame, and the way out of it. */
export const HOLE = V(0, 1.45, -2.03);

/** Her own plate of the tail (ship-past.ts), hung by the middle of the hole so that it can drift off and turn; dark on its inside. */
function tornPlate(plate: PastShip['plate']): THREE.Object3D {
  const holder = new THREE.Group();
  holder.position.copy(HOLE);
  plate.position.copy(HOLE).negate();
  plate.add(new THREE.Mesh(plate.geometry, new THREE.MeshStandardMaterial({ color: 0x2b2621, roughness: 0.75, metalness: 0.35, side: THREE.BackSide })));
  holder.add(plate);
  return holder;
}
/** The stone has touched her, or she is whole. The plate is seen either way: at home, or drifting. */
export function strike(on: boolean): void {
  if (!past || past.rig.shown.torn === on) return;
  past.struck(on);
  past.plate.visible = true;
}

/** She points along `dir`, turned about her own axis. */
export function point(dir: THREE.Vector3, spin: number): void {
  ship.quaternion.setFromUnitVectors(UP, dir).multiply(q1.setFromAxisAngle(UP, rad(spin)));
}
/** Which windows are lit, each 0..1, and with them the porthole and the core's screen. */
export function lightShip(of: (i: number) => number, rest = 1, haze = 1): void {
  for (let i = 0; i < PANES; i++) {
    const k = of(i);
    panes.setColorAt(i, tint.setRGB(0.012 + k, 0.011 + k, 0.014 + k)); // dark glass, not a hole
    glows.setColorAt(i, tint.setScalar(k * haze));
  }
  panes.instanceColor!.needsUpdate = glows.instanceColor!.needsUpdate = true;
  port.material.color.setRGB(1.6, 0.72, 0.17).multiplyScalar(rest).addScalar(0.006);
  if (screen) screen.visible = rest > 0.3;
  if (past) past.rig.meshes.lamps.visible = rest > 0.3;
}
/** One breath of cold gas from a small thruster, `t` s ago (her own frame). */
export function gas(from: THREE.Vector3, dir: THREE.Vector3, t: number, strength = 1): void {
  const r = mulberry32(9);
  for (let i = 0; i < 14; i++) {
    const age = t - i * 0.022, x = r() - 0.5, y = r() - 0.5, z = r() - 0.5;
    if (age <= 0 || age > 1.6) continue;
    const way = (2.6 + 1.6 * r()) * (1 - Math.exp(-1.9 * age)), a = 0.2 * strength * (1 - age / 1.6) ** 1.6;
    v1.copy(from).addScaledVector(dir, 0.15 + way).add(v2.set(x, y, z).multiplyScalar(way * 0.34));
    puffAt(v1, 0.26 + way * 0.36, 0.62 * a, 0.72 * a, a);
  }
}
/** The same from a small thruster of her own: at azimuth `az` (degrees) and height `y`, straight out of her side; `secs`: it blows so long. */
export function jet(az: number, y: number, t: number, secs: number, strength = 1): void {
  const dir = pol(az, 1, 0), from = pol(az, hullR(y) + 0.12, y), r = mulberry32(31 + az);
  for (let i = 0, n = Math.min(44, 12 + 26 * secs); i < n; i++) {
    const age = t - (i / n) * secs, x = r() - 0.5, z = r() - 0.5, u = r();
    if (age <= 0 || age > 1.1) continue;
    const way = (4.5 + 2 * u) * (1 - Math.exp(-2.4 * age)), a = 0.26 * strength * (1 - age / 1.1) ** 1.7;
    v1.copy(from).addScaledVector(dir, way).add(v2.set(x, r() - 0.5, z).multiplyScalar(way * 0.3));
    puffAt(v1, 0.34 + way * 0.42, 0.66 * a, 0.75 * a, a);
  }
}

/** Her parts, at the first call: the ship of the memories, with the plate that will be torn off. */
export function buildShip(): void {
  past = pastShip();
  body.add(past.root);
  past.root.visible = true;
  for (const m of Object.values(past.rig.meshes)) m.frustumCulled = false;
  past.rig.show({ tip4: false }); // the igniter's small blue lamp would shine out of the hole like a fire
  past.rig.bones.nose.add(beacon); // where her nose goes, it goes
  body.add((skin = tornPlate(past.plate)));
}
/** The core's screen, on while she is awake: the one of the ship on the plain, where it hangs there. */
export function buildScreen(): void {
  const from = plainShip.bones.rep3.getObjectByName('Repair_3_Screen');
  if (!from?.parent || !past) return;
  screen = from.clone();
  screen.position.copy(from.parent.position);
  past.rig.bones.rep3.add(screen);
}
/** She stands in one scene at a time. */
export function takeShip(into: THREE.Scene): void {
  if (ship.parent !== into) into.add(ship);
}
