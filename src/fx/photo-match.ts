// The moment puzzle 1's photo matches: what was right is seen, and the eye is led on. The memory card grows softly once and
// the Earth between the ears glints in it (and in the sky, where rabbit and Earth stand before him); then that light goes
// over to the pipe coming out of the ground. About two seconds, in which he may do whatever he likes; it never turns the view.
import * as THREE from 'three';
import { P1 } from '../config/tuning';
import { smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { cam } from '../camera/state';
import { reduced } from '../game/state';
import { camera, scene } from '../render/renderer';
import { D } from '../ui/dom';
import { boltBoxes, project, view } from '../ui/view';
import type { Box } from '../ui/sight-rules';
import { EARTH_DIR, RABBIT } from '../world/layout';
import { halo } from '../world/halo';
import { heightAt } from '../world/terrain';

const M = P1.moment;

/** A small star: a soft core and four thin rays, pale blue as everything that answers. */
function star(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), h = size / 2;
  c.width = c.height = size;
  const g = c.getContext('2d')!, core = g.createRadialGradient(h, h, 0, h, h, h);
  for (const [r, a] of [[0, 0.95], [0.07, 0.8], [0.16, 0.36], [0.32, 0.12], [0.6, 0.03], [1, 0]] as const) core.addColorStop(r, `rgba(${r < 0.1 ? '240,253,255' : '150,236,255'},${a})`);
  g.fillStyle = core;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  for (const turn of [0, Math.PI / 2]) {
    g.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), h, h);
    const ray = g.createLinearGradient(-h, 0, h, 0);
    for (const [x, a] of [[0, 0], [0.3, 0.12], [0.5, 0.85], [0.7, 0.12], [1, 0]] as const) ray.addColorStop(x, `rgba(205,248,255,${a})`);
    g.fillStyle = ray;
    const w = size * 0.016;
    g.beginPath();
    g.moveTo(-h, 0);
    g.quadraticCurveTo(0, -w * 0.4, 0, -w);
    g.quadraticCurveTo(0, -w * 0.4, h, 0);
    g.quadraticCurveTo(0, w * 0.4, 0, w);
    g.quadraticCurveTo(0, w * 0.4, -h, 0);
    g.fill();
  }
  return c;
}

