// The relay of chapter 2 (docs/design/ch2-parts/south.md 5): her voice goes in straight lines, and one mast has to see three things.
// World coordinates (z = south). Heights are over the ground there.
export const RELAY = {
  /** m from the ground to the middle of its head, on his back as on its legs */
  head: 1.5,
  /** what it has to see: the ship's top, the valley's mouth, the edge of the crater at the valley's end */
  see: [
    { id: 'ship', x: 0, z: 0, up: 12 },
    { id: 'valley', x: -8, z: 132, up: 2 },
    { id: 'far', x: -25, z: 236, up: 1.4 },
  ],
  /** a sight line: a sample every so many m, blocked where the ground comes this much over it */
  step: 2,
  tol: 0.3,
  /** s of a try that is not the right place: it stands there by `up`, the first line leaves, one after the other, and by `fold` it folds again */
  try: { up: 0.55, first: 0.6, gap: 0.24, run: 0.42, fold: 2.0, end: 2.45 },
  /** m he steps back from it, so that it can be seen */
  back: 0.95,
  /** s of the lines when all three get there, and of its beams */
  right: { up: 0.9, first: 1.0, gap: 0.45, run: 0.6 },
  color: { line: 0x8fe6ff, blocked: 0xffb27a },
  /** the glint of the old mirror at the valley's end: s from one to the next */
  glint: { every: 4, from: 40 },
} as const;
/** The way through the valley (package south). */
export const TRAIL = {
  /** the groove is under him within so many m: the string is heard */
  string: 1.2,
  /** n (north) of what follows */
  mouth: -130, fork: -146, slit: -161, corner: -176, trench: -192, over: -201, sun: -222, slow: -228, line: -234,
  /** he walks along the rim (share of his run) */
  walk: 0.4,
  /** the last scene begins so near to where the crater takes over */
  end: { x: -20.5, z: 238.5, r: 2 },
  /** s without a jump before the trench is spoken of */
  jumpHint: 40,
  /** s down in it before she says that a jump gets him out */
  outHint: 8,
} as const;
