// The ship as a machine that can move. At load every mesh of the model is taken apart into its connected parts and put
// together again as a few skinned meshes, one bone for every vertex: one for all paint, one for all bare metal, one for
// the small lamps. So a repair, the crew door or a wing costs no draw call of its own, and can swing. The vertices stay
// as the model has them (quantized, each source in its own box): the boxes are undone in the bones' inverse matrices.
// What is not on the ship is left out of the index, so it costs no triangle either; there is no need for bones of size 0.
import * as THREE from 'three';
import { HOLES, POSE } from '../config/ship';
import { getModel, getNode } from '../core/models';
import { rigid, rigidDepth } from '../render/rigid';
import { connectedParts } from './casters';
import { hullR } from './ship-stance';

/* ---------- what there is ---------- */

/** Everything that moves by itself, and what it hangs on. A new bone needs its name here, its joint in PIVOT if it is not the origin, and parts in sort(). */
export const BONES = { body: null, door: 'body', rep1: 'body', rep2: 'body', rep3: 'body', rep4: 'body', cover: 'body', dish: 'rep2', nose: 'body', fin110: 'body', fin222: 'body', finL: 'body', leg: 'body', foot: 'body', terminal: 'body', sunk: 'body' } as const;
export type Bone = keyof typeof BONES;
/** Where a bone's joint is: an empty of the model that also gives its rest pose (the others: the ship's own origin, upright). */
const PIVOT: Partial<Record<Bone, string>> = { door: 'Crew_Door', dish: 'Repair_2_Dish' };

/** What can be on the ship or not. A new group needs its name here and parts in sort(). */
export const GROUPS = ['ship', 'door', 'torn', 'rep1', 'rep2', 'rep3', 'rep4', 'cover', 'panels', 'holed', 'lamp2', 'tip4'] as const;
export type Group = (typeof GROUPS)[number];

/** One connected part of the model, for sort(): in the ship's own frame, azimuth in degrees (0 = the porthole, +z), metres. */
export interface PartShape {
  /** its mesh in the model */
  source: string;
  /** azimuth of its middle; its first and last azimuth, counted on from the middle (they may pass 180) */
  az: number; az0: number; az1: number;
  y0: number; y1: number;
  /** how far from the axis: its middle, and its outermost point */
  r: number; rMax: number;
}
/** The meshes that are one thing as a whole. */
const WHOLE: Readonly<Record<string, readonly [Bone, Group]>> = {
  Crew_Door_Mesh: ['door', 'door'], Wires_Torn: ['body', 'torn'], Repair_1_Mesh: ['rep1', 'rep1'], Repair_2_Mesh: ['rep2', 'rep2'], Repair_2_Dish_Mesh: ['dish', 'rep2'],
  Repair_2_Lamp: ['dish', 'lamp2'], Repair_3_Mesh: ['rep3', 'rep3'], Repair_4_Tip: ['rep4', 'tip4'],
};
const FINS = [[-42, 'finL'], [110, 'fin110'], [222, 'fin222']] as const;
const off = (a: number, b: number): number => Math.abs(turn(a - b));
/** A plate of the hull that is lost where a hole is now, or a small thing that was screwed to it. */
function onLostPlate(p: PartShape): boolean {
  return HOLES.some(([a0, a1, y0, y1]) => {
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
    if (Math.abs(p.y0 - y0) < 0.03 && Math.abs(p.y1 - y1) < 0.03 && off((p.az0 + p.az1) / 2, mid) < 8) return true;
    return p.y1 - p.y0 < 0.6 && p.y0 > y0 - 0.05 && p.y1 < y1 + 0.02 && off(p.az, mid) < half + 1; // the hatch, rails and jets on it
  });
}
/**
 * The bone a part hangs on, and the group it comes and goes with, by where it is on the ship: nose, three wings, low leg and foot,
 * terminal, the plates that are lost, Bolt's igniter with its new cables, and the cover over the hole. The simplified model is sorted by the same rules.
 */
export function sort(p: PartShape): readonly [Bone, Group] {
  const whole = WHOLE[p.source];
  if (whole) return whole;
  if (p.source === 'Repair_4_Mesh') return off(p.az, 146) < 20 || p.y1 > 2.1 ? ['rep4', 'rep4'] : ['cover', 'cover'];
  if (p.source.endsWith('Hull')) {
    if (p.y0 > POSE.nose.above) return ['nose', 'ship'];
    for (const [az, bone] of FINS) if (off(p.az, az) < 7 && p.y0 > 3.78 && p.y1 < 7.4 && p.rMax > hullR((p.y0 + p.y1) / 2) + 0.06 && p.az1 - p.az0 < 20) return [bone, 'ship'];
    if (off(p.az, 180) < 4 && p.y1 < 2 && p.y1 > 1.9 && p.y0 < 1) return ['body', 'holed'];
    return onLostPlate(p) ? ['sunk', 'panels'] : ['body', 'ship'];
  }
  if (off(p.az, 0) < 17 && p.y0 > 0.6 && p.y1 < 1.45 && p.r > 1.2 && p.r < 1.62) return ['terminal', 'ship'];
  if (off(p.az, POSE.leg.az) < 17 && p.y1 < 3.45 && p.r > 1.72) return [p.y1 < 1.9 && p.r > 2 && p.y0 < 1.5 && p.y1 - p.y0 < 0.75 ? 'foot' : 'leg', 'ship'];
  return ['body', 'ship'];
}

