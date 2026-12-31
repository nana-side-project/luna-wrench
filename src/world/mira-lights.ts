// The rocket is the one speaking: a ring of twelve small windows, high on the ship, lights up with Mira's voice
// (story/speech.ts). Three are lit when she wakes and three more after each repair. Far away a soft halo stands for the
// ring. Four draw calls, no light and no shadow of its own. The numbers are in mira-panes.ts, scenes steer it with lightWindows(), swellWindows() and dimWorld().
import * as THREE from 'three';
import { MIRA_LIGHT as M } from '../config/tuning';
import { V, canvasTex, col } from '../core/three-helpers';
import { G } from '../game/state';
import { light } from '../render/lighting';
import { camera } from '../render/renderer';
import { speech } from '../story/speech';
import { halo } from './halo';
import { PANES, brightness, litNow, litSet, nearest, newPanes, paneAz, setLit, stepPanes } from './mira-panes';
import { groundSheet, leavePower, rocket, rocketPower } from './rocket';

/** Deep on purpose: tone mapping pulls bright colours towards white, and the hull behind the windows is white. */
const AMBER = '#FFA64D', GLOW = '#FF8A2E';
/** Light that lies round a window like a breath on the hull: wider and flatter than halo()'s. */
const glowTex = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(Math.exp(-2.2 * (i / 12)) * (1 - i / 12) ** 1.3).toFixed(4)})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
/** The ring: height and radius of the hull there, and its slope. The glass of the model ends 0.049 m off the skin. */
const RING = { y: 8.44, r: 1.258, off: 0.056, glowOff: 0.09, tilt: (14.2 * Math.PI) / 180 };

const panes = newPanes();
/** What a scene asks for: the windows (null = as many as Mira has regained) and a light level of its own. */
const script = { list: null as number[] | null, boost: 0, from: 0, to: 0, t: 0, dur: 0, back: 0, drain: false };
const dim = { from: 1, to: 1, t: 0, dur: 0 };
let line = -1, count = -1;

