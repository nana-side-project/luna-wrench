// Loads the four .glb files and applies the material settings the art engineers asked for.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import boltUrl from './assets/bolt.glb?url';
import groundUrl from './assets/ground.glb?url';
import propsUrl from './assets/props.glb?url';
import rocketUrl from './assets/rocket.glb?url';
import detailUrl from './assets/ground_detail.jpg?url';
import earthUrl from './assets/earth.jpg?url';
import { SUN_DIR } from './layout';
import type { Tier } from './quality';
import { glowFromWeld } from './weld';

export interface Assets {
  rocket: THREE.Object3D;
  props: THREE.Object3D;
  bolt: THREE.Object3D;
  ground: THREE.Object3D;
  earth: THREE.Texture;
}

export async function loadAssets(tier: Tier, onStep: (done: number, total: number) => void): Promise<Assets> {
  const gltf = new GLTFLoader();
  // Embedded maps go through <img> instead of fetch(blob:), which a strict page policy (connect-src) can refuse.
  gltf.register((parser) => {
    (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(gltf.manager);
    return { name: 'LW_img_textures' };
  });
  const tex = new THREE.TextureLoader();
  let done = 0;
  const step = <T>(p: Promise<T>): Promise<T> => p.then((v) => (onStep(++done, 6), v));
  const [rocket, props, bolt, ground, detail, earth] = await Promise.all([
    step(loadGlb(gltf, rocketUrl)),
    step(loadGlb(gltf, propsUrl)),
    step(loadGlb(gltf, boltUrl)),
    step(loadGlb(gltf, groundUrl)),
    step(tex.loadAsync(detailUrl)),
    step(tex.loadAsync(earthUrl)),
  ]);
  earth.colorSpace = THREE.SRGBColorSpace;
  earth.anisotropy = 4;
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.anisotropy = tier.anisotropy;

  for (const g of [rocket, props, bolt]) {
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.shadowSide = THREE.FrontSide; // hidden faces were removed from the models, so back faces cannot cast
      if (mat.map) mat.map.anisotropy = 4;
      if (/Eye|LED|Tip/.test(mat.name)) {
        m.castShadow = false;
        mat.color.setRGB(0, 0, 0);
        mat.emissive.set(mat.name === 'Tip_Red' ? '#ff3a1e' : '#23c6ff');
        mat.emissiveIntensity = mat.name === 'Eye_Cyan' ? 2.2 : 2.6;
      }
      if (/^(Rocket_Mech|Bolt_Atlas)$/.test(mat.name)) mat.envMapIntensity = 1.5; // the scene's environment is dim; bare metal needs more of it
      if (mat.name === 'Bolt_Atlas') darkVisor(mat);
      if (mat.name === 'Rocket_Mech') glowFromWeld(mat);
    });
  }
  ground.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    m.receiveShadow = !/^Cliffs/.test(mat.name);
    m.castShadow = mat.name === 'Rock' && !/Rock_4/.test(m.name + (m.parent?.name ?? '')); // Rock_4 = gravel, too small to matter
    for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = tier.anisotropy;
    if (mat.name === 'Cliffs') mat.color.setRGB(0.15, 0.18, 0.3); // the far wall sits back, dark and cool
    if (mat.name === 'Cliffs_Right') mat.color.setRGB(0.48, 0.5, 0.56); // the pale backdrop of the fin and the front leg
    if (/^(Regolith|Rock|Tracks)$/.test(mat.name)) mat.color.setRGB(1.0, 1.0, 1.02).multiplyScalar(mat.name === 'Rock' ? 0.82 : 1); // neutral grey: gold comes from the sun, blue from the fill light
    if (/^(Regolith|Cliffs|Cliffs_Right|Rock|Tracks)$/.test(mat.name)) groundShader(mat, /^(Regolith|Rock)$/.test(mat.name) ? detail : null);
  });
  if (tier.smallTextures) await shrinkTextures([rocket.scene, props.scene, bolt.scene, ground.scene]);
  return { rocket: rocket.scene, props: props.scene, bolt: bolt.scene, ground: ground.scene, earth };
}

/** In the single-file build a model is a data: URL. Decode it here, so that no request is needed at all. */
async function loadGlb(gltf: GLTFLoader, url: string): Promise<GLTF> {
  if (!url.startsWith('data:')) return gltf.loadAsync(url);
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return gltf.parseAsync(bytes.buffer, '');
}

