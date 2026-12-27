// While Bolt waits for the shadow of the rabbit rock to turn (puzzle 3), the iron sand on his back runs down before him and
// stands up as a small copy of the rock, turned the same way: its own small shadow turns with the great one. No grain of it
// is used, no word is said; it flows back when he lets go. With little sand or none nothing happens.
//   Two draw calls while it stands. The copy casts no shadow into the sun's map, where a dot is as wide as its ears. What lies
//   on the ground is a strip of soil that is darkened where the rock stands between it and the light: 300 triangles drawn into
//   a small picture as the light sees them (soft at the edge, and nowhere darkened twice), again whenever the light has moved.
import * as THREE from 'three';
import { SAND_EARS as E, LIGHTS } from '../config/tuning';
import { B, bolt } from '../actors/bolt';
import { overTray } from '../actors/bolt-load';
import { cue } from '../audio/sfx';
import { cam } from '../camera/state';
import { V } from '../core/three-helpers';
import { iron, onIron } from '../game/iron';
import { G, S, reduced } from '../game/state';
import { light } from '../render/lighting';
import { keyDir, scene, sun } from '../render/renderer';
import { COLLIDERS, RABBIT_GROUP } from '../world/props';
import { ironNow } from '../world/iron-dug';
import { smallRabbitIdx, smallRabbitPos } from '../world/small-rabbit';
import { heightAt, shadowAmt } from '../world/terrain';
import { plain } from '../world/terrain/mesh';
import { sinceLanding } from '../world/terrain/iron-map';
import { fly } from './grains';

/* ---------- the copy ---------- */
const at = smallRabbitPos(), tri = smallRabbitIdx(), CORNERS = at.length / 3;
let TALL = 0;
for (let i = 1; i < at.length; i += 3) TALL = Math.max(TALL, at[i]!);
const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.075, 0.064, 0.055), roughness: 0.6, metalness: 0.4 });
mat.onBeforeCompile = (sh) => {
  // coarse grains, by the place on it
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vOwn;
    float grain(vec3 p) { p = fract(floor(p) * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .6 + .8 * grain(vOwn * 4.2) * (.5 + grain(vOwn * 2.3 + 7.));');
};
const rock = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setIndex([...tri]), mat);
rock.geometry.computeVertexNormals();
rock.name = 'Sand_Ears';
rock.receiveShadow = true;
rock.quaternion.copy(RABBIT_GROUP.quaternion); // the same way as the great one

/* ---------- its shadow on the soil ---------- */
const PX = 96, ALONG = 40, ACROSS = 2;
const seen = new THREE.DataTexture(new Uint8Array(PX * PX), PX, PX, THREE.RedFormat);
seen.magFilter = seen.minFilter = THREE.LinearFilter;
const strip = new THREE.PlaneGeometry(1, 1, ACROSS, ALONG), spots = strip.getAttribute('position') as THREE.BufferAttribute, uvs = strip.getAttribute('uv') as THREE.BufferAttribute;
strip.deleteAttribute('normal');
strip.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(spots.count * 3).fill(1).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
spots.setUsage(THREE.DynamicDrawUsage);
uvs.setUsage(THREE.DynamicDrawUsage);
const shade = new THREE.ShadowMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false });
shade.onBeforeCompile = (sh) => {
  sh.uniforms.uSeen = { value: seen };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSeen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeen = uv;');
  // only where the light would fall: his own shadow, or a great rock's, is dark already
  sh.fragmentShader = sh.fragmentShader.replace('uniform vec3 color;', 'uniform vec3 color; uniform sampler2D uSeen; varying vec2 vSeen;').replace('opacity * ( 1.0 - getShadowMask() )', 'opacity * texture2D( uSeen, vSeen ).r * getShadowMask()');
};
const shadow = new THREE.Mesh(strip, shade);
shadow.name = 'Sand_Ears_Shadow';
shadow.frustumCulled = rock.frustumCulled = false;
shadow.receiveShadow = true;
shadow.renderOrder = 3;
shadow.visible = rock.visible = false;
scene.add(rock, shadow);
sinceLanding.push(rock, shadow);

const soil = (x: number, z: number): number => (plain && plain.levelAt(x, z) >= 0 ? plain.surface(x, z) : heightAt(x, z));
/** up: 0 in the ground .. 1 it stands; size: m to the tip of the long ear; foot: where; tilt: the slope of the soil there; drawn: the light it was last drawn for, and how far up it was. */
const now = { up: 0, on: false, t: 0, size: 0, foot: V(0, 0, 0), tilt: [0, 0] as [number, number], drawn: V(0, 0, 0), drawnUp: -1, back: 0 };
const right = V(0, 0, 0), high = V(0, 0, 0), p = V(0, 0, 0), UP = V(0, 1, 0);
const flat = new Float32Array(CORNERS * 2), away = V(0, 0, 0);

