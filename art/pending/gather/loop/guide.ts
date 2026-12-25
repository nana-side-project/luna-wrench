// Words: the goal line, one hint at a time, Mira's few sentences (each once), the one number, the marks on the compass.
import { B } from '../actors/bolt';
import { G, S } from '../game/state';
import * as snd from '../audio/sfx';
import { balls, compassState, hideHint, marks, pops, say, setGoal, setWish, shipMark, showHint, speaking, updateNumber } from '../ui/hud';
import { bench, benchAt, benchDist } from './bench';
import { comb } from './comb';
import { find, findHooks, mark, mayBurn, partsLeft } from './finds';
import { L, V, canBuy, dist, full, offered, price } from './state';
import { LINES, N, PATCHES } from './table';
import { hand, lying, missed } from './throw';

export const HINTS: Record<string, { text: string; max: number; secs: number }> = {
  H1: { text: '黒い砂を、長押しで掘る', max: 99, secs: 1e9 },
  H1b: { text: '黒いところを掘ると、たくさん取れる', max: 99, secs: 1e9 },
  H2: { text: 'ロケットを向いて、投げる', max: 99, secs: 1e9 },
  H2b: { text: 'ロケットを向いて、投げる', max: 2, secs: 6 },
  centre: { text: 'まんなかに入ると、3割増し', max: 0, secs: 0 },
  H3: { text: 'つくる', max: 1, secs: 1e9 },
  H4: { text: '歩くだけで、集まる', max: 1, secs: 5 },
  H5: { text: '何かに当たった。長押しで掘る', max: 2, secs: 7 },
  H6: { text: '押したまま、向きを変えられる', max: 1, secs: 6 },
  H7: { text: '玉にさわると、また投げられる', max: 1, secs: 7 },
  H8: { text: '灯りがつけば、作れる', max: 1, secs: 7 },
  far: { text: 'この先は、ミラの声が届かない', max: 99, secs: 2.6 },
};
const used: Record<string, number> = {};
const hint = { id: '', t: 0, gone: 0 };
export function giveHint(id: string): void {
  const h = HINTS[id]!;
  if (hint.id === id || (used[id] ?? 0) >= h.max || (hint.id && id !== 'far')) return;
  used[id] = (used[id] ?? 0) + 1;
  Object.assign(hint, { id, t: h.secs, gone: 0 });
  showHint(h.text);
}
/** The player has done it: the hint leaves a moment later. */
export function didHint(id: string): void {
  if (hint.id === id && !hint.gone) hint.gone = 0.4;
}
const said = new Set<string>(), wait: { id: string; text: string; shown?: () => void; may?: () => boolean | null }[] = [];
/** Mira says it once; if she is speaking it waits. */
export function once(id: string, text: string, shown?: () => void, may?: () => boolean | null): void {
  if (said.has(id) || wait.some((w) => w.id === id)) return;
  wait.push({ id, text, shown, may });
}
function speak(id: string, text: string): void {
  said.add(id);
  snd.miraNote();
  say(text, 1.6 + text.length * 0.11);
}
findHooks.say = once;
findHooks.now = speak;
const feel = { idle: 0, full: 0, home: 0, thin: 0, slim: 0, h2: 0, h3: 0, h8: 0 }, visited = new Set<number>();

