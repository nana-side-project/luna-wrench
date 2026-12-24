// Smaller copies of a model's textures on touch devices, made before the first upload to the GPU.
import * as THREE from 'three';
import { tier } from './quality';

const MAPS = ['map', 'normalMap', 'emissiveMap', 'aoMap', 'roughnessMap', 'metalnessMap'] as const;

/**
 * Scale every texture under `root` down to at most maxPx on its longer side. Does nothing on a PC (tier.smallTextures
 * false), so callers need no check of their own. `ormPx` caps the occlusion/roughness/metalness maps, which stand a
 * smaller size than the rest. Call it once, right after getModel(), before anything renders.
 */
export function shrinkTextures(root: THREE.Object3D, maxPx: number, ormPx = maxPx): void {
  if (!tier.smallTextures) return;
  const cap = new Map<THREE.Texture['source'], number>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      for (const key of MAPS) {
        const t = (m as THREE.MeshStandardMaterial)[key];
        if (t) cap.set(t.source, Math.max(key === 'aoMap' || key === 'roughnessMap' || key === 'metalnessMap' ? ormPx : maxPx, cap.get(t.source) ?? 0));
      }
    }
  });
  for (const [source, px] of cap) shrinkSource(source, px);
}

/** The same for one texture (Earth, detail maps). */
export function shrinkTexture(t: THREE.Texture, maxPx: number): void {
  if (tier.smallTextures) shrinkSource(t.source, maxPx);
}

function shrinkSource(source: THREE.Texture['source'], px: number): void {
  const img = source.data as HTMLImageElement | HTMLCanvasElement | ImageBitmap | null;
  if (!img || !img.width) return;
  const k = px / Math.max(img.width, img.height);
  if (k >= 1) return;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  source.data = c;
  source.needsUpdate = true;
  if ('close' in img) img.close();
}
