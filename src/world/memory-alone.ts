// The memory unit by itself, close and out of the dark: a small set (render/stage.ts) for the build that has no cabin (the single
// file) or whose cabin has not come in time. The unit is built in code, so the blow that breaks it can be seen there too.
import * as THREE from 'three';
import { V } from '../core/three-helpers';
import { reduced } from '../game/state';
import { buildShaders } from '../render/post';
import { stage, type Stage } from '../render/stage';
import { buildMemoryUnit, memoryAt, memoryUnitIn, takeMemoryUnit } from './memory-unit';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 20);
scene.background = new THREE.Color(0x010204);
const FROM = V(0.6, 1.56, 0.45), TO = V(0.76, 1.57, 0.41), AT = V(1.42, 1.58, 0.25), SECS = 3;
/** One small lamp over it, and a piece of the wall it hangs on; round about it is dark. */
const lamp = new THREE.SpotLight(0xffd3a4, 3, 4, 0.62, 1, 1.4), soft = new THREE.HemisphereLight(0xe8dccb, 0x4a3526, 0.12);
lamp.position.set(0.55, 2.35, 0.1);
lamp.target.position.set(1.45, 1.55, 0.25);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ color: 0x7d766a, roughness: 0.9 }));
wall.position.set(1.56, 1.56, 0.275);
wall.rotation.y = (-100 * Math.PI) / 180;
scene.add(lamp, lamp.target, soft, wall);

let t = 0, home: THREE.Object3D | null = null, sway: (t: number) => { roll: number; shake: number } = () => ({ roll: 0, shake: 0 });
const set: Stage = {
  scene, camera, look: { exposure: 1, amber: 0, bloom: 0.3, bloomThreshold: 1.6 },
  update(rdt) {
    t += rdt;
    memoryAt(t);
    const u = reduced() ? 0 : Math.min(1, t / SECS), s = reduced() ? { roll: 0, shake: 0 } : sway(t), a = s.shake * 0.02;
    camera.position.lerpVectors(FROM, TO, u * u * (3 - 2 * u));
    camera.position.x += Math.sin(t * 43) * a;
    camera.position.y += Math.sin(t * 57 + 1) * a;
    camera.lookAt(AT);
    camera.rotateZ(THREE.MathUtils.degToRad(s.roll));
  },
};
/** Its shaders, in the background, long before it is needed. Never rejects. */
export async function readyMemoryAlone(): Promise<void> {
  try {
    if (!memoryUnitIn()) buildMemoryUnit(scene);
    const was = memoryUnitIn()!;
    takeMemoryUnit(scene);
    const built = buildShaders(scene, camera, scene); // it has gone through the scene when it returns
    takeMemoryUnit(was);
    await built;
  } catch (e) {
    console.error(e);
  }
}
/** The blow strikes it now. `move`: how the picture is thrown about, as in the cabin. */
export function showMemoryAlone(amber: number, move: typeof sway): void {
  if (!memoryUnitIn()) buildMemoryUnit(scene);
  home ??= memoryUnitIn();
  takeMemoryUnit(scene);
  t = 0;
  sway = move;
  set.look.amber = amber;
  stage.now = set;
  set.update(0);
}
export const memoryAloneNow = (): boolean => stage.now === set;
/** The unit goes back to where it belongs. Safe to call at any time. */
export function leaveMemoryAlone(): void {
  if (stage.now === set) stage.now = null;
  if (!home) return;
  if (memoryUnitIn() === scene) takeMemoryUnit(home); // else the cabin has come meanwhile and taken it
  home = null;
  memoryAt(Infinity);
}
