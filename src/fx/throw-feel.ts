// How a throw feels, seen and heard: the ball he presses out of the sand on his back, the line he aims by, the ball in its
// slow flight, the hatch that lights up when he faces it and takes the ball in, and the hull that rings when it was the
// very middle. It listens to game/throwing.ts and changes nothing there. Three draw calls at most, one of them in the
// shadow map: the balls are one mesh, the line and the glow round what flies one cloud of points.
import * as THREE from 'three';
import { THROW, THROW_FEEL as F } from '../config/throwing';
import { IRON } from '../config/tuning';
import { B, bolt, palmOf } from '../actors/bolt';
import { overTray } from '../actors/bolt-load';
import { HULL_NOTES, cue } from '../audio/sfx';
import { smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { S, reduced, sig } from '../game/state';
import { iron, pour } from '../game/iron';
import { along } from '../game/throw-rules';
import { balls, throwHooks, throwing, type Ball } from '../game/throwing';
import { camera, getRenderer, scene } from '../render/renderer';
import { closeIntake, hailIntake, openIntake, warmIntake } from '../world/intake';
import { callOut } from '../world/mira-lights';
import { inShadow } from '../world/terrain';
import { sinceLanding } from '../world/terrain/iron-map';
import { fly } from './grains';
import { addHole } from './ground-marks';
import { dust, emit, sparks } from './particles';

/* ---------- the balls ---------- */
const MOST = THROW.lying + 6;
const lump = ((): THREE.BufferGeometry => {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.1 * Math.sin(p.getX(i) * 9 + p.getY(i) * 7) * Math.sin(p.getZ(i) * 8 + p.getY(i) * 3);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.setAttribute('normal', p.clone()); // round, not faceted
  g.normalizeNormals();
  return g;
})();
/** Dark iron. In flight (aHeat) its edge catches a warm light: it has to be followed against a black sky, and stays a ball of sand. */
const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.055, 0.046, 0.04), roughness: 0.55, metalness: 0.45 });
/** 0..1: in puzzle 2 it passes the signal on, and lights up with each beat in the colour of his antenna's tip. */
const uCall = { value: 0 };
mat.onBeforeCompile = (sh) => {
  sh.uniforms.uCall = uCall;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeat; uniform float uCall;').replace('#include <emissivemap_fragment>', 'float rim = 1. - max(0., dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += vHeat * (vec3(.95, .5, .2) * (.05 + rim * rim * rim) + vec3(.05, .8, 1.1) * uCall * (.25 + rim));');
};
const heat = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
lump.setAttribute('aHeat', heat);
const mesh = new THREE.InstancedMesh(lump, mat, MOST);
mesh.name = 'Balls';
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.castShadow = mesh.receiveShadow = true;
mesh.frustumCulled = false;
mesh.visible = false;
mesh.count = 0;

