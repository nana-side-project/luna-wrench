// Puzzle 1: Mira's memory photo. She sends a broken photo of the rabbit rock; Bolt finds where it was taken
// (the photo clears as he gets warmer), and the fuel pump is buried there.
import { HINTS, LOST, P1, SIGNAL_INSIST } from '../config/tuning';
import { hintEl } from '../game/hints';
import { goingOn, lostFor } from '../game/lost';
import { lerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { matchShows, startMatch, stepMatch, stopMatch } from '../fx/photo-match';
import { signalDue } from '../audio/follow';
import { cue, photoPing } from '../audio/sfx';
import { aimSunAt, camera, getRenderer } from '../render/renderer';
import { amberize, grab43, photoCam, placePhotoCam } from '../render/memory-photo';
import { EARTH_DIR, PHOTO_DIR, RABBIT, VIEW, azOf, dirAzEl, type GP } from '../world/layout';
import { PUMP_SCARS, type Scar } from '../world/iron';
import { heightAt } from '../world/terrain';
import { beforeLanding } from '../world/terrain/iron-map';
import { sky } from '../world/sky';
import { aimLamp } from '../world/lamp';
import { B, notice, withoutBolt } from '../actors/bolt';
import { cam } from '../camera/state';
import { S } from '../game/state';
import type { Puzzle, SaveData } from '../game/puzzle';
import { D } from '../ui/dom';
import { ghost, photo, resetPhotoState, setPhoto } from '../ui/cards';
import { hideHint, hideHintLater, promptText, renderGoal, showHint } from '../ui/hud';
import { shipView } from '../story/first-word';
import { miraLine } from '../ui/text';
import { watching } from '../ui/watch';
import { buildPump, homePart, lookThere, matchChime, partGlow, sayAgain, tornPipe } from './common';

export const pump = buildPump();
const pumpGl = partGlow(pump);
/** Where the pump is buried at first, by the middle one of its scars; PUMP_HOME moves to the scar nearest to where the photo matched. */
const PUMP_BASE: GP = { x: VIEW.x + 0.7, z: VIEW.z - 0.5 };
/** Its middle over the soil: only the crown of the motor shows. */
const PUMP_UP = -0.14;
export const PUMP_HOME: GP = { ...PUMP_BASE };
function homePump(): void {
  homePart(pump, PUMP_HOME.x, PUMP_HOME.z, PUMP_UP, 0.25, 0.7, Math.PI / 2 - 0.3);
}
homePump();
/** The end of its pipe, in the scar where the pump lies. It is seen once Bolt knows where to look. */
const pipe = tornPipe();
/** For the tests: whether the pipe stands (or lies) there, and where. */
export const pipeSeen = (): { up: boolean; x: number; z: number } => ({ up: pipe.visible && sign.t >= P1.pipeRise, x: pipe.position.x, z: pipe.position.z });
/** t: seconds since it began to rise (below 0: the light is still on the photo); fall: 0 it stands .. 1 it lies beside the hole. */
const sign = { t: 0, fall: 0 };
const pipeAt = V(0, 0, 0);
function setPumpSpot(x: number, z: number): void {
  PUMP_HOME.x = x;
  PUMP_HOME.z = z;
  const y = heightAt(x, z);
  pump.position.set(x, y + PUMP_UP, z);
  pipe.position.set(x, y, z);
}
/** Of the pump's three scars the one it lies in: the nearest to (x, z), but not under his feet, and rather before the camera than behind it. */
function scarFor(x: number, z: number): Scar {
  camera.getWorldDirection(tmpDir);
  const f = Math.hypot(tmpDir.x, tmpDir.z) || 1;
  const cost = (s: Scar): number => {
    const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz), ahead = (dx * tmpDir.x + dz * tmpDir.z) / (f * Math.max(d, 0.1));
    return (d < P1.scarMin ? 20 : d) + (ahead < 0.3 ? P1.scarBehind : 0);
  };
  return [...PUMP_SCARS].sort((a, b) => cost(a) - cost(b))[0]!;
}
/** The pipe: it comes up out of the sand as he sees it, and tips over once the pump is out. He keeps an eye on it meanwhile. */
function showPipe(rdt: number): void {
  const on = S.matched && S.p === 1 && (!S.found || S.phase === 'play');
  pipe.visible = on;
  if (!on) {
    if (notice.at === pipeAt) notice.at = null;
    return;
  }
  sign.t += rdt;
  if (S.found) sign.fall = Math.min(1, sign.fall + rdt / 0.9);
  const k = smooth(0, P1.pipeRise, sign.t), f = sign.fall * sign.fall;
  pipe.position.y = heightAt(PUMP_HOME.x, PUMP_HOME.z) - 1.25 * (1 - k) - 0.02 * f;
  pipe.rotation.set(0, pipe.rotation.y, -1.35 * f, 'YXZ');
  pipeAt.set(PUMP_HOME.x, pipe.position.y + 0.6, PUMP_HOME.z);
  notice.at = S.found || sign.t < 0 ? null : pipeAt;
}

