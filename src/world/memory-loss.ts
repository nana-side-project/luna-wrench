// Mira's memory is damaged (movie B, docs/design/landing.md). In the cabin hang three cables, from a closed cover on the wall, over the handrail, to
// the head of her column: ordinary things. The blow of the landing springs the cover and tears one of them out: one short, its current
// runs along the others to her, and on her screen pictures go by that she cannot hold. The first is the photo the player cleared in puzzle 1.
// Built in code, but for the pictures (tools/memory-pictures.mjs). All of it is a function of the seconds since the blow (config/memory.ts), so a
// slow device sees the same, and a picture can be taken of any moment.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import pictures from '../assets/textures/memories.jpg?url';
import { LOSS } from '../config/memory';
import { clamp01, lerp, mulberry32, rad, smooth } from '../core/math';
import { reduced } from '../game/state';
import { canvasTex } from '../core/three-helpers';
import { halo } from './halo';
import { screenAt } from './memory-fade';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** A point of the round room: degrees, metres from its middle, height. */
const pol = (az: number, r: number, y: number): THREE.Vector3 => V(Math.sin(rad(az)) * r, y, Math.cos(rad(az)) * r);

/* ---------- her screen ---------- */
const W = 510, H = 270, N = LOSS.pictures.length;
let screen: { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null = null;
/** The one canvas of her screen: the cabin's, or that of the small set which stands in for it. */
export function screenCanvas(): NonNullable<typeof screen> {
  if (screen) return screen;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return (screen = { g: c.getContext('2d')!, tex });
}
export const SCREEN_DARK = '#120a04';
/** The pictures side by side, in the amber of her photos (render/memory-photo.ts); null until they are there. */
let sheet: HTMLCanvasElement | null = null, noise: HTMLCanvasElement | null = null, asked: Promise<void> | null = null;
function amber(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas'), w = (c.width = img.width), h = (c.height = img.height), g = c.getContext('2d', { willReadFrequently: true })!, one = w / N;
  g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const L = d[i]!, vx = (x % one) / one - 0.5, vy = y / h - 0.5, k = (y % 3 === 0 ? 0.74 : 1) * (1 - Math.min(1, (vx * vx + vy * vy) * 1.1));
    d[i] = Math.min(255, L * 1.2 + 16) * k;
    d[i + 1] = (L * 0.8 + 5) * k;
    d[i + 2] = L * 0.45 * k;
  }
  g.putImageData(im, 0, 0);
  return c;
}
/** Fetch them, long before they are needed. Never rejects: without them only noise goes over her screen. */
export const readyPictures = (): Promise<void> => (asked ??= new Promise((done) => {
  const r = mulberry32(12), c = document.createElement('canvas'), g = c.getContext('2d')!, im = g.createImageData((c.width = 192), (c.height = 128));
  for (let i = 0; i < im.data.length; i += 4) {
    const v = 235 * r();
    im.data.set([v, v * 0.68, v * 0.34, 255], i);
  }
  g.putImageData(im, 0, 0);
  noise = c;
  const img = new Image();
  img.onload = () => {
    try {
      sheet = amber(img);
    } catch (e) {
      console.error(e);
    }
    done();
  };
  img.onerror = () => {
    asked = null; // the next movie asks again
    done();
  };
  img.src = pictures;
}));
function paintScreen(t: number): void {
  const { g, tex } = screenCanvas(), s = screenAt(t), still = reduced();
  g.globalAlpha = 1;
  g.fillStyle = SCREEN_DARK;
  g.fillRect(0, 0, W, H);
  tex.needsUpdate = true;
  if (!s) return;
  const tick = still ? s.pic : Math.floor(t * 20), r = mulberry32(977 * (tick + 1)), slip = still ? 0 : s.slip, h = Math.round(H * s.whole);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, h);
  g.clip();
  if (sheet) {
    const w = sheet.width / N, dy = -Math.round(slip * (H + 26));
    for (const y of [dy, dy + H + 26]) if (y < h) g.drawImage(sheet, s.pic * w, 0, w, sheet.height, 0, y, W, H);
    // it tears in rows
    if (!still) for (let n = Math.floor((s.noise + slip * 0.5) * 9); n > 0; n--) {
      const y = Math.floor(r() * h), th = 3 + Math.floor(26 * r() * s.noise);
      g.drawImage(g.canvas, 0, y, W, th, (r() - 0.5) * 150 * s.noise, y, W, th);
    }
  }
  if (noise) {
    g.globalAlpha = Math.min(0.9, s.noise);
    g.drawImage(noise, -Math.floor(r() * 120), -Math.floor(r() * 90), W * 1.3, H * 1.4);
  }
  g.restore();
  // the edge down to which she has it back
  g.globalAlpha = 0.8;
  g.fillStyle = '#ffb45c';
  if (s.whole < 1) g.fillRect(0, h, W, 2);
  g.globalAlpha = 1 - s.light;
  g.fillStyle = SCREEN_DARK;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;
}