export function updateGuide(rdt: number): void {
  /* --- Mira --- */
  if (wait.length && !speaking()) {
    for (let i = 0; i < wait.length; i++) {
      const w = wait[i]!, ok = w.may ? w.may() : true;
      if (ok === false) continue;
      wait.splice(i, 1);
      if (ok) {
        speak(w.id, w.text);
        w.shown?.();
      }
      break;
    }
  }
  const back = B.vel.x * B.pos.x + B.vel.z * B.pos.z < -2 * dist(), combs = comb.up < 0.4 && B.moveAmt > 0.3;
  feel.full = full() ? feel.full + rdt : 0;
  feel.home = full() && back && dist() > 14 ? feel.home + rdt : feel.home * (1 - rdt * 0.05);
  feel.slim = combs && L.lv.width === 1 && !comb.thinT ? feel.slim + rdt : feel.slim;
  if (comb.darkT > 3 && comb.quiet > 0.4 + 0 * rdt) once('iron', '着陸の火が、軽い砂を飛ばしたの。残った黒いのは、鉄よ。');
  else if (comb.darkT > 4.5) once('iron', '着陸の火が、軽い砂を飛ばしたの。残った黒いのは、鉄よ。');
  if (said.has('iron') && !speaking() && !wait.length) {
    if (feel.home > 6 && L.lv.throw < 2) once('far', '遠くまで投げられたら、楽なのに。');
    else if (feel.full > 5 && dist() > N.home) once('full', '背中、いっぱいね。');
    else if (comb.thinT > 8 && offered('teeth')) once('deep', 'この下にも、まだ黒いのがあるよ。');
    else if (mayBurn() && !bench.open && !find.wait) once('again' + L.burns, '黒い砂が、へったね。もう一度、点火できるよ。');
    else if (comb.thinT > 8) once('thin', 'このへんは、もうきれい。');
    else if (feel.slim > 40) once('slim', 'もうすこし、広いといいね。');
  }
  /* --- hints --- */
  if (hint.id) {
    hint.t -= rdt;
    if (hint.gone && (hint.gone -= rdt) <= 0) hint.t = 0;
    if (hint.t <= 0) {
      if (hint.id === 'H2b') feel.h2 = 20;
      Object.assign(hint, { id: '', gone: 0 });
      hideHint();
    }
  }
  feel.h2 -= rdt;
  // digging: until a scoop has come out of black soil. Two on pale soil, and the words change
  const pale = !L.benchUp && L.digs > 1 && !L.darkDigs, load = L.bag + L.hand;
  // throwing: with twelve grains, or as soon as he has tried or has stopped digging; until one has been caught
  feel.idle = !L.benchUp && load >= 1 && !G.holdKind ? feel.idle + rdt : 0;
  const astray = missed(), toss = !L.hits && !L.benchUp && !hand.down && (astray || (load >= 1 && (load >= 12 - 1e-3 || L.throws > 0 || feel.idle > 5)));
  if (!L.darkDigs && !L.benchUp && !toss) pale ? (didHint('H1'), giveHint('H1b')) : giveHint('H1');
  else didHint('H1'), didHint('H1b');
  if (toss) didHint('H1'), didHint('H1b'), giveHint('H2');
  else didHint('H2');
  // he has only ever poured: later it is said twice more, when his back is full and the ship in reach
  if (L.benchUp && !L.hits && !L.autos && full() && dist() > N.home + 3 && dist() <= V('throw') && !bench.open) feel.h2 <= 0 && giveHint('H2b');
  else didHint('H2b');
  if (bench.lit && !L.benchUp) (feel.h3 += rdt) > 8 && giveHint('H3');
  if (L.benchUp) didHint('H3');
  if (hint.id === 'H4' && comb.darkT > 1.2) didHint('H4');
  if (hint.id === 'H6' && hand.t > 0.6 && hand.down) didHint('H6');
  if (L.hits && (L.shorts || L.wides) && lying().some((b) => Math.hypot(b.p.x - B.pos.x, b.p.z - B.pos.z) < 15)) giveHint('H7');
  if (L.hand > 0) didHint('H7');
  feel.h8 = bench.lit && L.benchUp && !L.used ? feel.h8 + rdt : 0;
  if (feel.h8 > 40) giveHint('H8');
  if (bench.open) didHint('H8');
  /* --- the goal, the number --- */
  const m = mark();
  let g = '';
  if (!L.benchUp) g = bench.lit ? 'つくる' : '黒い砂を掘る';
  else if (S.carry || B.carryMesh) g = 'ロケットへ運ぶ';
  else if (m) g = find.i === 1 ? '音のするほうへ' : find.i === 2 ? '返事のするほうへ' : 'ライトの先へ';
  else if (L.wish) g = `つぎ：${LINES[L.wish].name}`;
  else g = '好きなだけ、なでる';
  setGoal(g);
  const w = L.wish;
  setWish(w ? LINES[w].name : '', w ? Math.max(0, price(w) - L.bank) : 0, !!w && canBuy(w));
  updateNumber(rdt, !!w && L.lv.width > 0 && !bench.open);
  /* --- compass --- */
  shipMark.full = full();
  compassState.amber = bench.lit > 0 && L.benchUp;
  marks.part = m;
  pops.length = 0;
  if (L.parts.includes('antenna'))
    PATCHES.forEach(([x, z, r], i) => {
      const d = Math.hypot(x - B.pos.x, z - B.pos.z);
      if (d < r + 1) visited.add(i);
      if (!visited.has(i) && d < 60) pops.push({ x, z });
    });
  balls.length = 0;
  for (const b of lying()) if (Math.hypot(b.p.x, b.p.z) > N.magnet) balls.push(b.p);
}
export function resetGuide(): void {
  said.clear();
  visited.clear();
  wait.length = 0;
  for (const k in used) delete used[k];
  Object.assign(feel, { full: 0, home: 0, thin: 0, slim: 0, h2: 0, h3: 0, h8: 0 });
  Object.assign(hint, { id: '', t: 0, gone: 0 });
}
export { benchAt, benchDist, partsLeft };
