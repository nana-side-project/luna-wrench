import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inPicture, emptyUnseen } from '../../src/world/casters';

const cam = new THREE.PerspectiveCamera(50, 2, 0.1, 500);
cam.position.set(0, 2, 0); // looks along -z
cam.updateMatrixWorld(true);
const mesh = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, y, z);
  m.rotation.y = turn;
  m.updateMatrixWorld(true);
  return m;
};
const draw = (m: THREE.Mesh): number => {
  m.onBeforeRender(null!, null!, cam, m.geometry, null!, null!);
  const n = m.geometry.drawRange.count;
  m.onAfterRender(null!, null!, cam, m.geometry, null!, null!);
  return n;
};

describe('what is out of the picture costs nothing', () => {
  it('a flat mat under the lower edge is left out, though its sphere reaches into the picture', () => {
    const mat = mesh(3, 0.05, 3, 0, 0, -1.9);
    const sphere = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    expect(sphere.intersectsObject(mat)).toBe(true);
    expect(inPicture(mat, cam)).toBe(false);
    expect(inPicture(mesh(3, 0.05, 3, 0, 0, -4), cam)).toBe(true);
  });
  it('a large thing beside the picture is left out, one that fills all of it is not', () => {
    expect(inPicture(mesh(20, 8, 20, 24, 3, -4, 0.7), cam)).toBe(false);
    expect(inPicture(mesh(200, 200, 2, 0, 0, -20), cam)).toBe(true); // no corner of it is in the picture
    expect(inPicture(mesh(6, 6, 6, 0, 2, 0), cam)).toBe(true); // he stands in it
  });
  it('a mat with something tall at its far end: the tall corner alone counts', () => {
    const g = mergeGeometries([new THREE.BoxGeometry(6, 0.05, 2, 12, 1, 4), new THREE.BoxGeometry(0.2, 3, 0.2).translate(-2.9, 1.5, 0.5)]), m = new THREE.Mesh(g);
    m.position.set(4.6, 0, -3.2); // mat and post stand beside the picture
    m.rotation.y = Math.PI;
    m.updateMatrixWorld(true);
    expect(inPicture(m, cam)).toBe(false);
    m.position.z = -9;
    m.updateMatrixWorld(true);
    expect(inPicture(m, cam)).toBe(true);
  });
  it('whatever has a corner in the picture is there, however it is turned', () => {
    for (let k = 0; k < 40; k++) {
      const m = mesh(1 + (k % 5), 1, 1 + (k % 3), Math.sin(k) * 9, 1 + Math.cos(k * 3) * 4, -2 - (k % 7) * 2, k), p = m.geometry.getAttribute('position'), v = new THREE.Vector3();
      let some = false;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(cam);
        some ||= Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1;
      }
      if (some) expect(inPicture(m, cam)).toBe(true);
    }
  });
  it('drawn in full or not at all, and the shadow pass finds it whole again; what was asked before is still asked', () => {
    const near = mesh(1, 1, 1, 0, 2, -5), far = mesh(1, 1, 1, 0, 2, 9);
    let asked = 0;
    near.onBeforeRender = far.onBeforeRender = () => void asked++;
    const g = new THREE.Group().add(near, far);
    emptyUnseen(g);
    expect([draw(near), draw(far), asked]).toEqual([Infinity, 0, 1]);
    expect(far.geometry.drawRange.count).toBe(Infinity);
  });
});
