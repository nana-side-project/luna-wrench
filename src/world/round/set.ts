// The round room under the ground as a set of its own (render/stage.ts): the wall, the floor, the lamp and its shadow, the view that goes
// round with him, and the way he walks in here. What is on the wall is drawing.ts, how it moves is past.ts, what happens is the chapter's.
import * as THREE from 'three';
import { B, boltRoot, casting } from '../../actors/bolt';
import { cam } from '../../camera/state';
import { CAMERA } from '../../config/tuning';
import { lerp, smooth } from '../../core/math';
import { V, glowSprite } from '../../core/three-helpers';
import { dust, sparks } from '../../fx/particles';
import { place } from '../../game/place';
import { OP, reduced } from '../../game/state';
import { IN } from '../../input/controls';
import { camera as mainEye, flash } from '../../render/renderer';
import { stage, type Stage } from '../../render/stage';
import { cabin } from './drawing';
import { glowMesh, linesMesh } from './lines-mesh';
import { PACE, RAD, ROOM, VIEW, viewFov, eyeAt, keepIn, paceRadial, paceRound, place2, polar, wrap, type Eye } from './plan';
import { U, lampLit } from './shade';

export interface RoundSet extends Stage {
  scene: THREE.Scene;
}
/** What the chapter asks of the room. */
export const round = {
  /** 0..1: how bright the lamp burns */
  lamp: 1,
  /** standing still, he turns this way (B.face); null: he stays as he is */
  face: null as number | null,
  /** he takes the step or two there by himself, in so many seconds */
  go: null as { x: number; z: number; secs: number; t: number; x0: number; z0: number } | null,
  /** half a stick or more, in this frame */
  stick: false,
  /** degrees the player has turned the view aside, and metres he has lifted it */
  off: 0, up: 0,
  /** the view may go round a little by itself, to where the whole of his shadow is seen; a step of his, and it is as always */
  lean: false,
};
let set: RoundSet | null = null;
const guests: [THREE.Object3D, THREE.Object3D | null][] = [];
export const inRound = (): boolean => set !== null && stage.now === set;