/* ---------- the cables ---------- */
const AZ = 80, COVER = pol(AZ, 1.385, 1.985), LEAN = rad(11), TIE = pol(AZ + 1, 0.985, 2.1);
const SIDES = 5, SPAN = 12, LINES = 3;
const at0 = (k: number): THREE.Vector3 => pol(AZ - 3 + 3 * k, 1.35, 2.06), at1 = (k: number): THREE.Vector3 => TIE.clone().add(pol(AZ + 90, 0.02 * (k - 1), 0.014 * (k === 1 ? 1 : 0)));
const at2 = (k: number): THREE.Vector3 => pol(56 + 15 * k, 0.218, 2.44);
/** The torn one is the middle one. */
const TORN = 1;
/** Which way a loose cable hangs: she has come to lie leaning, away from the wall that was struck. */
const DOWN = V(-0.07, -1, -0.2).normalize();
const p = V(0, 0, 0), q1 = V(0, 0, 0), q2 = V(0, 0, 0), side = V(0, 0, 0), up = V(0, 0, 0), UP = V(0, 1, 0);
/** Middle line of cable k, `t` s after the blow: u 0..1 from the cover to the handrail, 1..2 on to the column. */
function lineAt(k: number, u: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const hit = smooth(0, 0.09, t), ring = t > 0 && !reduced() ? Math.exp(-4.5 * t) * Math.sin(38 * t + k) : 0;
  const a = at0(k), b = at1(k), c = at2(k);
  if (u >= 1) {
    const v = u - 1, sag = lerp([0.2, 0.16, 0.24][k]!, k === TORN ? 0.27 : 0.07, hit) + 0.035 * ring;
    return out.lerpVectors(b, c, v).addScaledVector(UP, -sag * 4 * v * (1 - v));
  }
  const loose = k === TORN ? t - LOSS.short : -1;
  if (loose <= 0) return out.lerpVectors(a, b, u).addScaledVector(UP, lerp(0.05, k === TORN ? 0.004 : 0.02, hit) * 4 * u * (1 - u) * (k === TORN ? 1 : 1 + ring));
  // torn out, it swings down and hangs
  const from = q1.copy(a).sub(b), L = from.length() * 1.12, s = Math.exp(-0.85 * loose) * Math.cos(4.1 * loose), w = 1 - u, dir = from.normalize();
  const turn = reduced() ? 1 : 1 - s * (1 - 0.25 * w);
  dir.lerp(DOWN, clamp01(turn)).addScaledVector(q2.copy(DOWN).cross(V(0, 0, 1)), turn > 1 ? 1 - turn : 0).normalize();
  return out.copy(b).addScaledVector(dir, L * w).addScaledVector(q2.set(0.05, 0, 0.03), Math.sin(Math.PI * w));
}
const wire = new THREE.BufferGeometry(), RINGS = 2 * SPAN + 1;
const wireAt = new THREE.BufferAttribute(new Float32Array(LINES * RINGS * SIDES * 3), 3), wireN = new THREE.BufferAttribute(new Float32Array(LINES * RINGS * SIDES * 3), 3);
{
  const index: number[] = [], color: number[] = [], c = [new THREE.Color('#15130f'), new THREE.Color('#7c3414'), new THREE.Color('#2c241a')];
  for (let k = 0; k < LINES; k++) for (let i = 0; i < RINGS; i++) for (let s = 0; s < SIDES; s++) {
    c[k]!.toArray(color, color.length);
    if (i < RINGS - 1) {
      const o = (k * RINGS + i) * SIDES, n = (s + 1) % SIDES;
      index.push(o + s, o + n, o + SIDES + s, o + n, o + SIDES + n, o + SIDES + s);
    }
  }
  wire.setIndex(index);
  wire.setAttribute('position', wireAt);
  wire.setAttribute('normal', wireN);
  wire.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
}
function layCables(t: number): void {
  for (let k = 0, n = 0; k < LINES; k++) for (let i = 0; i < RINGS; i++) {
    const u = (i / (RINGS - 1)) * 2, thick = k === TORN && i === 0 ? 0.019 : k === TORN && i === 1 ? 0.0125 : 0.0105;
    lineAt(k, u, t, p);
    const o = V(p.x, p.y, p.z), d = lineAt(k, Math.min(2, u + 0.02), t, V(0, 0, 0)).sub(lineAt(k, Math.max(0, u - 0.02), t, V(0, 0, 0))).normalize();
    side.crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP).normalize();
    up.crossVectors(side, d);
    for (let s = 0; s < SIDES; s++, n++) {
      const a = (s / SIDES) * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a);
      wireN.setXYZ(n, side.x * x + up.x * y, side.y * x + up.y * y, side.z * x + up.z * y);
      wireAt.setXYZ(n, o.x + wireN.getX(n) * thick, o.y + wireN.getY(n) * thick, o.z + wireN.getZ(n) * thick);
    }
  }
  wireAt.needsUpdate = wireN.needsUpdate = true;
}

