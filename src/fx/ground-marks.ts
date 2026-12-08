// Marks Bolt leaves on the ground: track prints and dig holes. No wind on the Moon, so they stay.
import * as THREE from 'three';
import { FX } from '../config/tuning';
import { r128Diffuse } from '../core/r128-shading';
import { V, col } from '../core/three-helpers';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';

/* ---------- footprints ---------- */
export const FP_N = FX.footprints;
export const prints = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.22, 0.32).rotateX(-Math.PI / 2),
  r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#1c1b19'), roughness: 1, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })),
  FP_N,
);
prints.count = 0;
prints.receiveShadow = true;
prints.frustumCulled = false;
scene.add(prints);

/** Ring-buffer cursor and where the last pair was laid (Bolt lays a new pair every 0.5 m). */
export const printMarks = { i: 0, lastX: 1e9, lastZ: 1e9 };
const pM = new THREE.Matrix4(), pQ = new THREE.Quaternion(), pS = V(1, 1, 1), pP = V(0, 0, 0), UP = V(0, 1, 0);

/** Lay a pair of track prints under Bolt (at pos, facing `face` radians). */
export function addPrints(pos: { x: number; z: number }, face: number): void {
  const fx = Math.sin(face), fz = Math.cos(face);
  pQ.setFromAxisAngle(UP, face);
  for (const sd of [-0.34, 0.34]) {
    const x = pos.x + fz * sd, z = pos.z - fx * sd;
    pP.set(x, heightAt(x, z) + 0.03, z);
    pM.compose(pP, pQ, pS);
    prints.setMatrixAt(printMarks.i, pM);
    printMarks.i = (printMarks.i + 1) % FP_N;
  }
  prints.count = Math.min(FP_N, prints.count + 2);
  prints.instanceMatrix.needsUpdate = true;
  printMarks.lastX = pos.x;
  printMarks.lastZ = pos.z;
}

export function resetPrints(): void {
  prints.count = 0;
  printMarks.i = 0;
  printMarks.lastX = printMarks.lastZ = 1e9;
}

/* ---------- dig holes: a dark pit with a pale rim of thrown-out dust ---------- */
export const HOLE_N = FX.digHoles;
const holeM = new THREE.Matrix4(), holeQ = new THREE.Quaternion(), holeS = V(1, 1, 1), holeP = V(0, 0, 0);
export const holes = new THREE.InstancedMesh(
  new THREE.CircleGeometry(0.5, 18).rotateX(-Math.PI / 2),
  r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#0c0b0a'), roughness: 1, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })),
  HOLE_N,
);
export const rims = new THREE.InstancedMesh(
  new THREE.RingGeometry(0.5, 0.95, 20).rotateX(-Math.PI / 2),
  r128Diffuse(new THREE.MeshStandardMaterial({ color: col('#a39e94'), roughness: 1, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })),
  HOLE_N,
);
holes.count = rims.count = 0;
holes.frustumCulled = rims.frustumCulled = false;
scene.add(holes, rims);
const holeMarks = { i: 0 };

export function addHole(x: number, z: number): void {
  holeQ.setFromAxisAngle(UP, Math.random() * 6.28);
  holeP.set(x, heightAt(x, z) + 0.035, z);
  holeM.compose(holeP, holeQ, holeS);
  holes.setMatrixAt(holeMarks.i, holeM);
  rims.setMatrixAt(holeMarks.i, holeM);
  holeMarks.i = (holeMarks.i + 1) % HOLE_N;
  holes.count = rims.count = Math.min(HOLE_N, holes.count + 1);
  holes.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
}

export function resetHoles(): void {
  holes.count = rims.count = 0;
  holeMarks.i = 0;
}
