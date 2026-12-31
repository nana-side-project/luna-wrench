// Models and textures: loaded once by boot.ts before main.ts runs, so every world module can build itself
// synchronously at import. Add a file to MODELS or TEXTURES, then read it with getModel() / getTexture().
// Files of a later pack (assets/packs.ts) arrive during play through loadPackModels(); core/packs.ts decides when.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS, TEXTURES } from '../assets/manifest';
import { PACKS } from '../assets/packs';

export type PackName = keyof typeof PACKS;
export type ModelName = keyof typeof MODELS | { [P in PackName]: keyof (typeof PACKS)[P] }[PackName];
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

function newLoader(): GLTFLoader {
  const gltf = new GLTFLoader();
  // Embedded maps go through <img> instead of fetch(blob:), which the same policy refuses.
  gltf.register((parser) => {
    (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(gltf.manager);
    return { name: 'LW_img_textures' };
  });
  return gltf;
}

/** Are the files of this pack part of this build? (Not in the single file.) */
export const packInBuild = (name: PackName): boolean => Object.values<string>(PACKS[name]).every((url) => url !== '');
/** Fetch the models of a later pack. Rejects when one of them does not arrive; asking again fetches only what is missing. */
export async function loadPackModels(name: PackName): Promise<void> {
  const gltf = newLoader();
  await Promise.all(Object.entries<string>(PACKS[name]).map(async ([n, url]) => {
    if (models.has(n)) return;
    const { scene } = await loadGlb(gltf, url);
    if (!models.has(n)) models.set(n, scene); // asked for twice, and the other answer was quicker
  }));
}

/** Forget the models of a later pack and give back what they hold: geometries, materials, textures, and the reflections a set of its own drew of them. */
export function dropPackModels(name: PackName): void {
  for (const n of Object.keys(PACKS[name])) {
    const root = models.get(n);
    if (!root) continue;
    models.delete(n);
    const set = root.parent as THREE.Scene | null;
    if (set?.isScene && set.environment) {
      const drawn = set.environment as THREE.Texture & { renderTarget?: { dispose(): void } | null };
      (drawn.renderTarget ?? drawn).dispose();
      set.environment = null;
    }
    root.removeFromParent();
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      m.geometry?.dispose();
      m.skeleton?.dispose();
      for (const mat of m.material ? [m.material].flat() : []) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
  }
}

/** ms before a file that did not come is asked for once more: a phone that has just changed its network needs a moment. */
const AGAIN = 800;
const twice = <T>(get: () => Promise<T>): Promise<T> => get().catch(() => new Promise((r) => setTimeout(r, AGAIN)).then(get));

/** Load everything in the manifest, each file with one more try. onStep(done, total) runs after each file. */
export async function loadModels(onStep: (done: number, total: number) => void): Promise<void> {
  const gltf = newLoader(), tex = new THREE.TextureLoader();
  const ms = Object.entries<string>(MODELS), ts = Object.entries<string>(TEXTURES), total = ms.length + ts.length;
  let done = 0;
  const step = (): void => onStep(++done, total);
  await Promise.all([
    ...ms.map(async ([n, url]) => {
      models.set(n, (await twice(() => loadGlb(gltf, url))).scene);
      step();
    }),
    ...ts.map(async ([n, url]) => {
      textures.set(n, await twice(() => tex.loadAsync(url)));
      step();
    }),
  ]);
}
