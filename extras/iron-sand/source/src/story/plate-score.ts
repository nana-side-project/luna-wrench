// How Bolt drives his iron plates home: which of them he can reach from where he hangs on her hull, and the list of blows for one,
// two or three of them (played by story/mending.ts, like the repairs in config/mend.ts). Pure sums; when it happens and what
// comes after it is game/plating.ts.
//   one: ton ten KAN. Two: ton KAN, then ton ten KAN. Three: ton KAN, one swing to the other side, KAN, ton ten KAN.
import type { Aim, Beat, Move, Score, Shot, Spot } from '../config/mend';
import { HOLES, LOOSE, POSE } from '../config/ship';
import { plateAt, quarter } from '../world/plate-grid';
import { hullR } from '../world/ship-stance';

/**
 * Whether he can hang beside plate n while her repairs are at this stage (0..4): tried on all of them in the running game. Elsewhere a wing or her
 * hanging head is where he, his way up or the view would be, and the plate seats itself.
 */
export function canHang(n: number, stage: number): boolean {
  return (CAN[quarter(n).hole] ?? []).some(([a, b, plates]) => stage >= a && stage <= b && plates.includes(n % 4));
}
/** For each hole: from stage, to stage, and which of its four plates (0, 1 below; 1, 3 on the right). */
const CAN: readonly (readonly (readonly [from: number, to: number, plates: readonly number[]])[])[] = [
  [[0, 1, [0, 1, 2, 3]]],
  // the left ones hang over the wing at 110 degrees, which is back from stage 2 on; until stage 3 her head hangs before the upper ones
  [[1, 1, [0]], [1, 3, [1]], [3, 3, [3]]],
  // the wing at -42 is not back yet
  [[1, 1, [0, 1, 2, 3]]],
  // the torn wing stands before all of them
  [],
  // her hanging head again: beside the lower left one there is room
  [[1, 3, [0]], [3, 3, [1, 2, 3]]],
  [[1, 3, [0, 1, 2, 3]]],
];
/** Whether one of her wings stands between two places round her (degrees) at this stage: no bound goes through it. */
export function wingBetween(a: number, b: number, stage: number): boolean {
  const turn = (x: number): number => ((((x - a) % 360) + 540) % 360) - 180, to = turn(b);
  return [POSE.loose.az, ...POSE.torn.filter((t) => stage > t.until).map((t) => t.az)].some((w) => turn(w) * to > 0 && Math.abs(turn(w)) < Math.abs(to));
}

/** Where he hangs beside a plate (degrees to its right, metres below its middle), where he strikes it, and where the view stands. */
export const BESIDE = { right: 24, low: 0.35, strike: 5, off: 0.06, view: { az: -23, r: 6.1, h: -0.7, look: [10, 1.65, -0.95] } } as const;
/** His ways: the first bound from the ground, the next ones up her side, the swing over to the other column. secs, and from beat to beat. */
const WAYS = { first: { secs: 0.68, dip: 0.16, gap: 0.74 }, next: { secs: 0.52, gap: 0.6 }, swing: { secs: 0.52, gap: 0.68 } } as const;
const NOTES = ['D4', 'F#4', 'A4'] as const;
/** The bounds end at these heights on her, below the last one (y). */
const RUNGS = [4.3, 6.6] as const;