/* ---------- the short ---------- */
/** The spark itself: a hot point, and a few thin crooked threads of very different length. */
const rays = canvasTex(128, 128, (g) => {
  const r = mulberry32(11), d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.1, 1], [0.17, 0.42], [0.32, 0.1], [0.62, 0.02], [1, 0]] as const) d.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 11; i++) {
    let a = 6.3 * r(), x = 64, y = 64;
    const l = 5 + 10 * r() ** 2;
    g.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * r()})`;
    g.lineWidth = 0.7 + 0.9 * r();
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) g.lineTo((x += Math.cos((a += 1.5 * (r() - 0.5))) * l), (y += Math.sin(a) * l));
    g.stroke();
  }
});
const BLUE = '#8abcff', spark = halo(BLUE, 0.3, 0), runner = halo(BLUE, 0.16, 0), entry = halo(BLUE, 0.26, 0);
for (const s of [spark, runner, entry]) (s.material.map = rays), s.material.color.multiplyScalar(6); // far brighter than white: hot in the middle, blue around it
/** The one light of it all: the spark, then what the screen throws into the room. */
const glow = new THREE.PointLight(0xffffff, 0, 2.6, 1.6);
const GRAINS = 12, grains = new THREE.InstancedMesh(new THREE.BoxGeometry(0.007, 0.007, 0.007), new THREE.MeshBasicMaterial(), GRAINS);
const smokeMat = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 }, uK: { value: 0 }, uTop: { value: 0 }, uLight: { value: 0.5 } },
  // it always turns its face to the camera, but stands upright
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.), t = modelViewMatrix * vec4(0., 1., 0., 1.);
    vec3 u = normalize(t.xyz - c.xyz), r = normalize(cross(u, -normalize(c.xyz))); gl_Position = projectionMatrix * vec4(c.xyz + r * position.x + u * position.y, 1.); }`,
  fragmentShader: `varying vec2 vUv; uniform float uT, uK, uTop, uLight;
    void main(){
      float y = vUv.y, f = y * 5. - uT * 1.5, wide = .05 + .15 * y;
      float x = vUv.x - .5 + (.12 * sin(f) + .07 * sin(f * 2.3 + 1.)) * smoothstep(0., .6, y);
      float a = exp(-x * x / (wide * wide)) * (.62 + .38 * sin(f * 1.7 + x * 22.)) * smoothstep(0., .05, y) * (1. - smoothstep(uTop - .35, uTop, y)) * (1. - smoothstep(.55, 1., y));
      gl_FragColor = vec4(vec3(.80, .78, .74) * uLight, a * uK);
    }`,
});
const smokes = [0, 1].map(() => new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.62).translate(0, 0.31, 0), smokeMat()));

