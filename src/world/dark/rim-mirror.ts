// The old mirror on the rim by itself, for whoever stands on the plain's side of it: world (-19, 239.2), its foot on y 2, glass at y 4.
// The very iron of the crater's own (mirror-shape.ts), with materials that the plain's sun lights. It looks south-west and down, sunward:
// from the plain in the north one sees its back.
import * as THREE from 'three';
import { DARK_TAU } from '../../config/ch2-dark';
import { lerp, mulberry32, smooth } from '../../core/math';
import { sunAt } from '../sky';
import { normalOf } from './beams';
import { START } from './light';
import { HALF_A, mirrorShape } from './mirror-shape';
import { PLAN as P, RAD, groundAt } from './plan';


/** The low sun in an old glass: brightest towards one corner, dull with dust, darker at its rim, a few long scratches. */
function sunInIt(N = 64): THREE.DataTexture {
  const px = new Uint8Array(N * N * 4), r = mulberry32(23), soil = Array.from({ length: 81 }, () => r()), lines = Array.from({ length: 5 }, () => [r(), r() * 1.2 - 0.1, (r() - 0.5) * 0.5] as const);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1), y = j / (N - 1), a = x * 7.99, b = y * 7.99, p = Math.floor(a), q = Math.floor(b), s = smooth(0, 1, a - p), t = smooth(0, 1, b - q), at = (m: number, n: number): number => soil[n * 9 + m]!;
      const dust = lerp(lerp(at(p, q), at(p + 1, q), s), lerp(at(p, q + 1), at(p + 1, q + 1), s), t), rim = smooth(0, 0.12, Math.min(x, 1 - x, y, 1 - y));
      const cut = Math.max(...lines.map(([u, v, k]) => 1 - Math.min(1, Math.abs(y - v - (x - u) * k) * N * 0.9))), sun = Math.exp(-((x - 0.66) ** 2 + (y - 0.7) ** 2) * 3.2);
      const k = Math.min(1, (0.16 + 0.72 * sun) * (0.62 + 0.5 * dust) * (0.35 + 0.65 * rim) + 0.16 * cut * rim);
      px.set([255 * k, 255 * k * (0.86 + 0.14 * sun), 255 * k * (0.7 + 0.3 * sun), 255], (j * N + i) * 4);
    }
  const t = new THREE.DataTexture(px, N, N);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A new one each time; its foot is at its origin and it is turned as it stands when he first comes (`Glass`: the glass alone). Whoever takes it away disposes of its geometries and materials. */
export function mirrorAModel(): THREE.Group {
  const g = new THREE.Group(), plate = new THREE.Group(), post = P.A.h - groundAt(P.A.u, P.A.v), shape = mirrorShape(post, HALF_A);
  const iron = new THREE.MeshStandardMaterial({ color: 0x7d808a, roughness: 0.62, metalness: 0.35 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF_A, 2 * HALF_A), new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.22, metalness: 1, emissive: 0xffa348, emissiveIntensity: 1, emissiveMap: sunInIt() }));
  glass.name = 'Glass';
  const foot = new THREE.Mesh(shape.foot, iron), neck = new THREE.Mesh(shape.neck, iron), frame = new THREE.Mesh(shape.frame, iron);
  for (const o of [foot, neck, frame]) o.castShadow = o.receiveShadow = true;
  g.add(foot, neck);
  plate.add(frame, glass);
  plate.position.y = post;
  const s = sunAt(DARK_TAU), a = START().A, l = Math.hypot(1, a.slope), n = normalOf({ x: -s.x, y: -s.y, z: -s.z }, { x: Math.sin(a.az * RAD) / l, y: a.slope / l, z: -Math.cos(a.az * RAD) / l });
  plate.quaternion.setFromEuler(new THREE.Euler(-Math.asin(n.y), Math.atan2(n.x, n.z), 0, 'YXZ'));
  neck.rotation.y = Math.atan2(n.x, n.z);
  g.add(plate);
  return g;
}
