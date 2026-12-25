// Words: the next step and how far it is, one hint at a time, Mira's few sentences (each once), the marks on the compass.
import { B } from '../actors/bolt';
import { G, OP, S } from '../game/state';
import * as snd from '../audio/sfx';
import { balls, bankShown, compassState, digits, hideHint, marks, pops, say, sayHigh, sayMore, setGoal, shipMark, showHint, speaking, type Step } from '../ui/hud';
import { bench, benchAt, benchDist } from './bench';
import { comb, combHooks } from './comb';
import { glancing } from './glance';
import { burning, carriedName, find, findHooks, mark, mayBurn, nextPart, partsLeft } from './finds';
import { L, V, canBuy, cap, dist, full, offered, price } from './state';
import { LINES, N, PARTS, PATCHES, type LineKey } from './table';
import { hand, lying, missed, outside } from './throw';

export const HINTS: Record<string, { text: string; max: number; secs: number }> = {
  H1: { text: '黒い砂を、長押しで掘る', max: 99, secs: 1e9 },
  H1b: { text: '黒いところを掘ると、たくさん取れる', max: 99, secs: 1e9 },
  H2: { text: 'ロケットを向いて、投げる', max: 99, secs: 1e9 },
  H2b: { text: 'ロケットを向いて、投げる', max: 2, secs: 6 },
  centre: { text: 'まんなかに入ると、3割増し', max: 0, secs: 0 },
  H4: { text: '歩くだけで、集まる', max: 1, secs: 7 },
  H5: { text: '何かに当たった。長押しで掘る', max: 2, secs: 7 },
  H6: { text: '押したまま、向きを変えられる', max: 1, secs: 6 },
  H7: { text: '玉にさわると、また投げられる', max: 1, secs: 7 },
  give: { text: 'いっぱい。ロケットにわたそう', max: 1, secs: 9 },
  beside: { text: 'ロケットのそばで、砂をわたせる', max: 0, secs: 0 },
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
/** What she has said, to be read again (pause menu). */
export const words: string[] = [];
/** s a line stays: her name and its note first, then slow reading for someone who is also walking. */
const stay = (n: number): number => 2.6 + n * 0.19;
function speak(id: string, text: string): void {
  said.add(id);
  words.push(text);
  snd.miraNote();
  say(text, stay(text.length));
}
findHooks.say = once;
findHooks.add = (id, text) => {
  said.add(id);
  words[words.length - 1] += text;
  snd.miraNote();
  sayMore(text, stay(text.length));
};
/** The eyes are on something else: his aim, the menu, a build, sand running, a picture that rises. calm: s since then. */
const eyesBusy = (): boolean => G.benchLook || hand.down || (hand.out && !hand.fired) || G.holdKind === 'give' || burning() || (!!OP.cineCam && !G.benchLook);
let calm = 0;
const feel = { idle: 0, full: 0, home: 0, thin: 0, slim: 0, h2: 0, h8: 0 }, visited = new Set<number>();

/* ---------- the next step ---------- */
/** His basket is to be emptied: from full (or a ball in his hand) until half of it is gone, so that the words do not flip. */
let giving = false;
const bar = (what: string, note: string, have: number, need: number, back = 0): Step => ({ what, note, count: `${digits(Math.min(have, need))}<u> </u>/<u> </u>${digits(need)}`, share: have / need, soon: (have + back) / need });
let home = true;
const walk = { key: '', from: 0 };
/** A way to go: metres left, and the share of the way that is behind him. */
function way(what: string, x: number, z: number, note = 'あと'): Step {
  const d = Math.max(0, Math.hypot(x - B.pos.x, z - B.pos.z));
  if (walk.key !== what || d > walk.from) Object.assign(walk, { key: what, from: d });
  return { what, note, count: `${Math.round(d)} m`, share: 1 - d / Math.max(1, walk.from) };
}
/** One step at a time, and only what really opens the next thing (finds.ts, state.ts). */
function nextStep(m: { x: number; z: number; arc: boolean } | null): Step {
  const back = L.bag + L.hand;
  giving = !combHooks.selfThrow() && (full() || L.hand > 0 || (giving && L.bag > cap() * 0.5));
  if (!L.benchUp) {
    if (bench.lit) return { what: '作業台をつくる', note: 'ロケットのわきの残がいで', share: 1, met: true };
    if (outside() > 0) return bar(L.delivered + back < 12 - 1e-3 && lying().some((b) => b.way === 'lie') ? '投げた砂を拾う' : 'ロケットに砂をわたす', 'わたした砂', bankShown(), 12, outside());
    if (L.delivered + back >= 12 - 1e-3) return bar('ロケットへ砂を投げる', 'わたした砂', bankShown(), 12, back);
    return bar('黒い砂を掘る', '集めた砂', L.delivered + back, 12);
  }
  if (S.carry) {
    const s = way('ロケットへ運ぶ', 0, 0, carriedName()), d = Math.max(0, dist() - N.reach);
    return d ? { ...s, count: `あと ${Math.ceil(d)} m` } : { what: 'ロケットへ運ぶ', note: '長押しで取り付ける', share: 1, met: true };
  }
  if (B.carryMesh) return { what: 'ロケットへ運ぶ', note: carriedName(), share: -1 };
  // her place out in the field, the next tool at home: he may leave her clue for later and still sees what his sand is for
  home = dist() < (home ? 17 : 14);
  if (m && !(home && L.wish && find.t > 12)) {
    if (m.arc) return { what: '音のするほうへ', note: '上の、光る帯のほうへ進む', share: -1 };
    const what = find.i === 1 ? '音のするほうへ' : find.i === 2 ? '返事のするほうへ' : 'ミラの言う場所へ';
    return Math.hypot(m.x - B.pos.x, m.z - B.pos.z) < 3 ? { what, note: 'ここ。長押しで掘る', share: 1, met: true } : way(what, m.x, m.z);
  }
  const w = L.wish, n = nextPart(), part = n >= 0 && find.i < 0 && L.parts.length >= n ? PARTS[n]! : null, toPart = part && L.bought > 0 ? part.grains - L.delivered : Infinity;
  if (w && canBuy(w)) return { what: goalOf(w), note: '作業台で作れる', share: 1, met: true };
  // her next clue opens by what was handed in altogether: shown when it is nearer than the tool, or when no tool is on offer
  if (part && toPart > 0 && (!w || (!L.picked && toPart < price(w) - L.bank))) return { ...bar('ミラの次の手がかり', giving ? 'ロケットへわたす' : 'わたした合計', L.delivered, part.grains, back), hot: giving };
  if (w) {
    const p = price(w), s = { ...bar(goalOf(w), giving ? 'ロケットへわたす' : '黒い砂を集める', bankShown(), p, back), hot: giving };
    return L.bank + back >= p ? { ...s, note: '背中の砂をわたせば、作れる', count: '', hot: true } : s;
  }
  if (find.i >= 0 || toPart <= 0) return { what: 'ミラの話を聞く', share: -1 };
  return mayBurn() ? { what: 'もう一度、点火できる', note: '作業台でえらぶ', share: -1 } : { what: '好きなだけ、なでる', share: -1 };
}
const goalOf = (k: LineKey): string => (L.lv[k] + LINES[k].lv0 ? LINES[k].goal : `「${LINES[k].name}」を作る`);

export function updateGuide(rdt: number): void {
  /* --- Mira --- */
  calm = eyesBusy() ? 0 : calm + rdt;
  if (wait.length && !speaking() && calm > 0.5) {
    for (let i = 0; i < wait.length; i++) {
      const w = wait[i]!, ok = w.may ? w.may() : true;
      if (ok === false) continue;
      wait.splice(i, 1);
      if (ok) {
        speak(w.id, w.text);
        w.shown?.();
        if (glancing()) sayHigh();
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
    else if (feel.full > 5 && dist() > N.home) once('full', '背中、いっぱいね。', undefined, () => (full() ? true : null));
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
  const astray = missed(), toss = !L.hits && !L.benchUp && L.delivered < 12 - 1e-3 && !hand.down && load >= 1 && (astray || load >= 12 - 1e-3 || L.throws > 0 || feel.idle > 5);
  if (!L.darkDigs && !L.benchUp && !toss) pale ? (didHint('H1'), giveHint('H1b')) : giveHint('H1');
  else didHint('H1'), didHint('H1b');
  if (toss) didHint('H1'), didHint('H1b'), giveHint('H2');
  else didHint('H2');
  // he has only ever poured: later it is said twice more, when his back is full and the ship in reach
  if (L.benchUp && !L.hits && !L.autos && full() && dist() > N.home + 3 && dist() <= V('throw') && !bench.open) feel.h2 <= 0 && giveHint('H2b');
  else didHint('H2b');
  // the first full basket of someone who has neither poured nor hit yet
  if (L.benchUp && full() && L.given < 1 && !L.hits && !bench.open && !S.carry) giveHint('give');
  else didHint('give');
  if (hint.id === 'H4' && comb.darkT > 1.2) didHint('H4');
  if (hint.id === 'H6' && hand.t > 0.6 && hand.down) didHint('H6');
  if (L.hits && (L.shorts || L.wides) && lying().some((b) => Math.hypot(b.p.x - B.pos.x, b.p.z - B.pos.z) < 15)) giveHint('H7');
  if (L.hand > 0) didHint('H7');
  feel.h8 = bench.lit && L.benchUp && !L.used ? feel.h8 + rdt : 0;
  if (feel.h8 > 40) giveHint('H8');
  if (bench.open) didHint('H8');
  const m = mark();
  setGoal(nextStep(m));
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
  wait.length = words.length = 0;
  calm = 0;
  giving = false;
  walk.key = '';
  for (const k in used) delete used[k];
  Object.assign(feel, { full: 0, home: 0, thin: 0, slim: 0, h2: 0, h8: 0 });
  Object.assign(hint, { id: '', t: 0, gone: 0 });
}
export { benchAt, benchDist, partsLeft };
