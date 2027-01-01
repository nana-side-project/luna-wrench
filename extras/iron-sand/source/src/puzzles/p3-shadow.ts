// Puzzle 3: the rabbit's shadow. Mira saw the navigation core fall at the tip of the long ear's shadow, when it
// pointed straight at Earth. Holding "wait" (Q) runs the lunar day until the shadow matches her memory.
import * as THREE from 'three';
import { HINTS, LOST, P3 as T } from '../config/tuning';
import { rad, smooth } from '../core/math';
import { getNode } from '../core/models';
import { V, glowSprite } from '../core/three-helpers';
import { signalDue } from '../audio/follow';
import { cue, waitTick } from '../audio/sfx';
import { camera, getRenderer, scene, setShadowReach, sun } from '../render/renderer';
import { amberize, grab43, photoCam } from '../render/memory-photo';
import { RABBIT, SUN_DIR, azOf, type GP } from '../world/layout';
import { heightAt } from '../world/terrain';
import { beforeLanding } from '../world/terrain/iron-map';
import { EAR_TOP } from '../world/props';
import { rocket } from '../world/rocket';
import { LAMP, aimLamp } from '../world/lamp';
import { callOut } from '../world/mira-lights';
import { setSun, sky, sunAt, sunEl, sunState } from '../world/sky';
import { REPLY_EVERY, replyLevel } from '../fx/beats';
import { holes, prints } from '../fx/ground-marks';
import { B, notice, withoutBolt } from '../actors/bolt';
import { cam } from '../camera/state';
import { G, S } from '../game/state';
import { hintAfter, hintEl } from '../game/hints';
import { goingOn, lostFor } from '../game/lost';
import type { Puzzle, SaveData } from '../game/puzzle';
import { IN, keys, touch } from '../input/controls';
import { D } from '../ui/dom';
import { photo, resetPhotoState, setPhoto, showPhoto } from '../ui/cards';
import { hideHint, renderGoal, showHint, showWaitUI, toast } from '../ui/hud';
import { miraLine, miraSay, sayRest } from '../ui/text';
import { watching } from '../ui/watch';
import { buildCore, homePart, lookThere, matchChime, partGlow, sayAgain } from './common';

// lunar time of day: TAU 0..1 is one cycle (sky.ts sunAt). Holding "wait" runs it forward.

/** Where the tip of the left (taller) ear's shadow lands for a given sun direction. */
export function shadowTip(dir: THREE.Vector3): GP {
  const p = EAR_TOP.clone(), st = dir.clone().multiplyScalar(-0.4);
  for (let i = 0; i < 900; i++) {
    p.add(st);
    if (p.y <= heightAt(p.x, p.z)) break;
  }
  return { x: p.x, z: p.z };
}
/** The moment Mira saw the core fall: early afternoon, the long ear's shadow pointing at Earth. */
export const TAU3 = 0.54;
export const P3: GP = shadowTip(sunAt(TAU3));
/** Where the ship was when it saw it: off to the side and high, so the shadow runs across the frame. */
export const MEM3 = { back: 6, side: 34, up: 22 };