/** Memory #1: from the hollow, looking toward Earth at the rabbit rock (az 15, 8 deg up), without Bolt. */
export function capturePhoto(): void {
  const r = getRenderer(), cw = r.domElement.width, ch = r.domElement.height;
  if (!cw || !ch) return;
  const y = heightAt(VIEW.x, VIEW.z) + 1.5, pos = V(VIEW.x, y, VIEW.z);
  placePhotoCam(pos, pos.clone().add(dirAzEl(15, 8)), 55);
  sky.position.copy(pos);
  aimSunAt(VIEW.x, y, VIEW.z);
  const color = beforeLanding(() => withoutBolt(() => grab43(photoCam))); // she saw it before she fell
  setPhoto(color, amberize(color, 808));
  const e = pos.addScaledVector(EARTH_DIR, 100).project(photoCam);
  earthAt.x = (e.x + 1) / 2;
  earthAt.y = (1 - e.y) / 2;
}
/** Where the Earth stands in it: between the ears. */
const earthAt = { x: 0.5, y: 0.5 };

// The photo was taken looking from VIEW at the rabbit rock. Distance along that line is hard to judge,
// so anywhere 18-40 m back from the rabbit on the line counts; 'off' is how far you are from that strip.
export function photoFit(x: number, z: number): { off: number; eff: number } {
  const dx = x - RABBIT.x, dz = z - RABBIT.z, al = dx * PHOTO_DIR.x + dz * PHOTO_DIR.z, lat = Math.abs(dx * PHOTO_DIR.z - dz * PHOTO_DIR.x);
  const off = Math.hypot(lat, Math.max(0, 18 - al, al - 40));
  return { off, eff: off + Math.abs(al - 26) * 0.12 };
}

/** Said again, now and then, once every hint has been given; and while he does not see where to dig. */
const AGAIN = ['……ウサギ……ミミ……', '……ライト……ミテ……', '……ニシ……ノ……ウサギ……'];
const DIG = ['……ポンプ……ウマッテル……', '……ココ！'];

let pingT = 1.5;
const tmpDir = V(0, 0, 0);
function update(rdt: number): void {
  showPipe(rdt);
  stepMatch(rdt);
  if (!S.opened || S.done) return;
  const H = HINTS.p1;
  if (!S.matched) {
    // judged from Bolt and, in third person, from the camera too: whichever sees what the player sees
    const fb = photoFit(B.pos.x, B.pos.z), fc = cam.fp ? fb : photoFit(camera.position.x, camera.position.z), fit = fb.eff < fc.eff ? fb : fc;
    camera.getWorldDirection(tmpDir);
    const az = azOf(tmpDir.x, tmpDir.z), dA = Math.abs(((az - 15 + 540) % 360) - 180);
    const sPos = 1 - smooth(2, 24, fit.eff), sDir = 1 - smooth(5, 42, dA);
    let c = 0.4 + 0.32 * sPos + 0.25 * sPos * sDir;
    if (photo.pulse > 0) {
      photo.pulse -= rdt;
      c = Math.max(c, 0.88);
    }
    photo.clarity += (Math.min(0.97, c) - photo.clarity) * Math.min(1, rdt * 3);
    if (S.phase !== 'play' || watching()) return; // who only watches is told nothing
    if (Math.min(fb.off, fc.off) < P1.matchOff && B.ground) {
      photo.hold += rdt;
      if (photo.hold > P1.matchHold) onMatch(false);
    } else photo.hold = 0;
    pingT -= rdt;
    if (pingT <= 0) {
      pingT = lerp(2.6, 0.8, photo.clarity);
      const level = signalDue(photo.pulse > 0 || performance.now() - S.t0 < SIGNAL_INSIST);
      if (level) photoPing(photo.clarity, level);
    }
    if (!S.fHint && fit.eff < H.ghostHintEff) {
      if (cam.fp && ghost.op > 0.2) {
        S.fHint = true;
        showHint('ロケットの記憶が、景色に重なって見える。ぴったり合う場所を探そう');
        hideHintLater(H.hintMs);
      } else if (!cam.fp) {
        S.fHint = true;
        showHint('写真のノイズが減ってきた。写真と同じ景色は、この近くだ');
        hideHintLater(H.hintMs);
      }
    }
    const el = (performance.now() - S.t0) / 1000;
    const hel = hintEl(el); // 「ヒントの早さ」: ふつう = el unchanged
    if (S.hintLv < 1 && hel > H.pulse) {
      S.hintLv = 1;
      S.hints++;
      photo.pulse = H.pulseSecs;
      cue('pulse');
    }
    if (S.hintLv < 2 && hel > H.rabbitEars) {
      S.hintLv = 2;
      S.hints++;
      void miraLine('……ウサギ……ミミ……');
    }
    if (S.hintLv < 3 && hel > H.lamp) {
      S.hintLv = 3;
      S.hints++;
      aimLamp(RABBIT);
      void miraLine('……ライト……ミテ……');
    }
    if (S.hintLv < 4 && hel > H.west) {
      S.hintLv = 4;
      S.hints++;
      void miraLine('……ニシ……ノ……ウサギ……');
    }
    if (S.hintLv >= 4 && lostFor(rdt, LOST.again, { far: fit.off })) sayAgain(AGAIN);
  } else {
    if (photo.reveal < 1) photo.reveal = Math.min(1, photo.reveal + rdt / P1.revealSecs);
    if (!S.found && lostFor(rdt, S.hintLv < 9 ? H.afterMatch : LOST.again)) {
      S.hintLv = 9;
      sayAgain(DIG);
    }
  }
}