export interface PlateJob {
  /** the plates, in the order he takes them */
  plates: readonly number[];
  /** later on, when it is only his own work: the first one gets all three blows, the second a single one */
  later?: boolean;
  /** where he starts [az, r], and the view then; without a view the picture is cut to the first one of the work */
  from: readonly [az: number, r: number];
  cam?: Shot;
  /** where he comes down, and the view that opens after the last blow */
  down: readonly [az: number, r: number];
  wide: Shot;
}
/** Plates he strikes from one place: the same half of the same hole. */
const side = (n: number): number => quarter(n).hole * 2 + quarter(n).right;
const mean = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
/** Where he hangs for these plates of one side. */
export const hangAt = (ns: readonly number[]): { az: number; y: number } => ({ az: plateAt[ns[0]!]!.az + BESIDE.right, y: mean(ns.map((n) => plateAt[n]!.y)) - BESIDE.low });
export function viewOn(n: number): Shot {
  const [, , y0, y1] = HOLES[quarter(n).hole]!, y = (y0 + y1) / 2, { az, r, h, look } = BESIDE.view, a = plateAt[n]!.az;
  return { eye: [a + az, r, y + h], look: [a + look[0], look[1], y + look[2]] };
}
/** He strikes its near edge, there where it stands off by k. */
export function strikeAt(n: number, k: number): Aim {
  const { az, y } = plateAt[n]!;
  return { at: [az + BESIDE.strike, hullR(y) + BESIDE.off + LOOSE.out * k, y] };
}

export function plateScore({ plates, later, from, cam, down, wide }: PlateJob): Score {
  const beats: Beat[] = [], groups: number[][] = [];
  for (const n of plates) groups.length && side(groups.at(-1)![0]!) === side(n) ? groups.at(-1)!.push(n) : groups.push([n]);
  const move = (to: Shot, secs: number, early: number): Move => ({ to, secs, early });
  groups.forEach((g, i) => {
    const { az, y } = hangAt(g), spot: Spot = { cling: [az, y] }, aim = strikeAt(g[0]!, 1);
    if (i) beats.push({ do: 'go', gap: WAYS.swing.gap, way: { secs: WAYS.swing.secs }, spot, aim, note: 'A4', cam: move(viewOn(g[0]!), 0.8, 0.1) });
    else {
      const rungs = RUNGS.filter((h) => h < y - 1.2);
      [...rungs, y].forEach((h, k) => beats.push({
        do: 'go', gap: k ? WAYS.next.gap : WAYS.first.gap, way: k ? { secs: WAYS.next.secs } : { secs: WAYS.first.secs, dip: WAYS.first.dip }, spot: { cling: [az, h] }, aim, note: NOTES[k],
        cam: k || !cam ? undefined : move(viewOn(g[0]!), 1.3, 0.05),
      }));
    }
    for (const n of g) {
      const at = plates.indexOf(n), end = at === (later ? 0 : plates.length - 1), first = at === 0;
      // every KAN still has a good third of the way to close, so that one sees it close.
      // the last one always gets all three, the first of several two, one in the middle a single one
      const steps: [Beat['do'], number][] = end ? [['ton', 0.66], ['ten', 0.36], ['kan', 0]] : first ? [['ton', 0.4], ['kan', 0]] : [['kan', 0]];
      let k = 1;
      for (const [what, to] of steps) {
        const after = beats.at(-1)!;
        beats.push({
          do: what, gap: after.do === 'go' ? 0.42 : what === 'ton' ? 0.7 : what === 'ten' ? 0.6 : 0.68, aim: strikeAt(n, k), plate: { n, to }, secs: 0.15, shake: what === 'kan' ? 0.016 : 0.007,
          shed: what === 'kan' ? 4 : 1,
        });
        k = to;
      }
    }
  });
  // the notes: up with every blow, and home with the last
  const blows = beats.filter((b) => b.plate), tune = later && plates.length > 1 ? LATER : TUNES[Math.min(3, plates.length) - 1]!;
  blows.forEach((b, i) => (b.note = tune[i]));
  return { from: { on: from }, cam: cam ?? viewOn(plates[0]!), beats, wide, view: { after: 0.42, secs: 1.3, rest: 0.03 }, down: { spot: { on: down }, after: 0.5, secs: 1.1 }, plates, gaze: 7, goesOn: true, end: down };
}
/** For one, two and three plates. */
const TUNES = [['D5', 'E5', 'A5'], ['D5', 'E5', 'F#5', 'A5', 'D5'], ['E5', 'F#5', 'A5', 'F#5', 'A5', 'D5']] as const;
const LATER = ['D5', 'E5', 'F#5', 'A5'] as const;