export const core = buildCore();
const coreGl = partGlow(core);
function homeCore(): void {
  homePart(core, P3.x, P3.z, 0.1, 0.3, 0.8, 0.2);
}
homeCore();
/** Its screen, half out of the soil: dark until she calls, then it answers every few seconds and keeps a glow between. */
const screen = getNode<THREE.Mesh>(core, 'Core_Screen'), screenMat = (screen.material as THREE.MeshBasicMaterial).clone(), SCREEN = screenMat.color.clone();
screen.material = screenMat;
/** t: seconds since the shadow matched (-1: not yet), told: answers heard so far. */
const reply = { t: -1, told: 0 };
/** For the tests: seconds since the call and how many answers were heard. */
export const coreReply = (): { t: number; told: number; light: number } => ({ ...reply, light: coreGl.material.opacity });
const atEye = V(0, 0, 0), glowAt = V(0, 0, 0), screenAt = V(0, 0, 0);
/** How the screen stands in the ground: tipped back, towards the plain and the ship. */
function bedCore(): void {
  homePart(core, P3.x, P3.z, T.bed, 0, Math.atan2(-P3.x, -P3.z), 0);
  core.rotation.set(-T.tip, core.rotation.y, 0.16, 'YXZ');
}
function stopReply(): void {
  reply.t = -1;
  reply.told = 0;
  if (notice.at === screenAt) notice.at = null;
  screenMat.color.copy(SCREEN);
  coreGl.position.set(0, 0, 0);
  coreGl.scale.setScalar(2);
}
/** Once a frame after the match: the glow round the screen has at least the same size on the picture however far he is. */
function answer(rdt: number): void {
  const before = reply.t;
  reply.t += rdt;
  const u = reply.t - T.replyAfter;
  if (u < 0) return;
  if (before < T.replyAfter) lookThere(P3);
  const level = replyLevel(u);
  screenMat.color.copy(SCREEN).multiplyScalar(0.5 + 2 * level);
  core.getWorldPosition(glowAt).y += 0.32;
  screenAt.copy(glowAt);
  notice.at = screenAt;
  const d = atEye.setFromMatrixPosition(camera.matrixWorld).sub(glowAt).length();
  glowAt.y += d * T.glowUp;
  coreGl.position.copy(core.worldToLocal(glowAt.addScaledVector(atEye, Math.min(1.2, d * 0.3) / d)));
  coreGl.scale.setScalar(Math.max(T.glow, d * T.glowFar));
  coreGl.material.opacity = level;
  // heard as well: once in full, then softer, and only now and then while he rests
  if (Math.floor(u / REPLY_EVERY) !== Math.floor((before - T.replyAfter) / REPLY_EVERY) || before < T.replyAfter) {
    const far = smooth(6, 70, Math.hypot(B.pos.x - P3.x, B.pos.z - P3.z)), due = signalDue(reply.told < 3);
    camera.getWorldDirection(atEye);
    if (due && S.phase === 'play') cue('reply', { level: due * Math.max(0.45, 0.8 ** reply.told++) * (1 - 0.6 * far), pan: 0.8 * Math.sin(rad(azOf(P3.x - B.pos.x, P3.z - B.pos.z) - azOf(atEye.x, atEye.z))) });
  }
}

/** Memory #3: the core lying at the shadow's tip, seen from above as the ship fell (no rocket, no tracks). */
export function captureShadowMemory(): void {
  const r = getRenderer(), cw = r.domElement.width, ch = r.domElement.height;
  if (!cw || !ch) return;
  const keepTau = sunState.tau;
  setSun(TAU3);
  const sh = V(SUN_DIR.x, 0, SUN_DIR.z).normalize(), side = V(-sh.z, 0, sh.x);
  const mid = V((RABBIT.x + P3.x) / 2, 0, (RABBIT.z + P3.z) / 2);
  mid.y = heightAt(mid.x, mid.z);
  const cp = mid.clone().addScaledVector(sh, MEM3.back).addScaledVector(side, MEM3.side);
  cp.y = mid.y + MEM3.up;
  photoCam.fov = 55;
  photoCam.position.copy(cp);
  photoCam.lookAt(mid);
  photoCam.updateMatrixWorld();
  photoCam.matrixWorldInverse.copy(photoCam.matrixWorld).invert();
  sky.position.copy(cp);
  const sc = sun.shadow.camera, keepF = [sc.left, sc.right, sc.top, sc.bottom];
  Object.assign(sc, { left: -70, right: 70, top: 70, bottom: -70 });
  sc.updateProjectionMatrix();
  sun.position.copy(mid).addScaledVector(SUN_DIR, 140);
  sun.target.position.copy(mid);
  sun.target.updateMatrixWorld();
  // the core lying where it fell, catching the sun
  const cv = core.visible;
  core.visible = true;
  core.position.y = heightAt(P3.x, P3.z) + 0.25;
  const gl = glowSprite('#fff6d8', 2.6, 1);
  gl.material.depthTest = false; // the ground would cut it in half
  gl.material.color.multiplyScalar(2.5); // bright enough to find in the small, noisy photo
  gl.position.set(P3.x, heightAt(P3.x, P3.z) + 0.6, P3.z);
  scene.add(gl);
  // before the crash: no rocket on the ground, no tracks of ours. Lamps are turned to 0, never hidden: a different
  // number of lights would make three.js rebuild every lit material.
  const hide: THREE.Object3D[] = [rocket.outer, prints, holes, LAMP.head], was = hide.map((o) => o.visible), lamp = LAMP.spot.intensity;
  LAMP.spot.intensity = 0;
  hide.forEach((o) => (o.visible = false));
  const color = beforeLanding(() => withoutBolt(() => grab43(photoCam)));
  LAMP.spot.intensity = lamp;
  hide.forEach((o, i) => (o.visible = was[i]));
  scene.remove(gl);
  core.visible = cv;
  core.position.y = heightAt(P3.x, P3.z) + 0.1;
  Object.assign(sc, { left: keepF[0], right: keepF[1], top: keepF[2], bottom: keepF[3] });
  sc.updateProjectionMatrix();
  setSun(keepTau);
  setPhoto(color, amberize(color, 909, 1.5));
}

