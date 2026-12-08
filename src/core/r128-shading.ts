// Shader patches that give three r187 materials back the r128 look the prototype was approved with.
// Only imports three, so pure modules (terrain, tests) can use it without a DOM.
import * as THREE from 'three';

/**
 * r187 conserves energy between the specular and diffuse lobes of MeshStandardMaterial: direct diffuse is scaled by
 * (1 - F) and ambient/hemisphere diffuse by (1 - singleScattering - multiScattering). r128 did neither, so the matte
 * grey ground and rocks (roughness ~1, metalness 0) came out 1.5-2.5% darker than in the prototype. This chunk is
 * r187's own with those two factors removed.
 */
const R128_DIFFUSE_CHUNK = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('irradiance * diffuseBRDF * ( 1.0 - F )', 'irradiance * diffuseBRDF')
  .replace(
    'irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering )',
    'irradiance * BRDF_Lambert( material.diffuseContribution )',
  );

if (R128_DIFFUSE_CHUNK === THREE.ShaderChunk.lights_physical_pars_fragment) {
  console.warn('[r128-shading] lights_physical_pars_fragment changed in this three.js version; diffuse patch not applied');
}

/**
 * Restore r128's diffuse lighting on a matte dielectric MeshStandardMaterial (terrain, rocks, ground marks).
 * Chains with any onBeforeCompile already set (the terrain's r128 bump patch). Returns the material.
 */
export function r128Diffuse<T extends THREE.MeshStandardMaterial>(mat: T): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', R128_DIFFUSE_CHUNK);
  };
  mat.customProgramCacheKey = () => prevKey + '|r128-diffuse';
  return mat;
}