/* ---------- wall, floor, lamp ---------- */
const LAMP_COLOUR = new THREE.Color(1, 0.5, 0.2), LAMP_POWER = 8.6;
function painted(): THREE.CanvasTexture {
  const w = 1024, h = 512, c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  let s = 7;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#6e6258';
  g.fillRect(0, 0, w, h);
  // every stain is painted three times over the seam, so the wall has none
  const stain = (x: number, y: number, a: number, b: number, t: number, fill: string): void => {
    g.fillStyle = fill;
    for (const o of [-w, 0, w]) { g.beginPath(); g.ellipse(x + o, y, a, b, t, 0, 7); g.fill(); }
  };
  for (let i = 0; i < 1500; i++) {
    const a = 6 + r() * r() * 90;
    stain(r() * w, r() * h, a, a * (0.35 + 0.5 * r()), (r() - 0.5) * 0.7, r() < 0.52 ? `rgba(34,25,20,${0.02 + r() * 0.045})` : `rgba(164,148,132,${0.015 + r() * 0.035})`);
  }
  // strokes of whatever cut this room out of the rock, and small pits
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = r() * w, y = r() * h, l = 14 + r() * 50, t = 0.5 + (r() - 0.5) * 0.7;
    g.strokeStyle = r() < 0.5 ? `rgba(28,20,16,${0.04 + r() * 0.08})` : `rgba(176,158,140,${0.03 + r() * 0.05})`;
    g.lineWidth = 0.8 + r() * 2;
    for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * w, y = r() * h, a = 1 + r() * r() * 6;
    stain(x + 0.8, y + 1.1, a, a * 0.7, r() * 3, 'rgba(170,150,130,.16)');
    stain(x, y, a, a * 0.65, r() * 3, `rgba(24,16,12,${0.25 + r() * 0.4})`);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function build(): RoundSet {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const tex = painted(), R = ROOM.R;
  const wallTex = tex.clone();
  wallTex.repeat.set(3, 1.05);
  const wallMat = lampLit(new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.BackSide, color: new THREE.Color(0.52, 0.5, 0.56) }));
  const dome = Array.from({ length: 10 }, (_, i) => { const a = (i / 9) * (Math.PI / 2); return new THREE.Vector2(Math.max(0.01, R * Math.cos(a)), ROOM.eaves + (ROOM.top - ROOM.eaves) * Math.sin(a)); });
  const wall = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(R, -0.05), new THREE.Vector2(R, 2.1), ...dome], 128), wallMat);
  const floorTex = tex.clone();
  floorTex.repeat.set(2, 2);
  const floorGeo = new THREE.RingGeometry(0.02, R + 0.01, 96, 40).rotateX(-Math.PI / 2);
  // under the lamp lies the shadow of its own foot
  const at = floorGeo.getAttribute('position'), shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) shade.fill(0.02 + 0.98 * smooth(0.62, 1.12, Math.hypot(at.getX(i), at.getZ(i))), i * 3, i * 3 + 3);
  floorGeo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const floor = new THREE.Mesh(floorGeo, lampLit(new THREE.MeshLambertMaterial({ map: floorTex, vertexColors: true, color: new THREE.Color(0.86, 0.8, 0.82) })));
  wall.receiveShadow = floor.receiveShadow = true;
  scene.add(wall, floor);

  // the lamp: a thin post out of a hole, a glowing ring round it, a ball in half a basket of wire
  const iron = new THREE.MeshLambertMaterial({ color: '#2a221d' }), H = ROOM.lamp;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.058, H - 0.12, 12).translate(0, (H - 0.12) / 2, 0), iron);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.013, 8, 20).rotateX(Math.PI / 2).translate(0, H - 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.34, 0.075, 0.03) }));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.055, 0.07, 14).translate(0, H - 0.125, 0), iron);
  const ballMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16).translate(0, H, 0), ballMat);
  const wire = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const hoops = [0, 1, 2].map((i) => new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0075, 6, 24, Math.PI).rotateY((i * Math.PI) / 3 + 0.3).translate(0, H - 0.02, 0), wire));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.0075, 6, 30).rotateX(Math.PI / 2).translate(0, H - 0.02, 0), wire);
  const halo = glowSprite('#ff9a3c', 2.1, 0.5), near = glowSprite('#ffc070', 0.95, 0.6);
  halo.position.y = near.position.y = H;
  scene.add(post, collar, cup, ball, ...hoops, belt, halo, near);

  // the way in, closed: a round hatch in the wall behind him
  const hatch = new THREE.Group(), slab = new THREE.MeshLambertMaterial({ color: '#4a3d34' }), rim = new THREE.MeshLambertMaterial({ color: '#332a25' });
  hatch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.08, 40).rotateX(Math.PI / 2), slab), new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.075, 10, 44), rim), new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 24).translate(0, 0, -0.12), rim));
  for (const a of [0, 1, 2]) hatch.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03).rotateZ((a * Math.PI) / 3).translate(0, 0, -0.1), rim));
  const back = place2(172, R - 0.04);
  hatch.position.set(back.x, 1.12, back.z);
  hatch.rotation.y = -172 * RAD + Math.PI;
  scene.add(hatch);

  // dust in the light, hardly moving
  const n = 70, mp = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = i * 2.39996, d = 0.35 + 1.9 * Math.sqrt((i + 0.5) / n); mp.set([Math.cos(a) * d, 0.35 + ((i * 0.618) % 1) * 1.9, Math.sin(a) * d], i * 3); }
  const motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(mp, 3)), new THREE.PointsMaterial({ map: near.material.map, color: new THREE.Color(0.9, 0.5, 0.2), size: 0.022, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(motes);

  const lamp = new THREE.PointLight(LAMP_COLOUR, LAMP_POWER, 0, 1), air = new THREE.HemisphereLight(new THREE.Color(1, 0.62, 0.34), new THREE.Color(0.55, 0.3, 0.15), 0.2);
  lamp.position.y = H;
  // the eye of the shadow map: it sits in the lamp, looks at him, and gives no light
  const eye = new THREE.SpotLight(0xffffff, 0, 12, 0.6, 0, 0);
  eye.position.y = H;
  eye.castShadow = true;
  eye.shadow.mapSize.set(1536, 1536);
  eye.shadow.camera.near = 0.25;
  eye.shadow.bias = -0.0006;
  eye.shadow.radius = 2.2;
  scene.add(lamp, air, eye, eye.target);

  const drawn = cabin(), lines = linesMesh(drawn.strokes), glows = glowMesh(drawn.glows);
  scene.add(glows, lines);

  const camera = new THREE.PerspectiveCamera(VIEW.fov, 2, 0.05, 40);
  let t = 0;
  return {
    scene, camera, shadows: true,
    look: { exposure: 1.2, amber: 0, bloom: 0.26, bloomThreshold: 0.95 },
    update(rdt) {
      t += rdt;
      const k = round.lamp, d = Math.max(ROOM.near - 0.05, Math.hypot(B.pos.x, B.pos.z));
      lamp.intensity = LAMP_POWER * k;
      air.intensity = 0.2 * k;
      ballMat.color.setRGB(2.5 * k + 0.02, 1.62 * k + 0.012, 0.74 * k + 0.008);
      wire.color.setRGB(0.95 * k + 0.02, 0.5 * k + 0.012, 0.2 * k + 0.008);
      (halo.material as THREE.SpriteMaterial).opacity = 0.42 * k;
      (near.material as THREE.SpriteMaterial).opacity = 0.55 * k;
      motes.material.opacity = 0.5 * k;
      if (!reduced()) {
        motes.rotation.y = t * 0.012;
        motes.position.y = 0.06 * Math.sin(t * 0.21);
      }
      eye.angle = Math.atan(1.35 / (d - 0.65));
      eye.target.position.set(B.pos.x, B.pos.y + 1.14, B.pos.z);
      lines.visible = glows.visible = U.uAll.value > 0.001;
      // the game's own camera has gone where the room wants it (place.eye); from his eyes, or in a shot, it is where they are
      camera.position.copy(mainEye.position);
      camera.quaternion.copy(mainEye.quaternion);
      const fov = cam.fp ? CAMERA.fov + 6 : viewFov(camera.aspect);
      if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
  };
}

/* ---------- the way he walks ---------- */
/** rad/s and m/s he goes round the lamp and away from it */
const walk = { round: 0, out: 0 };
const ahead = V(0, 0, 0);
/**
 * The stick: right is round the lamp to the right, up is to the wall. Held over, he goes in true circles and is never carried in or out.
 * Has the player turned the view well aside, it is the usual stick again, by what he sees.
 */
function steer(ix: number, iy: number, dt: number): { vx: number; vz: number; face: number | null } {
  const { phi, d } = polar(B.pos.x, B.pos.z), a = phi * RAD;
  round.stick = Math.hypot(ix, iy) > 0.12;
  if (round.go && round.stick) round.go = null;
  let right = ix, out = iy;
  const aside = cam.fp ? 1 : smooth(40, 60, Math.abs(wrap(round.off)));
  if (aside > 0) {
    // the picture's own up and right, on the floor
    mainEye.getWorldDirection(ahead).setY(0).normalize();
    const wx = ahead.x * iy - ahead.z * ix, wz = ahead.z * iy + ahead.x * ix;
    right = lerp(right, wx * Math.cos(a) + wz * Math.sin(a), aside);
    out = lerp(out, wx * Math.sin(a) - wz * Math.cos(a), aside);
  }
  if (!B.ground) {
    // in the air he keeps the way he jumped, and bends it only a little
    const k = Math.min(1, PACE.air * dt), tx = Math.cos(a) * right + Math.sin(a) * out, tz = Math.sin(a) * right - Math.cos(a) * out;
    return { vx: B.vel.x + (tx * 1.5 - B.vel.x) * k * (round.stick ? 1 : 0), vz: B.vel.z + (tz * 1.5 - B.vel.z) * k * (round.stick ? 1 : 0), face: null };
  }
  if (round.go && dt > 0) {
    const g = round.go, k = smooth(0, 1, Math.min(1, (g.t += dt) / g.secs)), vx = (g.x0 + (g.x - g.x0) * k - B.pos.x) / dt, vz = (g.z0 + (g.z - g.z0) * k - B.pos.z) / dt;
    if (g.t >= g.secs + dt) round.go = null;
    walk.round = a;
    return { vx, vz, face: round.face };
  }
  const vr = right * paceRound(d), vo = out * paceRadial(d), ease = PACE.ease;
  // what he already has, seen from where he stands
  const k = 1 - Math.exp(-ease * dt);
  const hr = B.vel.x * Math.cos(walk.round) + B.vel.z * Math.sin(walk.round), ho = B.vel.x * Math.sin(walk.round) - B.vel.z * Math.cos(walk.round);
  let nr = hr + (vr - hr) * k, no = ho + (vo - ho) * k;
  if (!round.stick && Math.hypot(nr, no) < 0.02) nr = no = 0;
  // at the edge of where he may stand he slides along it
  if ((d >= ROOM.far - 0.004 && no > 0) || (d <= ROOM.near + 0.004 && no < 0)) no = 0;
  const mid = a + (nr * dt) / (2 * d);
  walk.round = mid;
  const vx = Math.cos(mid) * nr + Math.sin(mid) * no, vz = Math.sin(mid) * nr - Math.cos(mid) * no, going = Math.hypot(nr, no) > 0.12;
  return { vx, vz, face: round.stick && going ? Math.atan2(vx, vz) : round.stick ? null : round.face };
}

/* ---------- the view ---------- */
const KEYS = ['a', 'r', 'h', 'la', 'lr', 'lh'] as const;
const view = { at: null as Eye | null, v: { a: 0, r: 0, h: 0, la: 0, lr: 0, lh: 0 } as Eye, yaw: 0, pitch: 0, eyes: false, lean: 0, pull: 0 };
const spot = (a: number, r: number, h: number, o: THREE.Vector3): THREE.Vector3 => o.set(Math.sin(a * RAD) * r, h, -Math.cos(a * RAD) * r);
const lookAt = V(0, 0, 0);
/** From where the player has turned `cam` since the last frame: how far aside he looks. */
function readDrag(): void {
  round.off = wrap(round.off - wrap((cam.yaw - view.yaw) / RAD));
  round.up = Math.max(-0.9, Math.min(1.5, round.up + (cam.pitch - view.pitch) * 3.4));
}
function keepDrag(): void {
  cam.pitch = view.pitch = 0.4;
  view.yaw = cam.yaw;
}
function moveEye(c: THREE.PerspectiveCamera, dt: number): void {
  if (view.eyes) { view.eyes = false; view.yaw = cam.yaw; view.pitch = cam.pitch; OP.snap = true; }
  readDrag();
  const { phi, d } = polar(B.pos.x, B.pos.z), held = performance.now() - IN.camManualT < CAMERA.manualPauseMs;
  if (round.stick && !held) {
    const k = Math.exp(-2.2 * dt);
    round.off *= k;
    round.up *= k;
  }
  if (round.stick) round.lean = false;
  if (reduced()) view.lean = 0;
  else {
    // softly off and softly there, without a corner in the way it goes
    const w = 2 / (round.lean ? VIEW.slow : VIEW.back), off = view.lean - (round.lean ? VIEW.lean : 0), n = (view.pull + w * off) * dt, e = Math.exp(-w * dt);
    view.pull = (view.pull - w * n) * e;
    view.lean += (off + n) * e - off;
  }
  const want = eyeAt(phi, d, round.off - view.lean, round.up, B.pos.y);
  if (!view.at || OP.snap) {
    view.at = { ...want };
    for (const k of KEYS) view.v[k] = 0;
  } else {
    // drawn after him without ever passing him by; what the player's own finger does is followed at once
    const w = reduced() ? 60 : held ? 22 : 2 / VIEW.ease, e = Math.exp(-w * dt), at = view.at, v = view.v;
    for (const k of KEYS) {
      const off = k === 'a' || k === 'la' ? wrap(at[k] - want[k]) : at[k] - want[k], n = (v[k] + w * off) * dt;
      v[k] = (v[k] - w * n) * e;
      at[k] = want[k] + (off + n) * e;
    }
  }
  const at = view.at;
  spot(at.a, at.r, at.h, c.position);
  c.lookAt(spot(at.la, at.lr, at.lh, lookAt));
  // for whoever changes to his eyes now: they look where he does
  cam.yaw = B.face + Math.PI;
  keepDrag();
}

/* ---------- in and out ---------- */
/** The room is built ahead, so that nothing stops when he comes there. */
export const roundSet = (): RoundSet => (set ??= build());
export function enterRound(phi: number, d: number): void {
  const s = roundSet();
  if (stage.now !== s) {
    for (const o of [boltRoot, dust.obj, sparks.obj, flash]) {
      guests.push([o, o.parent]);
      s.scene.add(o);
    }
    stage.now = s;
  }
  const p = place2(phi, d);
  B.pos.set(p.x, 0, p.z);
  B.vel.set(0, 0, 0);
  B.vy = 0;
  B.ground = true;
  walk.round = phi * RAD;
  Object.assign(round, { face: null, go: null, stick: false, off: 0, up: 0, lean: false });
  view.at = null;
  view.lean = view.pull = 0;
  cam.fp = false;
  cam.yaw = B.face + Math.PI;
  view.yaw = cam.yaw;
  view.pitch = cam.pitch;
  casting.all = true;
  place.now = {
    ground: () => 0,
    colliders: [],
    keep: keepIn,
    pitch: 0.2,
    lookAbove: 0.6,
    view: () => {},
    gaze: () => {},
    steer,
    eye: moveEye,
    step: () => 'stepStone',
    hard: true,
    music: () => null,
    cold: () => -20,
    dust: [0.2, 0.13, 0.08],
  };
}
export function leaveRound(): void {
  if (!inRound()) return;
  for (const [o, home] of guests.splice(0)) home?.add(o);
  stage.now = null;
  place.now = null;
  casting.all = false;
}
/** Once a frame, before anything is drawn: from his eyes he looks where he stood turned. */
export function stepRound(): void {
  if (cam.fp) view.eyes = true;
}
/** Where he looks when he looks at his own shadow. */
export const shadowAt = (o: THREE.Vector3): THREE.Vector3 => {
  const { phi, d } = polar(B.pos.x, B.pos.z), p = place2(phi, ROOM.R);
  return o.set(p.x, ROOM.lamp + 0.55 * (ROOM.R / d), p.z);
};