/** Waiting state: speed of time, the tick sound, the "settle on the moment" snap, the "let go now" cue. */
export const p3State = { waitV: 0, waitTick: 0, snap: null as { from: number; d: number; t0: number } | null, passCue: false };
const canWait = (): boolean => S.p === 3 && S.phase === 'play' && !S.matched && !S.found && !S.carry && !p3State.snap;
/** Distance to the moment along the day; > 0 while it is still ahead. */
export function tauToMoment(): number {
  let d = TAU3 - sunState.tau;
  d -= Math.round(d);
  return d;
}

/** What she says as the search begins. */
const OPENING = ['……地球に帰れば、思い出せる気がする。', 'ナビコアを探しましょう。あれがあれば、帰還軌道を計算できるの。', '着陸の前に、上から見えたの。うさぎ岩の、長いほうの耳の影の先に、落ちていくのが。', 'あのとき、影はまっすぐ地球を指してた。今は……向きが違う。'];
function start(): void {
  Object.assign(S, { p: 3, found: false, carry: false, matched: false, hintLv: 0, talkN: 0, waited: false, wHint: false, waiting: false, t0: performance.now() });
  G.mlv = 2;
  D.sig.hidden = true;
  homeCore();
  aimLamp(null);
  coreGl.material.opacity = 0;
  stopReply();
  setShadowReach(true);
  captureShadowMemory();
  resetPhotoState(0.35);
  D.photo.classList.remove('done', 'big');
  setMemoryTitle();
  D.photo.hidden = false;
  showPhoto(true);
  D.clock.hidden = false;
  showWaitUI(true);
  D.tWait.classList.add('pulse');
  S.phase = 'play';
  cam.fp = false;
  cam.pitch = 0.2;
  cam.dist = 8;
  cam.yaw = -((azOf(RABBIT.x - B.pos.x, RABBIT.z - B.pos.z) * Math.PI) / 180);
  renderGoal();
  D.canvas.focus();
  setTimeout(
    () => void miraSay(OPENING, 70),
    HINTS.p3.introDelay,
  );
}

/** Said again, now and then, once every hint has been given; and while he does not dig where the core answers (her words, or the goal's). */
const AGAIN = ['記憶の写真が、いちばんはっきりするとき。それが、あのときよ。', '影は、太陽の反対側にのびるの。太陽が回れば、影も回る。', 'ライトを見て。そこよ。'];
const TIP = ['長いほうの耳の影の、いちばん先よ。', 'ナビコアは、長いほうの耳の影の、いちばん先よ。'];