/** The visor is polished black glass: mute its reflections so that only the eyes read. */
function darkVisor(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      float glass = 1. - smoothstep(.10, .20, roughnessFactor);
      material.specularColor *= 1. - .7 * glass; material.specularColorBlended *= 1. - .7 * glass;`);
  };
}

/**
 * Terrain, cliffs, rocks and tracks: a cheap distance tint (each layer cooler and flatter, golden towards the sun), and for the
 * regolith a tiling close-up detail map (normal in RG, albedo factor in B) blended over the baked terrain maps.
 */
function groundShader(mat: THREE.MeshStandardMaterial, detail: THREE.Texture | null): void {
  const sun = new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).normalize();
  mat.customProgramCacheKey = () => `pilot-ground-${detail ? 1 : 0}-${mat.name === 'Rock'}`;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunXZ = { value: sun };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uSunXZ;\n#define RIM ' + (mat.name === 'Rock' ? '1' : '0'))
      .replace('#include <opaque_fragment>', `
        float hazeD = length(vViewPosition);
        vec3 hazeV = (vec4(-vViewPosition, 0.) * viewMatrix).xyz / hazeD;
        float hazeS = smoothstep(.940, 1., dot(normalize(hazeV.xz), uSunXZ)) * exp(-abs(hazeV.y) * 16.);
        outgoingLight = mix(outgoingLight, mix(vec3(.07, .085, .14), vec3(.9, .45, .15), hazeS), .35 * smoothstep(25., 250., hazeD));
        #if RIM > 0 // rocks close to the lens: golden glints on the side of the sun, which the soft focus turns into bright discs
        outgoingLight += vec3(1., .56, .22) * 7. * smoothstep(6.6, 5.9, vViewPosition.z) * smoothstep(.50, .53, dR.z) * (.15 + .85 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 1.5))
          * smoothstep(.35, .95, dot(normal, normalize((viewMatrix * vec4(uSunXZ.x, .9, uSunXZ.y, 0.)).xyz)));
        #endif
        #include <opaque_fragment>`);
    if (!detail) return;
    sh.uniforms.uDetail = { value: detail };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDet;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 detP = vec4(position, 1.);
        #ifdef USE_INSTANCING
          detP = instanceMatrix * detP;
        #endif
        vDet = (modelMatrix * detP).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDet; uniform sampler2D uDetail;');
    if (mat.name === 'Rock') { // a rough broken surface; the slanted mapping is cheap and hides on small stones
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
        float nearLens = smoothstep(7.1, 6.1, vViewPosition.z); // there the soft focus wants a coarse pattern
        vec3 dR = texture2D(uDetail, vec2(vDet.x + .6 * vDet.y, vDet.z - .8 * vDet.y) / mix(.85, 2.2, step(.5, nearLens)), 2.2 * nearLens).xyz;
        diffuseColor.rgb *= mix(1., dR.z * 2., .6);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(dR.x * 2. - 1., (dR.x - dR.y) * .8, 1. - dR.y * 2., 0.)).xyz * 1.1);`);
      return;
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dA = texture2D(uDetail, vDet.xz / 1.6).xyz;
        vec3 dB = texture2D(uDetail, mat2(.8, .6, -.6, .8) * vDet.xz / 5.3).xyz;
        diffuseColor.rgb *= mix(1., dA.z * 2., .55) * mix(1., dB.z * 2., .35);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 dn = (dA.xy * 2. - 1.) * .9 + (dB.xy * 2. - 1.) * .6;
        normal = normalize(normal + (viewMatrix * vec4(dn.x, 0., -dn.y, 0.)).xyz);`);
  };
}

/** Touch devices: smaller maps before the first upload. Colour of the rocket and Bolt stays at full size. */
async function shrinkTextures(roots: THREE.Object3D[]): Promise<void> {
  const limit = new Map<THREE.Texture['source'], number>();
  for (const root of roots) {
    root.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!mat?.isMeshStandardMaterial) return;
      const cap = (t: THREE.Texture | null, px: number): void => { if (t) limit.set(t.source, Math.max(px, limit.get(t.source) ?? 0)); };
      cap(mat.map, /^(Rocket_|Bolt_)/.test(mat.name) ? 2048 : 1024);
      cap(mat.normalMap, 1024);
      cap(mat.aoMap, 512); cap(mat.roughnessMap, 512); cap(mat.metalnessMap, 512);
    });
  }
  for (const [source, px] of limit) { // one at a time, so the originals never pile up in memory
    const img = source.data as ImageBitmap | HTMLImageElement, k = px / Math.max(img.width, img.height);
    if (k >= 1) continue;
    const w = Math.round(img.width * k), h = Math.round(img.height * k);
    let out: ImageBitmap | HTMLCanvasElement | null = null;
    try {
      out = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    } catch { /* no resize support: use a canvas below */ }
    if (!out || out.width !== w) {
      out = document.createElement('canvas');
      out.width = w; out.height = h;
      out.getContext('2d')!.drawImage(img, 0, 0, w, h);
    }
    source.data = out;
    source.needsUpdate = true;
    if ('close' in img) img.close();
  }
}
