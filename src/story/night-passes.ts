// After the crash (docs/design/second-waking.md, sign 1): one picture that does not move, low over the soil north of the ship. Prints come from
// her to us, and at the edge lies a hand. The sun goes down, one night passes, the sun comes back. Nothing says what it means.
// It is the plain of the game itself, its light, its prints and Bolt, seen by a camera of its own (render/stage.ts); everything in it
// is a function of the picture's own time, so a pause holds it. Whoever shows it must leaveNight() afterwards.
import * as THREE from 'three';
import { NIGHT as N } from '../config/tuning';
import { clamp01, lerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { bolt, boltRoot } from '../actors/bolt';
import { playNow, reduced } from '../game/state';
import { front } from '../render/haze';
import { light } from '../render/lighting';
import { aimSunAt, markShadowsDirty, scene, sun } from '../render/renderer';
import { stage, type Stage } from '../render/stage';
import { rocket } from '../world/rocket';
import { gameTau, setSun, sky, sunState } from '../world/sky';
import { W } from '../world/layout';
import { heightAt } from '../world/terrain';
import { groundFocus } from '../world/terrain/mesh';
import { contacts } from '../world/terrain/mesh-material';

const camera = new THREE.PerspectiveCamera(N.camera.fov, 16 / 9, 0.1, 4000), look = V(0, 0, 0), v = V(0, 0, 0);
const stars = sky.children.find((o) => (o as THREE.Points).isPoints)!;
const on = { t0: 0, at: null as number | null, tau: NaN };

/**
 * The hour (0..1 of a lunar day) at t: the last light, a night, and the hour in which the game begins. The Earth lights the night: its light
 * comes when the sun's has gone, and has faded again before the sun is back (render/lighting.ts).
 */
function hourAt(t: number): number {
  const { dusk, night, dawn } = N;
  if (t < dusk[0]!) return lerp(0.7965, 0.7995, t / dusk[0]!);
  if (t < night[0]!) return lerp(0.7995, 0.815, (t - dusk[0]!) / (night[0]! - dusk[0]!));
  if (t < night[0]! + 0.35) return lerp(0.815, 0.834, (t - night[0]!) / 0.35);
  if (t < dawn[0]! - 0.35) return lerp(0.834, 0.966, smooth(night[0]! + 0.35, dawn[0]! - 0.35, t));
  if (t < dawn[0]!) return lerp(0.966, 0.984, (t - dawn[0]! + 0.35) / 0.35);
  return lerp(0.984, 1, smooth(dawn[0]!, dawn[0]! + 0.55, t)) % 1;
}
/** Where the edge of the sunlight is (NIGHT.light); far beyond everything while there is none. */
function edgeAt(t: number): number {
  const { from, to } = N.light, { dusk, dawn } = N;
  if (t < dawn[0]!) {
    const k = clamp01((t - dusk[0]!) / (dusk[1]! - dusk[0]!));
    // up to her tip, and the far hills a moment after
    return lerp(to, from, Math.min(1, k * 1.12) ** 1.4) + 900 * smooth(0.9, 1, k);
  }
  const k = clamp01((t - dawn[0]!) / (dawn[1]! - dawn[0]!));
  return lerp(from, to, k) + 900 * (1 - smooth(0, 0.06, k));
}
/** How far south the sun reaches: the hills go dark before her tip does, and come back after it. */
function hillsAt(t: number): number {
  const { dusk, dawn } = N, { near, far } = N.light;
  const k = t < dawn[0]! ? 1 - smooth(dusk[0]! - 0.1, dusk[0]! + 0.32, t) : smooth(dawn[0]! + 0.25, dawn[0]! + 0.75, t);
  return near * (far / near) ** k;
}
/** He lies beside the picture, his feet to the ship. The hand on this side holds his wrench, so he is mirrored: the empty one reaches into it. */
function layBolt(): void {
  const [x, n] = N.bolt.at, p = W(x, n);
  boltRoot.position.set(p.x, heightAt(p.x, p.z), p.z);
  boltRoot.rotation.set(0, Math.PI - rad(N.bolt.face), 0);
  boltRoot.position.y -= N.bolt.sunk;
  boltRoot.scale.x = N.bolt.side;
  bolt.group.visible = true;
  boltRoot.updateMatrixWorld(true);
  // what darkens the soil under him in play lies under his hand and his back
  (['Bolt_HandR', 'Bolt_Hips'] as const).forEach((name, i) => {
    bolt.group.getObjectByName(name)!.getWorldPosition(v);
    contacts[i ? 2 : 0]!.set(v.x, heightAt(v.x, v.z), v.z, i ? 0.4 : 0.16);
  });
  contacts[1]!.set(v.x, -1e3, v.z, 1);
}
function draw(t: number): void {
  const tau = hourAt(t);
  if (tau !== on.tau) {
    setSun((on.tau = tau));
    if (light.day === 0) sun.shadow.intensity = N.earthShadow; // or the shadow of a far rock comes and goes beside his hand; the next setSun() takes it back
  }
  front.w = light.day > 0 ? hillsAt(t) : 0; // it is the sun's edge: the Earth shines on all of the night
  front.x = N.light.slope;
  front.y = edgeAt(t);
  front.z = N.light.soft;
  stars.rotation.y = N.stars * smooth(N.dusk[1]! - 0.35, N.dawn[0]! + 0.5, t);
  const [d0, d1] = N.night, dark = smooth(d0 - 0.4, d0 + 0.05, t) * (1 - smooth(N.dawn[0]!, N.dawn[0]! + 0.4, t));
  nightStage.look.exposure = lerp(1, N.exposure, dark);
  // the red light at her nose: steady in the dusk, one slow breath in the night
  const u = (t - d0) / (d1 - d0);
  rocket.beacon.material.opacity = u <= 0 ? 0.75 : u < 1 ? 0.12 + 0.88 * (1 - smooth(0, 0.18, u) + smooth(0.34, 0.5, u) * (1 - smooth(0.62, 0.86, u))) : 0.12;
  layBolt();
  const c = N.camera, p = W(c.at[0], c.at[1]), q = W(c.look[0], c.look[1]);
  camera.position.set(p.x, heightAt(p.x, p.z) + c.up, p.z);
  camera.lookAt(look.set(q.x, heightAt(q.x, q.z) + c.lookUp, q.z));
  // a narrow screen sees as much to the side
  const wide = Math.tan(rad(c.fov / 2)) * Math.max(1, (844 / 390) / camera.aspect), fov = Math.min(80, 2 * THREE.MathUtils.radToDeg(Math.atan(wide)));
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld(true);
  sky.position.copy(camera.position);
  groundFocus.at = { x: lerp(p.x, q.x, 0.4), z: lerp(p.z, q.z, 0.4) };
  aimSunAt(p.x * 0.5, 0, p.z * 0.52);
}

export const nightStage: Stage = {
  scene, camera, look: { plain: true, exposure: 1, amber: 0, bloom: 0, bloomThreshold: 1 }, shadows: true,
  update() {
    const t = Math.min(N.secs, (playNow() - on.t0) / 1000), [a, b, c] = N.stills;
    draw(on.at ?? (reduced() ? (t < N.night[0] ? a : t < N.dawn[0] ? b : c) : t));
  },
};
/** Cut to it. */
export function showNight(at: number | null = null): void {
  if (stage.now !== nightStage) sunState.of = gameTau();
  Object.assign(on, { t0: playNow(), at, tau: NaN });
  stage.now = nightStage;
  nightStage.update(0);
}
/** The plain, the sky and Bolt are the game's again. Safe to call at any time. */
export function leaveNight(): void {
  if (stage.now !== nightStage) return;
  stage.now = null;
  front.w = 0;
  stars.rotation.y = 0;
  boltRoot.scale.x = 1;
  groundFocus.at = null;
  setSun(gameTau());
  sunState.of = null;
  markShadowsDirty();
}
/** What it changes on the plain and gives back (debug hooks). */
export const nightTraces = (): number[] => [stars.rotation.y, front.w, boltRoot.scale.x];
export const nightNow = (): number | null => (stage.now === nightStage ? (on.at ?? Math.min(N.secs, (playNow() - on.t0) / 1000)) : null);