function onMatch(fromDig: boolean): void {
  S.matched = true;
  goingOn();
  S.tMatch = (performance.now() - S.t0) / 1000;
  photo.hold = 0;
  hideHint();
  D.photo.classList.add('done');
  if (S.hintLv >= 3) aimLamp(null);
  sign.t = fromDig ? P1.pipeRise : -P1.moment.pipe; // dug up by chance: the pipe has come out with the pump
  sign.fall = fromDig ? 1 : 0;
  if (fromDig) return;
  matchChime();
  const spot = scarFor(B.pos.x + B.vel.x * P1.moment.ahead, B.pos.z + B.vel.z * P1.moment.ahead); // where he will be when the light lands
  setPumpSpot(spot.x, spot.z);
  pipe.rotation.y = -spot.yaw;
  pump.visible = true;
  renderGoal();
  // what was right is seen first; then the light, and with it the view, goes over to the pipe
  const M = P1.moment, top = V(0.45, 0.8, 0.04).multiplyScalar(pipe.scale.x).applyAxisAngle(V(0, 1, 0), pipe.rotation.y);
  startMatch({ earth: earthAt, pipe: top.add(pipe.position), beats: [[M.leave, () => lookThere(spot)], [M.word, () => void miraLine('……ココ！', 150, { now: true })]] });
}

promptText.waits = matchShows;

/** She says her name: the ship is seen saying it. */
const shipBehind = (): (() => void) => {
  const leave = shipView(false);
  return () => leave(0);
};

export const p1: Puzzle = {
  id: 1,
  key: 'c1-photo',
  title: '1問目（写真）',
  part: () => ({ m: pump, gl: pumpGl, home: PUMP_HOME, name: '燃料ポンプ', hit: 6.5, near: 16 }),
  start() {
    /* puzzle 1 starts with the opening (or a restart); see flow.resetGame and story/opening */
  },
  update,
  talk() {
    let line: string;
    if (!S.matched) {
      S.talkN++;
      photo.pulse = HINTS.p1.talkPulse;
      if (S.talkN >= 2 && S.hintLv < 2) {
        S.hintLv = 2;
        S.hints++;
      }
      line = S.hintLv >= 2 ? '……ウサギ……ミミ……ノ……アイダ……' : '……ポンプ……ココ……ドコ？';
    } else if (!S.found) line = '……ポンプ……ウマッテル……';
    else line = '……ハヤク……';
    void miraLine(line);
  },
  goal: () => (S.matched ? { t: '燃料ポンプを掘り出す', p: '黒い跡から出ている管を掘ろう' } : { t: 'ロケットの記憶の場所へ', p: '写真と同じ景色を探して、掘ってみよう' }),
  reward: { lines: ['……ミ……ラ。', 'ワタシ……ミラ。'], speed: 140, tag: 'ROCKET', tagAfter: 2, view: shipBehind, title: 'ミラが自分の名前を思い出した', up: '船に電気がもどった', next: '続ける' },
  onFound() {
    stopMatch();
    if (!S.matched) onMatch(true);
    sign.t = Math.max(sign.t, 0); // dug up before the light has come over: the pipe comes out with it, not after it
  },
  foundLine: ['……ソレ……！', 150],
  onDigNear() {
    photo.pulse = Math.max(photo.pulse, HINTS.p1.digNearPulse);
  },
  onDigFar(farDigs) {
    if (!S.matched && farDigs % 3 === 2) void miraLine('……チガウ……', undefined, { now: true, brief: true });
  },
  reset() {
    stopMatch();
    resetPhotoState(0.4);
    D.pTitle.textContent = 'ロケットの記憶 #1';
    D.photo.setAttribute('aria-label', 'ロケットの記憶の写真。押すと大きく表示する');
    capturePhoto();
    D.photo.classList.remove('done', 'big');
    setPumpSpot(PUMP_BASE.x, PUMP_BASE.z);
    homePump();
    pumpGl.material.opacity = 0;
  },
  restore(data: SaveData) {
    const sp = data.extra?.pump as GP | undefined;
    if (sp && typeof sp.x === 'number' && typeof sp.z === 'number') {
      // an old save has it somewhere on the line: it lies in a scar now
      const s = S.matched ? PUMP_SCARS.reduce((a, b) => (Math.hypot(a.x - sp.x, a.z - sp.z) <= Math.hypot(b.x - sp.x, b.z - sp.z) ? a : b)) : null;
      setPumpSpot(s?.x ?? sp.x, s?.z ?? sp.z);
      if (s) pipe.rotation.y = -s.yaw;
    }
    if (S.matched) {
      pump.visible = true;
      D.photo.classList.add('done');
      photo.reveal = 1;
    }
  },
  save: () => ({ pump: { ...PUMP_HOME } }),
};
