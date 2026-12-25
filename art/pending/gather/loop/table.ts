// Every number of the gathering loop, in one place. Values from loop2/spec2.md; loop2/sim.mjs is the model behind them.
export const N = {
  home: 7, benchPour: 3.5, // m: this near the rocket / the bench the arm hands the sand in as he passes (level 1 of its line)
  giveR: 6.4, give: 1, // m: from here he hands in by hand; s for a whole basket, whatever its size
  reach: 6.5, // m: a carried part is fitted from here
  noComb: 5, // m: nothing to comb this close to the ship
  radius: 88, // m: end of the test area
  dark: 2.4, plain: 0.15, blastR: 45, // grains per m2 of the top layer
  digYield: 4, digTimes: 3, digEmpty: 1, digPeriod: 0.45, install: 0.8, ringAt: 0.1,
  lumpEvery: 40, lumpShare: 0.3, // s of combing between buried lumps; share of the basket one pays
  pour: 0.6, g: 1.62,
  giveAfter: 40, // s without a dig: the next scoop fills 12 grains
  burn: 3, burnShare: 0.3, freeCombAfter: 20,
  // throwing
  tap: 0.22, windup: 0.2, letGo: 0.24, throwEnd: 0.6, hull: 2.8, catch: 4.5, centreM: 1.2, centreDeg: 3, centrePay: 1.3,
  touch: 1.6, magnet: 12, rollWait: 1.5, roll: 1.2, lying: 12, fly: (d: number): number => 2.6 + 0.03 * d,
  turn: 1.6, turnFine: 0.5, fineDeg: 10,
  // the bench
  bench: [5.5, -6.1] as const, benchR: 2.6, pileBuild: 1.6, build: 1.9, buildNext: 1.0, camEase: 0.35,
} as const;
/** Grain factor by distance from the ship. */
export const far = (d: number): number => 1 + 0.8 * Math.max(0, Math.min(1, (d - 12) / 40));
/** Cumulated layers by level of the teeth (1..4): dark soil, plain soil. */
export const DARK_C = [0, 1, 2, 3.4, 5.4], PLAIN_C = [0, 1, 3.5, 9, 18];
/** The dark streaks the landing jet laid bare: bearing (atan2(z, x)) and length. */
export const RAYS: readonly [number, number][] = [[0.1, 58], [0.83, 44], [1.52, 66], [2.4, 48], [3.1, 60], [3.98, 42], [4.71, 70], [5.45, 50]];
/** Half width of a streak, d metres out. */
export const rayHalf = (d: number, len: number): number => (d > len ? 0 : (0.8 + 1.5 * Math.min(1, d / 34)) * Math.min(1, (len - d) / 10 + 0.25));
/** Where old iron meteorites fell: x, z, radius. */
export const PATCHES: readonly [number, number, number][] = [[34, -44, 7], [-40, -30, 6], [-30, 46, 7], [42, 24, 6], [8, -74, 8], [-72, -30, 8], [2, 70, 9], [72, -8, 8], [-52, -56, 8], [48, 58, 8]];
/** The k-th hull panel (1..24) closes when this many grains were delivered in all. */
export const PANEL = (k: number): number => 12 + 90 * (k - 1) ** 2;
export const PANELS = 24;

export type PartKey = 'pump' | 'antenna' | 'nav' | 'igniter';
/** at: world x, z. after / grains: Mira finds it once this many tools were paid for, or this much was delivered.
 * clue: what Bolt calls it when he is near: no more than Mira has said. */
export const PARTS: readonly { key: PartKey; name: string; at: readonly [number, number]; after: number; grains: number; clue: string }[] = [
  { key: 'pump', name: '燃料ポンプ', at: [27, 42], after: 3, grains: 700, clue: '外れた部品' },
  { key: 'antenna', name: 'アンテナ', at: [-46, 14], after: 6, grains: 2600, clue: '音のする部品' },
  { key: 'nav', name: 'ナビコア', at: [-15, -48], after: 9, grains: 5200, clue: '返事をした部品' },
  { key: 'igniter', name: 'イグナイター', at: [46, 8], after: 13, grains: 7000, clue: '最後の部品' },
];
export const PART_ORDER: readonly PartKey[] = PARTS.map((p) => p.key);
/** The bench grows with the ship: a tool this dear needs this many parts installed. */
export const TIER = (price: number): number => (price >= 6000 ? 4 : price >= 4000 ? 3 : price >= 2000 ? 2 : 0);

