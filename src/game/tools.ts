// The tools of the workbench: which levels he has, what may be made, the buying, and the values that follow. Pure: no
// scene, no DOM, no clock. The data is config/tools.ts, the money is game/iron.ts, and what the tools give is written into
// iron.ts's `kit`, where every system reads it each time. The contract between the bench (world/bench.ts, ui/bench-menu.ts,
// actors/bolt-gear.ts), the throwing and raking side, and the save.
import { BENCH, TOOLS, TOOL_IDS, type ToolId, type ToolLevel } from '../config/tools';
import { iron, kit, spend } from './iron';

export interface ToolState {
  /** levels made, 0: none */
  lv: Record<ToolId, number>;
  /** the bench has been put together */
  up: boolean;
  /** how often he has opened it */
  visits: number;
}
const none = (): Record<ToolId, number> => Object.fromEntries(TOOL_IDS.map((k) => [k, 0])) as Record<ToolId, number>;
/** Read it anywhere; only the functions here change it. */
export const tools: ToolState = { lv: none(), up: false, visits: 0 };

/** Where the story stands: the chapter, and how many parts of chapter 1 are on the ship. The game sets `now`. */
export interface Where {
  chapter: number;
  parts: number;
  /** the first iron, in line (game/line.ts): the bench shows the one tool that comes first */
  line?: boolean;
}
export const story = { now: (): Where => ({ chapter: 1, parts: 0 }) };

/* ---------- events ---------- */

export interface ToolEvents {
  /** the wreck has become the bench */
  up: null;
  /** its page was opened (first: of the game), or closed */
  open: { first: boolean };
  close: null;
  /** a level was made and paid for: its effect counts from here on. first: the first of all */
  made: { id: ToolId; lv: number; price: number; first: boolean };
  /** the levels are new (a save, a restart): no answer, only show them */
  set: null;
}
type On = { [K in keyof ToolEvents]: ((e: ToolEvents[K]) => void)[] };
const subs: On = { up: [], open: [], close: [], made: [], set: [] };
/** Listen (once, at boot). What returns takes the listener away again. */
export function onTools<K extends keyof ToolEvents>(k: K, fn: (e: ToolEvents[K]) => void): () => void {
  subs[k].push(fn);
  return () => void subs[k].splice(subs[k].indexOf(fn), 1);
}
function tell<K extends keyof ToolEvents>(k: K, e: ToolEvents[K]): void {
  for (const f of subs[k]) f(e);
}

/* ---------- values ---------- */

/** What a tool gives at a level (now, or the one asked for). */
export const valueOf = (id: ToolId, lv = tools.lv[id]): number => (lv > 0 ? TOOLS[id].levels[Math.min(lv, TOOLS[id].levels.length) - 1]!.v : TOOLS[id].base);
/** Levels made in all. */
export const madeCount = (): number => TOOL_IDS.reduce((n, k) => n + tools.lv[k], 0);
function wear(): void {
  kit.cap = valueOf('basket');
  kit.rake = valueOf('width');
  kit.pull = valueOf('pull');
  kit.reach = valueOf('throw');
  kit.run = valueOf('legs');
  kit.layers = valueOf('teeth');
  kit.aim = valueOf('aim');
  kit.auto = valueOf('auto');
}

/* ---------- the bench ---------- */

/** none: nothing to see of it; wreck: a heap beside the ship; ready: she has iron enough, he may put it together; up: it stands. */
export function benchStage(w: Where = story.now()): 'none' | 'wreck' | 'ready' | 'up' {
  if (tools.up) return 'up';
  return w.parts < 1 ? 'none' : iron.given >= BENCH.raiseAt ? 'ready' : 'wreck';
}
/** He has put it together. False when it is not time, or it stands already. */
export function raiseBench(): boolean {
  if (benchStage() !== 'ready') return false;
  tools.up = true;
  tell('up', null);
  return true;
}
/** The bench's page opens, and closes: called by whoever shows it. */
export function benchOpened(): void {
  tools.visits++;
  tell('open', { first: tools.visits === 1 });
}
export const benchClosed = (): void => tell('close', null);
/** He is led to the bench: until the first tool is made, and never again. */
export const leadToBench = (): boolean => madeCount() === 0;

/* ---------- making ---------- */

const isOpen = (l: ToolLevel, w: Where): boolean => w.chapter >= l.ch && (w.chapter > 1 || w.parts >= l.part) && madeCount() >= (l.made ?? 0);
/** The next level of a tool, or null at its MAX. */
export const nextLevel = (id: ToolId): ToolLevel | null => TOOLS[id].levels[tools.lv[id]] ?? null;