const wiring = new THREE.Group(), lid = new THREE.Group(), m = new THREE.Matrix4(), c = new THREE.Color();
/** Everything as it is `t` seconds after the blow; -1: as it always was; Infinity: as it has been ever since. The screen is painted only while it happens. */
export function wiringAt(t: number): void {
  const e = t === Infinity ? 99 : t, still = reduced();
  // the cover springs at its upper corner, and stays so
  const open = e <= 0 ? 0 : 1 - Math.exp(-13 * e) * Math.cos(still ? 0 : 21 * e);
  lid.rotation.set(0.34 * open, 0.1 * open, 0.13 * open);
  lid.position.set(0, -0.075 - 0.012 * open, 0.012 + 0.006 * open);
  layCables(e);
  // one short, and a last small one after it
  const s = e - LOSS.short, flash = s < 0 ? 0 : still ? (s < 0.3 ? 0.6 : 0) : Math.exp(-s * 8.5) + (s > 0.24 ? 0.4 * Math.exp(-(s - 0.24) * 14) : 0);
  spark.material.opacity = Math.min(1, flash * 1.2);
  spark.scale.setScalar(0.15 + 0.27 * flash);
  spark.material.rotation = s > 0.24 ? 2 : 0;
  for (let i = 0; i < GRAINS; i++) {
    const r = mulberry32(i * 31 + 7), life = 0.35 + 0.5 * r(), k = !still && s > 0 && s < life ? 1 - s / life : 0;
    p.set((r() - 0.6) * 0.75 * s, (r() * 0.5) * s - 1.3 * s * s, (r() - 0.5) * 0.8 * s).add(at0(TORN));
    grains.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p));
    grains.setColorAt(i, c.setRGB(4 * k + 0.4, 2.6 * k + 0.1, 1.5 * k * k));
  }
  grains.visible = s > 0 && s < 0.9;
  grains.instanceMatrix.needsUpdate = grains.instanceColor!.needsUpdate = true;
  // it runs to her
  const [a, b] = LOSS.run, u = (e - a) / (b - a), on = u > 0 && u < 1;
  if (on) lineAt(2, 2 * u * u * (2 - u), e, runner.position).addScaledVector(UP, 0.012);
  runner.material.opacity = on ? 0.85 : 0;
  const into = e < b ? 0 : Math.exp(-(e - b) * 13);
  entry.material.opacity = 0.75 * into;
  // smoke at the wall, then at her collar; it thins, and long after there is none
  smokes.forEach((o, i) => {
    const g = o.material.uniforms, w = e - (i ? b + 0.05 : LOSS.short + 0.05);
    o.visible = w > 0 && w < 16;
    g.uT!.value = still ? 1 : w;
    g.uTop!.value = 0.2 + Math.min(1.2, (still ? 9 : w) * 0.75);
    g.uK!.value = (i ? 0.5 : 0.8) * smooth(0, 0.15, w) * Math.exp(-Math.max(0, w - 3) * 0.22);
  });
  const now = screenAt(e), shine = now ? now.light * now.whole * (1 - 0.3 * now.noise) : 0;
  if (flash > 0.02 || on || into > 0.02) {
    glow.color.setRGB(0.6, 0.8, 1);
    glow.position.copy(on ? runner.position : into > 0.02 ? entry.position : spark.position).addScaledVector(pol(AZ + 45, 1, 0), on ? 0.1 : 0.16);
    glow.intensity = Math.max(0.7 * flash, on ? 0.16 : 0, 0.5 * into);
  } else {
    glow.color.setRGB(1, 0.62, 0.3);
    glow.position.set(0.95, 1.7, -0.17);
    glow.intensity = 0.42 * shine;
  }
  if (e >= LOSS.pictures[0] - 0.2 && e < LOSS.secs + 1) paintScreen(e);
}

