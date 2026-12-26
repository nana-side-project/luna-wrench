// The iron Bolt gathers: how much is on his back and in the ship, scooping it up, pouring it over, and the events in
// between. Pure: no scene, no DOM, no clock of its own. The contract between the side one feels (fx/gather-feel.ts), the
// side that leads (game/interact.ts, game/gather.ts, ui/amounts.ts) and the save. All amounts are whole grains.
// The numbers of his gear are read from `kit` each time, so that the tools of the workbench only have to write there.
import { IRON } from '../config/tuning';

/** What his gear gives. The tools raise these; nothing else may keep a copy. */
export const kit = {
  /** grains his back holds */
  cap: IRON.cap as number,
  /** grains one full scoop of dark sand gives */
  scoop: IRON.scoop as number,
};

export interface IronState {
  /** on his back */
  back: number;
  /** in the ship, to be spent */
  ship: number;
  /** handed in altogether, spent or not (the hull goes by this) */
  given: number;
  /** scooped up altogether */
  dug: number;
  /** scoops that gave something, and hand-ins that did */
  scoops: number;
  pours: number;
  /** parts already fitted when a save from before the gathering was first opened (0: a game that has always known it) */
  old: number;
  /** this game's mark, by which its dug ground is known (world/iron-dug.ts) */
  id: string;
}
const newId = (): string => Math.floor(Math.random() * 0xffffffff).toString(36);
const fresh = (): IronState => ({ back: 0, ship: 0, given: 0, dug: 0, scoops: 0, pours: 0, old: 0, id: newId() });
/** Read it anywhere; only the functions here change it (and later the workbench, through spend()). */
export const iron: IronState = fresh();
export function resetIron(old = 0): void {
  Object.assign(iron, fresh(), { old });
  Object.assign(pour, { on: false, t: 0, whole: 0, out: 0 });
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
  /** he begins to pour `whole` grains */
  pourStart: { whole: number };
  /** n grains ran over just now; k 0..1 of what was there when he began */
  pour: { n: number; k: number };
  /** he stopped: n grains in all, whether it was everything; first hand-in of the game */
  pourEnd: { n: number; all: boolean; first: boolean };
  /** the amounts are new (a save, a restart): no answer, only show them */
  set: null;
}
type On = { [K in keyof IronEvents]: ((e: IronEvents[K]) => void)[] };
const subs: On = { scoop: [], pourStart: [], pour: [], pourEnd: [], set: [] };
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

/* ---------- into the ship ---------- */

/** The hand-in under way. Any amount takes the same time; letting go leaves the rest on his back. */
export const pour = { on: false, t: 0, whole: 0, out: 0 };
/** 0..1 of the whole that has run over after t seconds: nothing while he tips it, then faster and faster. */
export function pourShare(t: number): number {
  const u = Math.max(0, Math.min(1, (t - IRON.pourLead) / (IRON.pourSecs - IRON.pourLead))), a = IRON.pourRush;
  return u >= 1 ? 1 : (Math.exp(a * u) - 1) / (Math.exp(a) - 1);
}
/** False when there is nothing to hand in. */
export function beginPour(): boolean {
  if (pour.on) return true;
  if (iron.back < 1) return false;
  Object.assign(pour, { on: true, t: 0, whole: iron.back, out: 0 });
  tellIron('pourStart', { whole: pour.whole });
  return true;
}
/** One step of it; returns the grains that ran over. It ends by itself with the last one. */
export function stepPour(dt: number): number {
  if (!pour.on) return 0;
  pour.t += dt;
  const n = Math.max(0, Math.min(iron.back, Math.floor(pour.whole * pourShare(pour.t) + 1e-9) - pour.out));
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

/** Take a price from the ship; false (and nothing changed) when there is not enough. For the workbench. */
export function spend(price: number): boolean {
  if (!(price >= 0) || iron.ship < price) return false;
  iron.ship -= price;
  return true;
}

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
    for (const k of ['ship', 'dug', 'scoops', 'pours'] as const) iron[k] = grains(d[k]);
    iron.back = Math.min(kit.cap, grains(d.back));
    iron.given = Math.max(iron.ship, grains(d.given));
    if (typeof d.old === 'number') iron.old = Math.min(4, grains(d.old));
    if (typeof d.id === 'string' && d.id) iron.id = d.id.slice(0, 16);
  }
  tellIron('set', null);
}
