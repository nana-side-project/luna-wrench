// The cliffs of the valley as something that casts a shadow, on him, on stones and on what he carries: a coarse skin under the drawn ground,
// drawn into the shadow map alone. The ground itself knows its shade beforehand (SOUTH_GLSL in mesh-material.ts), since the map does
// not reach over the whole valley and has too few texels for its long edges.
import * as THREE from 'three';
import { scene } from '../../render/renderer';
import { heightDrawn } from '../terrain';
import { drawnHeight } from './mesh-clip';
import { beforeSouth, onSouth, southOpen } from './region';

const BOX = { x0: -80, x1: 16, z0: 118, z1: 238, step: 4, under: 0.5 } as const;
/** The lowest ground (as it is drawn) round each point of the grid, so that no straight edge comes out of the soil. */
function skin(): THREE.BufferGeometry {
  const { x0, x1, z0, z1, step } = BOX, nx = (x1 - x0) / step + 1, nz = (z1 - z0) / step + 1, half = step / 2, ground = drawnHeight(heightDrawn), fine = new Float32Array((nx * 2 + 1) * (nz * 2 + 1)), W = nx * 2 + 1;
  for (let j = 0; j < nz * 2 + 1; j++) for (let i = 0; i < W; i++) fine[j * W + i] = ground(x0 + (i - 1) * half, z0 + (j - 1) * half);
  const pos = new Float32Array(nx * nz * 3), index: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      let y = Infinity;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) y = Math.min(y, fine[(j * 2 + b) * W + i * 2 + a]!);
      const k = j * nx + i;
      pos.set([x0 + i * step, y - BOX.under, z0 + j * step], k * 3);
      if (i && j) index.push(k - nx - 1, k - 1, k, k - nx - 1, k, k - nx);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}
let cliffs: THREE.Mesh | null = null;
beforeSouth(() => {
  const g = skin();
  cliffs = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
  cliffs.name = 'ValleyShade';
  cliffs.castShadow = true;
  cliffs.matrixAutoUpdate = cliffs.visible = false;
  g.computeBoundingSphere();
  g.setDrawRange(0, 0);
  cliffs.onBeforeShadow = () => g.setDrawRange(0, Infinity);
  cliffs.onAfterShadow = () => g.setDrawRange(0, 0);
  scene.add(cliffs);
});
onSouth(() => void (cliffs!.visible = southOpen()));