/**
 * The skinned meshes, each from these meshes of the model. All of one mesh share a material and its maps. Of a source no
 * more than `cast` triangles go into the shadow map and no more than `far` are drawn from FAR_FROM metres on (its largest parts).
 */
const MESHES = {
  hull: { Rocket_Hull: { cast: 3800 }, Crew_Door_Mesh: { cast: 300, far: 1500 } },
  mech: {
    Rocket_Mech: { cast: 3600, far: 16000 }, Wires_Torn: { cast: 900 }, Repair_1_Mesh: { cast: 700, far: 1200 }, Repair_2_Mesh: {}, Repair_2_Dish_Mesh: { cast: 400 },
    Repair_3_Mesh: { cast: 400, far: 900 }, Repair_4_Mesh: { cast: 700, far: 1400 },
  },
  lamps: { Repair_2_Lamp: {}, Repair_4_Tip: {} },
  farHull: { Far_Hull: {} },
  farMech: { Far_Mech: {} },
} as const satisfies Record<string, Record<string, { cast?: number; far?: number }>>;
export type ShipMesh = keyof typeof MESHES;
const FAR_FROM = 9;
/** Names in the debug hooks. */
const NAMES: Record<ShipMesh, string> = { hull: 'Rocket_Hull', mech: 'Rocket_Mech', lamps: 'Repair_Lamps', farHull: 'Far_Hull', farMech: 'Far_Mech' };

/* ---------- taken apart once, for every rig ---------- */

interface Part {
  shape: PartShape;
  group: Group;
  /** 0: always drawn, also into the shadow map. 1: drawn, but casts nothing. 2: only near by */
  level: 0 | 1 | 2;
  /** three vertex numbers a triangle */
  index: Uint16Array;
}
interface Stock {
  attributes: Record<string, THREE.BufferAttribute>;
  parts: Part[];
  /** the bone of every value of skinIndex, and its inverse matrix at rest */
  slots: { bone: Bone; inverse: THREE.Matrix4 }[];
  material: THREE.MeshStandardMaterial;
  /** from where its distance to the camera is measured (the ship's frame) */
  anchor: THREE.Vector3;
  triangles: number;
}
let stock: Record<ShipMesh, Stock> | null = null;
/** The bones' joints at rest, against the ship's frame and against the bone they hang on. */
const rest = {} as Record<Bone, { world: THREE.Matrix4; local: THREE.Matrix4 }>;
let shapes: PartShape[] = [];
/** Every part with where it went, for whoever sorts them. */
export const partList = (): { shape: PartShape; bone: Bone; group: Group }[] => shapes.map((shape) => ({ shape, bone: sort(shape)[0], group: sort(shape)[1] }));

const deg = THREE.MathUtils.radToDeg;
/** An angle in degrees brought to -180..180. */
function turn(a: number): number {
  return a - 360 * Math.round(a / 360);
}

function shapeOf(source: string, verts: Uint16Array, pos: THREE.BufferAttribute, m: THREE.Matrix4): PartShape {
  const seen = [...new Set(verts)], p = seen.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m)), c = new THREE.Vector3();
  for (const v of p) c.addScaledVector(v, 1 / p.length);
  const az = deg(Math.atan2(c.x, c.z)), s: PartShape = { source, az, az0: az, az1: az, y0: Infinity, y1: -Infinity, r: Math.hypot(c.x, c.z), rMax: 0 };
  for (const v of p) {
    const d = az + turn(deg(Math.atan2(v.x, v.z)) - az);
    s.az0 = Math.min(s.az0, d);
    s.az1 = Math.max(s.az1, d);
    s.y0 = Math.min(s.y0, v.y);
    s.y1 = Math.max(s.y1, v.y);
    s.rMax = Math.max(s.rMax, Math.hypot(v.x, v.z));
  }
  return s;
}

/** The raw values of an attribute as the file has them, `size` to a vertex (padded: buffers want whole words). */
function raw(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number, into: Int16Array | Int8Array | Uint16Array, at: number): void {
  const il = a as THREE.InterleavedBufferAttribute, mixed = il.isInterleavedBufferAttribute, from = mixed ? il.data.array : a.array, stride = mixed ? il.data.stride : a.itemSize, off = mixed ? il.offset : 0;
  if (from.constructor !== into.constructor) throw new Error('the ship is not quantized as expected');
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) into[(at + i) * size + k] = from[i * stride + off + k]!;
}

