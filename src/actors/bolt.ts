// BOLT-7: the robot model, his state `B`, and his per-frame animation (wheels, arms, wrench strikes, head, antenna tip,
// the part he carries). Movement and collisions live in actors/controller.ts.
import * as THREE from 'three';
import { lerp } from '../core/math';
import { V, canvasTex, col, glowSprite, legacyLightFactor, linHex, outline, toon } from '../core/three-helpers';
import { CARRY, LIGHTS } from '../config/tuning';
import { noiseBurst, tone } from '../audio/sfx';
import { emit, sparks } from '../fx/particles';
import { FLASH, camera, flash, scene } from '../render/renderer';
import { cam } from '../camera/state';
import { G, OP, S, sig } from '../game/state';

export interface Robot {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  wheels: THREE.Mesh[];
  eyes: THREE.Mesh[];
  tipMat: THREE.MeshBasicMaterial; // antenna tip
  tipGlow: THREE.Sprite;
  tipMarker: THREE.Object3D; // wrench head, where sparks fly from
  beam: THREE.Mesh; // scan cone while digging
  gauge: THREE.Mesh[];
  gOn: THREE.MeshBasicMaterial;
  gOff: THREE.MeshBasicMaterial;
  lastStrike: number;
}

type Mats = THREE.Material | THREE.Material[];

