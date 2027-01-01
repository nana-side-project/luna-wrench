// Puzzle 2 of the south: which of the old trails is his own way out. Nobody tells him; the ground does. Where he goes along the prints of
// the way out with the groove beside them, each second step that falls into a print is a note, and the groove is a low string. On the way
// back's prints the notes come unevenly and there is no string; on the wheels there is nothing. Docs: ch2-parts/south.md 6.
import type * as THREE from 'three';
import { haulTone } from '../../../audio/cues/south';
import { pianoNotes } from '../../../audio/music';
import { B } from '../../../actors/bolt';
import { TRAIL } from '../../../config/relay';
import { smooth } from '../../../core/math';
import { progress, solve } from '../../../game/chapters';
import { reduced } from '../../../game/state';
import { steering } from '../../../input/controls';
import { sayLine } from '../../../ui/mira-voice';
import { PROPS } from '../../../areas/south';
import { oldFit, onFitStep, type Fit } from '../../../world/old-fit';
import { rowWays } from '../../../world/valley-rows';
import { heightAt } from '../../../world/terrain';
import { kept, SPOT_ORDER, type Spot } from './kept';
import { TRAIL_HELP } from './lines';

export const KEY = 'c2-trail';
/** What his boots feel. A test may put its own in its place. */
export const feel = { now: (): Fit => oldFit.now };
const run = { on: false, tone: 0, steps: 0, look: -1, looked: false, trench: 0, jumpSaid: false, down: 0, outSaid: false, wait: 0, held: 0, away: 0 };
export const trail = run;

/** The way out through the valley, a point each 0.1 m, with how far along it is. */
interface Dot { x: number; z: number; s: number }
let dots: Dot[] | null = null;
const wayOut = (): Dot[] => {
  if (dots) return dots;
  dots = [];
  let s = 0;
  for (const w of rowWays('out')) w.forEach((p, i) => {
    if (i) s += Math.hypot(p.x - w[i - 1]!.x, p.z - w[i - 1]!.z);
    if (p.z > 120 && i % 5 === 0) dots!.push({ x: p.x, z: p.z, s });
  });
  const s0 = dots[0]?.s ?? 0;
  for (const d of dots) d.s -= s0;
  return dots;
};
/** How far along the way out he is (m from the mouth), and how far beside it. */
export function along(x: number, z: number): { s: number; off: number } {
  let s = 0, off = 1e9;
  for (const p of wayOut()) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < off) ((off = d), (s = p.s));
  }
  return { s, off };
}
/** A place on the way out, so far along (m). */
const placeAt = (s: number): Dot => wayOut().find((p) => p.s >= s) ?? wayOut()[wayOut().length - 1]!;

/** The two ways that lead nowhere: while he tries them nobody tells him anything. */
export const onARound = (x: number, z: number): boolean => (x > -3 && z > 145 && z < 160) || Math.hypot(x - PROPS.strayStone.x, z - PROPS.strayStone.z) < 6.5;

/** Where on the way through the valley he is: at the fork, in the dark, before the trench, down in it, behind it. */
export type TrailPlace = 'fork' | 'dark' | 'edge' | 'down' | 'over';
export function trailPlace(x: number, z: number, feet: number): TrailPlace {
  const lip = Math.min(heightAt(x, -TRAIL.trench - 0.5), heightAt(x, -TRAIL.over + 0.5));
  if (z > -TRAIL.trench && z < -TRAIL.over && feet < lip - 0.6 && heightAt(x, z) < lip - 0.6) return 'down';
  return z > (TRAIL.trench + TRAIL.over) / -2 ? 'over' : z > 184 ? 'edge' : z > -TRAIL.slit ? 'dark' : 'fork';
}
const here = (): TrailPlace => trailPlace(B.pos.x, B.pos.z, B.pos.y);
/** What she answers when she is asked: true for where he stands. Only at the fork is there something to find out, step by step. */
export const trailHelp = (step: 0 | 1 | 2): string => {
  const h = TRAIL_HELP, at = { dark: h.dark, edge: h.jump, down: h.out, over: h.on }, p = here();
  return p === 'fork' ? [h.which, h.stone, h.dark][step]! : at[p];
};

