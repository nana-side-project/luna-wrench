// Lit things on the hardware: the haze round a lamp, and the cyan display of the core (carried, and mounted on the ship).
import * as THREE from 'three';
import { canvasTex, col, glowSprite } from '../core/three-helpers';

const haloTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, a = (Math.exp(-t * 5.5) * 0.85 + 0.15 * Math.exp(-t * 2)) * (1 - t) ** 1.5;
    r.addColorStop(t, `rgba(255,255,255,${a.toFixed(4)})`);
  }
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});

/** Like glowSprite(), but it falls off so steeply that the edge of the sprite never shows. */
export function halo(hex: string, scale: number, opacity?: number): THREE.Sprite {
  const s = glowSprite(hex, scale, opacity);
  s.material.map = haloTex;
  return s;
}

let displayMat: THREE.MeshBasicMaterial | null = null;
/** How bright the core's display is, 1 as always: it wakes with Bolt's blow. */
export const displayLight = (k: number): void => void displayMat?.color.set(col('#7ef3ff')).multiplyScalar(2 * k);
/** Give a flat, upright screen mesh its picture: a level trace over a grid. Brighter than 1, so it blooms a little. */
export function litDisplay(mesh: THREE.Mesh): void {
  if (!displayMat) {
    const map = canvasTex(256, 140, (g, w, h) => {
      const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6);
      r.addColorStop(0, '#a9b4b8');
      r.addColorStop(1, '#465256');
      g.fillStyle = r;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,20,30,.35)';
      for (let x = 16; x < w; x += 32) g.fillRect(x, 0, 2, h);
      for (let y = 14; y < h; y += 28) g.fillRect(0, y, w, 2);
      g.fillStyle = '#fff';
      for (let i = 0; i < 12; i++) {
        const b = 18 + 74 * Math.abs(Math.sin(i * 1.7 + 0.6));
        g.fillRect(20 + i * 18.4, h - 18 - b, 11, b);
      }
    });
    displayMat = new THREE.MeshBasicMaterial({ map, color: col('#7ef3ff').multiplyScalar(2) });
  }
  const g = mesh.geometry, p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) - min.x) / (max.x - min.x), (p.getY(i) - min.y) / (max.y - min.y)], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.material = displayMat;
}