export function buildRobot(): Robot {
  const R = new THREE.Group();
  const ivory = toon('#efe9dd'), orange = toon('#ff7a2e'), dark = toon('#2a2e39'), steel = toon('#9aa0ad'), bright = toon('#c9ced8');
  const mk = (geo: THREE.BufferGeometry, mat: Mats, x: number, y: number, z: number, parent?: THREE.Object3D, ol?: number): THREE.Mesh => {
    const me = new THREE.Mesh(geo, mat);
    me.position.set(x, y, z);
    me.castShadow = true;
    me.receiveShadow = true;
    if (ol !== 0) outline(me, ol || 1.06);
    (parent || R).add(me);
    return me;
  };
  const wheels: THREE.Mesh[] = [];
  for (const sx of [-0.34, 0.34]) {
    mk(new THREE.BoxGeometry(0.28, 0.3, 0.74), dark, sx, 0.17, 0);
    for (const wz of [-0.25, 0, 0.25]) {
      const w = mk(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), steel, sx + Math.sign(sx) * 0.165, 0.16, wz, R, 0);
      w.rotation.z = Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.17), dark);
      spoke.position.y = 0.028;
      w.add(spoke);
      wheels.push(w);
    }
  }
  mk(new THREE.CylinderGeometry(0.2, 0.27, 0.24, 20), steel, 0, 0.42, 0);
  const torso = new THREE.Group();
  torso.position.y = 0.42;
  R.add(torso);
  const body = mk(new THREE.SphereGeometry(0.5, 36, 26), ivory, 0, 0.44, 0, torso);
  body.scale.set(1, 0.92, 0.86);
  mk(new THREE.BoxGeometry(0.42, 0.24, 0.1), orange, 0, 0.46, 0.41, torso, 1.1);
  const gOn = new THREE.MeshBasicMaterial({ color: col('#7ef3ff') }), gOff = new THREE.MeshBasicMaterial({ color: col('#24414a') });
  const gauge: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const gm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.02), gOn.clone());
    gm.position.set(-0.12 + i * 0.08, 0.46, 0.465);
    torso.add(gm);
    gauge.push(gm);
  }
  mk(new THREE.BoxGeometry(0.62, 0.58, 0.32), orange, 0, 0.54, -0.46, torso);
  const solar = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#10244a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(150,200,255,.35)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  });
  const panelPivot = new THREE.Group();
  panelPivot.position.set(0, 0.85, -0.58);
  panelPivot.rotation.x = -0.75;
  torso.add(panelPivot);
  const pTop = new THREE.MeshStandardMaterial({ map: solar, metalness: 0.55, roughness: 0.25 }), pUnder = toon('#b8bdc8');
  mk(new THREE.BoxGeometry(1.3, 0.03, 0.62), [pUnder, pUnder, pTop, pUnder, pUnder, pUnder], 0, 0.02, -0.4, panelPivot, 1.03);
  mk(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 14), steel, 0, 0.88, 0, torso, 0);
  const head = new THREE.Group();
  head.position.set(0, 1.16, 0);
  torso.add(head);
  const skull = mk(new THREE.SphereGeometry(0.42, 36, 26), ivory, 0, 0, 0, head);
  skull.scale.set(1.18, 0.88, 1);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.4, 36, 26), new THREE.MeshStandardMaterial({ color: col('#0a0f1c'), metalness: 0.6, roughness: 0.1 }));
  visor.scale.set(1.06, 0.66, 0.62);
  visor.position.set(0, -0.01, 0.2);
  head.add(visor);
  const eyeMat = new THREE.MeshBasicMaterial({ color: col('#8af6ff') });
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.15, 0.15]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), eyeMat);
    e.scale.set(0.55, 0.95, 0.3);
    e.position.set(sx, 0, 0.445);
    head.add(e);
    eyes.push(e);
    const gl = glowSprite('#7ef3ff', 0.42, 0.55);
    gl.position.set(sx, 0, 0.5);
    head.add(gl);
  }
  for (const sx of [-1, 1]) {
    const ear = mk(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 22), orange, sx * 0.5, 0, 0, head, 1.12);
    ear.rotation.z = Math.PI / 2;
  }
  mk(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 6), steel, 0.24, 0.5, -0.06, head, 0);
  const tipMat = new THREE.MeshBasicMaterial({ color: col('#ff4d3d') });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), tipMat);
  tip.position.set(0.24, 0.7, -0.06);
  head.add(tip);
  const tipGlow = glowSprite('#ff4d3d', 0.35, 0.8);
  tipGlow.position.copy(tip.position);
  head.add(tipGlow);
  const EL = LIGHTS.eye;
  const eyeLight = new THREE.PointLight(col('#7ef3ff'), EL.r128 * legacyLightFactor(EL.range, EL.decay, EL.matchAt, EL.newDecay), EL.range, EL.newDecay);
  eyeLight.position.set(0, 0, 0.8);
  head.add(eyeLight);
  function arm(side: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.6, 0.6, 0);
    torso.add(pivot);
    mk(new THREE.SphereGeometry(0.13, 18, 12), orange, 0, 0, 0, pivot);
    mk(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 14), steel, 0, -0.26, 0, pivot, 1.12);
    mk(new THREE.SphereGeometry(0.1, 16, 12), dark, 0, -0.52, 0, pivot);
    return pivot;
  }
  const armL = arm(-1), armR = arm(1);
  armL.rotation.z = -0.12;
  armR.rotation.z = 0.12;
  const wrench = new THREE.Group();
  wrench.position.set(0, -0.56, 0);
  armL.add(wrench);
  mk(new THREE.BoxGeometry(0.06, 0.48, 0.035), bright, 0, -0.22, 0, wrench, 1.08);
  const wh = mk(new THREE.TorusGeometry(0.085, 0.032, 8, 18, Math.PI * 1.45), bright, 0, -0.52, 0, wrench, 1.08);
  wh.rotation.z = -Math.PI * 0.22;
  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(0, -0.58, 0);
  wrench.add(tipMarker);
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.9, 2.2, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: col('#7ef3ff'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.set(0, -0.9, 0.9);
  beam.rotation.x = -0.9;
  head.add(beam);
  return { group: R, torso, head, armL, armR, wheels, eyes, tipMat, tipGlow, tipMarker, beam, gauge, gOn, gOff, lastStrike: -1 };
}

export const bolt = buildRobot();
/** Positioned at B.pos and turned to B.face every frame. */
export const boltRoot = new THREE.Group();
boltRoot.add(bolt.group);
scene.add(boltRoot);
/** Where a carried part sits, held up over his head. */
export const carryAnchor = new THREE.Object3D();
carryAnchor.position.set(0, 2.3, 0.1);
bolt.group.add(carryAnchor);
/** What Bolt holds in first person: lower right of the view. */
export const fpHold = new THREE.Group();
fpHold.position.set(0.46, -0.5, -1.3);
camera.add(fpHold);

/* ---------- Bolt's state ---------- */
export interface CarryMesh {
  m: THREE.Object3D; // the part
  gl: THREE.Sprite; // its glow
  t: number; // seconds since it was dug up
  from: THREE.Vector3;
}
export interface BoltState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  vy: number;
  ground: boolean;
  face: number; // heading, radians (0 = +z)
  moveAmt: number; // 0..1 of top speed
  walkT: number;
  dustT: number;
  carryMesh: CarryMesh | null;
  lie: number; // 0 upright .. 1 lying on his back (the opening)
  lieTarget: number;
  air: number; // seconds in the air
  stumble: number;
  strikeT: number | null; // wrench strike in progress
  struck: boolean;
  tilt: number; // head tilt ("huh?")
  blinkT: number;
}