/** Its outline as the light sees it, and the strip of soil that may lie behind it. */
function cast(): void {
  right.crossVectors(UP, keyDir).normalize();
  high.crossVectors(keyDir, right);
  rock.updateMatrix();
  let r0 = 1e9, r1 = -1e9, h0 = 1e9, h1 = -1e9, top = 0;
  for (let i = 0; i < CORNERS; i++) {
    p.set(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!).applyMatrix4(rock.matrix).sub(now.foot);
    p.y = Math.max(p.y, now.tilt[0] * p.x + now.tilt[1] * p.z - 0.01); // what is still in the ground casts nothing
    top = Math.max(top, p.y);
    const r = (flat[i * 2] = p.dot(right)), h = (flat[i * 2 + 1] = p.dot(high));
    (r0 = Math.min(r0, r)), (r1 = Math.max(r1, r)), (h0 = Math.min(h0, h)), (h1 = Math.max(h1, h));
  }
  const m = 2.5, kr = (PX - 2 * m) / Math.max(0.05, r1 - r0), kh = (PX - 2 * m) / Math.max(0.05, h1 - h0), d = seen.image.data as Uint8Array;
  d.fill(0);
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [tri[i]! * 2, tri[i + 1]! * 2, tri[i + 2]! * 2];
    const ax = (flat[a]! - r0) * kr + m, ay = (flat[a + 1]! - h0) * kh + m, bx = (flat[b]! - r0) * kr + m, by = (flat[b + 1]! - h0) * kh + m, cx = (flat[c]! - r0) * kr + m, cy = (flat[c + 1]! - h0) * kh + m;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    const s = Math.sign(area), y1 = Math.min(PX - 1, Math.ceil(Math.max(ay, by, cy))), x1 = Math.min(PX - 1, Math.ceil(Math.max(ax, bx, cx)));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= x1; x++) {
        const u = x + 0.5, v = y + 0.5;
        if (s * ((bx - ax) * (v - ay) - (by - ay) * (u - ax)) >= 0 && s * ((cx - bx) * (v - by) - (cy - by) * (u - bx)) >= 0 && s * ((ax - cx) * (v - cy) - (ay - cy) * (u - cx)) >= 0) d[y * PX + x] = 255;
      }
  }
  seen.needsUpdate = true;
  // the strip: from just before its foot to where the tip falls, and farther where the soil sinks away
  away.set(-keyDir.x, 0, -keyDir.z).normalize();
  const wide = (r1 - r0) / 2 + 0.06, mid = (r0 + r1) / 2, from = -0.35 * now.size, to = Math.min(E.far, (1.5 * top * Math.hypot(keyDir.x, keyDir.z)) / Math.max(0.02, keyDir.y) + 0.3 * now.size);
  // from its right to its left: so the triangles face up
  for (let j = 0, i = 0; j <= ALONG; j++)
    for (let k = 0; k <= ACROSS; k++, i++) {
      const l = from + (to - from) * (j / ALONG) ** 1.4, w = mid + wide * (1 - (2 * k) / ACROSS), x = now.foot.x + away.x * l + right.x * w, z = now.foot.z + away.z * l + right.z * w, y = soil(x, z);
      spots.setXYZ(i, x, y + 0.012, z);
      p.set(x, y, z).sub(now.foot);
      uvs.setXY(i, ((p.dot(right) - r0) * kr + m) / PX, ((p.dot(high) - h0) * kh + m) / PX);
    }
  spots.needsUpdate = uvs.needsUpdate = true;
  now.drawn.copy(keyDir);
  now.drawnUp = now.up;
}

/* ---------- when, and where ---------- */
/**
 * A place beside him, a little before him, where nothing stands: to his left, unless the shadow would then fall on him while
 * the day runs on. From dawn to dusk every shadow turns from west by north to east, so the rock stands north-west of him.
 * On dark sand neither it nor its shadow is seen: only where there is nothing else.
 */
