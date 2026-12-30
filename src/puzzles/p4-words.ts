// Puzzle 4: Mira's words. She remembers how the place felt, not how it looked: very cold, frost underfoot,
// and no Earth in the sky. Every permanent shadow is cold and frosty; only the one behind the wall rock hides Earth.
import { HINTS, LOST, P4 as T } from '../config/tuning';
import { smooth } from '../core/math';
import { cue } from '../audio/sfx';
import { ED2, EP2, P4, SHADOWZ, WALL_C, WALL_HALF, Z4 } from '../world/layout';
import { heightAt, inShadow } from '../world/terrain';
import { aimLamp } from '../world/lamp';
import { setSun } from '../world/sky';
import { setShadowReach } from '../render/renderer';
import { emit, sparks } from '../fx/particles';
import { V } from '../core/three-helpers';
import { B, notice } from '../actors/bolt';
import { cam } from '../camera/state';
import { G, S } from '../game/state';
import { hintAfter, hintEl } from '../game/hints';
import { goingOn, lostFor } from '../game/lost';
import type { Puzzle, SaveData } from '../game/puzzle';
import { D } from '../ui/dom';
import { setWords } from '../ui/cards';
import { hideHint, hideHintLater, renderGoal, showHint, showWaitUI, toast } from '../ui/hud';
import { mayAnswer, miraLine, miraSay, sayRest } from '../ui/text';
import { watching } from '../ui/watch';
import { words } from '../ui/words';
import { igniteCine } from '../story/test-fire';
import { wrongShadow } from './p4-wrong';
import { buildIgniter, glint, homePart, lightGlint, lookThere, matchChime, partGlow, sayAgain } from './common';

/** Earth sits 10 deg up straight along ED2, so the wall hides it in a strip behind it, as far as its top still covers 10 deg. */
export function earthHidden(x: number, z: number): boolean {
  const dx = x - WALL_C.x, dz = z - WALL_C.z, v = dx * ED2.x + dz * ED2.z, u = dx * EP2.x + dz * EP2.z;
  return v < -1.5 && v > -34 && Math.abs(u) < WALL_HALF;
}

export const ign = buildIgniter();
const ignGl = partGlow(ign);
function homeIgn(): void {
  homePart(ign, P4.x, P4.z, 0.1, 1.2, 0.4, 0);
}
homeIgn();
const ignGlint = glint('#ffd9a0', 2.2, P4.x, P4.z, 0.4);

const st = { sparkT: 0, lastZone: -1, zoneSaid: {} as Record<number, number>, warmSaid: 0 };
/** Where the sparks fly: he keeps an eye on it once the igniter answers. */
const sparkAt = V(P4.x, heightAt(P4.x, P4.z) + 0.4, P4.z);
function lookAway(): void {
  if (notice.at === sparkAt) notice.at = null;
}
/** What she says as the search begins. */
const OPENING = ['『うちへ』。……帰りましょう、ボルト。', '部品は、あとひとつ。エンジンに火をつける、イグナイターよ。', 'どこにあるのか……景色は、思い出せないの。覚えてるのは、感じたことだけ。', 'すごく寒くて、足元がきらきらしてた。それから……地球が、見えなかった。'];

function start(): void {
  Object.assign(S, { p: 4, found: false, carry: false, matched: false, waiting: false, hintLv: 0, talkN: 0, t0: performance.now() });
  G.mlv = 3;
  showWaitUI(false);
  D.photo.hidden = true;
  aimLamp(null);
  homeIgn();
  ignGl.material.opacity = 0;
  lightGlint(ignGlint, 0);
  setShadowReach(false);
  st.zoneSaid = {};
  wrongShadow.n = 0;
  st.warmSaid = 0;
  st.lastZone = -1;
  [D.w1, D.w2, D.w3].forEach((q) => q.classList.remove('on'));
  D.words.classList.remove('done');
  D.words.hidden = false;
  D.words.classList.remove('in');
  void D.words.offsetWidth;
  D.words.classList.add('in');
  D.clockL.textContent = '地表温度';
  D.clock.hidden = false;
  S.phase = 'play';
  cam.fp = false;
  cam.pitch = 0.2;
  cam.dist = 8;
  renderGoal();
  D.canvas.focus();
  setTimeout(() => void miraSay(OPENING, 60), HINTS.p4.introDelay);
}

/** Said again, now and then, once every hint has been given; and while he does not dig where the igniter answers. */
const AGAIN = ['寒いのは、日の当たらない影の中。足元がきらきらしてるはずよ。', '地球が見えない……地球の方に、大きな壁があったのかも。', 'ライトを見て。そこよ。'];
const CLICKS = ['カチ、カチって鳴ってるところ。火花が見えるでしょ？', 'カチ、カチって鳴ってるところよ。'];

function onWordsMatch(): void {
  S.matched = true;
  goingOn();
  S.tMatch = (performance.now() - S.t0) / 1000;
  hideHint();
  D.words.classList.add('done');
  if (S.hintLv >= 4) aimLamp(null);
  matchChime();
  lookThere(P4);
  renderGoal();
  toast('ミラの言葉と、この場所が重なった！', 'good', 2600);
  void miraSay(['……地球が、見えない。寒くて、きらきらして……ここよ、ボルト。', 'イグナイター、呼んでみる。……聞こえる？　カチ、カチって。'], 60, { now: true });
}