function wakeCore(): void {
  bedCore();
  core.visible = true;
  reply.t = reply.told = 0;
}
function onShadowMatch(): void {
  S.matched = true;
  goingOn();
  S.tMatch = (performance.now() - S.t0) / 1000;
  hideHint();
  showWaitUI(false);
  D.photo.classList.add('done');
  if (S.hintLv >= 3) aimLamp(null); // the core itself shows the place now
  matchChime();
  wakeCore();
  callOut(); // now she knows where: the ship calls, and the screen out there answers
  renderGoal();
  toast('影が、ミラの記憶と重なった！', 'good', 2600);
  setTimeout(() => void miraSay(['……この影。あのときと同じ。', 'ナビコアは、長いほうの耳の影の、いちばん先よ。'], 70, { now: true }), HINTS.p3.matchLineDelay);
}

function update(rdt: number, now: number): void {
  const H = HINTS.p3;
  if (S.matched || S.found) {
    // Fix over the prototype: holding Q while the shadow matches (or the core is dug up) left S.waiting true for
    // good, because only the code below this branch ever clears it, and that froze Bolt (moveBolt ignores input
    // while waiting).
    S.waiting = false;
    if (!S.found && reply.t >= 0) answer(rdt);
    if (photo.reveal < 1) photo.reveal = Math.min(1, photo.reveal + rdt / 0.8);
    G.waitK = Math.max(0, G.waitK - rdt * T.waitEase);
    const el = (performance.now() - S.t0) / 1000;
    if (!S.found && S.hintLv < 9 && hintAfter(el, S.tMatch, H.afterMatch)) {
      S.hintLv = 9;
      S.hints++;
      void miraLine('長いほうの耳の影の、いちばん先よ。', 70);
    }
    if (!S.found && S.hintLv >= 9 && lostFor(rdt, LOST.again)) sayAgain(TIP, 70);
    return;
  }
  const st = p3State;
  const waiting = (keys.has('q') || IN.waitHeld) && canWait() && B.ground;
  S.waiting = waiting;
  G.waitK += ((waiting ? 1 : 0) - G.waitK) * Math.min(1, rdt * T.waitEase);
  if (st.snap) {
    // let go at the right moment: settle exactly on it
    const k = Math.min(1, (now - st.snap.t0) / T.snapMs), e = k * k * (3 - 2 * k);
    setSun(st.snap.from + st.snap.d * e);
    if (k >= 1) {
      st.snap = null;
      setSun(TAU3);
      onShadowMatch();
    }
  } else if (waiting) {
    if (!S.waited) {
      S.waited = true;
      hideHint();
      D.tWait.classList.remove('pulse');
      cue('waitStart');
    }
    st.waitV = Math.min(T.waitMax, st.waitV + rdt * T.waitAccel);
    const d0 = tauToMoment(), ad = Math.abs(d0);
    let v = st.waitV * (sunState.tau > 0.8 ? T.nightBoost : 1);
    if (ad < T.slowZone) v *= 0.3 + (0.7 * ad) / T.slowZone; // time slows as the shadow nears the memory
    setSun(sunState.tau + v * rdt);
    const d1 = tauToMoment();
    if (Math.abs(d1) < T.cueZone && !st.passCue) {
      st.passCue = true;
      cue('letGo');
      toast('記憶と同じ影だ！　手をはなして', 'good', 1600);
    }
    if (Math.abs(d1) > T.slowZone) st.passCue = false;
    st.waitTick -= rdt;
    if (st.waitTick <= 0) {
      st.waitTick = 0.24;
      waitTick(sunEl());
    }
  } else {
    if (st.waitV > 0 && Math.abs(tauToMoment()) < T.cueZone) st.snap = { from: sunState.tau, d: tauToMoment(), t0: now };
    st.waitV = 0;
  }
  const ad = Math.abs(tauToMoment());
  let c = 0.35 + 0.62 * (1 - smooth(0, 0.11, ad));
  if (photo.pulse > 0) {
    photo.pulse -= rdt;
    c = Math.max(c, 0.85);
  }
  photo.clarity += (c - photo.clarity) * Math.min(1, rdt * 4);
  if (S.phase !== 'play' || watching()) return; // who only watches is told nothing
  const el = (performance.now() - S.t0) / 1000;
  if (!S.waited && !S.wHint && el - S.held > H.waitHint) {
    S.wHint = true;
    showHint(touch.mode ? '太陽が動けば、影も動く。「待つ」を長押しして、時間を進めよう' : '太陽が動けば、影も動く。<kbd>Q</kbd> 長押しで、時間を進めよう');
  }
  const hel = hintEl(el); // 「ヒントの早さ」: ふつう = el unchanged (the 「待つ」 instruction above stays on el, less the time he gathered)
  if (S.hintLv < 1 && hel > H.pulse) {
    S.hintLv = 1;
    S.hints++;
    photo.pulse = H.pulseSecs;
    void miraLine('記憶の写真が、いちばんはっきりするとき。それが、あのときよ。', 70);
  }
  if (S.hintLv < 2 && hel > H.shadowTurns) {
    S.hintLv = 2;
    S.hints++;
    void miraLine('影は、太陽の反対側にのびるの。太陽が回れば、影も回る。', 70);
  }
  if (S.hintLv < 3 && hel > H.lamp) {
    S.hintLv = 3;
    S.hints++;
    aimLamp(P3);
    void miraLine('ライトを見て。そこよ。', 70);
  }
  if (S.hintLv >= 3 && lostFor(rdt, LOST.again)) sayAgain(AGAIN, 70);
}

