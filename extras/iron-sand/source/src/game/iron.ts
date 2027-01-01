// The iron Bolt gathers: how much is on his back and in the ship, scooping it up, pouring it over, and the events in
// between. Pure: no scene, no DOM, no clock of its own. The contract between the side one feels (fx/gather-feel.ts), the
// side that leads (game/interact.ts, game/gather.ts, ui/amounts.ts) and the save. All amounts are whole grains.
// The numbers of his gear are read from `kit` each time; the tools of the workbench (game/tools.ts) write them there.
import { TOOLS } from '../config/tools';
import { IRON } from '../config/tuning';

/** What his gear gives. The tools raise these; nothing else may keep a copy. */
export const kit = {
  /** grains his back holds */
  cap: IRON.cap as number,
  /** grains one full scoop of dark sand gives */
  scoop: IRON.scoop as number,
  /* from here on game/tools.ts writes them, from config/tools.ts */
  /** m: how wide his rake combs (0: he has none), and m on each side of it from which the grains come along */
  rake: 0,
  pull: 0,
  /** layers of dark sand the rake reaches */
  layers: 1,
  /** m a ball of sand flies, and degrees beside the ship it may point and still go in */
  reach: 0,
  aim: 0,
  /** times his speed on foot, and how sand goes over by itself (0: not at all; config/tools.ts) */
  run: 1,
  auto: 0,
};

export interface IronState {
  /** on his back */
  back: number;
  /** thrown and not in the ship: in the air, lying about, or as a ball in his hand */
  out: number;
  /** in the ship, to be spent */
  ship: number;
  /** handed in altogether, spent or not (the hull goes by this) */
  given: number;
  /** scooped up altogether */
  dug: number;
  /** scoops that gave something, and hand-ins that did */
  scoops: number;
  pours: number;
  /** balls that went into the ship */
  hits: number;
  /** balls that came down short of it and stayed there */
  shorts: number;
  /** `given` when the first tool was made (game/line-rules.ts) */
  toolAt: number;
  /** parts already fitted when a save from before the gathering was first opened (0: a game that has always known it) */
  old: number;
  /** this game's mark, by which its dug ground is known (world/iron-dug.ts) */
  id: string;
}
const newId = (): string => Math.floor(Math.random() * 0xffffffff).toString(36);
const fresh = (): IronState => ({ back: 0, out: 0, ship: 0, given: 0, dug: 0, scoops: 0, pours: 0, hits: 0, shorts: 0, toolAt: 0, old: 0, id: newId() });
/** Read it anywhere; only the functions here change it (and later the workbench, through spend()). */
export const iron: IronState = fresh();
export function resetIron(old = 0): void {
  Object.assign(iron, fresh(), { old });
  Object.assign(pour, { on: false, t: 0, secs: 1, whole: 0, out: 0 });
  tellIron('set', null);
}

export const room = (): number => Math.max(0, kit.cap - iron.back);
export const isFull = (): boolean => room() < 1;
/** The amounts are shown from the first scoop on. */
export const known = (): boolean => iron.dug > 0 || iron.back > 0 || iron.given > 0;

/* ---------- events ---------- */

