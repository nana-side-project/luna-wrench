// The dark floor of the south crater, before chapter 2 is there to lead to it: `?try=dark`, or `<html data-try="dark">` in a
// page made for it (a single file is opened without an address of its own), puts the visit behind the start button
// (chapters/ch2/dark/), and keeps the player's own save out of it. The hooks below set the place by hand for pictures and tests.
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { OP, S } from '../game/state';
import { setSun } from '../world/sky';
import { heightAt } from '../world/terrain';
import { F } from '../world/dark/plan';
import { DARK_TAU, dark, darkSet, enterDark, leaveDark } from '../world/dark/set';
import { U } from '../world/dark/shade';
import { registerDark, visit } from '../chapters/ch2/dark/visit';
import { continueGame } from '../game/flow';
import { entry } from '../game/entry';
import { CH, puzzleState } from '../game/chapters';
import { emptySave, useStorage } from '../game/save';
import { START } from '../world/dark/plan';
import { addHooks } from './hooks';

/** The trial keeps what it saves under a name of its own, so the player's game is as it was afterwards. */
const asked = (): boolean =>
  typeof location !== 'undefined' && (new URLSearchParams(location.search).get('try') === 'dark' || document.documentElement.dataset.try === 'dark');
if (asked()) {
  const own = (k: string): string => 'try-dark:' + k;
  try {
    const l = localStorage;
    useStorage({ getItem: (k) => l.getItem(own(k)), setItem: (k, v) => l.setItem(own(k), v), removeItem: (k) => l.removeItem(own(k)) });
  } catch {
    useStorage(null);
  }
  registerDark();
  entry.play = () => continueGame({ ...emptySave(), chapter: 2, bolt: { x: START.x, z: START.z, face: START.face } });
}

addHooks({
  /** Go there (or back with null) and change anything of `dark`. */
  dark: (o: Partial<typeof dark> | null = {}) => {
    if (!o) return leaveDark();
    setSun(DARK_TAU);
    enterDark();
    return Object.assign(dark, o);
  },
  /** Stand at L(u, v), look along yaw. */
  darkAt: (u: number, v: number, face = 0, yaw?: number) => {
    const p = F.L(u, v);
    B.pos.set(p.x, heightAt(p.x, p.z), p.z);
    B.vel.set(0, 0, 0);
    B.face = face;
    B.lie = B.lieTarget = 0;
    cam.fp = OP.lock = false;
    if (yaw !== undefined) cam.yaw = yaw;
    OP.snap = true;
    return { x: p.x, y: B.pos.y, z: p.z, phase: S.phase };
  },
  darkU: (o: Record<string, number[] | number>) => {
    for (const [k, v] of Object.entries(o)) {
      const u = (U as unknown as Record<string, { value: { fromArray(a: number[]): void } | number }>)[k]!;
      if (typeof v === 'number') u.value = v;
      else (u.value as { fromArray(a: number[]): void }).fromArray(v);
    }
  },
  darkSet: () => darkSet(),
  /** How far the visit has come. */
  visit: () => ({ ...visit.run, chapter: CH.current, plates: visit.run.plates, state: [puzzleState('c2-reflectors'), puzzleState('c2-mirrors')], deed: visit.deed(), goal: visit.goal(), turn: { ...dark.turn }, on: [...dark.on], front: [...dark.front], won: dark.won, ice: dark.ice, up: dark.up, lamp: dark.lamp }),
  visitDo: (what: 'finale' | 'face' | 'lift') => void visit[what](),
});