/* ---------- points: the line, the ring at its end, the glow of what flies, the ring of a hit in the middle ---------- */
const GLOWS = 4, DOTS = F.dots, ALL = GLOWS + DOTS + 1, BELL = ALL;
const spot = new THREE.BufferAttribute(new Float32Array((ALL + 1) * 3), 3), look = new THREE.BufferAttribute(new Float32Array((ALL + 1) * 4), 4); // look: kind (0 glow, 1 dot, 2 ring, 3 ring with a small middle, 4 with a large one, 5 the ring of a hit), size (m), how much of it is the signal's colour, strength
spot.setUsage(THREE.DynamicDrawUsage);
look.setUsage(THREE.DynamicDrawUsage);
const uH = { value: 400 };
const marksMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uH },
  // never smaller than some thousandths of the picture's height: on a phone the line must be read at a glance
  vertexShader: `attribute vec4 aLook; uniform float uH; varying vec4 vL; varying float vPx;
    void main(){
      vL = aLook;
      vec4 p = modelViewMatrix * vec4(position, 1.);
      if (vL.x > 1.5) p.xyz *= 1. - .5 / max(1., -p.z); // before the hull, not in it
      gl_Position = projectionMatrix * p;
      float least = vL.x < .5 ? 0. : vL.x < 1.5 ? .021 : .066;
      vPx = max(vL.y * projectionMatrix[1][1] / max(.1, -p.z) * .5, least) * uH;
      if (vL.x > .5 && vL.x < 1.5) vPx = min(vPx, .034 * uH);
      if (vL.w <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      gl_PointSize = vPx;
    }`,
  fragmentShader: `varying vec4 vL; varying float vPx;
    void main(){
      float r = length(gl_PointCoord - .5) * 2., w = 2.4 / vPx;
      vec3 col = vec3(.66, .92, 1.15);
      if (vL.x < .5) { float g = exp(-r * 3.2) * smoothstep(1., .7, r); gl_FragColor = vec4(mix(vec3(1., .55, .2), vec3(.06, .85, 1.2), vL.z) * g * vL.w, 0.); }
      else if (vL.x > 4.5) { float t = max(.02, 1.3 / vPx), g = 1. - smoothstep(t, t + w, abs(r - .9)); gl_FragColor = vec4(vec3(1.5, .82, .34) * g * vL.w, 0.); }
      else {
        // a thin dark edge: it is read on bright soil and on the black sky alike
        float light, dark;
        if (vL.x < 1.5) { light = 1. - smoothstep(.66 - w, .66, r); dark = 1. - smoothstep(1. - w, 1., r); }
        else {
          float t = max(.035, 1.7 / vPx);
          light = 1. - smoothstep(t, t + w, abs(r - .8));
          dark = 1. - smoothstep(t + w, t + w * 3., abs(r - .8));
          if (vL.x > 2.5) {
            float m = vL.x > 3.5 ? .56 : .3, mid = 1. - smoothstep(m - w, m, r);
            col = mix(col, vec3(2.2, 1.1, .3), mid);
            light = max(light, mid);
            dark = max(dark, 1. - smoothstep(m, m + w * 2., r));
          }
        }
        float a = max(light, dark * .62) * vL.w;
        if (a < .004) discard;
        gl_FragColor = vec4(col * light * vL.w, a);
      }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const marks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', spot).setAttribute('aLook', look), marksMat);
marks.name = 'ThrowMarks';
marks.frustumCulled = false;
marks.visible = false;
marks.renderOrder = 6;
const size = new THREE.Vector2();
marks.onBeforeRender = (r) => {
  const t = r.getRenderTarget();
  uH.value = t ? t.height : getRenderer().getDrawingBufferSize(size).y;
};
scene.add(mesh, marks);
sinceLanding.push(mesh, marks);

/* ---------- what is seen, each frame ---------- */
const radius = (n: number): number => F.ball[0] + F.ball[1] * Math.min(1, Math.log10(1 + n) / 3.1);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(0, 0, 0), s3 = V(1, 1, 1);
/** bell: s since the last hit in the middle; hand: 0..1, how far the ball in his hand is pressed together; line: 0..1, how far the line has come up; flow: 0..1, how far its dots have moved on; was: he was lined up; tick: s in which the tick of that rests; row: balls into the middle one after the other; shut: s until the hatch closes after the last; hummed: s since she answered; faced: 0..1, how surely he faces the hatch (nothing opens for one who only turns past it). */
const now = { bell: 9, hand: 0, line: 0, flow: 0, was: false, tick: 0, row: 0, shut: 0, hummed: 99, faced: 0 };

function drawBalls(dt: number, shown: boolean): void {
  let n = 0, g = 0;
  const call = (uCall.value = sig.ball && S.p === 2 ? Math.min(1, sig.flash) : 0);
  const put = (x: number, y: number, z: number, r: number, h: number, a: number, b: number): void => {
    if (n >= MOST || r < 0.01) return;
    mesh.setMatrixAt(n, m4.compose(p.set(x, y, z), q.setFromEuler(e.set(a, b, 0, 'YXZ')), s3.setScalar(r)));
    heat.setX(n++, h);
  };
  for (const b of balls) {
    const air = b.way === 'fly' || b.way === 'home', far = camera.position.distanceTo(p.set(b.at.x, b.at.y, b.at.z)), r = radius(b.n);
    if (air) {
      const k = b.t / b.arc!.secs, near = smooth(1.2, 3.4, far), size = r * near * (1 + F.grow * far) * (b.way === 'fly' ? 0.5 + 0.5 * Math.min(1, b.t / 0.15) : 1) * (b.hits ? 1 - 0.6 * smooth(0.94, 1, k) : 1), warm = b.way === 'fly' ? 1 : 0.5;
      put(b.at.x, b.at.y, b.at.z, size, warm, b.t * 1.7, b.t * 1.1);
      if (g < GLOWS && near > 0.5) {
        spot.setXYZ(g, b.at.x, b.at.y, b.at.z);
        look.setXYZW(g++, 0, (1.3 + 0.03 * far) * (1 + F.call * call), call && 0.4 + 0.6 * call, 0.16 * warm + 0.6 * call);
      }
      if (!reduced() && Math.random() < dt * 30 * near * warm) emit(sparks, b.at.x, b.at.y, b.at.z, (Math.random() - 0.5) * 0.3, 0.12, (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.6, 0.6, 0.34, 0.16);
    } else if (b.way === 'grab') {
      const k = Math.min(1, b.t / THROW.grab);
      palmOf(at);
      put(b.at.x + (at.x - b.at.x) * k, b.at.y + 0.1 + (at.y - b.at.y - 0.1) * k + 0.4 * Math.sin(Math.PI * k), b.at.z + (at.z - b.at.z) * k, r * (1 - 0.5 * k), 0, k * 3, 0);
    } else {
      // down with a small bounce; it cools
      const lift = b.way === 'lie' ? 0.2 * Math.max(0, Math.sin(Math.min(1, b.t / 0.5) * Math.PI)) : 0;
      put(b.at.x, b.at.y + r * 0.7 + lift, b.at.z, r, b.way === 'lie' ? Math.max(0, 0.8 - b.t * 1.4) : 0, b.way === 'roll' ? b.t * 4 : 0.4, b.way === 'roll' ? Math.atan2(-b.at.x, -b.at.z) : b.at.x);
    }
  }
  // in his hand, while he winds up
  const press = B.throwT != null && B.throwT < THROW.letGo && iron.back > 0;
  now.hand = press ? Math.min(1, now.hand + dt / 0.14) : 0;
  if (press && bolt.group.visible) {
    palmOf(at);
    put(at.x, at.y, at.z, Math.max(0.16, radius(iron.back)) * (0.25 + 0.75 * now.hand), 0.07 * now.hand, 0, 0);
  }
  mesh.count = n;
  mesh.visible = shown && n > 0;
  if (n) mesh.instanceMatrix.needsUpdate = heat.needsUpdate = true;
  for (let i = g; i < GLOWS; i++) look.setW(i, 0);
  marks.visible = shown && g > 0;
}

/** The way it would take: dots that run along it, and a ring where it ends. All in the pale blue of his eyes; when she takes it the line is brighter and the ring has a warm middle, a large one in the very middle. */
function drawLine(dt: number, shown: boolean): void {
  const w = throwing.way, j = throwing.lined;
  now.line = w ? Math.min(1, now.line + dt / 0.16) : 0;
  if (!w || !j) {
    for (let i = GLOWS; i < ALL; i++) look.setW(i, 0);
  } else {
    if (!reduced()) now.flow = (now.flow + dt * 0.9) % 1;
    const warm = j.kind === 'in' ? 1 : 0;
    for (let i = 0; i < DOTS; i++) {
      const k = ((i + now.flow) / DOTS) ** 1.5; // closer by him, where they stand farther apart on the picture
      along(w, k, p);
      // it begins clear of his hand, and comes up from there
      const near = smooth(0.5, 1.5, Math.hypot(p.x - w.from.x, p.z - w.from.z)), up = smooth(k, k + 0.25, now.line * 1.25);
      spot.setXYZ(GLOWS + i, p.x, p.y, p.z);
      look.setXYZW(GLOWS + i, 1, 0.15, 0, (0.6 + 0.35 * warm) * near * up * (1 - smooth(0.93, 1, k)));
    }
    spot.setXYZ(ALL - 1, w.to.x, w.to.y + (warm ? 0 : 0.15), w.to.z);
    look.setXYZW(ALL - 1, j.centre ? 4 : warm ? 3 : 2, 1.0, 0, now.line * (0.75 + 0.25 * warm));
    marks.visible = shown;
  }
  // the very middle: one thin ring opens at the hatch and is gone
  now.bell += dt;
  const k = now.bell / F.bell;
  look.setXYZW(BELL, 5, 0.6 + 2.6 * (1 - (1 - Math.min(1, k)) ** 2), 0, k < 1 ? (reduced() ? 0.5 : 1) * (1 - k) : 0);
  if (k < 1) marks.visible = shown;
  if (marks.visible) spot.needsUpdate = look.needsUpdate = true;
}

/** The hatch knows when iron is held towards it, and stays open for what is on its way. Right beside her, where he hands in, it waits for that. */
function hatch(dt: number): void {
  const j = throwing.lined, on = j?.kind === 'in' && (throwing.drawn || Math.hypot(B.pos.x, B.pos.z) > IRON.giveR), coming = balls.find((b) => b.hits && b.arc && b.arc.secs - b.t < 0.9);
  now.faced = Math.max(0, Math.min(1, now.faced + (on ? dt : -dt) / 0.2));
  if (coming) hailIntake(coming.arc!.to.x, coming.arc!.to.z, 0.7);
  else if (!pour.on) hailIntake(B.pos.x, B.pos.z, now.faced > 0.6 ? (j?.centre ? 0.95 : 0.6) : 0);
  now.tick = Math.max(0, now.tick - dt);
  if (on && !now.was && now.tick <= 0 && now.faced > 0.6) {
    now.tick = 2.5;
    cue('aimTick', { level: throwing.drawn ? 1 : 0.6 });
  }
  if (now.faced > 0.6 || !on) now.was = on;
  if (now.shut > 0 && (now.shut -= dt) <= 0 && !pour.on) closeIntake();
}

const at = V(0, 0, 0);
/** How much softer from where he stands. */
const farOff = (x: number, z: number): number => 1 / (1 + Math.hypot(x - B.pos.x, z - B.pos.z) / 40);

/** Once a frame, after stepThrow(). */
export function stepThrowFeel(dt: number, rdt: number): void {
  const shown = S.phase !== 'op' && S.phase !== 'cold' && S.phase !== 'cine';
  now.hummed += rdt;
  drawBalls(dt, shown);
  drawLine(rdt, shown);
  hatch(rdt);
}
export function initThrowFeel(): void {
  throwHooks.begin = () => {
    cue('throwDraw');
    if (!bolt.group.visible) return;
    overTray(at);
    for (let i = 0; i < 7; i++) fly({ from: at, to: (o) => void palmOf(o), secs: 0.16 + 0.025 * i, arc: 0.3, size: 0.05 });
  };
  throwHooks.off = (b) => {
    cue('throwOff');
    for (let i = 0; i < 7; i++) emit(dust, b.at.x, b.at.y, b.at.z, (Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9, 0.8, 0.5, 0.47, 0.43);
  };
  throwHooks.down = (b) => {
    now.row = 0;
    addHole(b.at.x, b.at.z, true);
    cue('ballDown', { level: farOff(b.at.x, b.at.z) });
    if (inShadow(b.at.x, b.at.z)) frostUp(b);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      emit(dust, b.at.x, b.at.y + 0.05, b.at.z, Math.cos(a) * 1.3, 0.35 + Math.random() * 0.3, Math.sin(a) * 1.3, 1 + Math.random() * 0.4, 0.68, 0.64, 0.58);
    }
  };
  throwHooks.grab = () => cue('ballUp');
  throwHooks.arrive = arrived;
}
/** Where the sun never comes frost lies on the soil: a ball throws it up, pale and glittering, with a thin note. In every cold place alike. */
function frostUp(b: Ball): void {
  cue('frostUp', { level: Math.sqrt(farOff(b.at.x, b.at.z)), at: 0.05 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 6.283 + Math.random() * 0.2, v = 0.35 + Math.random() * 0.75;
    emit(sparks, b.at.x, b.at.y + 0.1, b.at.z, Math.cos(a) * v, 1.1 + Math.random() * 1.5, Math.sin(a) * v, 1.1 + Math.random() * 0.8, 0.5, 0.85, 1.3);
  }
}
function arrived(b: Ball): void {
  const x = b.arc!.to.x, z = b.arc!.to.z, k = farOff(x, z);
  openIntake(x, z);
  warmIntake(b.centre ? 1 : 0.8);
  now.shut = 0.7;
  cue('ballIn', { level: k });
  if (b.centre) {
    now.bell = 0;
    spot.setXYZ(BELL, x, b.arc!.to.y, z);
    cue('hullBell', { hz: HULL_NOTES[Math.min(HULL_NOTES.length - 1, now.row++)]!, level: Math.sqrt(k), at: 0.1 });
  } else {
    now.row = 0;
    // she hums for it, but not for each of many
    if (now.hummed > 8) cue('shipHum', { level: 0.7 * k, at: 0.25 });
  }
  now.hummed = 0;
  callOut(iron.hits === 1 ? 0.8 : b.centre ? 0.5 : 0.35);
  B.gladT = 1.4;
}
