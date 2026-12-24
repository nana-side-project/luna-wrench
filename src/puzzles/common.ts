// Small pieces several puzzles share: the "it matches!" chime, the light column over an answer, part meshes.
import * as THREE from 'three';
import { getModel, getNode } from '../core/models';
import { beamTex, col, glowSprite } from '../core/three-helpers';
import { noiseBurst, tone } from '../audio/sfx';
import { scene } from '../render/renderer';
import { shrinkTextures } from '../render/shrink';
import { halo, litDisplay } from '../world/halo';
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
/** Dies out towards its outline, so it reads as light and not as a glass tube, and round the camera, which may stand in it. */
const softBeam = (sh: THREE.WebGLProgramParametersWithUniforms): void => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <project_vertex>', `#include <project_vertex>
    vec3 bN = normalize((modelViewMatrix * vec4(position.x, 0., position.z, 0.)).xyz);
    vSoft = pow(abs(dot(bN, normalize(vec3(mvPosition.x, 0., mvPosition.z)))), 5.) * smoothstep(1.5, 6., length(mvPosition.xz));`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vSoft * .5 * smoothstep(0., .12, vMapUv.y);');
};
export function lightBeam(x: number, z: number): THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(beamGeo, beamMat.clone());
  m.material.onBeforeCompile = softBeam;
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
  const gl = halo('#7ef3ff', 2.0, 0);
  g.add(gl);
  return gl;
}

/* the four parts (art/blender/game_parts.py), centred on what Bolt holds */
const partsModel = getModel('parts');
shrinkTextures(partsModel, 512, 256);
partsModel.traverse((o) => {
  const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  if (!m.isMesh) return;
  if (m.material.name.startsWith('LED')) m.material.emissiveIntensity = 3; // above 1: small lights bloom
  else m.receiveShadow = true;
});
litDisplay(getNode(partsModel, 'Core_Screen'));
const part = (name: string): THREE.Group => new THREE.Group().add(getNode(partsModel, name).clone());
export const buildPump = (): THREE.Group => part('Pump');
export const buildAntenna = (): THREE.Group => part('Antenna');
export const buildCore = (): THREE.Group => part('Core');
export const buildIgniter = (): THREE.Group => part('Igniter');

/** Put a part back in the ground, hidden. */
export function homePart(m: THREE.Object3D, x: number, z: number, up: number, rx: number, ry: number, rz: number): void {
  if (m.parent !== scene) scene.add(m);
  m.position.set(x, heightAt(x, z) + up, z);
  m.rotation.set(rx, ry, rz);
  m.scale.setScalar(1);
  m.visible = false;
}
