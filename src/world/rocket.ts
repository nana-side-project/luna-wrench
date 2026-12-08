// HOMEWARD-7: the rocket model, its power state (hatch, porthole, beacon), the opening flicker,
// and the test-fire visuals (flame, flare, flame light, dust puffs).
import * as THREE from 'three';
import { LIGHTS } from '../config/tuning';
import { mulberry32 } from '../core/math';
import { V, beamTex, canvasTex, col, cyl, dotTex, glowSprite, legacyLightFactor, outline, toon } from '../core/three-helpers';
import { dust, emit, sparks } from '../fx/particles';
import { scene } from '../render/renderer';
import { LAMP } from './lamp';
import { COLLIDERS } from './props';
import { heightAt } from './terrain';

const rocketTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#e7e2d8';
  g.fillRect(0, 0, w, h);
  const r2 = mulberry32(77);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${(120 + r2() * 40) | 0},${(110 + r2() * 30) | 0},${(95 + r2() * 20) | 0},${r2() * 0.06})`;
    g.fillRect(r2() * w, r2() * h, 4 + r2() * 60, 2 + r2() * 20);
  }
  const band = (v0: number, v1: number, c: string): void => {
    g.fillStyle = c;
    g.fillRect(0, h * (1 - v1), w, h * (v1 - v0));
  };
  band(0.08, 0.135, '#c8352a');
  band(0.455, 0.49, '#c8352a');
  band(0.86, 1, '#c8352a');
  band(0.6, 0.61, '#2a2e39');
  g.strokeStyle = 'rgba(40,40,50,.22)';
  g.lineWidth = 2;
  for (let v = 0.04; v < 0.86; v += 0.065) {
    g.beginPath();
    g.moveTo(0, h * (1 - v));
    g.lineTo(w, h * (1 - v));
    g.stroke();
  }
  for (let u = 0; u <= 1; u += 1 / 16) {
    g.beginPath();
    g.moveTo(u * w, h * 0.14);
    g.lineTo(u * w, h * 0.96);
    g.stroke();
  }
  g.fillStyle = '#1d2030';
  g.font = 'bold 54px sans-serif';
  for (const u of [0.18, 0.68]) {
    g.save();
    g.translate(u * w, h * 0.62);
    g.rotate(-Math.PI / 2);
    g.fillText('HOMEWARD-7', 0, 0);
    g.restore();
  }
  const soot = g.createLinearGradient(0, h, 0, h * 0.7);
  soot.addColorStop(0, 'rgba(20,15,10,.85)');
  soot.addColorStop(0.35, 'rgba(30,22,15,.35)');
  soot.addColorStop(1, 'rgba(30,22,15,0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, w, h);
});

export interface Rocket {
  outer: THREE.Group; // stands on the ground at the origin
  inner: THREE.Group; // tilted as it landed
  holeMat: THREE.MeshStandardMaterial; // the meteor hole's ember glow
  glassMat: THREE.MeshBasicMaterial; // porthole
  hatchGlow: THREE.Sprite; // the terminal hatch where Bolt talks to Mira
  hatchMat: THREE.MeshBasicMaterial;
  pg: THREE.Sprite; // porthole glow
  beacon: THREE.Sprite;
}

export const rocket: Rocket = (() => {
  const outer = new THREE.Group(), G = new THREE.Group();
  outer.add(G);
  const H = 11.6, N = 56, pts = [new THREE.Vector2(0.001, 0)];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let r: number;
    if (t < 0.06) r = 1.12 + (t / 0.06) * 0.23;
    else if (t < 0.5) r = 1.35;
    else r = 1.35 * Math.pow(Math.cos(((t - 0.5) / 0.5) * Math.PI / 2), 0.72);
    pts.push(new THREE.Vector2(Math.max(r, 0.001), t * H));
  }
  const hull = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), new THREE.MeshStandardMaterial({ map: rocketTex, metalness: 0.3, roughness: 0.42 }));
  hull.castShadow = hull.receiveShadow = true;
  outline(hull, 1.025);
  G.add(hull);
  const metal = new THREE.MeshStandardMaterial({ color: col('#3a3d44'), metalness: 0.85, roughness: 0.35 });
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 0.9, 36, 1, true), metal);
  noz.position.y = -0.4;
  G.add(noz);
  const fs = new THREE.Shape();
  fs.moveTo(0, 2.7);
  fs.lineTo(0, 0);
  fs.lineTo(1.55, -0.7);
  fs.lineTo(1.7, 0.1);
  fs.quadraticCurveTo(1.0, 1.2, 0, 2.7);
  const finGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
  finGeo.translate(0, 0, -0.055);
  const finMat = toon('#c8352a');
  for (const ang of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) {
    const f = new THREE.Mesh(finGeo, finMat);
    const p = new THREE.Group();
    p.rotation.y = ang - Math.PI / 2;
    f.position.set(1.22, 0.35, 0);
    f.castShadow = true;
    outline(f, 1.03);
    p.add(f);
    G.add(p);
  }
  const legMat = toon('#8d93a0');
  for (const a of [0, 2.094, 4.189]) {
    const top = V(Math.sin(a) * 1.3, 1.8, Math.cos(a) * 1.3), foot = V(Math.sin(a) * 2.35, -0.45, Math.cos(a) * 2.35);
    G.add(cyl(top, foot, 0.07, legMat));
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 18), legMat);
    pad.position.copy(foot);
    G.add(pad);
  }
  const holeMat = new THREE.MeshStandardMaterial({ color: col('#191410'), roughness: 0.8, metalness: 0.4, emissive: col('#ff5a10'), emissiveIntensity: 0.15, side: THREE.DoubleSide });
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(1.365, 1.365, 0.95, 16, 1, true, Math.PI - 0.36, 0.72), holeMat);
  hole.position.y = 1.45;
  G.add(hole);
  ['#e8402f', '#f2c230', '#3a8dff'].forEach((c, i) => {
    const z0 = (i - 1) * 0.14;
    const curve = new THREE.CatmullRomCurve3([V(z0, 1.35 + i * 0.06, -1.2), V(z0 + 0.1, 1.1, -1.55), V(z0 + 0.25, 0.4, -1.75), V(z0 + 0.5, -0.25, -1.8)]);
    const w = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 6, false), toon(c));
    w.castShadow = true;
    G.add(w);
  });
  const port = new THREE.Group();
  port.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 10, 28), metal));
  const glassMat = new THREE.MeshBasicMaterial({ color: col('#ffb35c') });
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), glassMat);
  glass.position.z = -0.01;
  port.add(glass);
  const pg = glowSprite('#ffa040', 1.6, 0.55);
  pg.position.z = 0.1;
  port.add(pg);
  port.position.set(0, 7, 1.36 * 0.98);
  G.add(port);
  // terminal hatch glow at the base: where Bolt talks to Mira
  const hatchMat = new THREE.MeshBasicMaterial({ color: col('#ffb35c') });
  const hatch = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), hatchMat);
  hatch.position.set(0, 1.0, 1.37);
  G.add(hatch);
  const hg = glowSprite('#ffb35c', 1.4, 0.7);
  hg.position.set(0, 1.0, 1.5);
  G.add(hg);
  const beacon = glowSprite('#ff3b2f', 2.2, 1);
  beacon.position.set(0, 12.0, 0);
  G.add(beacon);
  G.position.y = -0.5;
  G.rotation.z = -0.2;
  G.rotation.x = 0.06;
  outer.position.set(0, heightAt(0, 0), 0);
  outer.rotation.y = 0.35;
  scene.add(outer);
  return { outer, inner: G, holeMat, glassMat, hatchGlow: hg, hatchMat, pg, beacon };
})();
COLLIDERS.push({ x: 0, z: 0, r: 2.3 });

/* ---------- power ---------- */
/** 1 once the rocket has power (after the two whacks in the opening). */
export const rocketPower = { on: 1 };

/** Switch the rocket's lights (and the work lamp) on or off. */
export function applyPower(on: boolean | number): void {
  rocketPower.on = on ? 1 : 0;
  rocket.hatchMat.color.copy(col(on ? '#ffb35c' : '#24170d'));
  rocket.hatchGlow.visible = !!on;
  rocket.pg.visible = !!on;
  rocket.glassMat.color.copy(col(on ? '#ffb35c' : '#140e0a'));
  rocket.beacon.material.color.copy(col(on ? '#ffb35c' : '#ff3b2f'));
  rocket.beacon.scale.setScalar(on ? 1.6 : 2.2);
  LAMP.spot.intensity = on ? LAMP.restIntensity : 0;
  LAMP.lens.color.copy(col(on ? '#fff2d8' : '#262626'));
  LAMP.glow.visible = !!on;
}

/** The porthole stutters and dies (first whack in the opening, and when Mira sends the photo). */
export function flicker(): void {
  [0, 90, 170, 260, 380].forEach((ms, i) =>
    setTimeout(() => {
      rocket.pg.visible = i % 2 === 0;
      rocket.glassMat.color.copy(col(i % 2 === 0 ? '#ffb35c' : '#140e0a'));
    }, ms),
  );
  setTimeout(() => {
    rocket.pg.visible = false;
    rocket.glassMat.color.copy(col('#140e0a'));
  }, 470);
}

/** Per-frame glow: a warm flickering porthole and breathing hatch with power, a blinking red beacon without. */
export function updateRocketGlow(T: number): void {
  if (rocketPower.on) {
    rocket.glassMat.color.setRGB(1, 0.55 + Math.sin(T * 7) * 0.03, 0.25); // linear values, as in r128
    rocket.hatchGlow.material.opacity = 0.5 + Math.sin(T * 3) * 0.25;
    rocket.beacon.material.opacity = 0.55 + Math.sin(T * 1.5) * 0.15;
  } else rocket.beacon.material.opacity = T % 1.1 < 0.45 ? 1 : 0.06;
}

/* ---------- the test fire: flame from the nozzle, a ring of dust, the ground shaking ---------- */
export const flameG = new THREE.Group();
flameG.visible = false;
rocket.inner.add(flameG);
{
  const mk = (r: number, h: number, hex: string, op: number): THREE.Mesh => {
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 22, 1, true),
      new THREE.MeshBasicMaterial({ map: beamTex, color: col(hex), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    m.rotation.x = Math.PI;
    m.position.y = -h / 2 + 0.9;
    return m;
  };
  flameG.add(mk(1.6, 4.2, '#ff7a2e', 0.85), mk(0.9, 2.6, '#ffe2a8', 1));
}
const FLAME = LIGHTS.flame,
  flameMax = FLAME.r128 * legacyLightFactor(FLAME.range, FLAME.decay, FLAME.matchAt, FLAME.newDecay, FLAME.newRange);
export const flameLight = new THREE.PointLight(col('#ff9a4a'), 0, FLAME.newRange, FLAME.newDecay);
flameLight.position.y = -1.2;
rocket.inner.add(flameLight);
const puffs = Array.from({ length: 36 }, () => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: col('#c9c0b0'), transparent: true, opacity: 0, depthWrite: false }));
  sp.visible = false;
  scene.add(sp);
  return { sp, l: 0, m: 1, v: V(0, 0, 0) };
});
let puffI = 0;
/** Test-fire state: on while the engine burns, `off` counts down the sputter, `shake` drives the camera shake. */
export const ignite = { on: false, t: 0, off: 0, shake: 0 };
export const flare = glowSprite('#ffa04a', 9, 0);
scene.add(flare);

const tmpV = V(0, 0, 0);
export function updateIgnite(rdt: number): void {
  const base = rocket.inner.localToWorld(tmpV.set(0, -1.6, 0));
  base.y = Math.max(base.y, heightAt(base.x, base.z) + 0.2);
  let k = 0;
  if (ignite.on) {
    ignite.t += rdt;
    k = Math.min(1, ignite.t / 0.35) * (0.82 + Math.random() * 0.36);
  } else if (ignite.off > 0) {
    ignite.off -= rdt;
    k = Math.random() < ignite.off * 1.4 ? 0.6 * Math.random() : 0; // sputters out
  }
  flameG.visible = k > 0.02;
  flameG.scale.set(1, 0.4 + k * 0.8, 1);
  flameLight.intensity = flameMax * k;
  flare.position.copy(base).y += 0.6;
  flare.material.opacity = 0.95 * k;
  flare.scale.setScalar(7 + k * 4);
  ignite.shake = Math.max(ignite.on ? 0.14 * Math.min(1, ignite.t / 0.35) : 0, ignite.shake - rdt * 0.2);
  if (k > 0.3) {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.28, v = 5 + Math.random() * 9;
      emit(sparks, base.x, base.y + 0.3, base.z, Math.cos(a) * v, 0.8 + Math.random() * 3, Math.sin(a) * v, 0.6 + Math.random() * 0.7, 1.7, 0.9, 0.35);
    }
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * 6.28, v = 4 + Math.random() * 7;
      emit(dust, base.x, base.y, base.z, Math.cos(a) * v, 0.5 + Math.random() * 1.8, Math.sin(a) * v, 1.4 + Math.random(), 0.82, 0.78, 0.7);
    }
    if (Math.random() < rdt * 14) {
      const p = puffs[puffI];
      puffI = (puffI + 1) % puffs.length;
      const a = Math.random() * 6.28;
      p.l = p.m = 2.4 + Math.random() * 1.2;
      p.sp.position.copy(base);
      p.v.set(Math.cos(a) * (3 + Math.random() * 3), 0.6 + Math.random(), Math.sin(a) * (3 + Math.random() * 3));
      p.sp.visible = true;
    }
  }
  for (const p of puffs) {
    if (p.l <= 0) continue;
    p.l -= rdt;
    if (p.l <= 0) {
      p.sp.visible = false;
      continue;
    }
    const t = 1 - p.l / p.m;
    p.sp.position.addScaledVector(p.v, rdt);
    p.v.multiplyScalar(1 - rdt * 0.8);
    p.sp.scale.setScalar(1.5 + t * 7);
    p.sp.material.opacity = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.3));
  }
}

/** Stop the test fire and clear its visuals (used by a game reset). */
export function resetIgnite(): void {
  ignite.on = false;
  ignite.off = 0;
  ignite.shake = 0;
  flare.material.opacity = 0;
}
