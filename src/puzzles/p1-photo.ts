// Puzzle 1: Mira's memory photo. She sends a broken photo of the rabbit rock; Bolt finds where it was taken
// (the photo clears as he gets warmer), and the fuel pump is buried there.
import { HINTS, P1, SIGNAL_INSIST } from '../config/tuning';
import { hintEl } from '../game/hints';
import { lerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { signalDue } from '../audio/follow';
import { cue, photoPing } from '../audio/sfx';
import { aimSunAt, camera, getRenderer } from '../render/renderer';
import { amberize, grab43, photoCam, placePhotoCam } from '../render/memory-photo';
import { ED2, RABBIT, VIEW, azOf, dirAzEl, type GP } from '../world/layout';
import { heightAt } from '../world/terrain';
import { sky } from '../world/sky';
import { aimLamp } from '../world/lamp';
import { B, withoutBolt } from '../actors/bolt';
import { cam } from '../camera/state';
import { S } from '../game/state';
import type { Puzzle, SaveData } from '../game/puzzle';
import { D } from '../ui/dom';
import { ghost, photo, resetPhotoState, setPhoto } from '../ui/cards';
import { hideHint, hideHintLater, renderGoal, showHint } from '../ui/hud';
import { shipView } from '../story/first-word';
import { miraLine } from '../ui/text';
import { buildPump, glint, homePart, lightBeam, matchChime, partGlow } from './common';

export const pump = buildPump();
const pumpGl = partGlow(pump);
/** Where the pump is buried at first; PUMP_HOME moves to where the player matched the photo. */
const PUMP_BASE: GP = { x: VIEW.x + 0.7, z: VIEW.z - 0.5 };
export const PUMP_HOME: GP = { ...PUMP_BASE };
function homePump(): void {
  homePart(pump, PUMP_HOME.x, PUMP_HOME.z, 0.06, 0.25, 0.7, Math.PI / 2 - 0.3);
}
homePump();
const pumpGlint = glint('#cff4ff', 1.7, PUMP_HOME.x, PUMP_HOME.z, 0.35);
// a soft column of light over the spot, so it can be found from the far end of the photo line
export const pumpBeam = lightBeam(PUMP_HOME.x, PUMP_HOME.z);
function setPumpSpot(x: number, z: number): void {
  PUMP_HOME.x = x;
  PUMP_HOME.z = z;
  const y = heightAt(x, z);
  pumpGlint.position.set(x, y + 0.35, z);
  pumpBeam.position.set(x, y + 4.5, z);
  pump.position.set(x, y + 0.06, z);
}

/** Memory #1: from the hollow, looking toward Earth at the rabbit rock (az 15, 8 deg up), without Bolt. */
export function capturePhoto(): void {
  const r = getRenderer(), cw = r.domElement.width, ch = r.domElement.height;
  if (!cw || !ch) return;
  const y = heightAt(VIEW.x, VIEW.z) + 1.5, pos = V(VIEW.x, y, VIEW.z);
  placePhotoCam(pos, pos.clone().add(dirAzEl(15, 8)), 55);
  sky.position.copy(pos);
  aimSunAt(VIEW.x, y, VIEW.z);
  const color = withoutBolt(() => grab43(photoCam));
  setPhoto(color, amberize(color, 808));
}

// The photo was taken looking from VIEW at the rabbit rock. Distance along that line is hard to judge,
// so anywhere 18-40 m back from the rabbit on the line counts; 'off' is how far you are from that strip.
const PH_DIR: GP = { x: -ED2.x, z: -ED2.z };
export function photoFit(x: number, z: number): { off: number; eff: number } {
  const dx = x - RABBIT.x, dz = z - RABBIT.z, al = dx * PH_DIR.x + dz * PH_DIR.z, lat = Math.abs(dx * PH_DIR.z - dz * PH_DIR.x);
  const off = Math.hypot(lat, Math.max(0, 18 - al, al - 40));
  return { off, eff: off + Math.abs(al - 26) * 0.12 };
}

let pingT = 1.5;
const tmpDir = V(0, 0, 0);
function update(rdt: number, now: number): void {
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
    if (S.phase !== 'play') return;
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
        hideHintLater('重なって', H.hintMs);
      } else if (!cam.fp) {
        S.fHint = true;
        showHint('写真のノイズが減ってきた。写真と同じ景色は、この近くだ');
        hideHintLater('ノイズが減って', H.hintMs);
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
  } else {
    if (photo.reveal < 1) photo.reveal = Math.min(1, photo.reveal + rdt / P1.revealSecs);
    if (!S.found) pumpGlint.material.opacity = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(now / 260)), 6);
    pumpBeam.material.opacity = S.found ? Math.max(0, pumpBeam.material.opacity - rdt) : Math.min(1, photo.reveal) * (0.32 + 0.1 * Math.sin(now / 300));
  }
}

function onMatch(fromDig: boolean): void {
  S.matched = true;
  S.tMatch = (performance.now() - S.t0) / 1000;
  photo.hold = 0;
  hideHint();
  D.photo.classList.add('done');
  if (fromDig) return;
  matchChime();
  // the spot goes on the photo line as near Bolt as the photo allows, so it is in view wherever the match happened
  const al = Math.max(12, Math.min(40, (B.pos.x - RABBIT.x) * PH_DIR.x + (B.pos.z - RABBIT.z) * PH_DIR.z));
  setPumpSpot(RABBIT.x + PH_DIR.x * al, RABBIT.z + PH_DIR.z * al);
  pump.visible = true;
  pumpGlint.material.opacity = 1;
  renderGoal();
  setTimeout(() => void miraLine('……ココ！', 150, { now: true }), 450);
}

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
  goal: () => (S.matched ? { t: '燃料ポンプを掘り出す', p: '光っている場所を掘ろう' } : { t: 'ロケットの記憶の場所へ', p: '写真と同じ景色を探して、掘ってみよう' }),
  reward: { lines: ['……ミ……ラ。', 'ワタシ……ミラ。'], speed: 140, tag: 'ROCKET', tagAfter: 2, view: shipBehind, title: 'ミラが自分の名前を思い出した', up: 'ミラの言葉　1語 → 3語　／　ボルトのアンテナが信号を拾えるようになった', next: '続ける' },
  onFound() {
    if (!S.matched) onMatch(true);
    pumpGlint.material.opacity = 0;
  },
  foundLine: ['……ソレ……！', 150],
  onDigNear() {
    photo.pulse = Math.max(photo.pulse, HINTS.p1.digNearPulse);
  },
  onDigFar(farDigs) {
    if (!S.matched && farDigs % 3 === 2) void miraLine('……チガウ……', undefined, { now: true, brief: true });
  },
  reset() {
    resetPhotoState(0.4);
    D.pTitle.textContent = 'ロケットの記憶 #1';
    D.photo.setAttribute('aria-label', 'ロケットの記憶の写真。押すと大きく表示する');
    capturePhoto();
    D.photo.classList.remove('done', 'big');
    setPumpSpot(PUMP_BASE.x, PUMP_BASE.z);
    homePump();
    pumpGl.material.opacity = 0;
    pumpGlint.material.opacity = 0;
    pumpBeam.material.opacity = 0;
  },
  restore(data: SaveData) {
    const sp = data.extra?.pump as GP | undefined;
    if (sp && typeof sp.x === 'number' && typeof sp.z === 'number') setPumpSpot(sp.x, sp.z);
    if (S.matched) {
      pump.visible = true;
      D.photo.classList.add('done');
      photo.reveal = 1;
    }
  },
  save: () => ({ pump: { ...PUMP_HOME } }),
};
