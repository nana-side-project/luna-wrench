// When the later packs of assets (assets/packs.ts) are fetched and made ready: quietly, a few seconds after play has begun,
// long before the story needs them. Getting ready (textures and shaders to the GPU) goes in small steps while Bolt stands
// still, so play never hitches. A pack that fails is tried again; a pack that is late or not in this build is never an error:
// needPack() then answers false and the story goes on without it.
import { PACK } from '../config/tuning';
import { dropPackModels, loadPackModels, packInBuild, type PackName } from './models';

/** One step of getting a pack ready; it may return a promise (shaders that build in the background). */
export type PackStep = () => void | Promise<void>;
type Phase = 'none' | 'idle' | 'loading' | 'failed' | 'steps' | 'ready';
interface Pack {
  phase: Phase;
  steps: PackStep[];
  make: () => PackStep[];
  tries: number;
  wait: number; // s until the next try or step
  held: number; // s a step has waited for Bolt to stand still
  busy: boolean;
  asked: number; // s since the files were asked for
  dropped: boolean; // thrown away: only whoever needs it brings it back, never the quiet fetching
  age: number; // goes up when it is thrown away: what an older one still brings is not taken
}
/** What fetches a pack (the tests put their own here). */
export const packIO = { load: loadPackModels, inBuild: packInBuild, drop: dropPackModels };
const packs = new Map<PackName, Pack>(), gates = new Map<PackName, () => boolean>();
let played = 0;

/** Say how a pack is made ready once its files are there. */
export function onPack(name: PackName, make: () => PackStep[]): void {
  packs.set(name, { phase: packIO.inBuild(name) ? 'idle' : 'none', steps: [], make, tries: 0, wait: 0, held: 0, busy: false, asked: 0, dropped: false, age: 0 });
}
/** The quiet fetching in play takes this pack only while may() holds (without one: from the first seconds of play on). */
export function packFrom(name: PackName, may: () => boolean): void {
  gates.set(name, may);
}
export const packPhase = (name: PackName): Phase => packs.get(name)?.phase ?? 'none';

function fetchPack(name: PackName, p: Pack): void {
  p.phase = 'loading';
  p.tries++;
  p.asked = 0;
  p.dropped = false;
  const n = p.tries, age = p.age;
  packIO.load(name).then(
    () => {
      if (age !== p.age) {
        if (p.phase === 'idle') packIO.drop(name); // nobody wants it any more
        return;
      }
      if (p.phase !== 'loading' && p.phase !== 'failed') return; // another try was quicker
      p.steps = p.make();
      p.phase = p.steps.length ? 'steps' : 'ready';
      p.wait = 0;
    },
    () => {
      if (n === p.tries && p.phase === 'loading') fail(p);
    },
  );
}
function fail(p: Pack): void {
  p.phase = 'failed';
  p.wait = PACK.retry[Math.min(p.tries, PACK.retry.length) - 1];
}
function step(p: Pack): void {
  const f = p.steps.shift(), age = p.age;
  p.held = 0;
  p.wait = PACK.stepGap;
  if (!f) {
    p.phase = 'ready';
    return;
  }
  const done = (): void => {
    if (age !== p.age) return;
    p.busy = false;
    if (!p.steps.length) p.phase = 'ready';
  };
  const broke = (): void => {
    if (age !== p.age) return;
    p.busy = false;
    p.phase = 'none'; // the files came but this device cannot use them
  };
  try {
    const r = f();
    if (!r) return done();
    p.busy = true;
    r.then(done, broke);
  } catch {
    broke();
  }
}

/** Once a frame. playing: the player is in the game (not in the opening or a movie). calm: a step would not be
 * noticed now. soon: a movie may be next (the reward screen), so do not wait for the first seconds of play. */
export function tickPacks(dt: number, playing: boolean, calm: boolean, soon = false): void {
  if (soon) played = Math.max(played, PACK.startAfter);
  if (playing) played += dt;
  if (played < PACK.startAfter) return;
  for (const [name, p] of packs) {
    if (p.phase === 'ready' || p.phase === 'none' || (p.phase === 'idle' && (p.dropped || gates.get(name)?.() === false))) continue;
    if (p.phase === 'loading' && (p.asked += dt) > PACK.stalled) fail(p); // a server that never answers: ask again
    if (p.phase === 'loading' || p.busy) return; // one thing at a time
    p.wait -= dt;
    if (p.phase === 'steps') p.held += dt;
    if (p.wait > 0) continue;
    if (p.phase === 'steps') {
      if (calm || p.held > PACK.stepPatience) step(p);
    } else fetchPack(name, p);
    return;
  }
}

/** It will be needed soon, whatever goes on now: fetch its files at once (tickPacks() stands still during a movie). Its steps wait for a calm moment or for needPack(). */
export function wantPack(name: PackName): void {
  const p = packs.get(name);
  if (p?.phase === 'idle') fetchPack(name, p);
}
/**
 * The story needs the pack now, behind a dark picture: fetch it if nobody has, and do what is left at once. True when it is
 * ready within `ms`, false when it is not (or not in this build). Never rejects. frame: waits one frame.
 */
export async function needPack(name: PackName, ms: number, frame: () => Promise<void>, now: () => number = () => performance.now()): Promise<boolean> {
  const p = packs.get(name), t0 = now();
  if (!p) return false;
  if (p.phase === 'idle' || p.phase === 'failed') fetchPack(name, p);
  for (;;) {
    const ph = p.phase as Phase; // changes while we wait
    if (ph === 'ready') return true;
    if (ph === 'none' || ph === 'failed' || now() - t0 >= ms) return false;
    if (ph === 'steps' && !p.busy) step(p);
    await frame();
  }
}
/**
 * Throw a pack's files away again (geometries, textures, materials), so that the next set has room. Safe at any moment, and twice. It comes back
 * only through wantPack() or needPack(), and its makers then run once more: they keep nothing of the old files.
 */
export function dropPack(name: PackName): void {
  const p = packs.get(name);
  if (!p || p.phase === 'none') return;
  Object.assign(p, { phase: 'idle', steps: [], tries: 0, wait: 0, held: 0, busy: false, asked: 0, dropped: true, age: p.age + 1 });
  packIO.drop(name);
}
/** For the tests: forget every pack and the time played. */
export function resetPacks(): void {
  packs.clear();
  gates.clear();
  played = 0;
}