/** Along the groove the notes climb and come home again, one for every second step; on the way back they are few and low, and come unevenly. */
const OUT = ['D4', 'A4', 'B4', 'F#4', 'A4', 'D5', 'B4', 'A4', 'E4', 'F#4', 'A4', 'D4'], BACK = ['B3', 'D4', 'B3', 'A3'];
function fits(f: Fit, nth: number): void {
  if (!run.on || f.row === null || f.row === 'rover3' || B.pos.z < 124) return;
  run.steps++;
  if (f.row === 'out') {
    if (nth % 2) pianoNotes(`0 ${OUT[((nth - 1) / 2) % OUT.length]}.${32 + (nth % 4)}`);
  } else if ([0, 2, 3, 6].includes(run.steps % 7)) pianoNotes(`0 ${BACK[run.steps % BACK.length]}.25`);
}
export function beginTrail(): void {
  Object.assign(run, { on: true, tone: 0, steps: 0, look: -1, looked: kept.spot !== 'hill' && kept.spot !== 'mouth', trench: 0, jumpSaid: false, down: 0, outSaid: false, wait: 0, held: 0, away: 0 });
  if (!onFitStep.includes(fits)) onFitStep.push(fits);
}
export function endTrail(): void {
  run.on = false;
  run.look = -1;
  const i = onFitStep.indexOf(fits);
  if (i >= 0) onFitStep.splice(i, 1);
  if (run.tone) haulTone(0, 0.4);
  run.tone = 0;
}

/** 0..1: the camera has gone down to the groove. */
const low = (): number => (run.look < 0 ? 0 : smooth(0, 0.45, run.look) * smooth(1.95, 1.4, run.look));
export function stepTrail(rdt: number): void {
  if (!run.on) return;
  const f = feel.now(), z = B.pos.z, x = B.pos.x;
  // ---- the string: as long as he goes along the groove
  run.away = f.groove < TRAIL.string && B.moveAmt > 0.12 ? 0 : run.away + rdt;
  const tone = run.away < 0.35 && z > 124 ? 1 : 0;
  if (tone !== run.tone) haulTone((run.tone = tone), tone ? 0.9 : 1.6);
  // ---- how far he is
  if (z > 124) {
    const w = along(x, z);
    if (w.off < 5 && w.s > kept.far + 8) {
      kept.far = w.s;
      progress(KEY);
    }
    const reached: Spot = z > -TRAIL.slow - 2 ? 'rim' : z > -TRAIL.over + 0.3 ? 'over' : z > 186 ? 'trench' : z > -TRAIL.slit ? 'slit' : z > 129 ? 'mouth' : 'hill';
    if (B.ground && SPOT_ORDER.indexOf(reached) > SPOT_ORDER.indexOf(kept.spot)) {
      kept.spot = reached;
      progress(KEY);
    }
    // six metres into the dark: the groove shines in his lamp, and the view goes down to it for a moment
    if (!run.looked && w.off < 2.2 && z > -TRAIL.slit + 4 && z < 172) {
      run.looked = true;
      run.look = reduced() ? -1 : 0;
    }
  }
  if (run.look >= 0 && (run.look += rdt) > 1.95) run.look = -1;
  // ---- before the trench, and down in it
  const where = trailPlace(x, z, B.pos.y);
  if (!run.jumpSaid && where === 'edge' && (run.trench += rdt) > TRAIL.jumpHint) {
    run.jumpSaid = true;
    void sayLine({ text: TRAIL_HELP.jump, prio: 'hint', fits: () => run.on && here() === 'edge' });
  }
  run.down = where === 'down' ? run.down + rdt : 0;
  if (!run.outSaid && run.down > TRAIL.outHint) {
    run.outSaid = true;
    void sayLine({ text: TRAIL_HELP.out, prio: 'hint', fits: () => run.on && here() === 'down' });
  }
}
/** The view of the place's rules: down a little ... */
export function lowView(want: THREE.Vector3): void {
  const k = low();
  if (k) want.y = Math.max(heightAt(want.x, want.z) + 0.75, want.y - 0.8 * k);
}
/** ... and along the groove. */
export function lowGaze(at: THREE.Vector3): void {
  const k = low();
  if (!k) return;
  const p = placeAt(along(B.pos.x, B.pos.z).s + 7);
  at.x += (p.x - at.x) * 0.55 * k;
  at.z += (p.z - at.z) * 0.55 * k;
  at.y += (heightAt(p.x, p.z) + 0.2 - at.y) * 0.6 * k;
}

/** The clock of who is lost stands still while he walks one of the ways that lead nowhere: he is finding that out by himself. */
let tick = 0;
export const lostHeld = (): number => (onARound(B.pos.x, B.pos.z) || (steering() && feel.now().row === 'out') ? (tick = (tick + 0.07) % 0.9) : (tick = 0));
/** ... and so does the one of 「ミラに聞く」 while he goes along any of the old trails. Standing there he may be lost. */
export const following = (): boolean => run.on && steering() && (feel.now().row !== null || onARound(B.pos.x, B.pos.z));
export const reached = (): void => solve(KEY);
