// Puzzle 2: the antenna's signal. On the ground it echoes off the rabbit rock and comes from the wrong way;
// in the air (a jump, or a ball of iron sand that he throws) it arrives straight from the antenna at the bottom of the
// northern rille.
import { HINTS, LOST, P2, SIGNAL_INSIST, TEXT } from '../config/tuning';
import { goingOn, longestAgo, lostFor } from '../game/lost';
import { lerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { signalDue } from '../audio/follow';
import { cue, sigBeep } from '../audio/sfx';
import { camera } from '../render/renderer';
import { RABBIT, T2, azOf, dirOf } from '../world/layout';
import { heightAt } from '../world/terrain';
import { aimLamp } from '../world/lamp';
import { callOut } from '../world/mira-lights';
import { B } from '../actors/bolt';
import { tweenCam } from '../camera/rig';
import { cam } from '../camera/state';
import { atBench } from '../game/bench';
import { ballUp } from '../game/throwing';
import { G, S, reduced, sig } from '../game/state';
import type { Puzzle, SaveData, StartHow } from '../game/puzzle';
import { IN, touch } from '../input/controls';
import { D } from '../ui/dom';
import { veilNow } from '../ui/movie-ui';
import { hideHint, hideHintLater, renderGoal, showHint } from '../ui/hud';
import { miraLine, sayRest } from '../ui/text';
import { watching } from '../ui/watch';
import { words } from '../ui/words';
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
  sig.here = !!G.inter?.here;
  if (S.phase !== 'play' || watching()) return; // who only watches is told nothing
  if ((fly || sig.ball) && far && !S.heard) {
    S.heard = true;
    goingOn();
    if (D.stage.classList.contains('jump-lit')) hideHint(); // he has done it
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
  since.clear = clear && far ? 0 : since.clear + rdt;
  if (!S.echoHint && !S.heard && !rest && Math.hypot(B.pos.x - RABBIT.x, B.pos.z - RABBIT.z) < H.echoRadius) {
    S.echoHint = true;
    if (D.hint.dataset.h === FOLLOW) hideHint(); // he has followed it, to the wrong place
    void miraLine('……ココ……チガウ……ハネカエリ……', undefined, { now: true });
  }
  const n = far ? nextStep() : NEAR;
  // that jumping helps is said to whoever has not heard it yet, wherever he walks; after that a step nearer starts the clock again
  if (lostFor(rdt, n === NEAR ? H.near : n > STEP.lamp ? LOST.again : WAITS[n]!, { far: dT, counts: n !== STEP.jump })) help(n);
}

/* ---------- what she says to whoever is lost (the clock: game/lost.ts) ---------- */

/** S.hintLv: the last step given. Each is plainer than the one before; after the lamp some of them come again, in turn. */
const STEP = { jump: 1, echo: 2, again: 3, way: 4, rille: 5, lamp: 6 } as const;
const NEAR = 0;
const WAITS = [0, HINTS.p2.jump, HINTS.p2.echo, HINTS.p2.again, HINTS.p2.way, HINTS.p2.rille, HINTS.p2.lamp];
/** s since the signal last came straight, far from the antenna. */
const since = { clear: 1e9 };
const SAYS = {
  jump: '……ジャンプ……ヨク……キコエル……',
  echo: '……オト……ハネカエッテル……',
  again: '……トンデ……ムキ……タシカメテ……',
  rille: '……キタ……ノ……ミゾ……',
  lamp: '……ライト……ミテ……',
  near: ['……チカイ……ホッテ……', '……ミゾ……ノ……ソコ……'],
} as const;
const KANA: Record<string, string> = { 北: 'キタ', 東: 'ヒガシ', 南: 'ミナミ', 西: 'ニシ' };
/** Which way it is from where he stands: the compass at the top has the same words. */
const wayLine = (): string => `……${KANA[dirOf(azOf(T2.x - B.pos.x, T2.z - B.pos.z))]}……ノ……ホウ……`;

/** The next step for him: how to hear it only to whoever has not, to check it again only to whoever has not just done so. */
function nextStep(): number {
  const n = S.hintLv + 1;
  if (!S.heard) return n === STEP.again ? STEP.way : n;
  return n <= STEP.again ? (since.clear < HINTS.p2.flewLately ? STEP.way : STEP.again) : n;
}
/** Her words for a step, and what comes with them on the screen. */
function sayStep(n: number): void {
  const H = HINTS.p2, plain = (h: string, jump: boolean): void => (showHint(h, jump), hideHintLater(H.lineMs)), t = touch.mode;
  if (n === STEP.jump) {
    void miraLine(SAYS.jump);
    plain(t ? '「ジャンプ」ボタンで跳ぶと、信号を拾いやすいかも' : '<kbd>SPACE</kbd>でジャンプすると、信号を拾いやすいかも', true);
  } else if (n === STEP.echo) {
    void miraLine(SAYS.echo);
    plain(t ? '「ジャンプ」で跳んでいるあいだだけ、信号がまっすぐ届く' : '<kbd>SPACE</kbd>で跳んでいるあいだだけ、信号がまっすぐ届く', true);
  } else if (n === STEP.again) {
    void miraLine(SAYS.again);
    plain('ときどき跳ぶと、信号の来る向きを確かめられる', true);
  } else if (n === STEP.way) void miraLine(wayLine());
  else if (n === STEP.rille) void miraLine(SAYS.rille);
  else {
    aimLamp(T2);
    void miraLine(SAYS.lamp);
  }
}
/** The clock says that he needs help. */
function help(n: number): void {
  S.hints++;
  if (n === NEAR) return void miraLine(longestAgo(SAYS.near, words()));
  if (n <= STEP.lamp) {
    S.hintLv = n;
    return sayStep(n);
  }
  // all has been said: now and then one of these again, never the same twice in a row
  const hear = S.heard ? STEP.again : STEP.jump, way = wayLine(), line = longestAgo([S.heard ? SAYS.again : SAYS.jump, way, SAYS.lamp], words());
  sayStep(line === way ? STEP.way : line === SAYS.lamp ? STEP.lamp : hear);
}
/** He asks her: the step she has given last, in her words. Whoever asks twice and has not heard it straight is told to jump. */
function answer(): void | false {
  if (!S.heard && ++S.talkN >= 2 && S.hintLv < STEP.jump) {
    S.hintLv = STEP.jump;
    S.hints++;
  }
  if (S.hintLv >= STEP.way) sayStep(S.hintLv);
  else if (S.heard) void miraLine('……トンデ……キイテ……');
  else if (S.hintLv >= STEP.jump) sayStep(STEP.jump);
  else {
    void miraLine(CALLS);
    return false; // who calls, he knows: that jumping helps comes when it would have come
  }
}

const calls = { n: 0 };
/**
 * The ship has power again and calls its antenna: first the view is on her windows, then it comes round to where the
 * answer is heard. The call waits until the dark the movie closed into has gone. Resolves when she has called
 * (false: the game has gone somewhere else meanwhile).
 */
async function callFirst(n: number): Promise<boolean> {
  const to = { yaw: -rad(330), pitch: 0.18 }, C = P2.call, t0 = performance.now(), from = B.pos.clone(), still = reduced();
  Object.assign(cam, to);
  if (!still) {
    cam.yaw = Math.atan2(B.pos.x, B.pos.z) + C.aside;
    cam.pitch = C.pitch;
  }
  const here = (): boolean => n === calls.n && S.p === 2 && S.phase === 'play';
  while (here() && veilNow() > C.clear) await pdelay(TEXT.busyPoll);
  if (!here()) return false;
  callOut();
  if (!still) void pdelay(C.hold, C.hold).then(() => {
    // whoever has set off or looked round himself keeps his view
    if (here() && !cam.fp && B.pos.distanceTo(from) < 0.3 && B.moveAmt < 0.1 && IN.camManualT < t0) tweenCam({ yaw: cam.yaw + Math.atan2(Math.sin(to.yaw - cam.yaw), Math.cos(to.yaw - cam.yaw)), pitch: to.pitch }, C.ms, undefined, true);
  });
  return true;
}

/** Out of the first iron: the tear is closed, and her voice is back. */
const MENDED = '……コエ……デタ。……アリガト。';
/** He has closed the tear (S.lined 1; 2: this game never had one), and she has not thanked him yet: the page was closed in between. */
const owesThanks = (): boolean => S.lined === 1 && !words().includes(MENDED);
/** What she says as the search begins, and the line that comes with it. */
const CALLS = '……アンテナ……ヨンデル……', FOLLOW = 'アンテナの信号が、ボルトに届いている。信号の来る方へ行ってみよう';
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
  const H = HINTS.p2, n = ++calls.n;
  // out of the first iron (game/line.ts) her windows have risen already, and it turns the view
  void (fromLine ? Promise.resolve(true) : callFirst(n)).then(async (called) => {
    if (!called) return;
    await pdelay(H.introDelay, H.introDelay);
    const thanks = fromLine || owesThanks() ? miraLine(MENDED, 130) : null;
    void miraLine(CALLS, 130);
    await thanks; // the line on the screen belongs to the call, not to her thanks
    await pdelay(H.introHintDelay, H.introHintDelay);
    if (n !== calls.n || S.p !== 2 || S.heard || S.echoHint || S.found) return;
    showHint(FOLLOW);
    hideHintLater(H.introHintMs);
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
    if (S.found) void miraLine('……ハヤク……');
    else return answer();
  },
  goal: () => ({ t: '通信アンテナを探す', p: S.heard ? '跳んで、信号の来る方向を確かめよう' : '信号の来る方へ行って、掘ってみよう' }),
  reward: {
    lines: ['ずっと一人にして、ごめんね、ボルト。', '記憶装置が損傷を受けて、うまく思い出せないの。', '……でも、少しだけ、思い出した。'],
    speed: 62,
    title: 'ミラの言葉がもどった',
    up: '通信アンテナが直った',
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
  restore(data: SaveData) {
    D.photo.hidden = true;
    D.sig.hidden = S.done || S.found;
    G.mlv = 1;
    // a save from before the clock counts other steps: 1 to 3 how to hear it (3: that jumping helps), 4 the rille, 5 the lamp
    if (typeof data.lost !== 'number') S.hintLv = S.hintLv > 3 ? Math.min(S.hintLv, 5) + 1 : S.hintLv === 3 || S.heard ? S.hintLv : 0;
    if (!S.heard && !S.found && !S.done) sayRest(owesThanks() ? [MENDED, CALLS] : [CALLS], 130);
  },
};
