// The workbench as a thing in the game: where it can be used, and opening and closing its page. What it sells is
// game/tools.ts, how it looks world/bench.ts, its page ui/bench-menu.ts. [frame of step 3: the owner of the bench builds on
// this; the exported names are the contract]
import { BENCH } from '../config/tools';
import { B } from '../actors/bolt';
import { joy, keys, standStill } from '../input/controls';
import { renderGoal } from '../ui/hud';
import { hideBenchPage, showBenchPage, stepBenchPage } from '../ui/bench-menu';
import { showBench } from '../world/bench';
import { canGather, leadStep, occupied } from './gather';
import { G, S } from './state';
import { benchClosed, benchOpened, benchStage, onTools, raiseBench } from './tools';

/** open: its page is on the screen. Bolt stands still, and the action button only hands in sand (interact.ts). */
export const bench = { open: false };
/** free: the stick was let go since it opened, and only then does walking close it; lead, stage: as last shown. */
const run = { free: false, lead: '', stage: '' };
function show(built: boolean): void {
  run.stage = benchStage();
  showBench(benchStage(), built);
}

/** m from its middle. */
const away = (): number => Math.hypot(B.pos.x - BENCH.at[0], B.pos.z - BENCH.at[1]);
/** What the action button does with it where he stands. */
export function benchHere(): 'raise' | 'open' | null {
  if (!canGather() || away() > BENCH.openR) return null;
  const s = benchStage();
  return s === 'up' ? 'open' : s === 'ready' ? 'raise' : null;
}
/** He is busy at the bench or right before it: the signal of puzzle 2 rests (p2-signal.ts). */
export const atBench = (): boolean => bench.open || benchHere() !== null;

/** The action button was tapped there. */
export function pressBench(): void {
  const h = benchHere();
  if (h === 'raise') raiseBench();
  else if (h === 'open') openBench();
}
export function openBench(): void {
  if (bench.open || benchStage() !== 'up' || S.phase !== 'play') return;
  bench.open = true;
  run.free = false;
  benchOpened();
  showBenchPage();
}
export function closeBench(): void {
  if (!bench.open) return;
  bench.open = false;
  hideBenchPage();
  benchClosed();
}

const pushing = (): boolean => Math.hypot(joy.x, joy.y) > 0.3 || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => keys.has(k));
/** Once a frame, before the interactions. */
export function stepBench(rdt: number): void {
  // the first part is on the ship, or enough iron in it
  if (benchStage() !== run.stage) show(false);
  const lead = leadStep() ?? '';
  if (lead !== run.lead) {
    run.lead = lead;
    renderGoal();
  }
  if (!bench.open) return;
  if (!pushing()) run.free = true;
  else if (run.free && G.holdKind !== 'give') return closeBench();
  if (S.phase !== 'play' || !canGather()) return closeBench();
  stepBenchPage(rdt);
}
export function initBench(): void {
  occupied.push(() => bench.open);
  standStill.push(() => bench.open);
  onTools('set', () => {
    closeBench();
    show(false);
  });
  onTools('up', () => show(true));
}
