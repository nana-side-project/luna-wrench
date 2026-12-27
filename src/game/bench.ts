// The workbench as a thing in the game: where it can be used, putting it together, opening and closing its page, and
// where he stands and is seen from meanwhile. What it sells is game/tools.ts, how it looks world/bench.ts, his work
// fx/bench-work.ts, its page ui/bench-menu.ts. While he is at work there, or chooses, nothing else of the game begins.
import { BENCH_FEEL as F } from '../config/bench';
import { BENCH, type ToolId } from '../config/tools';
import { CAMERA } from '../config/tuning';
import { angLerp, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { B, turnBolt } from '../actors/bolt';
import { wear } from '../actors/bolt-gear';
import { cue } from '../audio/sfx';
import { cineShot, releaseCine } from '../camera/rig';
import { cam } from '../camera/state';
import { filmState, filming } from '../fx/bench-film';
import { busy, cutFilm, filmNext, filmView, resetWork, rush, stepWork, workBench, workTool } from '../fx/bench-work';
import { IN, joy, keys, standStill } from '../input/controls';
import { camera } from '../render/renderer';
import { backBenchPage, benchPageLeft, hideBenchPage, layBenchPage, showBenchPage, stepBenchPage } from '../ui/bench-menu';
import { D } from '../ui/dom';
import { renderGoal } from '../ui/hud';
import { OUT, benchAt, stepBenchFade } from '../world/bench';
import { heightAt } from '../world/terrain';
import { plating } from './plating';
import { canGather, leadStep, occupied } from './gather';
import { G, OP, S } from './state';
import { benchClosed, benchOpened, benchStage, leadToBench, onTools, raiseBench, tools } from './tools';

/** open: he is at it. page: its page is on the screen (not yet while he puts the bench together). film: the tool whose first making is shown: the page is away, and there is only something to see. */
export const bench = { open: false, page: false, film: null as ToolId | null };
/** free: the stick was let go since it opened, and only then does walking close it; lead: as last shown; wait: s until the page comes, the first time. */
const run = { free: false, lead: '', yaw: 0, wait: 0 };
/** Round to his place: 0..1 of the way, s it takes, and where from (angle and distance from the bench's middle). */
const walk = { k: 1, secs: 1, a: 0, r: 0 };
const shot = { pos: V(0, 0, 0), look: V(0, 0, 0), aspect: 0, left: 1 };
const [X, Z] = BENCH.at;

/** m from its middle. */
const away = (): number => Math.hypot(B.pos.x - X, B.pos.z - Z);
/** What the action button does with it where he stands. */
export function benchHere(): 'raise' | 'open' | null {
  const step = leadStep();
  // in the first iron it is there to be made, and for the first tool
  if (!canGather() || away() > BENCH.openR || step === 'comb' || step === 'seal') return null;
  const s = benchStage();
  return s === 'up' ? 'open' : s === 'ready' ? 'raise' : null;
}
/** He is busy at the bench or right before it, or up at one of his plates: the signal of puzzle 2 rests (p2-signal.ts). */
export const atBench = (): boolean => bench.open || !!plating.on || benchHere() !== null;

/** The action button was tapped there. */
export function pressBench(): void {
  const h = benchHere();
  if (h === 'raise') raiseBench();
  else if (h === 'open') openBench();
  IN.eHeld = false; // the press that opened it hands nothing in
}

/* ---------- where he is, and is seen from ---------- */
/** From the side: bench and Bolt in the middle of what the page leaves free, the ship behind them. */
function frameShot(): void {
  shot.left = bench.page ? benchPageLeft() : 1;
  const free = bench.page ? Math.max(F.least, Math.min(F.most, shot.left)) : 1;
  const { view: W } = F, small = innerWidth < 780, tight = Math.max(0, W.room - free), out = (small ? W.outNarrow : W.out) + tight * W.tight[1], d = W.dist + (small ? W.narrow : 0) + tight * W.tight[0], s = Math.sin(W.round), c = Math.cos(W.round), dx = OUT.x * c - OUT.z * s, dz = OUT.x * s + OUT.z * c, mx = X + OUT.x * out, mz = Z + OUT.z * out, y = benchAt.y - 1.15;
  const x = mx + dx * d, z = mz + dz * d;
  const th = Math.atan((1 - free) * Math.tan((CAMERA.fov * Math.PI) / 360) * camera.aspect), hx = -dx * Math.cos(th) + dz * Math.sin(th), hz = -dx * Math.sin(th) - dz * Math.cos(th);
  shot.pos.set(x, Math.max(y, heightAt(x, z)) + W.over, z);
  shot.look.set(x + hx * d, y + W.look, z + hz * d);
  shot.aspect = camera.aspect;
}
function look(): void {
  frameShot();
  cineShot(shot.pos, shot.look, F.ease);
}
/** He steps up to it: the view turns to him, his hands are his own again when leave() is called. */
function arrive(): void {
  bench.open = true;
  D.stage.classList.add('bench-open');
  run.free = false;
  run.yaw = cam.yaw;
  B.vel.set(0, 0, 0);
  toPlace();
  look();
}
/** From where he is now round to his place. */
function toPlace(): void {
  walk.a = Math.atan2(B.pos.x - X, B.pos.z - Z);
  walk.r = away();
  const turn = Math.abs(Math.atan2(Math.sin(OUT.a - walk.a), Math.cos(OUT.a - walk.a))), way = turn * F.stand + Math.abs(walk.r - F.stand);
  walk.secs = Math.max(0.25, way / F.step);
  walk.k = way < 0.15 ? 1 : 0;
}
function leave(): void {
  const shown = bench.film ? filmView.pos : shot.pos, made = bench.film === 'width';
  rush();
  bench.open = bench.page = false;
  bench.film = null;
  D.stage.classList.remove('bench-open', 'bench-film');
  walk.k = 1;
  if (OP.cineCam?.pos !== shown) return; // a scene has taken over
  // with his first tool on him he sees at once where to walk: outwards, along the dark sand behind the bench
  const out = made || leadStep() === 'comb', turned = Math.atan2(Math.sin(B.face - OUT.a), Math.cos(B.face - OUT.a)), a = Math.abs(turned) < 0.5 ? B.face : OUT.a; // as he goes already
  if (out) turnBolt(a);
  cam.yaw = out ? a + Math.PI : run.yaw;
  releaseCine(F.ease);
}
/** Round the bench to his place at it. */
function stepWalk(dt: number): void {
  if (walk.k >= 1) return;
  walk.k = Math.min(1, walk.k + dt / walk.secs);
  const k = smooth(0, 1, walk.k), a = angLerp(walk.a, OUT.a, k), r = walk.r + (F.stand - walk.r) * k, x = B.pos.x, z = B.pos.z;
  B.pos.set(X + Math.sin(a) * r, 0, Z + Math.cos(a) * r);
  B.pos.y = heightAt(B.pos.x, B.pos.z);
  if (walk.k >= 1) B.vel.set(0, 0, 0);
  else {
    B.vel.set((B.pos.x - x) / Math.max(dt, 1e-3), 0, (B.pos.z - z) / Math.max(dt, 1e-3)).clampLength(0, F.step);
    B.face = angLerp(B.face, Math.atan2(B.vel.x, B.vel.z), Math.min(1, dt * 12));
  }
}

/* ---------- the first of a tool is a scene ---------- */
/** The page makes room for it, and comes back after it; after the first rake he goes on along the dark sand instead. */
function stepFilmView(): void {
  const id = filming() ?? (bench.film && filmNext());
  if (id === bench.film) return;
  const was = bench.film;
  bench.film = id;
  D.stage.classList.toggle('bench-film', !!id);
  if (id) {
    if (was) toPlace(); // straight on to the next one
    hideBenchPage();
    cineShot(filmView.pos, filmView.look, F.ease);
  } else if (was === 'width' && !busy()) {
    bench.film = was; // leave() takes the view from there
    closeBench();
  } else {
    toPlace();
    backBenchPage(was!);
    look();
  }
}
/** A tap ends it and brings the page back; the first rake is left with the stick, like the bench. */
function tapFilm(): void {
  const f = filmState();
  if (!f || f.id === 'width' || f.t < F.noBuy) return;
  cutFilm();
}
function filmKeys(e: KeyboardEvent): void {
  if (!bench.film || e.repeat) return;
  if (e.key === ' ' && bench.film === 'width') closeBench();
  else if ([' ', 'e', 'E', 'Enter'].includes(e.key)) tapFilm();
  else if (e.key.toLowerCase() !== 'f') return; // through whose eyes one sees is not changed unseen
  e.preventDefault();
  e.stopImmediatePropagation();
}

/* ---------- open and close ---------- */
export function openBench(): void {
  if (bench.page || benchStage() !== 'up' || S.phase !== 'play') return;
  bench.page = true;
  run.wait = 0;
  layBenchPage();
  if (bench.open) {
    // he has just put it together: the view moves aside first, and only then the page comes
    look();
    run.wait = F.aside;
  }
  benchOpened();
  if (!run.wait) showBenchPage();
  if (!bench.open) arrive();
  cue('tick');
}
export function closeBench(): void {
  if (!bench.open) return;
  const page = bench.page;
  leave();
  hideBenchPage();
  if (page) benchClosed();
}

const pushing = (): boolean => Math.hypot(joy.x, joy.y) > 0.3 || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => keys.has(k));
/** Once a frame, before the interactions. */
export function stepBench(rdt: number): void {
  const lead = leadStep() ?? '';
  if (lead !== run.lead) {
    run.lead = lead;
    renderGoal();
  }
  stepBenchFade(rdt, B.pos, bench.open);
  if (!bench.open) return;
  if (!pushing()) run.free = true;
  else if (run.free && (bench.film || G.holdKind !== 'give')) return closeBench();
  if (S.phase !== 'play' || !canGather()) return closeBench();
  if (bench.page && leadStep() === 'comb' && !busy()) return closeBench(); // the first tool is on him: nothing more is sold yet
  stepWalk(rdt);
  cam.yaw = run.yaw; // his way round it turns nothing
  if (shot.aspect !== camera.aspect) frameShot();
  if (walk.k >= 1) stepWork(rdt);
  stepFilmView();
  if (bench.film || !bench.open) return;
  // the first time, and only then, the page opens by itself
  if (bench.page) {
    if (run.wait > 0 && (run.wait -= rdt) <= 0) showBenchPage();
    stepBenchPage(rdt);
    if (Math.abs(benchPageLeft() - shot.left) > 0.01) look(); // a card more or less
  } else if (!busy()) {
    if (leadToBench() && !tools.visits) openBench();
    else closeBench();
  }
}
export function initBench(): void {
  occupied.push(() => bench.open);
  standStill.push(() => bench.open);
  window.addEventListener('keydown', filmKeys, true);
  D.stage.addEventListener('click', () => bench.film && tapFilm());
  onTools('set', () => {
    closeBench();
    resetWork(tools.up);
  });
  onTools('up', () => {
    arrive();
    workBench();
  });
  onTools('made', (e) => {
    if (bench.page) workTool(e.id, e.lv, e.price);
    else {
      wear(e.id, false);
      resetWork(tools.up);
    }
  });
}