export const B: BoltState = {
  pos: V(-2.5, 0, 5.5),
  vel: V(0, 0, 0),
  vy: 0,
  ground: true,
  face: Math.PI,
  moveAmt: 0,
  walkT: 0,
  dustT: 0,
  carryMesh: null,
  lie: 0,
  lieTarget: 0,
  air: 0,
  stumble: 0,
  strikeT: null,
  struck: false,
  tilt: 0,
  blinkT: 0,
};

/** Gameplay hooks animateBolt calls (set by the game; the goal text refreshes when a dug-up part reaches his hands). */
export const boltHooks = { onCarryStart: (): void => {} };

const tmpV = V(0, 0, 0);

/** Per-frame animation. dt = physics step (max 0.05 s), t = game time, rdt = real elapsed time. */
export function animateBolt(dt: number, t: number, rdt: number): void {
  const R = bolt, holdKind = G.holdKind;
  boltRoot.position.copy(B.pos);
  boltRoot.rotation.y = B.face;
  B.lie += (B.lieTarget - B.lie) * Math.min(1, 2.4 * dt);
  R.group.rotation.x = -1.45 * B.lie;
  R.group.position.y = 0.35 * B.lie - 0.26 * G.waitK;
  if (B.stumble > 0) B.stumble = Math.max(0, B.stumble - dt * 1.1);
  if (B.tilt > 0) B.tilt = Math.max(0, B.tilt - dt);
  B.walkT += dt * B.moveAmt * 10.5;
  R.wheels.forEach((w) => {
    w.rotation.x += dt * B.moveAmt * 20;
  });
  R.torso.position.y = 0.42 + (B.ground ? Math.abs(Math.sin(B.walkT)) * 0.03 * B.moveAmt + Math.sin(t * 2.1) * 0.008 : 0.0);
  const stum = B.stumble > 0 ? Math.sin(Math.min(1, (1 - B.stumble) * 2.2) * Math.PI) * 0.85 : 0;
  R.torso.rotation.x = lerp(R.torso.rotation.x, (holdKind === 'dig' ? 0.35 : 0) + B.moveAmt * 0.08 + stum, Math.min(1, 12 * dt));
  let aL: number, aR: number;
  if (B.strikeT != null) {
    B.strikeT += dt;
    const st = B.strikeT;
    aL = st < 0.35 ? lerp(-0.3, -2.6, st / 0.35) : st < 0.45 ? lerp(-2.6, -1.0, (st - 0.35) / 0.1) : lerp(-1.0, -0.3, Math.min(1, (st - 0.45) / 0.5));
    aR = -0.2;
    if (!B.struck && st >= 0.43) {
      B.struck = true;
      R.tipMarker.getWorldPosition(tmpV);
      for (let i = 0; i < 30; i++) emit(sparks, tmpV.x, tmpV.y, tmpV.z, (Math.random() - 0.5) * 2.6, 0.6 + Math.random() * 2.6, (Math.random() - 0.5) * 2.6, 1 + Math.random() * 1.5, 1.6, 0.9, 0.3);
      flash.position.copy(tmpV);
      flash.intensity = FLASH.strike;
      noiseBurst(2600, 0.09, 0.09);
      tone(1250, 'square', 0.04, 0.08);
      tone(620, 'square', 0.03, 0.12);
    }
    if (st > 1.1) {
      B.strikeT = null;
      B.struck = false;
    }
  } else if (holdKind === 'install' || G.repairing > 0) {
    const ph = (t % 0.6) / 0.6;
    aL = ph < 0.6 ? lerp(-1.1, -2.6, ph / 0.6) : lerp(-2.6, -1.0, (ph - 0.6) / 0.4);
    aR = -0.3;
    if (ph > 0.95 && R.lastStrike !== Math.floor(t / 0.6)) {
      R.lastStrike = Math.floor(t / 0.6);
      R.tipMarker.getWorldPosition(tmpV);
      for (let i = 0; i < 22; i++) emit(sparks, tmpV.x, tmpV.y, tmpV.z, (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 2.4, (Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.4, 1.6, 0.9, 0.3);
      flash.position.copy(tmpV);
      flash.intensity = FLASH.repair;
      noiseBurst(2600, 0.06, 0.07);
      tone(1300, 'square', 0.02, 0.05);
    }
  } else if (S.carry) {
    aL = aR = -2.85;
  } else if (!B.ground) {
    aL = aR = -1.0;
  } else {
    aL = Math.sin(B.walkT) * 0.55 * B.moveAmt - 0.05;
    aR = -Math.sin(B.walkT) * 0.55 * B.moveAmt - 0.05;
  }
  R.armL.rotation.x = lerp(R.armL.rotation.x, aL, Math.min(1, 14 * dt));
  R.armR.rotation.x = lerp(R.armR.rotation.x, aR, Math.min(1, 14 * dt));
  // head looks toward the camera when idle
  const idle = B.moveAmt < 0.05 && !holdKind;
  camera.getWorldPosition(tmpV);
  const local = boltRoot.worldToLocal(tmpV.clone());
  const toCam = Math.max(-1.1, Math.min(1.1, Math.atan2(local.x, local.z)));
  R.head.rotation.y = lerp(R.head.rotation.y, idle && t % 7 > 4.5 ? toCam * 0.8 : 0, Math.min(1, 4 * dt));
  R.head.rotation.x = lerp(R.head.rotation.x, holdKind === 'dig' ? 0.45 : 0, Math.min(1, 6 * dt));
  R.head.rotation.z = lerp(R.head.rotation.z, B.tilt > 0 ? 0.38 : B.stumble > 0 && B.stumble < 0.5 ? Math.sin(t * 34) * 0.22 : 0, Math.min(1, 8 * dt));
  if (B.blinkT > 0) {
    B.blinkT -= dt;
    const s = B.blinkT % 0.32 < 0.12 ? 0.1 : 0.95;
    R.eyes.forEach((e) => (e.scale.y = s));
  } else R.eyes.forEach((e) => (e.scale.y = 0.95));
  (R.beam.material as THREE.MeshBasicMaterial).opacity = holdKind === 'dig' ? 0.18 + Math.sin(t * 20) * 0.06 : 0;
  // antenna tip: in puzzle 2 it shows the signal (cyan clear, amber muffled); otherwise a slow red blink.
  // Raw hex values are linear here, as they were in r128.
  if (S.p === 2 && !S.found && S.opened) {
    R.tipMat.color.copy(linHex(sig.clear ? 0x7ef3ff : 0xffb35c));
    R.tipGlow.material.color.copy(linHex(sig.clear ? 0x7ef3ff : 0xffb35c));
    R.tipGlow.material.opacity = 0.25 + sig.flash * 0.75;
  } else {
    const on = t % 1.2 < 0.6;
    R.tipMat.color.copy(linHex(on ? 0xff4d3d : 0x3a1210));
    R.tipGlow.material.color.copy(linHex(0xff4d3d));
    R.tipGlow.material.opacity = on ? 0.8 : 0.05;
  }
  // carried part: it floats up out of the hole, then rides over his head (or in his hand in first person)
  if (B.carryMesh) {
    const c = B.carryMesh;
    c.t += rdt;
    if (!S.carry) {
      const k = Math.min(1, c.t / CARRY.reveal);
      c.m.position.y = c.from.y + Math.sin(k * Math.PI * 0.5) * CARRY.rise;
      c.m.rotation.y += dt * 5;
      if (c.t > CARRY.reveal) {
        S.carry = true;
        carryAnchor.add(c.m);
        c.m.position.set(0, 0, 0);
        c.m.rotation.set(0, 0, 0);
        c.gl.material.opacity = 0.35;
        boltHooks.onCarryStart();
      }
    } else {
      const want = cam.fp ? fpHold : carryAnchor;
      if (c.m.parent !== want) {
        want.add(c.m);
        c.m.position.set(0, 0, 0);
        c.m.rotation.set(0, 0, 0);
      }
      c.m.scale.setScalar(cam.fp ? 0.5 : 1);
      c.gl.material.opacity = cam.fp ? 0 : 0.35;
      c.m.rotation.y = cam.fp ? 0.7 + Math.sin(t * 1.5) * 0.05 : Math.sin(t * 1.5) * 0.2;
    }
  }
  bolt.group.visible = !cam.fp || (!!OP.pull && OP.pull.u > 0.22);
}
