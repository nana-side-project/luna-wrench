// three.js helpers shared by every model: colours, toon materials, outlines, canvas textures, glow sprites.
import * as THREE from 'three';
import { noise3 } from './math';

/**
 * A colour from a CSS hex string, in three's linear working space.
 * (r128 needed .convertSRGBToLinear(); with r187 colour management the constructor already does it.)
 */
export const col = (h: string | number): THREE.Color => new THREE.Color(h);

/**
 * A colour whose hex digits are used as raw linear values, exactly as r128 did for `color.set(0x...)`
 * and `new MeshBasicMaterial({color: 0x...})` without colour management.
 */
export const linHex = (h: number): THREE.Color => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace);

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/**
 * Factor that converts an r128 point/spot light intensity to r187 so both light a surface `d` metres away equally.
 * r128 legacy: I * PI * (1 - d/range)^decay.  r187: I * 1/d^newDecay * (1 - (d/range)^4)^2.
 * `newDecay` is the decay given to the r187 light (defaults to the r128 one). A lower decay makes the r187 curve
 * follow the old near-linear fall-off much more closely over the distances that matter.
 * `newRange` is the r187 light's cut-off distance (defaults to the r128 range); fitting it together with `newDecay`
 * keeps a long-reaching light close to r128 over its whole reach instead of only near `d`.
 */
export function legacyLightFactor(range: number, decay: number, d: number, newDecay = decay, newRange = range): number {
  const legacy = Math.PI * Math.pow(Math.max(0, 1 - d / range), decay);
  const cut = Math.max(0, Math.min(1, 1 - Math.pow(d / newRange, 4)));
  const physical = (1 / Math.max(Math.pow(d, newDecay), 0.01)) * cut * cut;
  return physical > 0 ? legacy / physical : 0;
}

/* toon shading: three hard bands */
export const gradTex = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter;
gradTex.needsUpdate = true;

export const toon = (h: string, o?: THREE.MeshToonMaterialParameters): THREE.MeshToonMaterial =>
  new THREE.MeshToonMaterial(Object.assign({ color: col(h), gradientMap: gradTex }, o || {}));

/* inked outline: a slightly larger back-faced copy of the mesh */
export const outlineMat = new THREE.MeshBasicMaterial({ color: linHex(0x07080c), side: THREE.BackSide });
export function outline<T extends THREE.Mesh>(mesh: T, s?: number): T {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(s || 1.06);
  mesh.add(o);
  return mesh;
}

/** A colour texture drawn on a 2D canvas (sRGB). */
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Soft round dot used by sprites, stars and particles. */
export const dotTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.8)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
});

/** Vertical fade (clear at the top, bright at the bottom) for light columns and the test-fire flame. Not colour-managed, as in r128. */
export const beamTex: THREE.CanvasTexture = (() => {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,.18)');
  g.addColorStop(1, 'rgba(255,255,255,.9)');
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
})();

/** An additive glow sprite. */
export function glowSprite(hex: string, scale: number, opacity?: number): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTex,
      color: col(hex),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: opacity == null ? 1 : opacity,
      fog: false,
    }),
  );
  s.scale.setScalar(scale);
  return s;
}

/** A thin rod from a to b. */
export function cyl(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const d = b.clone().sub(a);
  const len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
}

/** A lumpy rock shape. */
export function jitterGeo(seed: number): THREE.IcosahedronGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.72 + noise3(x * 1.7 + seed, y * 1.7, z * 1.7) * 0.56;
    p.setXYZ(i, x * s, y * s * 0.82, z * s);
  }
  g.computeVertexNormals();
  return g;
}
