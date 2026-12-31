// The round orange thing in his chest and the hole it came out of, in the pillar of the ship: made by one function, so that the one
// notch on their rims is the same. Nobody ever says so. Seen from in front, both have it at NOTCH.at; in his chest the round
// thing sits turned by half a round, because he looks down at it from behind. Nothing explains that; do not "repair" it.
import * as THREE from 'three';

/** at: degrees clockwise from the top; half: half its width; size: of both, over what the model of the ship had. */
export const NOTCH = { at: 52, half: 15, size: 1.2 } as const;
const D = Math.PI / 180, ROUND = 60;

/** A turned shape [radius, z]. Within the notch the radius is held under `most` or over `least`. */
function turned(profile: readonly (readonly [number, number])[], mat: THREE.Material, cut: { most?: number; least?: number } = {}): THREE.Mesh {
  const mid = NOTCH.at * D, w = NOTCH.half * D, away = (a: number): number => Math.atan2(Math.sin(a - mid), Math.cos(a - mid));
  const an = Array.from({ length: ROUND }, (_, i) => (i * 360 * D) / ROUND);
  for (const k of [-1.01, -0.99, -0.5, 0, 0.5, 0.99, 1.01]) an.push(mid + w * k);
  an.sort((a, b) => a - b);
  const pos: number[] = [], idx: number[] = [], n = an.length;
  for (const [r, z] of profile)
    for (const a of an) {
      let q = r;
      if (Math.abs(away(a)) < w) q = Math.max(cut.least ?? 0, Math.min(cut.most ?? 9, q));
      pos.push(q * Math.sin(a) * NOTCH.size, q * Math.cos(a) * NOTCH.size, z * NOTCH.size);
    }
  for (let j = 0; j < profile.length - 1; j++)
    for (let k = 0; k < n; k++) {
      const a = j * n + k, b = j * n + ((k + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  const soft = new THREE.BufferGeometry();
  soft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  soft.setIndex(idx);
  const g = soft.toNonIndexed();
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const paint = (color: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });

const GLOW = [2.4, 1.15, 0.28] as const;
export interface RoundThing {
  group: THREE.Group;
  /** how bright its middle is, 1: as it always is */
  glow(k: number): void;
}
/** The round thing, its face to +z. */
export function roundThing(): RoundThing {
  const group = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color: new THREE.Color(...GLOW), side: THREE.DoubleSide });
  const face = turned([[0.0465, 0.008], [0.0005, 0.0105]], light, { most: 0.034 });
  face.castShadow = face.receiveShadow = false;
  group.add(
    turned([[0.046, -0.1], [0.058, -0.098], [0.058, -0.03]], paint(0x2a2622, 0.6), { most: 0.04 }),
    turned([[0.058, -0.032], [0.063, -0.026], [0.063, 0.008], [0.059, 0.015], [0.049, 0.016], [0.046, 0.008]], paint(0xd8590f, 0.55, 0.1), { most: 0.036 }),
    face,
  );
  return { group, glow: (k) => void light.color.setRGB(GLOW[0] * k, GLOW[1] * k, GLOW[2] * k) };
}
/** The hole that waits for it, its opening to +z: an orange rim with a dent outwards at the same angle, dark and empty inside. */
export function holeRing(): THREE.Group {
  const k = 1 / NOTCH.size, p = (list: readonly (readonly [number, number])[]): (readonly [number, number])[] => list.map(([r, z]) => [r * k, z * k]);
  const g = new THREE.Group(), dent = { least: 0.103 * k };
  const steel = paint(0x34302c, 0.6, 0.3), dark = paint(0x0b0a09, 0.95);
  g.add(
    turned(p([[0.12, -0.004], [0.118, 0.012], [0.112, 0.016], [0.086, 0.017], [0.08, 0.01]]), paint(0xbe6428, 0.7), dent),
    turned(p([[0.08, 0.01], [0.079, -0.012], [0.078, -0.13]]), steel, dent),
    turned(p([[0.11, -0.13], [0.0005, -0.131]]), dark),
  );
  g.name = 'Hole_Ring';
  g.position.z = 0.002;
  return g;
}