export interface IronEvents {
  /** a scoop in dark sand came up: got grains (0: this place is empty, or full: no room for them); first of the game */
  scoop: { x: number; z: number; got: number; full: boolean; first: boolean };
  /** the rake brought n grains up at (x, z), several times a second; first iron of the game */
  comb: { x: number; z: number; n: number; first: boolean };
  /** he begins to pour `whole` grains */
  pourStart: { whole: number };
  /** n grains ran over just now; k 0..1 of what was there when he began */
  pour: { n: number; k: number };
  /** he stopped: n grains in all, whether it was everything; first hand-in of the game */
  pourEnd: { n: number; all: boolean; first: boolean };
  /** n grains left his back as a ball */
  toss: { n: number };
  /** a ball of n grains went into the ship, which made n + extra of them; first ball of the game that did */
  land: { n: number; extra: number; first: boolean };
  /** a ball came down short of the ship and stays there; first of the game */
  short: { first: boolean };
  /** he has picked n grains of a ball up again, onto his back */
  back: { n: number };
  /** the amounts are new (a save, a restart): no answer, only show them */
  set: null;
}
type On = { [K in keyof IronEvents]: ((e: IronEvents[K]) => void)[] };
const subs: On = { scoop: [], comb: [], pourStart: [], pour: [], pourEnd: [], toss: [], land: [], short: [], back: [], set: [] };
/** Listen (once, at boot). What returns takes the listener away again. */
export function onIron<K extends keyof IronEvents>(k: K, fn: (e: IronEvents[K]) => void): () => void {
  subs[k].push(fn);
  return () => void subs[k].splice(subs[k].indexOf(fn), 1);
}
export function tellIron<K extends keyof IronEvents>(k: K, e: IronEvents[K]): void {
  for (const f of subs[k]) f(e);
}

/* ---------- up on his back ---------- */

/** `want` grains came out of the ground at (x, z): as many as there is room for go on his back. Returns how many. */
export function takeUp(want: number, x: number, z: number): number {
  const had = known(), full = isFull(), got = Math.min(room(), Math.max(0, Math.floor(want)));
  iron.back += got;
  iron.dug += got;
  if (got) iron.scoops++;
  tellIron('scoop', { x, z, got, full, first: got > 0 && !had });
  return got;
}

/** n whole grains came up under the rake at (x, z): as many as there is room for. Returns how many. */
export function combUp(n: number, x: number, z: number): number {
  const had = known(), got = Math.min(room(), Math.max(0, Math.floor(n)));
  if (!got) return 0;
  iron.back += got;
  iron.dug += got;
  tellIron('comb', { x, z, n: got, first: !had });
  return got;
}

/** The rake brings parts of a grain at a time: what is not a whole one yet. */
let part = 0;
/** Grains (and parts of one) the rake may still bring until his back is full. */
export const siftRoom = (): number => room() - part;
/** The rake brought n grains, or a part of one, up at (x, z). */
export function sift(n: number, x: number, z: number): void {
  part += n;
  const whole = Math.floor(part + 1e-6); // ten tenths are one, also for a computer
  if (whole) part = Math.max(0, part - combUp(whole, x, z));
  if (isFull()) part = 0;
}
onIron('set', () => (part = 0));

/* ---------- into the ship ---------- */

/** The hand-in under way: `whole` grains in `secs` (game/holds.ts); letting go leaves the rest on his back. */
export const pour = { on: false, t: 0, secs: 1, whole: 0, out: 0 };
/** 0..1 of the whole that has run over after t of secs seconds: nothing while he tips it, then faster and faster. */
export function pourShare(t: number, secs: number): number {
  const u = Math.max(0, Math.min(1, (t - IRON.pourLead) / (secs - IRON.pourLead))), a = IRON.pourRush;
  return u >= 1 ? 1 : (Math.exp(a * u) - 1) / (Math.exp(a) - 1);
}
/** secs: how long it takes; most: it ends by itself after so many grains. False when there is nothing to hand in. */
export function beginPour(secs = 1, most = Infinity): boolean {
  if (pour.on) return true;
  if (iron.back < 1) return false;
  Object.assign(pour, { on: true, t: 0, secs, whole: Math.min(iron.back, Math.max(1, most)), out: 0 });
  tellIron('pourStart', { whole: pour.whole });
  return true;
}
/** One step of it; returns the grains that ran over. It ends by itself with the last one. */
export function stepPour(dt: number): number {
  if (!pour.on) return 0;
  pour.t += dt;
  const n = Math.max(0, Math.min(iron.back, Math.floor(pour.whole * pourShare(pour.t, pour.secs) + 1e-9) - pour.out));
  if (n) {
    pour.out += n;
    iron.back -= n;
    iron.ship += n;
    iron.given += n;
    tellIron('pour', { n, k: pour.out / pour.whole });
  }
  if (iron.back < 1 || pour.out >= pour.whole) endPour();
  return n;
}
/** He let go, or there is nothing left. */
export function endPour(): void {
  if (!pour.on) return;
  pour.on = false;
  const n = pour.out, first = n > 0 && iron.pours === 0;
  if (n) iron.pours++;
  tellIron('pourEnd', { n, all: n >= pour.whole, first });
}

