// Models and textures: loaded once by boot.ts before main.ts runs, so every world module can build itself
// synchronously at import. Add a file to MODELS or TEXTURES, then read it with getModel() / getTexture().
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS, TEXTURES } from '../assets/manifest';

export type ModelName = keyof typeof MODELS;
export type TextureName = keyof typeof TEXTURES;

const models = new Map<string, THREE.Group>();
const textures = new Map<string, THREE.Texture>();

/** The root of a loaded .glb. It is the one shared instance: clone() it to place it more than once. */
export function getModel(name: ModelName): THREE.Group {
  const m = models.get(name);
  if (!m) throw new Error(`model not loaded: ${String(name)}`);
  return m;
}
export function getTexture(name: TextureName): THREE.Texture {
  const t = textures.get(name);
  if (!t) throw new Error(`texture not loaded: ${String(name)}`);
  return t;
}
/** A named node of a loaded model; throws when the art and the code disagree. */
export function getNode<T extends THREE.Object3D = THREE.Object3D>(root: THREE.Object3D, name: string): T {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`node not found: ${name}`);
  return o as T;
}

/** In the single-file build a model is a data: URL. Decode it here: a strict page policy (connect-src) refuses fetch(data:). */
async function loadGlb(gltf: GLTFLoader, url: string): Promise<GLTF> {
  if (!url.startsWith('data:')) return gltf.loadAsync(url);
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return gltf.parseAsync(bytes.buffer, '');
}

/** Load everything in the manifest. onStep(done, total) runs after each file. */
export async function loadModels(onStep: (done: number, total: number) => void): Promise<void> {
  const gltf = new GLTFLoader(), tex = new THREE.TextureLoader();
  // Embedded maps go through <img> instead of fetch(blob:), which the same policy refuses.
  gltf.register((parser) => {
    (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(gltf.manager);
    return { name: 'LW_img_textures' };
  });
  const ms = Object.entries<string>(MODELS), ts = Object.entries<string>(TEXTURES), total = ms.length + ts.length;
  let done = 0;
  const step = (): void => onStep(++done, total);
  await Promise.all([
    ...ms.map(async ([n, url]) => {
      models.set(n, (await loadGlb(gltf, url)).scene);
      step();
    }),
    ...ts.map(async ([n, url]) => {
      textures.set(n, await tex.loadAsync(url));
      step();
    }),
  ]);
}