/** can: he may make it now; short: it is open, and `missing` grains are wanting; later: the ship or the story is not so far; max: nothing above it. */
export type OfferState = 'can' | 'short' | 'later' | 'max';
/** One tile of the bench. */
export interface Offer {
  id: ToolId;
  /** the level he has */
  lv: number;
  state: OfferState;
  /** what the next level costs (0 also where there is none), and how many grains the ship lacks for it */
  price: number;
  missing: number;
  /** what he has, and what it would give */
  from: number;
  to: number;
}
function offerOf(id: ToolId, w: Where): Offer {
  const l = nextLevel(id), lv = tools.lv[id], from = valueOf(id);
  if (!l) return { id, lv, state: 'max', price: 0, missing: 0, from, to: from };
  if (!isOpen(l, w)) return { id, lv, state: 'later', price: 0, missing: 0, from, to: from }; // what comes later is not told beforehand
  const missing = Math.max(0, l.price - iron.ship);
  return { id, lv, state: missing ? 'short' : 'can', price: l.price, missing, from, to: l.v };
}
/**
 * What the bench shows, always in the same order. What he has made once stays there. Until the second part is on the ship
 * at most BENCH.tiles of the others, the cheapest that can be made; after that everything he has or could make.
 */
export function offers(w: Where = story.now()): Offer[] {
  if (w.line) return [offerOf(BENCH.first, w)];
  const all = TOOL_IDS.filter((k) => TOOLS[k].ready).map((k) => offerOf(k, w)).filter((o) => o.lv > 0 || o.state !== 'later');
  if (w.chapter > 1 || w.parts >= 2 || all.length <= BENCH.tiles) return all;
  const others = all.filter((o) => !o.lv);
  const rank = (o: Offer): number => (o.state === 'later' ? Infinity : o.price);
  const first = new Set(others.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))).slice(0, BENCH.tiles));
  return all.filter((o) => o.lv || first.has(o));
}
/** Another tool waits for a part that is not on the ship yet: 「船が直ると、作業台に棚が1つ増える」. */
export const shelfToCome = (w: Where = story.now()): boolean => w.chapter === 1 && !w.line && TOOL_IDS.some((k) => TOOLS[k].ready && TOOLS[k].levels.some((l) => l.ch === 1 && l.part > w.parts));
/** Something on the bench can be made with what the ship has. */
export const canMakeAny = (w: Where = story.now()): boolean => tools.up && offers(w).some((o) => o.state === 'can');

/** Make the next level: the ship pays, and it counts at once. False, and nothing changed, when it cannot be. */
export function make(id: ToolId, w: Where = story.now()): boolean {
  if (!tools.up || !TOOLS[id].ready || (w.line && (id !== BENCH.first || tools.lv[id]))) return false;
  const o = offerOf(id, w);
  if (o.state !== 'can' || !spend(o.price)) return false;
  const first = leadToBench();
  if (first) iron.toolAt = iron.given;
  tools.lv[id]++;
  wear();
  tell('made', { id, lv: tools.lv[id], price: o.price, first });
  return true;
}

/* ---------- save (ext.tools) ---------- */

export function resetTools(): void {
  Object.assign(tools, { lv: none(), up: false, visits: 0 });
  wear();
  tell('set', null);
}
/** Raise it when the meaning of a field changes; new fields need no new number. */
export const TOOLS_V = 1;
/** Nothing until there is something to keep. */
export const saveTools = (): Record<string, unknown> | undefined => (tools.up || madeCount() ? { v: TOOLS_V, lv: { ...tools.lv }, up: tools.up, visits: tools.visits } : undefined);
const whole = (v: unknown, most: number): number => (typeof v === 'number' && v > 0 ? Math.min(most, Math.floor(v)) : 0);
/** From a save, before the iron (iron.ts holds his back to what the basket takes). Anything unreadable counts as nothing. */
export function loadTools(v: unknown): void {
  Object.assign(tools, { lv: none(), up: false, visits: 0 });
  if (v && typeof v === 'object') {
    const d = v as Record<string, unknown>, lv = (d.lv && typeof d.lv === 'object' ? d.lv : {}) as Record<string, unknown>;
    for (const k of TOOL_IDS) tools.lv[k] = whole(lv[k], TOOLS[k].levels.length);
    tools.up = d.up === true || madeCount() > 0;
    tools.visits = whole(d.visits, 1e6);
  }
  wear();
  tell('set', null);
}
wear();
