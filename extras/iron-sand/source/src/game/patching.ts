// The plates on the ship as the rules count them: every hand-in that comes to one more closes one (game/line-rules.ts has the
// count, world/ship-plates.ts shows them). Which are on her is kept in the save, with the good hand-ins since the line.
import { PLATE_AT } from '../config/line';
import { closePlate, plates, setPlates } from '../world/ship-plates';
import { isUp, staysLoose } from './plating';
import { iron, kit } from './iron';
import { countBits, fillPlates, plateCount, tearPlates, type Amounts } from './line-rules';
import { S } from './state';
import { madeCount, tools } from './tools';

export const amounts = (): Amounts => ({ given: iron.given, toolAt: iron.toolAt, back: iron.back, up: tools.up, made: madeCount() });
/** The first iron, in line, is still to come or under way: only the tear is mended. */
export const inLine = (): boolean => S.lined === 0;

/** asked: plates the ship has been told of (they fly and seat themselves later); good: hand-ins since the line that brought at least half of what his back holds; settled: how often all of them were put on her at once, which stops those that fly (the tests watch it). */
export const patching = { asked: 0, good: 0, settled: 0 };
const want = (): number => (inLine() ? tearPlates(amounts()) : plateCount(iron.given, patching.good));

/** Something has gone into the ship: as many plates as that makes. */
export function patch(): void {
  for (const n = want(); patching.asked < n; patching.asked++) isUp(closePlate(patching.asked < 4 ? 0 : undefined, staysLoose));
}
/** A hand-in of n grains is over, or a ball of so many has gone in. */
export function gaveOf(n: number): void {
  if (!inLine() && n >= kit.cap * PLATE_AT.good) patching.good++;
  patch();
}
/** Exactly what the amounts say is on her, at once: after a save, or a leap in the story. */
export function settlePlates(bits: number = plates.bits): void {
  const b = fillPlates(bits, want());
  patching.asked = countBits(b);
  patching.settled++;
  setPlates(b);
}
/** A new game. */
export function resetPatching(): void {
  Object.assign(patching, { asked: 0, good: 0 });
  setPlates(0);
}

/* ---------- save (ext.plates) ---------- */
export const savePlates = (): Record<string, unknown> => ({ v: 1, bits: plates.bits, good: patching.good });
/** The bits as they were; settlePlates() makes them right once the rest of the save is there. Anything unreadable counts as none. */
export function loadPlates(v: unknown): void {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  patching.good = typeof d.good === 'number' && d.good > 0 ? Math.min(1e6, Math.floor(d.good)) : 0;
  setPlates(fillPlates(d.bits, 0));
}
