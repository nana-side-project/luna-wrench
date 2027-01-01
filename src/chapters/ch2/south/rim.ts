// The end of the south: his run becomes a walk, both rows lie side by side in the last sun, and on the rim he looks back once. Far off,
// small, she lights one window for him. Docs: ch2-parts/south.md 7.
import * as THREE from 'three';
import { cue } from '../../../audio/sfx';
import { hushMusic } from '../../../audio/music';
import { B, gaze } from '../../../actors/bolt';
import { cineShot, zoomCam } from '../../../camera/rig';
import { TRAIL } from '../../../config/relay';
import { smooth } from '../../../core/math';
import { V } from '../../../core/three-helpers';
import { OP } from '../../../game/state';
import { SUN_DIR } from '../../../world/layout';
import { aimSunAt, camera } from '../../../render/renderer';
import { runSequence } from '../../../story/sequencer';
import { sayLine } from '../../../ui/mira-voice';
import { takeHome } from '../../../world/dark/home';
import { facing, farHalo, lightWindows, resetWindows, updateMiraLights } from '../../../world/mira-lights';
import { heightAt } from '../../../world/terrain';
import { groundFocus } from '../../../world/terrain/mesh';
import { rowPrints } from '../../../world/valley-rows';
import { putHim, sendHim } from './body';
import { kept } from './kept';
import { DARK_IS_FINE, SMALL_STEPS } from './lines';
import { haulTone } from '../../../audio/cues/south';

/** He stands at the edge as the crater finds him: toes over the black, facing it. */
export const EDGE = { x: -20.5, z: 238.5, face: 0 } as const;
export const EYE = { x: -21, y: 10.6, z: 252 } as const;
/** Where that last look goes: past him, over the valley's wall, to the ring of her windows. */
const HOME = { x: -4.5, y: 10.2, z: 60 };
/** How bright and how large the halo of her one window is there: a point of light, no glow in the sky. */
const HALO = [1.9, 0.3] as const;
/** The finest ground lies between him and the valley's walls while the view looks home. */
const MIDDLE = { x: -13, z: 218 };
const run = { seen: 0, after: -1, k: 0 };
export const rim = run;
export const resetRim = (): void => void Object.assign(run, { seen: 0, after: -1, k: 0 });

/** 0..1 of his run: from the last bend on he goes slower by himself. */
export const loadAt = (z: number): number => 1 - (1 - TRAIL.walk) * smooth(-TRAIL.slow - 4, -TRAIL.slow + 1.5, z);
let near: { out: THREE.Vector3[]; back: THREE.Vector3[] } | null = null;
const prints = (): NonNullable<typeof near> => {
  const of = (row: 'out' | 'back'): THREE.Vector3[] => rowPrints(row).filter((p) => p.z > 224).map((p) => V(p.x, heightAt(p.x, p.z), p.z));
  return (near ??= { out: of('out'), back: of('back') });
};
const v = V(0, 0, 0);
/** How many of these prints, within 8 m of him, are in the picture. */
const inView = (list: THREE.Vector3[]): number => list.reduce((n, p) => (Math.hypot(p.x - B.pos.x, p.z - B.pos.z) < 8 && (v.copy(p).project(camera), v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.85) ? n + 1 : n), 0);
export function stepRim(rdt: number, free: boolean): void {
  const z = B.pos.z;
  if (run.after >= 0) run.after += rdt;
  run.k += ((run.after >= 0 && run.after < 5.4 && z > 222 ? 1 : 0) - run.k) * Math.min(1, 1.5 * rdt);
  if (kept.small || !free || z < 224) return;
  const p = prints();
  run.seen = inView(p.out) >= 4 && inView(p.back) >= 5 ? run.seen + rdt : 0;
  if (run.seen < 1 && z < -TRAIL.line) return;
  kept.small = true;
  run.after = 0;
  void sayLine({ text: SMALL_STEPS, prio: 'story' });
}
/** While she speaks of the steps the view stands on the sun's side of both rows, higher, and both lie in it whole. */
export function rimView(want: THREE.Vector3, at: THREE.Vector3): void {
  if (run.k < 0.002) return;
  const k = run.k, flat = Math.hypot(SUN_DIR.x, SUN_DIR.z) || 1;
  v.set(at.x + (SUN_DIR.x / flat) * 5.2, at.y + 4.6, at.z + (SUN_DIR.z / flat) * 5.2 - 2.4);
  want.lerp(v, k);
}
export function rimGaze(at: THREE.Vector3): void {
  if (run.k < 0.002) return;
  v.set(-24.8, heightAt(-24.8, at.z + 1) + 0.1, at.z + 1);
  at.lerp(v, 0.8 * run.k);
}
export const atTheEdge = (): boolean => B.ground && Math.hypot(B.pos.x - TRAIL.end.x, B.pos.z - TRAIL.end.z) < TRAIL.end.r;