/** The card of this memory (puzzle 1's says 「ロケット」: she had no name yet). */
function setMemoryTitle(): void {
  D.pTitle.textContent = 'ミラの記憶 #3';
  D.photo.setAttribute('aria-label', 'ミラの記憶の写真。押すと大きく表示する');
}

export const p3: Puzzle = {
  id: 3,
  key: 'c1-shadow',
  title: '3問目（影）',
  part: () => ({ m: core, gl: coreGl, home: P3, name: 'ナビコア', hit: 6, near: 14 }),
  start,
  update,
  talk() {
    void miraLine(S.found ? '早く、ボルト。' : S.matched ? '長いほうの耳の影の、いちばん先よ。' : 'あのとき、影は地球を指してた。太陽が動くのを待ってみて。', 70);
  },
  goal: () =>
    S.matched ? { t: 'ナビコアを掘り出す', p: '影の先の、返事をしている場所を掘ろう' } : { t: 'ミラの記憶の影を探す', p: S.waited ? '影が地球を指したら、手をはなそう' : 'うさぎ岩の影が、記憶と同じになるのはいつ？' },
  reward: {
    lines: ['帰還軌道、計算できた。……これが、わたしたちの帰り道。', 'ねえ、ボルト。地球に帰ったら、最初に何を見たい？', 'わたしはね……あなたと見る、朝日がいい。'],
    speed: 62,
    title: '帰り道が分かった',
    up: 'ナビコアが直った',
    next: '続ける',
  },
  onFound() {
    stopReply();
    showWaitUI(false);
  },
  foundLine: ['それ！　ナビコア！', 70],
  reset() {
    p3State.snap = null;
    p3State.waitV = 0;
    G.waitK = 0;
    IN.waitHeld = false;
    homeCore();
    coreGl.material.opacity = 0;
    stopReply();
    showWaitUI(false);
    D.clock.hidden = true;
  },
  restore(data: SaveData) {
    setSun(data.tau || 0);
    setShadowReach(true);
    G.mlv = 2;
    D.clock.hidden = S.done;
    showWaitUI(!S.done && !S.matched && !S.found && !S.carry);
    captureShadowMemory();
    setMemoryTitle();
    if (!S.matched && !S.found && !S.done) sayRest(OPENING, 70);
    if (S.matched) {
      if (S.p === 3 && !S.found) wakeCore();
      photo.reveal = 1;
      D.photo.classList.add('done');
    }
  },
};