/** On the picture: the glint in the photo, then the light on its way with a few that follow it. */
const TRAIL = 5;
const lights = Array.from({ length: 1 + TRAIL }, () => {
  const c = star(128);
  c.className = 'match-light';
  c.setAttribute('aria-hidden', 'true');
  c.hidden = true;
  D.photo.after(c);
  return c;
});
function put(i: number, x: number, y: number, size: number, k: number): void {
  const c = lights[i]!, s = c.style;
  c.hidden = k <= 0.004; // six blended layers over the picture would cost a phone something all game long
  s.opacity = c.hidden ? '0' : k.toFixed(3);
  if (!c.hidden) s.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(size / 128).toFixed(3)})`;
}

/** The glint on the real Earth (the rock and the hills may hide it, as they hide the Earth), and the one the light leaves on the pipe. */
const skyMap = new THREE.CanvasTexture(star(128));
skyMap.colorSpace = THREE.SRGBColorSpace;
const sky = new THREE.Sprite(new THREE.SpriteMaterial({ map: skyMap, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
const landed = halo('#bff4ff', M.lampSize, 0);
sky.visible = landed.visible = false;
scene.add(sky, landed);

export interface PhotoMoment {
  /** where the Earth stands in the photo, 0..1 from its left and its top */
  earth: { x: number; y: number };
  /** the top of the pipe once it has come up */
  pipe: THREE.Vector3;
  /** what happens in it, by the second */
  beats: [number, () => void][];
}
/** t: s since the match (-1: it is over); base, grow: how wide the card is, and may become (px; 0: it stays as it is); front: rabbit and Earth stand in the picture before him. */
const st = { t: -1, base: 0, grow: 0, front: false, now: null as PhotoMoment | null, from: { x: 0, y: 0 } };
const at = V(0, 0, 0);

const boxOf = (e: HTMLElement): Box | null => {
  const o = D.stage.getBoundingClientRect(), r = e.getBoundingClientRect();
  return r.width && getComputedStyle(e).visibility !== 'hidden' ? { x0: r.left - o.left, y0: r.top - o.top, x1: r.right - o.left, y1: r.bottom - o.top } : null;
};
/** The rabbit rock on the picture (its ears stand 14 m up), or null when it is not before him. */
function rabbitBox(): Box | null {
  const y = heightAt(RABBIT.x, RABBIT.z), foot = { ...project(at.set(RABBIT.x, y, RABBIT.z)) }, top = project(at.set(RABBIT.x, y + 14, RABBIT.z));
  if (cam.fp ? foot.z < 1 : foot.z < 4) return null;
  const half = (6.5 * view.pxm) / foot.z;
  return { x0: foot.x - half, y0: top.y, x1: foot.x + half, y1: foot.y };
}
/** px of the card that are not the picture: padding and rim, across and down, while the line under it is folded away. */
const RIM = { x: 18, y: 16 } as const;
const common = (a: Box, b: Box): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const wider = (b: Box, m: number): Box => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });
/**
 * How wide the card may grow (px): the line under the picture makes room, and it comes over nothing on which it does not
 * lie already (Bolt, the rabbit, the stick, the buttons, her words).
 */
function room(): number {
  const b = boxOf(D.photo);
  if (!b || D.photo.classList.contains('big')) return 0;
  const boxes = (l: HTMLElement[]): (Box | null)[] => l.filter((e) => !e.hidden).map(boxOf), there = (k: Box | null): k is Box => !!k;
  const keep = [...[...boltBoxes, rabbitBox(), ...boxes([D.joy, D.tEye, D.tJump, D.tAct, D.keys])].filter(there).map((k) => wider(k, M.clear)), ...boxes([D.goal, D.compass, D.sub, D.hint]).filter(there)];
  const [ox, oy] = getComputedStyle(D.photo).transformOrigin.split(' ').map(parseFloat) as [number, number], w = b.x1 - b.x0;
  for (let k: number = M.grow; k > 1.03; k -= 0.02) {
    const W = w * k, H = (W - RIM.x) * 0.75 + RIM.y, x0 = ox > w / 2 ? b.x1 - W : b.x0, y0 = oy > (b.y1 - b.y0) / 2 ? b.y1 - H : b.y0, g: Box = { x0, y0, x1: x0 + W, y1: y0 + H };
    if (x0 >= 0 && y0 >= 0 && g.x1 <= view.w && g.y1 <= view.h && keep.every((q) => common(g, q) <= common(b, q) + 1)) return W;
  }
  return w;
}

export function startMatch(now: PhotoMoment): void {
  stopMatch();
  now.beats = [...now.beats].sort((a, b) => a[0] - b[0]);
  Object.assign(st, { t: 0, now, base: D.photo.offsetWidth, grow: reduced() ? 0 : room() });
  const r = rabbitBox(), e = project(at.copy(camera.position).addScaledVector(EARTH_DIR, 400));
  const inside = (x: number, y: number): boolean => x > 24 && x < view.w - 24 && y > 12 && y < view.h - 24;
  st.front = !!r && e.z > 0 && inside(e.x, e.y) && inside((r.x0 + r.x1) / 2, Math.max(r.y0, 20));
  D.photo.classList.add('lit');
  if (st.grow > st.base) {
    D.photo.classList.add('grown');
    D.photo.style.width = st.grow + 'px';
  }
}
/** The card is as it was. */
function shrink(): void {
  if (!D.photo.classList.contains('lit')) return;
  D.photo.classList.remove('lit', 'grown');
  if (st.grow > st.base && !D.photo.classList.contains('big')) D.photo.style.width = st.base + 'px'; // from here its own rule takes over
}
export function stopMatch(): void {
  if (st.t < 0) return;
  st.t = -1;
  st.now = null;
  shrink();
  D.photo.style.width = '';
  lights.forEach((_, i) => put(i, 0, 0, 0, 0));
  sky.visible = landed.visible = false;
}
/** For the tests. */
export const matchMoment = (): { t: number; grow: number; base: number; front: boolean; sky: number; pipe: number } => ({ t: st.t, grow: st.grow, base: st.base, front: st.front, sky: sky.visible ? sky.material.opacity : 0, pipe: landed.visible ? landed.material.opacity : 0 });

/** Up and gone again, softly, between a and b. */
const swell = (a: number, b: number, t: number): number => smooth(a, a + (b - a) * 0.45, t) * (1 - smooth(a + (b - a) * 0.5, b, t));
/** A point of the world on the picture; what lies outside or behind him, at the edge it lies nearest to. */
function onPicture(p: THREE.Vector3): { x: number; y: number; out: boolean } {
  const q = project(p), m = 30;
  if (q.z < 0.3) return { x: at.copy(p).applyMatrix4(camera.matrixWorldInverse).x < 0 ? m : view.w - m, y: view.h * 0.62, out: true };
  const x = Math.max(m, Math.min(view.w - m, q.x)), y = Math.max(m, Math.min(view.h - m, q.y));
  return { x, y, out: x !== q.x || y !== q.y };
}

/** The light has not landed yet: no words over his head stand before what it shows (the dig itself works at once). */
export const matchShows = (): boolean => st.t >= 0 && st.t < M.leave + M.fly;

/** Once a frame (not while the game is paused). */
export function stepMatch(rdt: number): void {
  const n = st.now;
  if (!n) return;
  st.t += rdt;
  const t = st.t, still = reduced();
  while (n.beats[0] && t >= n.beats[0][0]) n.beats.shift()![1]();
  if (st.now !== n) return;
  if (t >= M.end) return stopMatch();
  // the card (the stylesheet moves it); a tap on it meanwhile makes it large as ever
  if (t > M.leave) shrink();
  if (D.photo.classList.contains('big')) D.photo.style.width = '';
  // the glint: once, in the photo and in the sky together
  const g = swell(M.glint[0], M.glint[1], t), o = D.stage.getBoundingClientRect(), c = D.photoC.getBoundingClientRect(), px = c.left - o.left + c.width * n.earth.x, py = c.top - o.top + c.height * n.earth.y;
  if (t < M.leave || still) put(0, px, py, c.height * (still ? 0.42 : 0.3 + 0.3 * g), g);
  sky.visible = st.front && g > 0;
  if (sky.visible) {
    sky.position.copy(camera.position).addScaledVector(EARTH_DIR, 400);
    sky.scale.setScalar(still ? 80 : 60 + 60 * g);
    sky.material.opacity = g;
  }
  // the light goes over, from where he saw it; without movement it goes out here and comes up there
  if (t >= M.leave && !still) {
    const e = project(at.copy(camera.position).addScaledVector(EARTH_DIR, 400));
    const a = st.front && e.z > 0 ? { x: e.x, y: e.y } : { x: px, y: py }, b = onPicture(n.pipe), cx = (a.x + b.x) / 2, cy = Math.max(8, Math.min(a.y, b.y) - Math.abs(b.x - a.x) * 0.12);
    lights.forEach((_, i) => {
      const u0 = (t - M.leave - i * 0.035) / M.fly, u = Math.max(0, Math.min(1, u0)), s = u * u * (3 - 2 * u), q = 1 - s;
      const on = smooth(0, 0.12, u0) * (1 - smooth(b.out ? 0.75 : 0.94, b.out ? 1 : 1.12, u0));
      put(i, a.x * q * q + 2 * cx * q * s + b.x * s * s, a.y * q * q + 2 * cy * q * s + b.y * s * s, i ? 26 - i * 3 : 52, on * (i ? 0.42 - i * 0.06 : 1));
    });
  }
  // ... and lies on the pipe for a moment
  const l = M.leave + M.fly * 0.92, on = smooth(l, l + 0.18, t) * (1 - smooth(l + 0.4, M.end, t));
  landed.visible = on > 0;
  // close before the camera (he has run on past it) it stays small: a light, never a flash
  const near = camera.position.distanceTo(n.pipe);
  landed.position.copy(n.pipe);
  landed.scale.setScalar(Math.min(M.lampSize, near * 0.32));
  landed.material.opacity = 0.85 * on * smooth(1.5, 5, near);
}
