// Chapter 1's snapshot as it may come out of a save: from any older build, or damaged. mendCh1() makes of it one that
// flow.restoreGame() can always go on from. Pure, unit-tested (tests/unit/gather-save.test.ts).
// What a snapshot can be: in the search for part p (`gather` not there in saves from before the gathering time);
// at the reward of part p (`rw`); between two parts (`gather`: p counts on, nothing of p has begun): in the first iron, in
// line, before part 2, and in saves of older builds in the gathering time before any part;
// after the last part (`done`).
import type { SaveData } from './puzzle';
import type { Phase } from './state';

const LAST = 4;
const PHASES: readonly Phase[] = ['cold', 'op', 'play', 'cine', 'reward', 'end'];
const num = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : or);
const pos = (v: unknown): number => Math.max(0, num(v));
const FLAGS = ['opened', 'matched', 'found', 'carry', 'done', 'fHint', 'metRocket', 'heard', 'echoHint', 'waited', 'wHint', 'gather', 'oldWay'] as const;

export function mendCh1(d: SaveData): SaveData {
  const s: SaveData = { ...d };
  for (const k of FLAGS) s[k] = d[k] === true;
  s.waiting = false;
  s.p = Math.max(1, Math.min(LAST, Math.round(num(d.p, 1))));
  s.phase = PHASES.includes(d.phase as Phase) ? d.phase : 'play';
  s.times = Array.from({ length: LAST }, (_, i) => pos(Array.isArray(d.times) ? d.times[i] : 0));
  for (const k of ['hints', 'hintLv', 'talkN', 'tMatch', 'held', 'heldM', 'el'] as const) s[k] = pos(d[k]);
  // left out where there is no number: an older build's (puzzles/p2-signal.ts; game/line-rules.ts, linedOf)
  if (typeof d.lost === 'number') s.lost = pos(d.lost);
  else delete s.lost;
  if (typeof d.lined === 'number' && [0, 1, 2].includes(d.lined)) s.lined = d.lined;
  else delete s.lined;
  s.tau = num(d.tau);
  s.t0 = num(d.t0);
  const b = d.B;
  if (b && [b.x, b.z].every((v) => typeof v === 'number' && Math.abs(v) < 1000)) s.B = { x: b.x, y: num(b.y), z: b.z };
  else delete s.B;
  s.extra = d.extra && typeof d.extra === 'object' ? d.extra : undefined;
  s.rw = d.rw === true && !s.done;
  if (s.done) s.p = LAST;
  // that time lies before parts 2 to 4 and knows nothing of them yet
  s.gather = s.gather && !s.done && !s.rw && s.p > 1;
  if (s.gather) {
    s.matched = s.found = s.carry = s.heard = false;
    s.hintLv = s.held = s.heldM = s.el = 0;
    delete s.lost;
  }
  if (s.carry) s.found = true;
  return s;
}
/** How many parts are on the ship in it. */
export const fitted = (s: SaveData): number => (s.done ? LAST : s.rw ? s.p! : Math.max(0, (s.p ?? 1) - 1));