function place(): boolean {
  const s = E.sizes.find(([grains]) => iron.back >= grains);
  if (!s) return false;
  const size = s[1], fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), room = 0.5 * size + 0.15, out = 1.15 + size / 2;
  const side = 0.87 * fx - 0.5 * fz >= 0 ? 1 : -1;
  // through his own eyes so far off that its foot and its shadow are in the picture
  const far = 2 + 2 * size, places = cam.fp ? [[far, 0.5 * size], [far, -0.5 * size], [far + 1.5, 0]] : [[0.5, out], [1.6, out - 0.25], [-0.6, out], [2.8, -out]]; // on the other side so far ahead that its shadow passes before him
  for (const pale of [true, false])
    for (const [ahead, beside] of places) {
      const left = beside! * side, x = B.pos.x + fx * ahead! + fz * left, z = B.pos.z + fz * ahead! - fx * left;
      if (Math.hypot(x, z) < 4.5 || (pale && ironNow(x, z) > 0.4) || COLLIDERS.some((c) => (c.x || c.z) && Math.hypot(c.x - x, c.z - z) < c.r + room)) continue;
      now.size = size;
      now.foot.set(x, soil(x, z), z);
      now.tilt = [(soil(x + 0.4, z) - soil(x - 0.4, z)) / 0.8, (soil(x, z + 0.4) - soil(x, z - 0.4)) / 0.8];
      return true;
    }
  return false;
}
const here = V(0, 0, 0);
const onBack = (o: THREE.Vector3): void => {
  if (bolt.group.visible) overTray(o);
  else o.set(B.pos.x - Math.sin(cam.yaw) * 0.7, B.pos.y + 0.45, B.pos.z - Math.cos(cam.yaw) * 0.7);
};
const some = (o: THREE.Vector3): THREE.Vector3 => o.set(now.foot.x + (Math.random() - 0.5) * 0.8 * now.size, now.foot.y + Math.random() * 0.5 * now.size * now.up, now.foot.z + (Math.random() - 0.5) * 0.6 * now.size);
function specks(n: number, back: boolean): void {
  for (let i = 0; i < n; i++) {
    const to = V(0, 0, 0);
    if (back) some(here);
    else (onBack(here), some(to));
    fly({ from: here, to: back ? onBack : (o) => void o.copy(to), secs: 0.45 + 0.15 * Math.random(), wait: 0.05 * Math.random(), arc: 0.25 + 0.3 * Math.random(), size: bolt.group.visible ? 0.055 : 0.03 });
  }
}
/** For the tests: off is how far (rad) it is turned from the great rock, to the bearing of its shadow, dark how dark that is. */
export const sandEars = (): { up: number; size: number; x: number; z: number; to: number; off: number; dark: number } => ({ up: now.up, size: now.size, x: now.foot.x, z: now.foot.z, to: Math.atan2(away.x, away.z), off: rock.quaternion.angleTo(RABBIT_GROUP.quaternion), dark: shadow.visible ? shade.opacity : 0 });

/** Once a frame. It stays for the moment in which time comes to rest on the memory. */
export function stepSandEars(rdt: number): void {
  const wants = S.p === 3 && S.phase === 'play' && (S.waiting || (now.on && !S.found && G.waitK > E.linger));
  now.t = wants ? now.t + rdt : 0;
  if (wants && !now.on && now.up <= 0 && now.t > E.after && place()) {
    now.on = true;
    now.back = 0;
    cue('ironSift', { level: 0.8, at: 0.1 });
  } else if (now.on && !wants) {
    now.on = false;
    cue('ironSift', { level: 0.5 });
  }
  if (!now.on && now.up <= 0) {
    if (rock.visible) rock.visible = shadow.visible = false;
    return;
  }
  if (S.phase !== 'play' || S.p !== 3) now.up = 0;
  const was = now.up;
  now.up = Math.max(0, Math.min(1, now.up + (now.on ? rdt / E.rise : -rdt / E.fall)));
  if (now.up !== was) {
    now.back += rdt * E.specks * (reduced() ? 0.3 : 1);
    const n = Math.floor(now.back);
    now.back -= n;
    specks(Math.min(12, n), !now.on);
    if (!now.on && now.up <= 0) cue('ironLand', { level: 0.7, at: 0.45 });
  }
  const k = now.up * now.up * (3 - 2 * now.up), s = now.size / TALL;
  // it grows out of the soil, broad and low at first
  rock.scale.set(s * (0.7 + 0.3 * k), s, s * (0.7 + 0.3 * k));
  rock.position.copy(now.foot).y -= now.size * 1.02 * (1 - k);
  rock.visible = now.up > 0;
  const lit = (light.day > 0 ? Math.sqrt(light.day) : sun.intensity / LIGHTS.earthshine.night) * (1 - shadowAmt(now.foot.x, now.foot.z));
  shade.opacity = E.dark * lit;
  shadow.visible = rock.visible && lit > 0.02 && keyDir.y > 0.02;
  if (shadow.visible && (now.drawnUp !== now.up || now.drawn.distanceToSquared(keyDir) > 1e-7)) cast();
}
/** Another game or save. */
export function initSandEars(): void {
  onIron('set', () => {
    now.on = false;
    now.up = 0;
  });
}