function takeApart(model: THREE.Object3D): Record<ShipMesh, Stock> {
  model.updateMatrixWorld(true);
  const undo = model.matrixWorld.clone().invert(), inShip = (o: THREE.Object3D): THREE.Matrix4 => undo.clone().multiply(o.matrixWorld);
  for (const b of Object.keys(BONES) as Bone[]) {
    const world = PIVOT[b] ? inShip(getNode(model, PIVOT[b])) : new THREE.Matrix4(), up = BONES[b];
    rest[b] = { world, local: up ? rest[up].world.clone().invert().multiply(world) : world.clone() };
  }
  const out = {} as Record<ShipMesh, Stock>;
  shapes = [];
  for (const [name, sources] of Object.entries(MESHES) as [ShipMesh, Record<string, { cast?: number; far?: number }>][]) {
    const meshes = Object.keys(sources).map((n) => getNode<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(model, n));
    const n = meshes.reduce((a, m) => a + m.geometry.getAttribute('position').count, 0);
    if (n > 65535) throw new Error(`too many vertices in ${name}: ${n}`);
    const position = new Int16Array(n * 4), normal = new Int8Array(n * 4), uv = new Uint16Array(n * 2), bone = new Uint8Array(n * 4), tint = name === 'lamps' ? new Uint8Array(n * 4) : null;
    const parts: Part[] = [], slots: Stock['slots'] = [];
    let at = 0;
    for (const m of meshes) {
      const g = m.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, index = g.index!.array, own = inShip(m), { cast = Infinity, far = Infinity } = sources[m.name]!;
      raw(pos, 4, position, at);
      raw(g.getAttribute('normal'), 4, normal, at);
      raw(g.getAttribute('uv'), 2, uv, at);
      if (tint) for (let i = 0; i < pos.count; i++) tint.set([...m.material.emissive.toArray().map((c) => Math.round(c * 255)), 255], (at + i) * 4);
      const first = slots.length; // a slot undoes the box of one source only
      let drawn = 0, casts = 0;
      const list = connectedParts(g).map((p) => {
        const verts = new Uint16Array(p.tris.length * 3);
        p.tris.forEach((t, i) => verts.set([index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!], i * 3));
        const shape = shapeOf(m.name, verts, pos, own), [b, group] = sort(shape);
        shapes.push(shape);
        let slot = slots.findIndex((s, i) => s.bone === b && i >= first);
        if (slot < 0) slot = slots.push({ bone: b, inverse: rest[b].world.clone().invert().multiply(own) }) - 1;
        for (const v of verts) bone[(at + v) * 4] = slot;
        return { n: p.tris.length, part: { shape, group, level: 2, index: verts.map((v) => v + at) } as Part };
      });
      // the largest parts first: those that fit under the first cap, then those that fit under the second
      for (const p of list) if (casts + p.n <= cast) (casts += p.n), (p.part.level = 0);
      drawn = casts;
      for (const p of list) if (p.part.level === 2 && drawn + p.n <= far) (drawn += p.n), (p.part.level = 1);
      parts.push(...list.map((p) => p.part));
      at += pos.count;
      m.removeFromParent();
    }
    const attributes: Stock['attributes'] = {
      position: new THREE.BufferAttribute(position, 4, true), normal: new THREE.BufferAttribute(normal, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), skinIndex: new THREE.BufferAttribute(bone, 4),
    };
    if (tint) attributes.color = new THREE.BufferAttribute(tint, 4, true);
    out[name] = { attributes, parts, slots, material: meshes[0]!.material, anchor: new THREE.Vector3().setFromMatrixPosition(inShip(meshes[0]!)), triangles: parts.reduce((a, p) => a + p.index.length / 3, 0) };
  }
  return out;
}

/** One part of a mesh by itself, in the ship's frame: to make another one like it. */
export function copyPart(mesh: ShipMesh, which: (p: PartShape) => boolean): THREE.BufferGeometry {
  const s = stock![mesh], i = s.parts.findIndex((p) => which(p.shape)), p = s.parts[i]!, a = s.attributes, slot = s.slots[a.skinIndex!.getX(p.index[0]!)]!;
  const m = rest[slot.bone].world.clone().multiply(slot.inverse), n = new THREE.Matrix3().getNormalMatrix(m), g = new THREE.BufferGeometry(), v = new THREE.Vector3(), N = p.index.length;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2);
  p.index.forEach((x, k) => {
    v.fromBufferAttribute(a.position!, x).applyMatrix4(m).toArray(pos, k * 3);
    v.fromBufferAttribute(a.normal!, x).applyMatrix3(n).normalize().toArray(nor, k * 3);
    uv.set([a.uv!.getX(x), a.uv!.getY(x)], k * 2);
  });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/* ---------- put together ---------- */

