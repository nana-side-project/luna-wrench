// Skinning for hard machines: every vertex hangs on one bone, so the shader reads one matrix instead of four. A material
// asks for it with rigid(). Without it (Bolt) three's own skinning is untouched. The geometry needs `skinIndex` only.
import * as THREE from 'three';

const C = THREE.ShaderChunk as Record<string, string>;
const either = (name: string, one: string): void => {
  C[name] = `#if defined( USE_SKINNING ) && defined( RIGID )\n${one}\n#else\n${C[name]}\n#endif`;
};
either('skinbase_vertex', 'mat4 boneMat = getBoneMatrix( skinIndex.x );');
either('skinnormal_vertex', 'objectNormal = mat3( bindMatrixInverse ) * ( mat3( boneMat ) * ( mat3( bindMatrix ) * objectNormal ) );');
either('skinning_vertex', 'transformed = ( bindMatrixInverse * ( boneMat * ( bindMatrix * vec4( transformed, 1. ) ) ) ).xyz;');

/** This material draws rigid SkinnedMeshes. Returns it. */
export function rigid<M extends THREE.Material>(m: M): M {
  m.defines = { ...m.defines, RIGID: '' };
  return m;
}
/** What such meshes draw into the shadow map (their customDepthMaterial); one for all of them. */
export const rigidDepth = rigid(new THREE.MeshDepthMaterial());