export type LineKey = 'width' | 'basket' | 'throw' | 'legs' | 'teeth' | 'pull' | 'aim' | 'auto';
export interface Line {
  name: string;
  cost: readonly number[];
  /** v[n]: the value after n purchases; v[0] is what he has before the first. */
  v: readonly number[];
  /** Opens after so many paid purchases, or with a part. */
  after?: number;
  part?: PartKey;
  /** The level shown before the first purchase. */
  lv0: 0 | 1;
  /** What the next purchase is for, as a step to take. */
  goal: string;
  say: (now: number, next: number, bought: number) => string;
  /** What he has, short and large: shown while it is being built. */
  has: (v: number) => string;
}
const m1 = (x: number): string => x.toFixed(1), th = (x: number): string => x.toLocaleString('en-US');
export const LINES: Record<LineKey, Line> = {
  width: { name: 'はば', goal: 'はばを広げる', cost: [12, 260, 1200, 4200, 9000], v: [0, 0.8, 1.3, 2.1, 3.4, 5.4], lv0: 0, say: (a, b) => (a ? `${m1(a)} → ${m1(b)}m` : `はば ${m1(b)}m`), has: (v) => `${m1(v)}m` },
  basket: { name: 'かご', goal: 'かごを大きくする', cost: [90, 520, 2200, 7500], v: [40, 100, 260, 700, 1900], after: 1, lv0: 1, say: (a, b) => `${th(a)} → ${th(b)}つぶ`, has: (v) => `${th(v)}つぶ` },
  throw: { name: '投げる', goal: 'もっと遠くへ投げる', cost: [150, 700, 2100, 6500], v: [14, 22, 34, 50, 70], after: 1, lv0: 1, say: (a, b) => `とどく ${a} → ${b}m`, has: (v) => `${v}m` },
  legs: { name: 'あし', goal: 'あしを速くする', cost: [340, 1300, 4200], v: [1, 1.1, 1.21, 1.34], after: 3, lv0: 1, say: (a, b) => `はやさ ＋${Math.round((b / a - 1) * 100)}%`, has: (v) => `＋${Math.round((v - 1) * 100)}%` },
  teeth: { name: '歯', goal: '歯を強くする', cost: [600, 2300, 8000], v: [1, 2, 3, 4], after: 3, lv0: 1, say: (a, b) => `下の砂も ${a} → ${b}だん`, has: (v) => `${v}だん` },
  pull: { name: '引きよせ', goal: '引きよせを強くする', cost: [0, 1100, 3400, 9500], v: [0, 0.5, 1, 1.6, 2.4], part: 'pump', lv0: 0, say: (a, b) => (a ? `両わき ${m1(a)} → ${m1(b)}m` : `両わき ${m1(b)}m`), has: (v) => `${m1(v)}m` },
  aim: { name: 'ねらい', goal: 'ねらいを強くする', cost: [0, 1500, 4200], v: [0, 12, 30, 180], part: 'antenna', lv0: 0, say: (_a, b) => (b > 90 ? 'どこを向いても入る' : b > 20 ? 'だいぶずれても入る' : '少しずれても入る'), has: (v) => (v > 90 ? 'どこでも' : v > 20 ? 'だいぶ' : '少し') },
  auto: { name: 'じどう渡し', goal: 'じどう渡しを強くする', cost: [0, 2800, 6200], v: [0, 0, 0.7, 1], part: 'nav', lv0: 0, say: (_a, b) => (b >= 1 ? 'とどく所は、全部' : b > 0 ? '遠くから、投げる' : '通るだけで、わたす'), has: (v) => (v >= 1 ? '全部' : v > 0 ? '遠くから' : '通るだけ') },
};
/** Seconds between a full basket and the arm's throw, by level (the first level only hands in when he passes the ship). */
export const AUTO_WAIT = [0, 0, 1.2, 0];
/** The order on the pegs, in the menu, and on Yui's table. */
export const KEYS = Object.keys(LINES) as LineKey[];
export const BUYS = KEYS.reduce((s, k) => s + LINES[k].cost.length, 0);
/** loop2/sim-out.txt: time of all MAX (s), average of six runs. */
export const SIM: Record<string, Record<'slow' | 'normal' | 'quick', number>> = {
  balanced: { slow: 1538, normal: 1127, quick: 913 }, width: { slow: 1560, normal: 1142, quick: 930 }, basket: { slow: 1482, normal: 1075, quick: 910 },
  throw: { slow: 1790, normal: 1322, quick: 1097 }, teeth: { slow: 1371, normal: 1030, quick: 829 }, legs: { slow: 1673, normal: 1232, quick: 992 }, random: { slow: 1899, normal: 1229, quick: 1058 },
};