const place = (i: number, off: number, w: number, h: number): THREE.Matrix4 => {
  const az = paneAz(i), r = RING.r + off;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-RING.tilt, az, 0, 'YXZ'));
  return new THREE.Matrix4().compose(V(Math.sin(az) * r, RING.y, Math.cos(az) * r), q, V(w, h, 1));
};
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), black = new THREE.Color(0, 0, 0), tint = new THREE.Color();
const quad = new THREE.PlaneGeometry(1, 1);
const make = (material: THREE.MeshBasicMaterial): THREE.InstancedMesh => {
  const m = new THREE.InstancedMesh(quad, material, PANES);
  m.frustumCulled = false; // three keeps one sphere for all; the ring is always worth its two triangles a window
  for (let i = 0; i < PANES; i++) m.setColorAt(i, black);
  rocket.inner.add(m);
  return m;
};
const glass = make(new THREE.MeshBasicMaterial({ color: col(AMBER), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
const glow = make(new THREE.MeshBasicMaterial({ color: col(GLOW), map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
glow.renderOrder = 2;
const at = Array.from({ length: PANES }, (_, i) => place(i, RING.off, 0.24, 0.32));
for (let i = 0; i < PANES; i++) {
  glass.setMatrixAt(i, GONE);
  glow.setMatrixAt(i, place(i, RING.glowOff, 1.3, 1.5));
}
const shown = Array<boolean>(PANES).fill(false);

/** Far away the windows are a pixel or two: this stands for all of them, a bright heart in a soft haze. */
const band = halo('#FF9A40', M.band.size, 0);
band.material.map = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    r.addColorStop(t, `rgba(255,255,255,${((0.8 * Math.exp(-((t / 0.17) ** 2)) + 0.2 * Math.exp(-t * 3.2)) * (1 - t) ** 1.2).toFixed(4)})`);
  }
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
band.material.color.multiplyScalar(M.band.gain);
rocket.inner.add(band);
const ringAt = V(0, RING.y, 0), tmp = V(0, 0, 0), eye = V(0, 0, 0);

const uGround = { value: 0 };
const ground = new THREE.Mesh(
  groundSheet(0, 0, 5, (_x, _z, r) => [0.02, (1 - Math.min(1, r / 5)) ** 1.5]),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { uK: uGround, uC: { value: col('#FFB35C') } },
    vertexShader: 'attribute float aV; varying float vA; void main(){ vA = aV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vA; uniform float uK; uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, vA * uK); }',
  }),
);
ground.renderOrder = 2;
rocket.outer.attach(ground);

/** The camera's azimuth and distance in the ship's own frame. */
function eyeAz(): number {
  rocket.inner.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
  return Math.atan2(eye.x, eye.z);
}
/** `n` windows side by side that face a point of the world (left to right as seen from there). */
export function facing(world: THREE.Vector3, n: number): number[] {
  const p = rocket.inner.worldToLocal(tmp.copy(world)), az = Math.atan2(p.x, p.z), side = (i: number): number => Math.atan2(Math.sin(paneAz(i) - az), Math.cos(paneAz(i) - az));
  return nearest(az).slice(0, n).sort((a, b) => side(a) - side(b));
}

/** A scene chooses the windows (null = back to the usual ones); `fade` in seconds, `step` between one and the next. */
export function lightWindows(list: readonly number[] | null, fade: number = M.paneIn, step = 0): void {
  script.list = list ? [...list] : null;
  count = G.mlv;
  setLit(panes, script.list ?? litSet(3 * (G.mlv + 1)), fade, step);
}
/** A scene lifts the lit windows to `level` (as if she spoke) over `secs`. */
export function swellWindows(level: number, secs: number): void {
  Object.assign(script, { from: script.boost, to: level, t: 0, dur: secs, back: 0 });
}
/** She calls something far away: the lit windows rise once and sink again. */
export function callOut(level = 1): void {
  swellWindows(level, 0.7);
  script.back = 1.5;
}
/** Something large takes all her power: over `secs` every light on her sinks but the one window that looks most towards the camera (or `keep`). Gives that window. */
export function drainWindows(secs: number, keep = nearest(eyeAz())[0]!): number {
  script.drain = true;
  lightWindows([keep], secs);
  return keep;
}
/** ... and comes back, one window after another, `step` s apart, from the one that stayed round both sides of her; her other lamps come with them. */
export function refillWindows(step: number): void {
  const from = script.list?.[0] ?? 0;
  lightWindows(nearest(paneAz(from)), M.paneIn, step);
}
/** The three windows nearest to an azimuth of the ship (degrees) stutter: two soft dips. k: how deep. */
export function stutterWindows(az: number, k: number): void {
  Object.assign(stutter, { t: 0, k, list: nearest((az * Math.PI) / 180).slice(0, 3) });
}
const stutter = { t: 9, k: 0, list: [] as number[] };
/** What is left of a window's light in it: two dips, 0.55 s apart (never over two swings a second). */
const stuttered = (i: number): number => (stutter.t > 1.2 || !stutter.list.includes(i) ? 1 : 1 - 0.85 * stutter.k * Math.max(0, Math.sin((stutter.t / 0.55) * Math.PI)) ** 2);
/** A scene holds the picture back to `k` (1 = as always) over `secs`; the panes keep their light. */
export function dimWorld(k: number, secs: number): void {
  Object.assign(dim, { from: light.hold, to: k, t: 0, dur: secs });
  if (secs <= 0) light.hold = k;
}
/** For one look from very far away: the halo that stands for the ring is `k` times as bright and `size` times as large (1: as always). */
export function farHalo(k: number, size = 1): void {
  Object.assign(far, { k, size });
}
const far = { k: 1, size: 1 };
/** A scene is over or was skipped: the usual windows, no light of its own. */
export function resetWindows(): void {
  script.boost = script.to = script.dur = script.back = 0;
  script.drain = false;
  leavePower(1);
  stutter.t = 9;
  dimWorld(1, 0);
  lightWindows(null);
}

/** Once a frame, after updateRocketGlow(). */
export function updateMiraLights(rdt: number): void {
  if (dim.dur > 0) {
    dim.t += rdt;
    const k = Math.min(1, dim.t / dim.dur);
    light.hold = dim.from + (dim.to - dim.from) * k * k * (3 - 2 * k);
    if (k >= 1) dim.dur = 0;
  }
  glass.visible = glow.visible = !!rocketPower.on;
  if (!rocketPower.on) {
    band.visible = ground.visible = false;
    return;
  }
  if (!script.list && count !== G.mlv) lightWindows(null, M.paneIn, count < 0 ? 0 : M.paneStep);
  if (script.dur > 0) {
    script.t += rdt;
    const k = Math.min(1, script.t / script.dur);
    script.boost = script.from + (script.to - script.from) * k * k * (3 - 2 * k);
    if (k >= 1) {
      script.dur = 0;
      if (script.back) swellWindows(0, script.back);
    }
  }
  if (line !== speech.line) {
    line = speech.line;
    panes.late = speech.hesitate ? nearest(eyeAz(), litNow(panes))[0] ?? -1 : -1;
  }
  stepPanes(panes, rdt);
  stutter.t = Math.min(9, stutter.t + rdt);
  const level = Math.max(speech.level, script.boost);
  let lit = 0;
  for (let i = 0; i < PANES; i++) {
    const [a, b] = brightness(panes, i, level, speech.t).map((x) => x * stuttered(i)) as [number, number], on = panes.on[i] > 0;
    lit += panes.on[i];
    if (on !== shown[i]) {
      shown[i] = on;
      glass.setMatrixAt(i, on ? at[i] : GONE);
      glass.instanceMatrix.needsUpdate = true;
    }
    glass.setColorAt(i, tint.setScalar(a / light.hold));
    glow.setColorAt(i, tint.setScalar(b));
  }
  if (script.drain) leavePower(Math.max(0, (lit - 1) / (PANES - 1)));
  glass.instanceColor!.needsUpdate = glow.instanceColor!.needsUpdate = true;
  // the halo hangs between the ring and the camera, so that the hull does not hide it
  rocket.inner.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld)).sub(ringAt);
  const d = eye.length(), away = Math.max(0, Math.min(1, (d - M.band.from) / (M.band.full - M.band.from)));
  band.material.opacity = Math.min(1, far.k * away * (M.band.rest + M.band.level * level) * Math.min(1, lit) * (M.band.few + ((1 - M.band.few) * lit) / PANES));
  band.visible = band.material.opacity > 0.002;
  if (band.visible) {
    band.position.copy(ringAt).addScaledVector(eye, M.band.toCamera / d);
    band.scale.setScalar(M.band.size * Math.max(1, d / M.band.full) * far.size); // beyond that it keeps its size on the screen
  }
  uGround.value = M.ground * level * Math.min(1, lit / 3);
  ground.visible = uGround.value > 0.002;
}

/** For the tests: the windows wanted lit, and whether a scene chose them. */
export const miraWindows = (): { litIdx: number[]; override: number[] | null } => ({ litIdx: litNow(panes), override: script.list });