function update(rdt: number, now: number): void {
  if (S.found) {
    lookAway();
    lightGlint(ignGlint, ignGlint.material.opacity - rdt * 2);
    return;
  }
  const H = HINTS.p4;
  const cold = inShadow(B.pos.x, B.pos.z), hid = earthHidden(B.pos.x, B.pos.z);
  setWords(cold, hid);
  if (S.matched) {
    // the igniter answers: a click and a spray of sparks from the sand
    notice.at = sparkAt;
    st.sparkT -= rdt;
    if (st.sparkT <= 0) {
      st.sparkT = T.sparkEvery;
      const d = Math.hypot(B.pos.x - P4.x, B.pos.z - P4.z), v = 1 - smooth(4, T.sparkHear, d), gy = heightAt(P4.x, P4.z);
      if (v > 0) cue('igniter', { level: v });
      for (let i = 0; i < 16; i++) emit(sparks, P4.x, gy + 0.15, P4.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2.4, (Math.random() - 0.5) * 2, 0.8 + Math.random() * 0.8, 1.6, 1.1, 0.5);
      lightGlint(ignGlint, 1);
    }
    lightGlint(ignGlint, ignGlint.material.opacity - rdt * 2.2);
  }
  if (S.phase !== 'play' || watching()) return; // who only watches is told nothing
  const el = (performance.now() - S.t0) / 1000;
  if (!S.matched) {
    if (cold && hid && B.ground && Math.hypot(B.pos.x - Z4.x, B.pos.z - Z4.z) < Z4.r) {
      onWordsMatch();
      return;
    }
    // Mira answers what Bolt walks into
    let zi = -1;
    SHADOWZ.forEach((z, i) => {
      if (Math.hypot(B.pos.x - z.x, B.pos.z - z.z) < z.r * 0.75) zi = i;
    });
    if (zi !== st.lastZone) {
      // if she is mid-sentence, she says it as soon as she can
      if (zi >= 0 && zi !== 4 && now - (st.zoneSaid[zi] || -1e9) > H.zoneRepeatMs) {
        if (mayAnswer()) {
          st.zoneSaid[zi] = now;
          void miraLine(wrongShadow.next(), 60, { now: true });
          st.lastZone = zi;
        }
      } else st.lastZone = zi;
    }
    if (hid && !cold && mayAnswer() && now - st.warmSaid > H.warmRepeatMs) {
      st.warmSaid = now;
      void miraLine('地球は見えない……でも、ここはあったかい。もっと寒いところ。', 60, { now: true });
    }
    if (S.hintLv < 1 && el - S.held > H.compare) {
      S.hintLv = 1;
      showHint('ミラの言葉と、いまいる場所を見くらべよう。全部そろう場所はどこ？');
      hideHintLater(H.compareMs);
    }
    if (S.hintLv < 2 && hintEl(el) > H.cold) {
      S.hintLv = 2;
      S.hints++;
      void miraLine('寒いのは、日の当たらない影の中。足元がきらきらしてるはずよ。', 60);
    }
    if (S.hintLv < 3 && hintEl(el) > H.wall) {
      S.hintLv = 3;
      S.hints++;
      void miraLine('地球が見えない……地球の方に、大きな壁があったのかも。', 60);
    }
    if (S.hintLv < 4 && hintEl(el) > H.lamp) {
      S.hintLv = 4;
      S.hints++;
      aimLamp(P4);
      void miraLine('ライトを見て。そこよ。', 60);
    }
    if (S.hintLv >= 4 && lostFor(rdt, LOST.again, { far: Math.hypot(B.pos.x - Z4.x, B.pos.z - Z4.z) })) sayAgain(AGAIN, 60);
  } else if (S.hintLv < 9 && hintAfter(el, S.tMatch, H.afterMatch)) {
    S.hintLv = 9;
    S.hints++;
    void miraLine('カチ、カチって鳴ってるところ。火花が見えるでしょ？', 60);
  } else if (S.hintLv >= 9 && lostFor(rdt, LOST.again)) sayAgain(CLICKS, 60);
}

export const p4: Puzzle = {
  id: 4,
  key: 'c1-words',
  title: '4問目（言葉）',
  part: () => ({ m: ign, gl: ignGl, home: P4, name: 'イグナイター', hit: 5.5, near: 12 }),
  start,
  update,
  talk() {
    void miraLine(S.found ? '早く、ボルト！' : S.matched ? 'カチ、カチって鳴ってるところよ。' : 'すごく寒くて、きらきらして、地球が見えない場所。', 60);
  },
  goal: () => (S.matched ? { t: 'イグナイターを掘り出す', p: 'カチカチ鳴る、火花の場所を掘ろう' } : { t: 'ミラの言葉の場所を探す', p: '寒くて、きらきらして、地球が見えない場所' }),
  reward: {
    lines: ['ボルト。わたし、まだ全部は思い出せない。', 'でも……あなたと一緒なら、きっと帰れる。'],
    speed: 62,
    title: 'エンジンに火が入った',
    up: '4つの部品がそろった',
    next: '続ける',
  },
  onFound() {
    D.words.classList.add('done');
  },
  foundLine: ['それ！　イグナイター！', 60],
  install: igniteCine,
  reset() {
    lookAway();
    homeIgn();
    ignGl.material.opacity = 0;
    lightGlint(ignGlint, 0);
    D.words.hidden = true;
    D.clockL.textContent = '月面時刻';
  },
  restore(data: SaveData) {
    setSun(data.tau || 0);
    G.mlv = 3;
    D.photo.hidden = true;
    D.words.hidden = S.done;
    D.clockL.textContent = '地表温度';
    D.clock.hidden = S.done;
    if (S.matched) D.words.classList.add('done');
    else if (!S.found && !S.done) {
      wrongShadow.goOn(words());
      sayRest(OPENING, 60);
    }
  },
};