/* ---------- through the air ---------- */
// What is thrown stays his until it is in the ship: iron.out holds it, so that nothing is ever lost. Where the balls are
// is the business of whoever throws them; each keeps its own number of grains.

/** All that is on his back becomes one ball; returns its grains (0: there is nothing, or he is pouring). */
export function toss(): number {
  const n = pour.on ? 0 : iron.back;
  if (!n) return 0;
  iron.back = 0;
  iron.out += n;
  tellIron('toss', { n });
  return n;
}
/** A ball of n grains went into the ship; extra: the ship's thanks for the middle. */
export function land(n: number, extra = 0): void {
  const k = Math.min(iron.out, Math.max(0, Math.floor(n))), more = k ? Math.max(0, Math.floor(extra)) : 0;
  if (!k) return;
  iron.out -= k;
  iron.ship += k + more;
  iron.given += k + more;
  tellIron('land', { n: k, extra: more, first: iron.hits++ === 0 });
}
/** A ball came down short of the ship and stays there. */
export const fellShort = (): void => tellIron('short', { first: iron.shorts++ === 0 });
/** He picks up a ball of n grains: as many as there is room for go on his back. Returns how many; the rest stays a ball. */
export function pickUp(n: number): number {
  const k = Math.min(iron.out, room(), Math.max(0, Math.floor(n)));
  if (!k) return 0;
  iron.out -= k;
  iron.back += k;
  tellIron('back', { n: k });
  return k;
}

/** Take a price from the ship; false (and nothing changed) when there is not enough. For the workbench. */
export function spend(price: number): boolean {
  if (!(price >= 0) || iron.ship < price) return false;
  iron.ship -= price;
  return true;
}

/** He has made nothing yet, so all he ever handed in is still in the ship. */
export const notSpent = (): void => void (iron.ship = iron.given);

/* ---------- save (ext.iron) ---------- */

/** Raise it when the meaning of a field changes; new fields need no new number. */
export const IRON_V = 1;
export const saveIron = (): Record<string, unknown> => ({ v: IRON_V, ...iron });
const grains = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e9, Math.floor(v)) : 0);
/** From a save. Anything unreadable counts as nothing; there is never more on his back than it holds. */
export function loadIron(v: unknown): void {
  resetIron(iron.old); // known before (flow.ts, from the snapshot), and not lost with a damaged entry
  if (v && typeof v === 'object') {
    const d = v as Record<string, unknown>;
    for (const k of ['ship', 'dug', 'scoops', 'pours', 'hits', 'shorts', 'toolAt'] as const) iron[k] = grains(d[k]);
    const back = grains(d.back);
    iron.back = Math.min(kit.cap, back);
    iron.given = Math.max(iron.ship, grains(d.given));
    // what was still on its way when he left has reached her meanwhile, and so has what his back no longer holds (the tools
    // could not be read); more than any basket holds was never sand
    const out = grains(d.out) + (back <= TOOLS.basket.levels.at(-1)!.v ? back - iron.back : 0);
    iron.ship += out;
    iron.given += out;
    if (typeof d.old === 'number') iron.old = Math.min(4, grains(d.old));
    if (typeof d.id === 'string' && d.id) iron.id = d.id.slice(0, 16);
  }
  tellIron('set', null);
}
