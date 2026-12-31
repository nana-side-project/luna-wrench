// The fuel gauge on her hull, beside the hatch: eight windows in a row, a small flame and a big one, a number (docs/design/ch2-run.md).
// She has it from the day the igniter is in; the small flame lights with the engine in the test fire. It shows and never asks: nothing
// on it blinks. One mesh and two small pictures, drawn anew only when a value changes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GAUGE as C } from '../config/ch2-ship';
import { mulberry32, rad } from '../core/math';
import { onRepaired, ship } from './rocket';
import { hullR, pol } from './ship-stance';

export interface Gauge {
  /** 0..100 */
  percent: number;
  /** the small flame's mark is lit, the big one's */
  small: boolean;
  big: boolean;
}
export const gauge: Gauge = { percent: C.percent, small: false, big: false };
/** How many of the eight windows are lit. */
export const windowsLit = (percent: number): number => Math.max(0, Math.min(8, Math.floor(percent / 12.5)));

/* ---------- the two pictures: how it looks, and what of it shines ---------- */
const W = 768, H = Math.round((W * C.h) / C.w), P = W / C.w; // P: pixels a metre
const sheet = (srgb = true): [CanvasRenderingContext2D, THREE.CanvasTexture] => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return [c.getContext('2d')!, t];
};
const [ink, face] = sheet(), [lit, shine] = sheet();
/** Her own scale: the glass is w by h (m), its middle is the middle of the case. */
const px = (x: number): number => W / 2 + x * P, py = (y: number): number => H / 2 - y * P;

/** A flame, s metres tall, its middle at x, y: a drop with one smaller tongue on its left. */
function flame(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const at = (a: number, b: number): [number, number] => [px(x + a * s), py(y + b * s)], to = (...p: number[]): void => g.bezierCurveTo(...at(p[0]!, p[1]!), ...at(p[2]!, p[3]!), ...at(p[4]!, p[5]!));
  g.beginPath();
  g.moveTo(...at(0.06, 0.5));
  to(0.1, 0.26, 0.4, 0.12, 0.38, -0.16);
  to(0.36, -0.4, 0.18, -0.5, 0, -0.5);
  to(-0.2, -0.5, -0.38, -0.38, -0.38, -0.14);
  to(-0.38, 0, -0.32, 0.08, -0.3, 0.2);
  to(-0.24, 0.16, -0.2, 0.12, -0.17, 0.05);
  to(-0.12, 0.2, 0.02, 0.32, 0.06, 0.5);
  g.closePath();
}
const LIT = 'rgb(255,190,88)', PALE = 'rgb(160,140,112)';
function draw(): void {
  const { glass, row } = C, r = mulberry32(35), left = px(-glass.w / 2), top = py(glass.h / 2), gw = glass.w * P, gh = glass.h * P;
  // the case: dark gun metal, worn pale at its edges
  ink.fillStyle = '#2c2a28';
  ink.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const v = r();
    ink.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.12 * r()})` : `rgba(190,170,140,${0.05 * r()})`;
    ink.fillRect(r() * W, r() * H, 2 + r() * 26, 1 + r() * 2);
  }
  for (let i = 0; i < 90; i++) {
    const side = Math.floor(r() * 4), a = r(), d = r() * r() * 9;
    ink.fillStyle = `rgba(196,182,160,${0.12 + 0.4 * r()})`;
    const [x, y] = side === 0 ? [a * W, d] : side === 1 ? [a * W, H - d] : side === 2 ? [d, a * H] : [W - d, a * H];
    ink.fillRect(x, y, 1 + r() * (side < 2 ? 14 : 3), 1 + r() * (side < 2 ? 3 : 14));
  }
  // the glass
  ink.fillStyle = '#0b0a0a';
  ink.fillRect(left - 5, top - 5, gw + 10, gh + 10);
  ink.fillStyle = '#17140f';
  ink.fillRect(left, top, gw, gh);
  lit.fillStyle = '#000';
  lit.fillRect(0, 0, W, H);
  ink.lineJoin = lit.lineJoin = 'round';
  const w = glass.w * 0.96, cell = w / 8, n = windowsLit(gauge.percent), cw = cell * row.wide, ch = glass.h * row.high;
  for (let i = 0; i < 8; i++) {
    const x = px(-w / 2 + cell * (i + 0.5) - cw / 2), y = py(row.y * glass.h + ch / 2), on = i < n;
    ink.fillStyle = on ? LIT : '#0c0b0a';
    ink.fillRect(x, y, cw * P, ch * P);
    ink.lineWidth = 4;
    ink.strokeStyle = on ? LIT : PALE;
    ink.strokeRect(x, y, cw * P, ch * P);
    if (on) {
      lit.fillStyle = 'rgb(255,128,36)';
      lit.fillRect(x, y, cw * P, ch * P);
    } else {
      lit.strokeStyle = 'rgb(40,33,24)'; // to be seen on her dark side too
      lit.lineWidth = 3;
      lit.strokeRect(x, y, cw * P, ch * P);
    }
  }
  for (const [on, x, y, s] of [[gauge.small, C.small.x, C.small.y, C.small.s], [gauge.big, C.big.x, C.big.y, C.big.s]] as const) {
    const fx = -w / 2 + w * x, fy = glass.h * y, fs = glass.h * s;
    flame(ink, fx, fy, fs);
    ink.lineWidth = 5;
    ink.strokeStyle = on ? LIT : PALE;
    ink.fillStyle = on ? LIT : '#0c0b0a';
    ink.fill();
    ink.stroke();
    if (!on) {
      flame(lit, fx, fy, fs);
      lit.strokeStyle = 'rgb(46,38,28)';
      lit.lineWidth = 4;
      lit.stroke();
      continue;
    }
    // a soft light round it, the flame, and its pale heart
    lit.save();
    const halo = lit.createRadialGradient(px(fx), py(fy), 0, px(fx), py(fy), fs * P * 1.05);
    halo.addColorStop(0.25, 'rgba(255,120,30,.42)');
    halo.addColorStop(1, 'rgba(255,120,30,0)');
    lit.fillStyle = halo;
    lit.fillRect(px(fx - fs * 1.1), py(fy + fs * 1.1), fs * P * 2.2, fs * P * 2.2);
    flame(lit, fx, fy, fs);
    const g = lit.createLinearGradient(0, py(fy + fs / 2), 0, py(fy - fs / 2));
    g.addColorStop(0, 'rgb(255,112,24)');
    g.addColorStop(1, 'rgb(255,176,66)');
    lit.fillStyle = g;
    lit.fill();
    flame(lit, fx + fs * 0.02, fy - fs * 0.17, fs * 0.5);
    lit.fillStyle = 'rgb(255,226,150)';
    lit.fill();
    lit.restore();
  }
  // the number
  const text = `${Math.round(gauge.percent)}%`, size = Math.round(glass.h * C.number.s * P);
  for (const [g, c] of [[ink, LIT], [lit, 'rgb(255,150,48)']] as const) {
    g.font = `400 ${size}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = c;
    g.fillText(text, px(glass.w * C.number.x), py(glass.h * C.number.y));
  }
  face.needsUpdate = shine.needsUpdate = true;
}

