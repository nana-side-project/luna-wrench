// The crack in her skirt as one sees it: black with frost at its lips, a few grains that come loose and sink, frost on the soil under it;
// and the plate that closes it. Crack, plate and rivets are pieces of her mended steel (world/ship-mend.ts): no draw call of their own.
import * as THREE from 'three';
import { cue } from '../../../audio/sfx';
import { CRACK as C, PATCH } from '../../../config/ch2-ship';
import { clamp01, mulberry32, smooth } from '../../../core/math';
import { canvasTex } from '../../../core/three-helpers';
import { place } from '../../../story/mend-score';
import { onRepaired, rocket, ship } from '../../../world/rocket';
import { heatPiece, movePiece, showPieces } from '../../../world/ship-mend';
import { hullR, pol } from '../../../world/ship-stance';
import { heightAt } from '../../../world/terrain';

export type Look = 'none' | 'open' | 'closed';
const RIVETS = PATCH.rivets.map((_, i) => `rivet${i}`);
/** Where it is, in the world. */
export const crackAt = (out = 0, up = 0, right = 0): THREE.Vector3 => rocket.inner.localToWorld(pol(C.az + (right / 1.96) * 57.3, hullR(C.y) + C.lift + out, C.y + up));

/* ---------- frost on the soil, and the grains ---------- */
interface Frost {
  soil: THREE.Mesh;
  grains: THREE.Points;
  /** how far each has sunk, 0..1 */
  way: number[];
}
let frost: Frost | null = null;
let look: Look = 'none';
/** 1 the grains sink .. 0 they have stopped. */
let flow = 0;
function build(): Frost {
  const { az, r, size } = C.frost, mid = place(az, r), rng = mulberry32(74), RINGS = 7, N = 22;
  // a breath of white, thickest in the middle, that breaks up into needles at its edge
  const tex = canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) {
      const a = rng() * Math.PI * 2, d = rng() ** 0.8 * 78, r2 = 12 + 26 * rng(), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, f = g.createRadialGradient(x, y, 0, x, y, r2);
      f.addColorStop(0, `rgba(255,255,255,${0.2 * (1 - d / 110)})`);
      f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f;
      g.fillRect(x - r2, y - r2, 2 * r2, 2 * r2);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 1700; i++) {
      const a = rng() * Math.PI * 2, d = rng() ** 0.62 * 122, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, b = rng() * Math.PI, l = 0.5 + 2.6 * rng() ** 2;
      g.strokeStyle = `rgba(255,255,255,${(0.25 + 0.6 * rng()) * (1 - (d / 124) ** 2)})`;
      g.lineWidth = 0.7 + 0.7 * rng();
      g.beginPath();
      g.moveTo(x - Math.cos(b) * l, y - Math.sin(b) * l);
      g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
      g.stroke();
    }
  });
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= RINGS; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, d = (size * j) / RINGS, x = mid.x + Math.sin(a) * d, z = mid.z + Math.cos(a) * d * 0.8;
      pos.push(x, heightAt(x, z) + 0.03, z);
      uv.push(0.5 + (Math.sin(a) * j) / RINGS / 2, 0.5 + (Math.cos(a) * j) / RINGS / 2);
      if (j < RINGS && i < N) {
        const p = j * (N + 1) + i, q = p + N + 1;
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const soil = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: 0xdcebff, roughness: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  soil.receiveShadow = true;
  soil.renderOrder = 2;
  const p = new THREE.BufferGeometry(), n = C.grains.n;
  p.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  p.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  const dot = canvasTex(32, 32, (c) => {
    const r2 = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    r2.addColorStop(0, 'rgba(255,255,255,1)');
    r2.addColorStop(0.3, 'rgba(255,255,255,.85)');
    r2.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r2;
    c.fillRect(0, 0, 32, 32);
  });
  const grains = new THREE.Points(p, new THREE.PointsMaterial({ size: C.grains.size, map: dot, vertexColors: true, transparent: true, depthWrite: false }));
  grains.frustumCulled = false;
  grains.renderOrder = 3;
  // both hang on her: far away nobody sees them, and they are not drawn
  ship.near.attach(soil);
  ship.near.attach(grains);
  return { soil, grains, way: Array.from({ length: n }, (_, i) => i / n) };
}
/** How she looks there. closed: the plate sits, cold. */
export function showCrack(to: Look): void {
  look = to;
  showPieces({ crack: to === 'open', patch: to === 'closed', ...Object.fromEntries(RIVETS.map((r) => [r, to === 'closed'])) });
  for (const p of ['patch', ...RIVETS]) (movePiece(p, null), heatPiece(p, 0));
  flow = to === 'open' ? 1 : 0;
  if (to === 'open') frost ??= build();
  if (!frost) return;
  frost.grains.visible = to === 'open';
  frost.soil.visible = to !== 'none';
}
export const crackLook = (): Look => look;
/** The last blow: nothing leaves her any more. What is in the air still comes down. */
export const stopFrost = (): void => void (flow = 0);

const v = new THREE.Vector3();
/** Once a frame. near: m from him to it; what is heard gets softer with it. */
export function stepCrack(rdt: number, near: number): void {
  if (!frost || !frost.grains.visible) return;
  const G = C.grains, p = frost.grains.geometry.getAttribute('position') as THREE.BufferAttribute, c = frost.grains.geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < G.n; i++) {
    let w = frost.way[i]!;
    if (w >= 1 && !flow) {
      c.setW(i, 0);
      continue;
    }
    if (w >= 1) {
      w -= 1;
      if (i % 2 === 0 && near < G.heard) cue('frostGrain', { level: 1 - 0.7 * (near / G.heard) });
    }
    frost.way[i] = w += rdt / G.secs;
    const u = clamp01(w), from = C.y - 0.2 + 0.13 * i; // it hangs at the lip a moment, then sinks, on and on more quickly, as things do here
    const s = Math.max(0, (u - 0.16) / 0.84);
    v.copy(pol(C.az - 1.5 + (i % 3) * 1.4 - s * 3, hullR(C.y) + C.lift + 0.03 + G.out * s + G.drift * s * (0.4 + 0.2 * i), from));
    v.y -= (from - 1.5) * s ** 1.6;
    rocket.inner.localToWorld(v);
    frost.grains.worldToLocal(v);
    p.setXYZ(i, v.x, v.y, v.z);
    const glint = 0.62 + 0.38 * Math.sin(u * 23 + i * 2);
    c.setXYZW(i, glint, glint, glint, smooth(0, 0.1, u) * (1 - smooth(0.9, 1, u)));
  }
  p.needsUpdate = c.needsUpdate = true;
}

/* ---------- the plate in his hands, and under his blows ---------- */
const m = new THREE.Matrix4(), OUT = pol(C.az, 1, 0);
/** out: m from its place, straight away from her; up: m; tip: how far its lower edge still stands off (radians). */
export function putPlate(out: number, up = 0, tip = 0): void {
  if (!out && !up && !tip) return movePiece('patch', null);
  const mid = pol(C.az, hullR(C.y) + C.lift, C.y + PATCH.h), side = pol(C.az + 90, 1, 0);
  m.makeRotationAxis(side, -tip).setPosition(0, 0, 0);
  v.copy(mid).applyMatrix4(m);
  m.setPosition(mid.sub(v).addScaledVector(OUT, out).add(v.set(0, up, 0)));
  movePiece('patch', m);
}

// another game, or an older save: her skin there is whole, until a station says otherwise
onRepaired.push((n) => void (n < 4 && look !== 'none' && showCrack('none')));
