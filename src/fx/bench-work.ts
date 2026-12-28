// Bolt at work: putting the bench together from the heap, and making a tool. It only shows what game/tools.ts has already
// done: a level counts from the moment it is paid for, here it takes shape under his wrench, hops onto him and snaps, and
// he is pleased with it. Whoever leaves early finds it finished. game/bench.ts places him and the camera. The first of a tool
// is a scene of its own (bench-film.ts), played from the same queue.
import type { ToolId } from '../config/tools';
import { TOOLS } from '../config/tools';
import { BENCH_FEEL as F } from '../config/bench';
import { angLerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { B } from '../actors/bolt';
import { wear, worn, wornAt } from '../actors/bolt-gear';
import { BEATS, RAISE, SHORT, STUFF, tap } from '../audio/bench';
import { SAND_BANDS, cue } from '../audio/sfx';
import { carriesInArms } from '../game/carry';
import { G, reduced } from '../game/state';
import { camera } from '../render/renderer';
import { OUT, PIECES, assemble, atPlate, benchAt, hangSigns, layWork, onBench, showBench } from '../world/bench';
import { intakeFrom } from '../world/intake';
import { heightAt } from '../world/terrain';
import { fly } from './grains';
import { canFilm, endFilm, filmAt, filming, firstView, startFilm, stepFilm } from './bench-film';
import { glint } from './bench-glint';
import { dust, emit } from './particles';

interface Job {
  id: ToolId | 'bench';
  lv: number;
  t: number;
  /** s until it is done, and until the next begins */
  fit: number;
  end: number;
  hits: readonly number[];
  n: number;
  done: boolean;
  /** the first of a tool: it is shown as a scene */
  film: boolean;
}
const queue: Job[] = [];
/** s he is still pleased. */
const mood = { proud: 0 };
const at = V(0, 0, 0), to = V(0, 0, 0);
const rnd = (w: number): number => (Math.random() - 0.5) * w;

/** What he is making now (null: nothing, or the bench), how far it is (0..1), and what waits. */
export const making = (): ToolId | null => (queue[0] && queue[0].id !== 'bench' && !queue[0].done ? queue[0].id : null);
export const madeShare = (): number => (queue[0] ? Math.min(1, queue[0].t / queue[0].fit) : 0);
export const waiting = (id: ToolId): boolean => queue.some((j, i) => i > 0 && j.id === id);
export const busy = (): boolean => queue.length > 0 || mood.proud > 0;
const most = (id: ToolId): number => TOOLS[id].levels.length;
const hang = (): void => hangSigns(worn, most);

/** He is putting the bench together. */
export const raising = (): boolean => queue[0]?.id === 'bench';
/** He sets to work at the bench itself. */
export function workBench(): void {
  queue.push({ id: 'bench', lv: 0, t: 0, fit: F.raise, end: F.raise + F.settle, hits: reduced() ? SHORT : RAISE, n: 0, done: false, film: false });
  cue('ironSift');
}
/** ... or at a level that is paid for. price: what the ship sends over for it. */
export function workTool(id: ToolId, lv: number, price: number): void {
  const next = queue.length > 0 || mood.proud > 0, film = lv === 1 && canFilm(id) && !carriesInArms(), fit = next ? F.next : lv > 1 ? F.more : F.make;
  mood.proud = 0;
  queue.push({ id, lv, t: 0, fit, end: fit + F.show, hits: next || reduced() ? SHORT : BEATS[STUFF[id]], n: 0, done: false, film });
  if (!price) return;
  cue('pourSand', { hz: SAND_BANDS[0], level: 0.8 });
  const m = intakeFrom(B.pos.x, B.pos.z);
  for (let i = 0; i < (reduced() ? 4 : F.grains); i++) fly({ from: at.set(m.x + rnd(0.2), m.y + rnd(0.2), m.z + rnd(0.2)), to: film ? (o) => void filmAt(id, o) : atPlate, secs: 0.5 + 0.1 * Math.random(), wait: 0.03 * i, arc: 0.7 + 0.5 * Math.random(), size: 0.055, lit: 0 });
}

function puffs(x: number, y: number, z: number, n: number, wide: number): void {
  for (let i = 0; i < n; i++) emit(dust, x + rnd(wide), y, z + rnd(wide), rnd(1.4), 0.3 + Math.random() * 0.6, rnd(1.4), 1.2, 0.72, 0.68, 0.62);
}
/** It is finished: the bench stands, or the piece is on him. */
function finish(j: Job, quiet: boolean): void {
  if (j.done) return;
  j.done = true;
  layWork(null);
  if (j.id === 'bench') {
    showBench(true);
    hang();
    if (quiet) return;
    puffs(benchAt.x, benchAt.y - 1.1, benchAt.z, 18, 2);
    return cue('benchUp');
  }
  wear(j.id, !quiet);
  hang();
  if (quiet) return;
  cue('snapOn');
  wornAt(j.id, at);
  glint(at, 14, 0.25);
  if (j.lv >= most(j.id)) cue('toolMax', { at: 0.1 });
}
/** Whatever lies on the bench is finished at once. */
export function rush(): void {
  endFilm();
  for (const j of queue) finish(j, true);
  queue.length = mood.proud = 0;
  B.work = null;
  B.proud = false;
  layWork(null);
}

/** One blow: sparks off the piece, or the next bit of the heap into its place. */
function blow(j: Job): void {
  const n = j.hits.length;
  if (j.id === 'bench') {
    tap(j.n % 3 ? 'iron' : 'wood', j.n, n);
    const a = (j.n / n) * Math.PI * 2;
    onBench(at.set(Math.cos(a) * 0.75, 0.4 + 0.12 * j.n, 0.1 + 0.3 * Math.sin(a)));
    puffs(at.x, heightAt(at.x, at.z) + 0.1, at.z, 4, 0.5);
  } else {
    tap(STUFF[j.id], j.n, n);
    atPlate(at).y += 0.08;
  }
  glint(at, 5, 0.18);
}
function work(j: Job, dt: number): void {
  j.t += dt;
  const u = j.t / j.fit, was = j.n;
  while (j.n < j.hits.length && u >= j.hits[j.n]!) j.n++;
  if (j.n > was && !j.done) {
    j.n--;
    blow(j); // a slow frame passes two of them: one is heard
    j.n++;
  }
  // the wrench: up quickly, down on the beat
  const next = j.hits[j.n], prev = j.n ? j.hits[j.n - 1]! : 0, k = next === undefined ? 1 : (u - prev) / (next - prev);
  B.work = j.done || u >= 1 ? null : next === undefined ? Math.max(0, 1 - (u - prev) * 7) : k < 0.45 ? 1 - smooth(0, 0.45, k) : smooth(0.55, 1, k);
  if (j.id === 'bench') {
    if (!j.done) assemble((PIECES + 0.6) * smooth(0.02, 0.95, u));
  } else if (!j.done) {
    // it takes shape in three steps, then hops over to him
    const s = j.n / j.hits.length, hop = Math.max(0, (j.t - (j.fit - F.hop)) / F.hop), beat = j.n ? Math.max(0, 1 - (u - prev) * 11) : 0, big = 2.1 * (s < 0.33 ? 0.6 : s < 0.75 ? 0.82 : 1);
    const m = layWork(j.id);
    atPlate(m.position).y += 0.1;
    m.material.emissive.setRGB(0.4 * beat + 0.05 * (1 - s), 0.15 * beat + 0.018 * (1 - s), 0.03 * beat);
    m.scale.set(big * (1 + 0.1 * beat), big * (s < 0.33 ? 0.45 : s < 0.75 ? 0.75 : 1) * (1 - 0.18 * beat), big);
    m.rotation.set(-0.9 * (1 - hop), OUT.a + 0.3 * j.n * (1 - hop), 0);
    if (hop > 0 && !reduced()) {
      m.position.lerp(wornAt(j.id, to), Math.min(1, hop));
      m.position.y += 0.8 * Math.sin(Math.PI * Math.min(1, hop));
    }
  }
  if (j.t >= j.fit) finish(j, false);
}
/** Where a scene is seen from: game/bench.ts gives it to the camera. */
export const filmView = { pos: V(0, 0, 0), look: V(0, 0, 0) };
/** The scene is over: its tool is on him, and what waits comes next. */
export function cutFilm(): void {
  if (!filming()) return;
  endFilm();
  queue.shift();
  hang();
  const next = filmNext();
  if (next) firstView(next, filmView);
}
/** The scene that comes next or runs now: between two of them the page stays away. */
export const filmNext = (): ToolId | null => (queue[0]?.film ? (queue[0].id as ToolId) : null);
/** Once a frame while he stands at his place there. Which way he looks is part of it. */
export function stepWork(dt: number): void {
  const j = queue[0];
  if (j?.film) {
    if (!filming()) startFilm(j.id as ToolId);
    if (stepFilm(dt, filmView)) cutFilm();
    return;
  }
  if (j) {
    const more = queue.length > 1;
    work(j, dt * (more ? F.hurry : 1));
    if (j.t >= (more ? j.fit + 0.06 : j.end)) {
      queue.shift();
      B.work = null;
      if (!queue.length && j.id !== 'bench') {
        mood.proud = F.proud;
        cue('toolDone');
      }
    }
  }
  if (mood.proud > 0) mood.proud -= dt;
  B.proud = mood.proud > 0 && !queue.length;
  if (G.holdKind === 'give') return; // he turns to the ship (fx/gather-feel.ts)
  // down on his work; his back to the viewer when something new is on it, his right arm for the throw; and round to him, pleased
  const viewer = Math.atan2(camera.position.x - B.pos.x, camera.position.z - B.pos.z), shows = !!queue[0]?.done && queue[0].id !== 'bench' && queue.length === 1;
  const want = B.proud ? viewer : shows ? viewer + Math.PI + (queue[0]!.id === 'throw' ? -1.3 : -0.5) : OUT.a + Math.PI;
  B.face = angLerp(B.face, want, Math.min(1, dt * (B.proud || shows ? 11 : 8)));
}
/** Another game or save: nothing is under way, and the bench is as the tools say. */
export function resetWork(up: boolean): void {
  endFilm();
  queue.length = mood.proud = 0;
  B.work = null;
  B.proud = false;
  layWork(null);
  showBench(up);
  hang();
}
