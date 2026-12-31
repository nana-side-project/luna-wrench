// The old mirror on the rim by itself, for whoever stands on the plain's side of it: world (-19, 239.2), glass at y 4.
// STUB (package dark): a bare frame in its place and size.
import * as THREE from 'three';

/** A new one each time; its foot is at its origin and it is turned as it stands when he first comes. Dispose of it with disposeOf(). */
export function mirrorAModel(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 8, 32), new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 0.7 }));
  m.position.y = 2;
  g.add(m);
  return g;
}
