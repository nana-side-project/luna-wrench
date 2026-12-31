// The moment Mira's memory is damaged, for the build that has no cabin (the single file) or whose cabin has not come in time: a small set
// (render/stage.ts) with a piece of the round wall, the head of her column, the handrail and her screen, each where it stands in the cabin, so
// that the same shots show the same thing. What happens there is that of the cabin (world/memory-loss.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rad, smooth } from '../core/math';
import { reduced } from '../game/state';
import { buildShaders } from '../render/post';
import { stage, type Stage } from '../render/stage';
import { shotFov, type CabinShot } from './cabin';
import { buildWiring, screenCanvas, takeWiring, wiringAt, wiringIn } from './memory-loss';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 20);
scene.background = new THREE.Color(0x010204);
/** One lamp, his; round about it is dark. */
const lamp = new THREE.SpotLight(0xffd3a4, 9, 6, 1.1, 1, 1.4), soft = new THREE.HemisphereLight(0xe8dccb, 0x4a3526, 0.14);
lamp.position.set(0.5, 3, -0.45);
lamp.target.position.set(0.75, 1.6, 0.1);
scene.add(lamp, lamp.target, soft);

function buildRoom(): void {
  const paint = (g: THREE.BufferGeometry, color: string): THREE.BufferGeometry => {
    const k = new THREE.Color(color), n = g.attributes.position!.count;
    return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat()), 3));
  };
  const round = (rows: readonly (readonly [number, number])[], color: string, from = 0, to = 360): THREE.BufferGeometry => paint(new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), 40, rad(from), rad(to - from)), color);
  const front = (g: THREE.BufferGeometry, y: number): THREE.BufferGeometry => g.rotateY(rad(25)).translate(0, y, 0);
  const all = [
    round([[1.6, 1.2], [1.47, 1.6], [1.41, 1.9], [1.353, 2.2]], '#a39478', 20, 130), round([[1.345, 2.215], [1.33, 2.25], [1.345, 2.285]], '#a34a1b', 20, 130),
    round([[1.33, 2.29], [1.303, 2.4], [1.21, 2.8], [1.05, 3.3], [0.3, 3.7]], '#978a70', 20, 130), round([[0.185, 1.2], [0.185, 2.36]], '#a39478'),
    round([[0.185, 2.355], [0.215, 2.365], [0.225, 2.4], [0.225, 2.47], [0.205, 2.5], [0.15, 2.515], [0.11, 2.6], [0.1, 2.72], [0.085, 3.7]], '#7a5c34'),
    paint(new THREE.TorusGeometry(0.98, 0.019, 6, 24, rad(100)).rotateX(Math.PI / 2).rotateY(rad(62)).translate(0, 2.08, 0), '#77736a'),
    front(paint(new THREE.BoxGeometry(0.325, 0.6, 0.11).translate(0, 0, 0.18), '#a39478'), 1.62), front(paint(new THREE.TorusGeometry(0.118, 0.014, 6, 24).translate(0, 0.125, 0.24), '#a34a1b'), 1.62),
    front(paint(new THREE.CircleGeometry(0.108, 24).translate(0, 0.125, 0.2375), '#1b1a18'), 1.62), ...[-0.05, 0, 0.05].map((x) => front(paint(new THREE.BoxGeometry(0.007, 0.19, 0.01).translate(x, 0.125, 0.245), '#77736a'), 1.62)),
  ].map((g) => g.toNonIndexed());
  const room = new THREE.Mesh(mergeGeometries(all), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  const box = new THREE.Group(), shell = new THREE.Mesh(mergeGeometries([
    paint(new THREE.BoxGeometry(0.62, 0.38, 0.1).translate(0, 0, -0.06), '#a39478'), paint(new THREE.BoxGeometry(0.535, 0.295, 0.008).translate(0, 0, -0.008), '#17130e'), paint(new THREE.BoxGeometry(0.66, 0.022, 0.15).translate(0, 0.203, 0), '#a34a1b'),
  ].map((g) => g.toNonIndexed())), room.material);
  const glass = new THREE.PlaneGeometry(0.51, 0.27), uv = glass.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); // the canvas stands as the cabin's screen wants it
  box.add(shell, new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ map: screenCanvas().tex, color: new THREE.Color(1.9, 1.9, 1.9) })));
  box.position.set(1.254, 1.715, -0.244);
  box.rotation.set(rad(10), rad(101) + Math.PI, 0, 'YXZ');
  scene.add(room, box);
}

let t = 0, since = 0, shot: CabinShot | null = null, home: THREE.Object3D | null = null, built = false;
const from = new THREE.Vector3(), look = new THREE.Vector3();
const set: Stage = {
  scene, camera, look: { exposure: 1, amber: 0, bloom: 0.3, bloomThreshold: 1.6 },
  update(rdt) {
    wiringAt((t += rdt));
    if (!shot) return;
    since += rdt;
    const k = reduced() ? 0 : smooth(0, 1, since / (shot.secs ?? 1)), s = reduced() ? null : (shot.sway?.(since) ?? null), a = (s?.shake ?? 0) * 0.02;
    camera.position.copy(from.copy(shot.pos).lerp(shot.toPos ?? shot.pos, k));
    camera.position.x += Math.sin(t * 43) * a;
    camera.position.y += Math.sin(t * 57 + 1) * a;
    camera.lookAt(look.copy(shot.at).lerp(shot.toAt ?? shot.at, k));
    camera.rotateZ(rad(s?.roll ?? 0));
    camera.fov = shotFov(shot.fov, camera.aspect);
    camera.updateProjectionMatrix();
  },
};
function build(): void {
  if (!wiringIn()) buildWiring(scene);
  if (!built) buildRoom();
  built = true;
}
/** Its shaders, in the background, long before it is needed. Never rejects. */
export async function readyMemoryAlone(): Promise<void> {
  try {
    build();
    const was = wiringIn()!;
    takeWiring(scene);
    const ready = buildShaders(scene, camera, scene); // it has gone through the scene when it returns
    takeWiring(was);
    await ready;
  } catch (e) {
    console.error(e);
  }
}
/** The blow strikes now. */
export function showMemoryAlone(amber: number): void {
  build();
  home ??= wiringIn();
  takeWiring(scene);
  t = 0;
  set.look.amber = amber;
  set.look.exposure = 1.3;
  stage.now = set;
}
/** Cut to another look at it. */
export function aloneShot(s: CabinShot): void {
  shot = s;
  since = 0;
  set.update(0);
}
export const memoryAloneNow = (): boolean => stage.now === set;
/** The cables go back to where they belong. Safe to call at any time. */
export function leaveMemoryAlone(): void {
  if (stage.now === set) stage.now = null;
  if (!home) return;
  if (wiringIn() === scene) takeWiring(home); // else the cabin has come meanwhile and taken them
  home = null;
  wiringAt(Infinity);
}