/** As the crater finds it. */
export function endState(): void {
  putHim(EDGE.x, EDGE.z, EDGE.face + Math.PI);
  B.pos.y = heightAt(EDGE.x, EDGE.z);
  gaze.at = null;
  groundFocus.at = MIDDLE;
  OP.cineCam = { pos: V(EYE.x, EYE.y, EYE.z), look: V(HOME.x, HOME.y, HOME.z), move: { t0: 0, dur: 0, from: V(EYE.x, EYE.y, EYE.z), fromLook: V(HOME.x, HOME.y, HOME.z) } };
}
/** Watched, about fourteen seconds. */
export async function lookBack(mine: () => boolean): Promise<void> {
  haulTone(0, 1.2);
  hushMusic(2.5);
  const eye = V(EYE.x, EYE.y, EYE.z), home = V(HOME.x, HOME.y, HOME.z);
  const window1 = (): number[] => facing(eye, 1);
  const end = (): void => {
    if (!mine()) return;
    farHalo(...HALO);
    lightWindows(window1(), 0);
    zoomCam(26, 0);
    endState();
  };
  await runSequence({ id: 'c2-look-back', skipFirst: true, checkpoint: false, onSkip: end }, async (q) => {
    // he comes up to the edge and looks down: his lamp finds nothing there
    sendHim(EDGE.x, EDGE.z, 0, 1.1);
    gaze.at = V(EDGE.x - 0.3, -9, EDGE.z + 9);
    cineShot(V(EDGE.x - 2.3, heightAt(EDGE.x, EDGE.z) + 3.0, EDGE.z - 3.4), V(EDGE.x + 0.1, heightAt(EDGE.x, EDGE.z) - 0.6, EDGE.z + 2.6), 1500);
    await q.hold(2700);
    await q.say(DARK_IS_FINE);
    await q.hold(500);
    // he turns round
    gaze.at = null;
    sendHim(EDGE.x + 0.01, EDGE.z, Math.PI, 0.9);
    await q.hold(1000);
    // from out over the dark, looking home past him; the view goes to the ship, and there her light comes
    lightWindows([], 0);
    farHalo(...HALO);
    zoomCam(42, 0);
    B.face = Math.PI;
    groundFocus.at = MIDDLE;
    const past = V(EDGE.x + 0.4, 7.5, EDGE.z);
    q.shot(eye, past, { cut: true });
    OP.cineCam = { pos: eye, look: past, move: { t0: 0, dur: 0, from: eye, fromLook: past } };
    await q.hold(1500);
    zoomCam(26, 2400);
    cineShot(eye, home, 2400);
    await q.hold(2400 + 500); // the eye is there, and rests; only then she answers, or nobody sees it
    cue('farWindow');
    lightWindows(window1(), 0.9);
    await q.hold(900 + 1700);
  });
  if (mine()) end(); // runSequence lets the shot go: the last picture stays until the crater's first
}
/** That last picture once more, for whoever turns round on the rim of the crater (world/dark/home.ts). The south is on, and he stands at its end. */
export function keepHome(without: readonly (THREE.Object3D | null)[]): void {
  const eye = V(EYE.x, EYE.y, EYE.z);
  farHalo(...HALO);
  lightWindows(facing(eye, 1), 0);
  camera.position.copy(eye);
  camera.updateMatrixWorld();
  updateMiraLights(0); // her halo turns to the eye
  aimSunAt(EDGE.x, heightAt(EDGE.x, EDGE.z), EDGE.z);
  takeHome(without);
}
/** What only this last picture has set. */
export function afterLook(): void {
  gaze.at = groundFocus.at = null;
  farHalo(1);
  zoomCam(null, 0);
  resetWindows();
  OP.cineCam = null;
}
