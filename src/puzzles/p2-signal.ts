// Puzzle 2: the antenna's signal. On the ground it echoes off the rabbit rock and comes from the wrong way;
// in the air (a jump, or a ball of iron sand that he throws) it arrives straight from the antenna at the bottom of the
// northern rille.
import { HINTS, P2, SIGNAL_INSIST, TEXT } from '../config/tuning';
import { hintEl } from '../game/hints';
import { lerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { signalDue } from '../audio/follow';
import { cue, sigBeep } from '../audio/sfx';
import { camera } from '../render/renderer';
import { RABBIT, T2, azOf } from '../world/layout';
import { heightAt } from '../world/terrain';
import { aimLamp } from '../world/lamp';
import { callOut } from '../world/mira-lights';
import { B } from '../actors/bolt';
import { tweenCam } from '../camera/rig';
import { cam } from '../camera/state';
import { atBench } from '../game/bench';
import { ballUp } from '../game/throwing';
import { G, S, reduced, sig } from '../game/state';
import type { Puzzle, StartHow } from '../game/puzzle';
import { IN, touch } from '../input/controls';
import { D } from '../ui/dom';
import { veilNow } from '../ui/movie-ui';
import { hideHintLater, renderGoal, showHint } from '../ui/hud';
import { miraLine, sayRest } from '../ui/text';
import { pdelay } from '../story/timing';
import { buildAntenna, homePart, partGlow } from './common';

export const ant = buildAntenna();
const antGl = partGlow(ant);
function homeAnt(): void {
  homePart(ant, T2.x, T2.z, 0.1, 0.4, 0, 0.3);
}
homeAnt();

const tmpDir = V(0, 0, 0);
function update(rdt: number, now: number): void {
  if (S.found) return void (sig.ball = false);
  const rest = atBench(); // he chooses a tool: her signal waits
  D.sig.classList.toggle('rests', rest);
  const H = HINTS.p2;
  const dT = Math.hypot(B.pos.x - T2.x, B.pos.z - T2.z), air = B.pos.y - heightAt(B.pos.x, B.pos.z);
  // in the air the signal arrives straight; on the ground it echoes off the rabbit rock, and while he hangs on her at a plate nobody has jumped
  const fly = !B.ground && !B.mend && air > P2.flyAir, far = dT >= P2.clearNear, had = sig.ball;
  sig.ball = far && ballUp(); // iron, up where nothing echoes: it passes the signal on to him
  const clear = fly || sig.ball || !far;
  const src = clear ? T2 : RABBIT;
  camera.getWorldDirection(tmpDir);
  const face = azOf(tmpDir.x, tmpDir.z);
  const dir = ((azOf(src.x - B.pos.x, src.z - B.pos.z) - face + 540) % 360) - 180;
  let rel = dir;
  if (!clear && !reduced()) rel += Math.sin(now / 110) * 6 + (Math.random() - 0.5) * 9;
  sig.clear = clear;
  sig.rel = rel;
  if (S.phase !== 'play') return;
  if ((fly || sig.ball) && far && !S.heard) {
    S.heard = true;
    renderGoal();
    cue('heard');
    // a ball says it by its light and its sound alone
    if (fly) showHint('跳んだ瞬間、信号がまっすぐ届いた！');
    if (fly) hideHintLater(H.jumpHintMs);
  }
  if (sig.ball && !had) sig.beepT = Math.min(sig.beepT, 0.15);
  sig.beepT -= rdt;
  if (sig.beepT <= 0 && !rest) {
    const prox = 1 - smooth(8, 100, dT);
    sig.beepT = sig.ball ? Math.min(P2.ballBeat, lerp(1.3, 0.3, prox)) : clear ? lerp(1.3, 0.3, prox) : 1.15;
    // it never steps back while it is new, or while a hint about it is on screen
    const level = signalDue(sig.ball || performance.now() - S.t0 < SIGNAL_INSIST || (!D.hint.hidden && (D.hint.textContent || '').includes('信号')));
    if (level) sigBeep(Math.sin(rad(rel)), clear, prox, Math.sin(rad(dir)), level);
    sig.flash = 1;
  }
  sig.flash = Math.max(0, sig.flash - rdt * 3);
  const el = (performance.now() - S.t0) / 1000;
  const hel = hintEl(el); // 「ヒントの早さ」: ふつう = el unchanged
  if (!S.heard) {
    if (S.hintLv < 1 && hel > H.echo) {
      S.hintLv = 1;
      S.hints++;
      void miraLine('……オト……ハネカエッテル……');
    }
    if (S.hintLv < 2 && hel > H.high) {
      S.hintLv = 2;
      S.hints++;
      void miraLine('……タカク……キイテ……');
    }
    if (S.hintLv < 3 && hel > H.jumpHint) {
      S.hintLv = 3;
      S.hints++;
      showHint(touch.mode ? '「ジャンプ」で跳んでいるあいだだけ、信号がまっすぐ届く' : '<kbd>SPACE</kbd>で跳んでいるあいだだけ、信号がまっすぐ届く');
    }
    if (!S.echoHint && Math.hypot(B.pos.x - RABBIT.x, B.pos.z - RABBIT.z) < H.echoRadius) {
      S.echoHint = true;
      void miraLine('……ココ……チガウ……ハネカエリ……', undefined, { now: true });
    }
  } else {
    if (S.hintLv < 4 && hel > H.north) {
      S.hintLv = 4;
      S.hints++;
      void miraLine('……キタ……ノ……ミゾ……');
    }
    if (S.hintLv < 5 && hel > H.lamp) {
      S.hintLv = 5;
      S.hints++;
      aimLamp(T2);
      void miraLine('……ライト……ミテ……');
    }
  }
}

const calls = { n: 0 };
/**
 * The ship has power again and calls its antenna: first the view is on her windows, then it comes round to where the
 * answer is heard. The call waits until the dark the movie closed into has gone. Resolves when she has called
 * (false: the game has gone somewhere else meanwhile).
 */
async function callFirst(): Promise<boolean> {
  const to = { yaw: -rad(330), pitch: 0.18 }, C = P2.call, t0 = performance.now(), from = B.pos.clone(), still = reduced();
  Object.assign(cam, to);
  if (!still) {
    cam.yaw = Math.atan2(B.pos.x, B.pos.z) + C.aside;
    cam.pitch = C.pitch;
  }
  const n = ++calls.n, here = (): boolean => n === calls.n && S.p === 2 && S.phase === 'play';
  while (here() && veilNow() > C.clear) await pdelay(TEXT.busyPoll);
  if (!here()) return false;
  callOut();
  if (!still) void pdelay(C.hold, C.hold).then(() => {
    // whoever has set off or looked round himself keeps his view
    if (here() && !cam.fp && B.pos.distanceTo(from) < 0.3 && B.moveAmt < 0.1 && IN.camManualT < t0) tweenCam({ yaw: cam.yaw + Math.atan2(Math.sin(to.yaw - cam.yaw), Math.cos(to.yaw - cam.yaw)), pitch: to.pitch }, C.ms, undefined, true);
  });
  return true;
}

/** What she says as the search begins. */
const CALLS = '……アンテナ……ヨンデル……';
function start({ fromLine = false }: StartHow = {}): void {
  Object.assign(S, { p: 2, found: false, carry: false, matched: true, hintLv: 0, heard: false, echoHint: false, talkN: 0, t0: performance.now() });
  G.mlv = 1;
  D.photo.hidden = true;
  D.sig.hidden = false;
  homeAnt();
  aimLamp(null);
  S.phase = 'play';
  cam.fp = false;
  cam.dist = 8;
  renderGoal();
  D.canvas.focus();
  const H = HINTS.p2;
  // out of the first iron (game/line.ts) her windows have risen already, and it turns the view
  void (fromLine ? Promise.resolve(true) : callFirst()).then((called) => {
    if (!called) return;
    void pdelay(H.introDelay, H.introDelay).then(() => void miraLine(CALLS, 130));
    void pdelay(H.introHintDelay, H.introHintDelay).then(() => {
      if (S.p !== 2 || S.heard || S.found) return;
      showHint('ボルトのアンテナが、部品の信号を拾っている。信号の来る方へ行ってみよう');
      hideHintLater(H.introHintMs);
    });
  });
}

export const p2: Puzzle = {
  id: 2,
  key: 'c1-signal',
  title: '2問目（信号音）',
  part: () => ({ m: ant, gl: antGl, home: T2, name: '通信アンテナ', hit: 5.5, near: 14 }),
  start,
  update,
  talk() {
    void miraLine(S.found ? '……ハヤク……' : S.heard ? '……トンデ……キイテ……' : CALLS);
  },
  goal: () => ({ t: '通信アンテナを探す', p: S.heard ? '跳んで、信号の来る方向を確かめよう' : '信号の来る方へ行って、掘ってみよう' }),
  reward: {
    lines: ['……思い出した。隕石が当たって、不時着したの。', '記憶装置が損傷を受けて、うまく思い出せないの。', 'ずっと一人にして、ごめんね、ボルト。'],
    speed: 62,
    title: '不時着の理由が分かった',
    up: 'ミラの言葉　3語 → 文',
    next: '続ける',
  },
  onFound() {
    D.sig.hidden = true;
  },
  foundLine: ['……ソレ……アンテナ……！', 150],
  reset() {
    sig.ball = false;
    homeAnt();
    antGl.material.opacity = 0;
    D.sig.hidden = true;
  },
  restore() {
    D.photo.hidden = true;
    D.sig.hidden = S.done || S.found;
    G.mlv = 1;
    if (!S.heard && !S.found && !S.done) sayRest([CALLS], 130);
  },
};
