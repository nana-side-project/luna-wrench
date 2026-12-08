// Small pieces several puzzles share: the "it matches!" chime, the light column over an answer, part meshes.
import * as THREE from 'three';
import { beamTex, col, glowSprite, outline, toon } from '../core/three-helpers';
import { noiseBurst, tone } from '../audio/sfx';
import { scene } from '../render/renderer';
import { heightAt } from '../world/terrain';

/** The sound when a clue clicks into place. */
export function matchChime(): void {
  noiseBurst(3200, 0.12, 0.06);
  setTimeout(() => tone(1320, 'triangle', 0.06, 0.25), 60);
  setTimeout(() => tone(1760, 'sine', 0.05, 0.45), 200);
}

/** A soft column of light over a spot, so it can be found from far off. Shares one geometry. */
const beamGeo = new THREE.CylinderGeometry(0.32, 0.55, 9, 20, 1, true);
const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: col('#8ff0ff'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
export function lightBeam(x: number, z: number): THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(beamGeo, beamMat.clone());
  m.position.set(x, heightAt(x, z) + 4.5, z);
  scene.add(m);
  return m;
}

/** A twinkle on the ground over a buried part. */
export function glint(hex: string, scale: number, x: number, z: number, up: number): THREE.Sprite {
  const s = glowSprite(hex, scale, 0);
  s.position.set(x, heightAt(x, z) + up, z);
  scene.add(s);
  return s;
}

/** Each part casts shadows and carries a glow sprite (shown while it floats up and while carried). */
export function partGlow(g: THREE.Group): THREE.Sprite {
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  const gl = glowSprite('#7ef3ff', 2.0, 0);
  g.add(gl);
  return gl;
}

/* the four parts */
export function buildPump(): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 18), toon('#ff7a2e'));
  outline(b, 1.08);
  g.add(b);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 18), toon('#c9ced8'));
  c.position.y = 0.18;
  g.add(c);
  const p = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16, Math.PI), toon('#c9ced8'));
  p.position.set(0.28, 0, 0);
  p.rotation.z = -Math.PI / 2;
  g.add(p);
  return g;
}
export function buildAntenna(): THREE.Group {
  const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 10, 0, Math.PI * 2, 0, 0.85), toon('#efe9dd', { side: THREE.DoubleSide }));
  d.rotation.x = Math.PI;
  d.position.y = 0.3;
  outline(d, 1.05);
  g.add(d);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8), toon('#9aa0ad'));
  m.position.y = 0;
  g.add(m);
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: col('#ff4d3d') }));
  f.position.y = 0.3;
  g.add(f);
  return g;
}
export function buildCore(): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.42), toon('#2a2e39'));
  outline(b, 1.06);
  g.add(b);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.22), new THREE.MeshBasicMaterial({ color: col('#7ef3ff') }));
  s.position.z = 0.215;
  g.add(s);
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.46), toon('#ff7a2e'));
  l.position.y = 0.18;
  g.add(l);
  return g;
}
export function buildIgniter(): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.62, 14), toon('#3a3f4c'));
  outline(b, 1.07);
  g.add(b);
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 16), toon('#ff7a2e'));
    r.rotation.x = Math.PI / 2;
    r.position.y = -0.15 + i * 0.13;
    g.add(r);
  }
  const t = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: col('#7ef3ff') }));
  t.position.y = 0.36;
  g.add(t);
  return g;
}

/** Put a part back in the ground, hidden. */
export function homePart(m: THREE.Object3D, x: number, z: number, up: number, rx: number, ry: number, rz: number): void {
  if (m.parent !== scene) scene.add(m);
  m.position.set(x, heightAt(x, z) + up, z);
  m.rotation.set(rx, ry, rz);
  m.scale.setScalar(1);
  m.visible = false;
}
