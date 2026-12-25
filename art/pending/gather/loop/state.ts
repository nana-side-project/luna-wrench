// What the player has, and what it may buy next. No scene here.
import { B } from '../actors/bolt';
import { KEYS, LINES, PARTS, PART_ORDER, TIER, type LineKey, type PartKey } from './table';

export interface LogRow { key: string; name: string; t: number; bank: number; paid: number }
const fresh = () => ({
  t: 0, bag: 0, hand: 0, bank: 0, delivered: 0, spent: 0,
  lv: Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<LineKey, number>,
  bought: 0, parts: [] as PartKey[], wish: '' as LineKey | '', picked: false,
  aimOn: true, autoOn: true, benchUp: false, used: false, burns: 0,
  panels: 0, digs: 0, darkDigs: 0, flow: 0, dug: 0, throws: 0, autos: 0, hits: 0, centres: 0, shorts: 0, wides: 0, lumps: 0, given: 0,
  combT: 0, homeT: 0, stillT: 0, benchT: 0, raw: 0, freeT: 0,
  opens: 0, gift: false, done: false, lifted: false, log: [] as LogRow[],
});
export const L = fresh();
export const resetL = (): void => void Object.assign(L, fresh());

/** The present value of a line. */
export const V = (k: LineKey): number => LINES[k].v[L.lv[k]]!;
export const cap = (): number => V('basket');
export const full = (): boolean => L.bag >= cap() - 0.01;
export const dist = (): number => Math.hypot(B.pos.x, B.pos.z);
export const isMax = (k: LineKey): boolean => L.lv[k] >= LINES[k].cost.length;
export const price = (k: LineKey): number => (isMax(k) ? Infinity : LINES[k].cost[L.lv[k]]!);
/** The line is on the bench at all. */
export const opened = (k: LineKey): boolean => L.bought >= (LINES[k].after ?? 0) && (!LINES[k].part || L.parts.includes(LINES[k].part!));
/** The part that must come first, or null. The bench grows with the ship. */
export function gate(k: LineKey): PartKey | null {
  const need = isMax(k) ? 0 : TIER(price(k)) - L.parts.length;
  return need > 0 ? PART_ORDER.filter((p) => !L.parts.includes(p))[need - 1] ?? null : null;
}
/** How many parts are still missing for it (the menu names none of them before it is found). */
export const missing = (k: LineKey): number => (isMax(k) ? 0 : Math.max(0, TIER(price(k)) - L.parts.length));
/** On offer: open, not at its highest, no part missing. */
export const offered = (k: LineKey): boolean => opened(k) && !isMax(k) && !gate(k);
/** A thousandth of a grain either way: the bank is a sum of many small pours. */
export const EPS = 1e-3;
export const canBuy = (k: LineKey): boolean => offered(k) && L.bank >= price(k) - EPS;
export const ready = (): LineKey[] => KEYS.filter(canBuy);
/** Take the price from the bank and raise the level; false when it may not be. Only the bank pays: never what is in the basket or in the air. */
export function buyLine(k: LineKey): boolean {
  if (!canBuy(k)) return false;
  const p = price(k);
  L.bank = Math.max(0, L.bank - p);
  L.spent += p;
  L.lv[k]++;
  if (p > 0) L.bought++;
  L.log.push({ key: k, name: `${LINES[k].name} ${shown(k)}`, t: L.t, bank: L.bank, paid: p });
  retarget();
  return true;
}
/** The level as it is shown. */
export const shown = (k: LineKey): number => L.lv[k] + LINES[k].lv0;
export const shownMax = (k: LineKey): number => LINES[k].cost.length + LINES[k].lv0;
/** The wish: his own choice while it is on offer, else the cheapest thing. */
export function retarget(): void {
  if (L.picked && L.wish && offered(L.wish)) return;
  L.picked = false;
  L.wish = KEYS.filter(offered).sort((a, b) => price(a) - price(b))[0] ?? '';
}
/** Everything is in and at its highest. */
export const complete = (): boolean => L.parts.length === PARTS.length && KEYS.every(isMax);