/* ---------- the mesh ---------- */
const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(-C.down), rad(C.az), 0, 'YXZ'));
const geometry = ((): THREE.BufferGeometry => {
  const depth = C.out + 0.16, box = new RoundedBoxGeometry(C.w, C.h, depth, 2, 0.022).toNonIndexed().translate(0, 0, -depth / 2 + 0.012);
  const screws = [-1, 1].flatMap((x) => [-1, 1].map((y) => new THREE.CylinderGeometry(0.015, 0.018, 0.012, 7).toNonIndexed().rotateX(Math.PI / 2).translate(x * (C.w / 2 - 0.034), y * (C.h / 2 - 0.03), 0.016)));
  const g = mergeGeometries([box, ...screws]), p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // the picture lies straight on it from the front; its sides go on with the picture's edge
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / C.w + 0.5, p.getY(i) / C.h + 0.5);
  return g;
})();
const material = new THREE.MeshStandardMaterial({ map: face, emissiveMap: shine, emissive: 0xffffff, emissiveIntensity: C.gain, roughness: 0.62, metalness: 0.25 });
const mesh = new THREE.Mesh(geometry, material);
mesh.name = 'Ship_Gauge';
mesh.position.copy(pol(C.az, hullR(C.y) + C.out, C.y));
mesh.quaternion.copy(turn);
mesh.receiveShadow = true;
mesh.castShadow = false;
ship.near.add(mesh); // from far off she is drawn without it
/** 0..1: how much the small flame breathes. A scene sets it; still otherwise. */
export const breath = { k: 0 };
mesh.onBeforeRender = () => {
  material.emissiveIntensity = C.gain * (1 + breath.k * C.breath * Math.sin((performance.now() * Math.PI) / (500 * C.breathSecs)));
};
draw();

let shown = '';
export function setGauge(g: Partial<Gauge>): void {
  Object.assign(gauge, g);
  const now = `${Math.round(gauge.percent)} ${windowsLit(gauge.percent)} ${gauge.small} ${gauge.big}`;
  if (now === shown) return;
  shown = now;
  draw();
}
/** As before the test fire. */
export function resetGauge(): void {
  breath.k = 0;
  setGauge({ percent: C.percent, small: false, big: false });
}
/** She has it with the igniter: before, the plates and wings lie on the ground, and the hatch is a hole. */
onRepaired.push((n) => {
  mesh.visible = n >= 4;
  if (n < 4) resetGauge();
});
mesh.visible = ship.shown.rep4;

/** Its middle and its axes in the world, for a camera. */
export function gaugeFrame(): { mid: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; out: THREE.Vector3 } {
  mesh.updateWorldMatrix(true, false);
  const right = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3();
  mesh.matrixWorld.extractBasis(right, up, out);
  return { mid: new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld), right: right.normalize(), up: up.normalize(), out: out.normalize() };
}