/** Where it hangs now (null: it is not built yet), and hanging it somewhere else. */
export const wiringIn = (): THREE.Object3D | null => wiring.parent;
/** Is this the wiring itself? */
export const isWiring = (o: THREE.Object3D): boolean => o === wiring;
export const takeWiring = (into: THREE.Object3D): void => void into.add(wiring);
/** Hang it in the room, before the shaders of `into` are built. It is made once. */
export function buildWiring(into: THREE.Object3D): void {
  if (wiring.parent) return takeWiring(into);
  void readyPictures();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string): THREE.BufferGeometry => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(color), n = g.attributes.position!.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat()), 3));
    return g;
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.15 }), wall = new THREE.Group();
  // in the wall: a shallow hole with the ends of the wires, behind a closed cover with four screws
  const hole = new THREE.Mesh(mergeGeometries([
    box(0.236, 0.186, 0.01, 0, 0, -0.012, '#6b5a44'), box(0.19, 0.14, 0.006, 0, 0, -0.004, '#0c0a08'),
    ...[-0.06, 0, 0.06].map((x) => box(0.03, 0.036, 0.02, x, 0.045, 0.002, '#8d6234')), box(0.15, 0.012, 0.012, 0, -0.03, 0, '#5a4326'), box(0.012, 0.07, 0.01, 0.05, -0.02, 0.002, '#a8542a'), box(0.012, 0.06, 0.01, -0.045, -0.02, 0.002, '#5b5a52'),
  ]), mat);
  const cover = new THREE.Mesh(mergeGeometries([
    box(0.22, 0.15, 0.012, 0, 0.075, 0, '#bfae90'), box(0.19, 0.12, 0.006, 0, 0.075, 0.008, '#b3a184'),
    ...[-0.098, 0.098].flatMap((x) => [0.012, 0.138].map((y) => box(0.013, 0.013, 0.01, x, y, 0.009, '#5a4326'))),
  ]), mat);
  lid.rotation.order = 'YXZ';
  lid.add(cover);
  wall.add(hole, lid);
  wall.position.copy(COVER);
  wall.rotation.set(LEAN, rad(AZ) + Math.PI, 0, 'YXZ');
  const cables = new THREE.Mesh(wire, mat), ties = new THREE.Mesh(mergeGeometries([
    new THREE.CylinderGeometry(0.036, 0.036, 0.034, 10).rotateX(Math.PI / 2).rotateY(rad(AZ + 91)).translate(TIE.x, TIE.y - 0.004, TIE.z),
    ...[0, 1, 2].map((k) => new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8).translate(...at2(k).toArray())),
  ].map((g) => (g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 3).fill(0.42), 3)), g))), mat);
  // and one that goes down from the cover to her screen
  const down = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pol(AZ + 3, 1.38, 1.93), pol(AZ + 5, 1.385, 1.86), pol(AZ + 9, 1.39, 1.82), pol(AZ + 13, 1.37, 1.83)]), 12, 0.009, 5), new THREE.MeshStandardMaterial({ color: 0x2b2926, roughness: 0.6 }));
  for (const o of [hole, cover, cables, ties, down]) o.castShadow = o.receiveShadow = true;
  cables.frustumCulled = grains.frustumCulled = false;
  spark.position.copy(at0(TORN)).addScaledVector(pol(AZ, 1, 0), -0.09);
  entry.position.copy(at2(1)).addScaledVector(pol(50, 1, 0), 0.05);
  smokes[0]!.position.copy(at0(TORN)).addScaledVector(pol(AZ, 1, 0), -0.13); // the wall leans in over it
  smokes[1]!.position.copy(pol(48, 0.235, 2.42));
  for (const s of smokes) (s.frustumCulled = false), (s.renderOrder = 4);
  wiring.name = 'Mira_Wiring';
  wiring.add(wall, cables, ties, down, spark, runner, entry, grains, ...smokes, glow);
  into.add(wiring);
  wiringAt(Infinity);
}