export interface Rig {
  /** Stands in the ship's frame (rocket.inner). */
  bones: Record<Bone, THREE.Bone>;
  /** Drawn near by and from far off (the two levels of the LOD), and their meshes. */
  near: THREE.Group;
  far: THREE.Group;
  meshes: Record<ShipMesh, THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>>;
  /** Show or hide groups of parts; the others stay as they are. */
  show(what: Partial<Record<Group, boolean>>): void;
  shown: Readonly<Record<Group, boolean>>;
  /** Every bone back to where the model has it. */
  home(): void;
}
/** The whole ship, wherever a part of her may stand or lie (the ship's frame): she is culled as one, by hand. */
const AROUND = new THREE.Sphere(new THREE.Vector3(0.2, 5.0, 0), 10.5);

/**
 * One more ship out of the same parts: 'now' is the one in the game, 'past' the one of the memories. They share vertices
 * and maps; index, bones and materials are their own. The first call takes the model apart.
 */
export function buildRig(which: 'now' | 'past'): Rig {
  stock ??= takeApart(getModel('rocket'));
  const bones = {} as Rig['bones'], shown = Object.fromEntries(GROUPS.map((g) => [g, true])) as Record<Group, boolean>;
  const home = (): void => {
    for (const b of Object.keys(BONES) as Bone[]) rest[b].local.decompose(bones[b].position, bones[b].quaternion, bones[b].scale);
    if (which === 'now') bones.sunk.scale.set(0.94, 1, 0.94); // the shadow of the lost plates falls from behind the ribs
  };
  for (const [b, up] of Object.entries(BONES) as [Bone, Bone | null][]) {
    bones[b] = new THREE.Bone();
    bones[b].name = `Bone_${b}`;
    if (up) bones[up].add(bones[b]);
  }
  home();
  const near = new THREE.Group(), far = new THREE.Group(), meshes = {} as Rig['meshes'], fill: (() => void)[] = [];
  for (const [name, s] of Object.entries(stock) as [ShipMesh, Stock][]) {
    const g = new THREE.BufferGeometry(), index = new THREE.BufferAttribute(new Uint16Array(s.triangles * 3), 1), upTo: [number, number, number] = [0, 0, 0];
    let from = 0; // the lost plates come first: they are not seen, but still keep the sun out of her
    for (const [k, a] of Object.entries(s.attributes)) g.setAttribute(k, a);
    g.setIndex(index);
    const lamps = name === 'lamps';
    const material = lamps ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) }) : which === 'now' ? s.material : s.material.clone();
    const m = new THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>(g, rigid(material));
    m.name = which === 'now' ? NAMES[name] : `Past_${NAMES[name]}`;
    m.customDepthMaterial = rigidDepth;
    m.castShadow = m.receiveShadow = !lamps;
    m.boundingSphere = AROUND.clone();
    m.bind(new THREE.Skeleton(s.slots.map((x) => bones[x.bone]), s.slots.map((x) => x.inverse)), new THREE.Matrix4());
    fill.push(() => {
      const a = index.array;
      let w = 0;
      if (which === 'now' && !shown.panels) for (const p of s.parts) if (p.level === 0 && p.group === 'panels') a.set(p.index, w), (w += p.index.length);
      from = w;
      for (const level of [0, 1, 2] as const) {
        for (const p of s.parts) if (p.level === level && shown[p.group]) a.set(p.index, w), (w += p.index.length);
        upTo[level] = w;
      }
      index.needsUpdate = true;
      g.setDrawRange(from, w - from);
    });
    m.onBeforeShadow = () => g.setDrawRange(0, upTo[0]);
    m.onAfterShadow = () => g.setDrawRange(from, upTo[2] - from);
    // from farther off, or where she reaches past the camera from behind (only her rim is in the picture), her smallest parts stay away
    m.onBeforeRender = (_r, _s, cam) => {
      const b = cam.matrixWorld.elements, p = eye.copy(s.anchor).applyMatrix4(m.matrixWorld);
      p.set(p.x - b[12], p.y - b[13], p.z - b[14]);
      g.setDrawRange(from, upTo[p.x * b[8] + p.z * b[10] > 0 || p.lengthSq() > FAR_FROM ** 2 ? 1 : 2] - from);
    };
    meshes[name] = m;
    (name === 'farHull' || name === 'farMech' ? far : near).add(m);
  }
  const show = (what: Partial<Record<Group, boolean>>): void => {
    Object.assign(shown, what);
    for (const f of fill) f();
  };
  show({});
  return { bones, near, far, meshes, show, shown, home };
}
const eye = new THREE.Vector3();
