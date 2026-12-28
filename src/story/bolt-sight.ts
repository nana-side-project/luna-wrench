// What Bolt's sight shows in the story, and its words (the drawing is ui/robot-view.ts). A small, old, much-repaired
// robot wakes up: he checks himself, finds a star, then the rocket. Light blue is his; amber is the rocket's and
// Mira's.
import * as THREE from 'three';
import { V } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { camera } from '../render/renderer';
import { reduced } from '../game/state';
import { earth, sky } from '../world/sky';
import { rocket } from '../world/rocket';
import { cue } from '../audio/sfx';
import { WAKE } from '../ui/robot-view-timing';
import { robotView, type SightTarget } from '../ui/robot-view';

const v = V(0, 0, 0);

/** The brightest star near a place on the screen (-1..1), so that the frame really finds one. */
function starNear(sx: number, sy: number): SightTarget | null {
  const stars = sky.children.find((o) => (o as THREE.Points).isPoints) as THREE.Points | undefined;
  if (!stars) return null;
  const pos = stars.geometry.getAttribute('position'), look = stars.geometry.getAttribute('look');
  camera.updateMatrixWorld();
  sky.updateMatrixWorld();
  let best = -1, score = 0;
  for (let i = 0; i < pos.count; i++) {
    const lum = look.getX(i) + look.getY(i) + look.getZ(i);
    if (lum < 1.5) continue;
    v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(sky.matrixWorld).project(camera);
    if (v.z > 1.001) continue; // behind him
    const s = lum * Math.exp(-((v.x - sx) ** 2 + (v.y - sy) ** 2) * 3);
    if (s > score) [score, best] = [s, i];
  }
  if (best < 0) return null;
  const at = V(0, 0, 0).fromBufferAttribute(pos as THREE.BufferAttribute, best);
  return { at: () => v.copy(at).applyMatrix4(sky.matrixWorld), hw: 0, hh: 0 };
}

const toRocket = (): number => Math.hypot(B.pos.x, B.pos.z);
const BEACON: SightTarget = { at: () => rocket.beacon.getWorldPosition(v), hw: 0.5, hh: 0.5, name: '？', metres: toRocket, warm: true };
const SHIP: SightTarget = { at: () => rocket.inner.localToWorld(v.set(0, 7, 0)), hw: 3.4, hh: 6, name: 'ロケット', metres: toRocket, warm: true };
const EARTH: SightTarget = { at: () => earth.getWorldPosition(v), hw: 47, hh: 47, name: '地球' };

/** 「目を開ける」: his eyes open on the stars, he checks himself, and his gaze stops at a star or two. */
export function wakeSight(): void {
  robotView.wake({ title: 'BOLT-7', word: '再起動　停止から14日', rows: ['視界', '腕', '足', '電池'], shy: 3 });
  robotView.after(reduced() ? 300 : WAKE.word, () => cue('peep'));
  if (reduced()) return;
  robotView.after(3400, () => robotView.frame(starNear(0.4, 0.42)));
  robotView.after(4300, () => robotView.frame(starNear(0.52, -0.42)));
}

/** He sits up: the level line follows his gaze down (by itself), and far off there is a light he does not know yet. */
export function sitUpSight(): void {
  if (reduced()) {
    robotView.frame(SHIP);
    return;
  }
  robotView.after(900, () => robotView.frame(null));
  robotView.after(1700, () => robotView.endCheck());
  robotView.after(2500, () => robotView.frame(BEACON));
}

/** He tilts his head, and knows it. */
export function tiltSight(): void {
  if (!reduced()) robotView.after(650, () => robotView.frame(SHIP));
}

/** The view turns to the Earth (its turn takes 2.6 s, the title comes at 3.0 s): the same sight, in a whisper. */
export function earthSight(): void {
  if (reduced()) return; // the title comes at once
  robotView.show();
  robotView.after(1150, () => robotView.frame(EARTH));
  robotView.after(2450, () => robotView.fade(450));
}
