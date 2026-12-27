// The ship that heals (docs/design/healing-ship/build.md, section 2): how she lies, stands and is patched. Whoever builds
// the ship owns this file. Azimuths are degrees in the ship's own frame (0 = the porthole, +z), heights and distances metres.

/** 0 the wreck, 1 to 4 after each part of chapter 1, 5 as she stands at the end of the story. */
export type ShipStage = 0 | 1 | 2 | 3 | 4 | 5;

/** Poses (world/ship-pose.ts). `until`: the last stage in which it is so. */
export const POSE = {
  /** she leans so many degrees more, about the line through these two feet [az, r] */
  lean: { deg: 10, until: 0, axis: [[-42, 2.47], [222, 2.45]] },
  /** the low leg is thrown out at its shoulder by about `out`, exactly so far that its foot lies on the soil, at `foot` (world x, z) */
  leg: { az: 110, out: 67, until: 0, shoulder: { r: 1.75, y: 3.45 }, ankle: { r: 2.42, y: 1.3 }, clear: 0.16, tilt: 6, foot: [3.85, -2.7] },
  /** the terminal has slid up the hull */
  terminal: { up: 0.28, until: 0 },
  /** the nose hangs over a hinge */
  nose: { above: 9.9, deg: 104, until: 2, hinge: { az: 75, y: 9.95 } },
  /** one wing half off, about its top hinge */
  loose: { az: 222, out: 26, skew: 30, until: 3, hingeY: 6.9 },
  /**
   * two wings on the ground: where [az, r]; grip: the point of the wing [radius, height on the ship] that comes to lie there, `lift`
   * above the soil; turned by pitch, roll and turn (degrees); arc: how high it swings on its way home; r: how wide it is to walk round, half a metre towards her, where it leans over (0: he hops over it)
   */
  torn: [
    { az: 110, until: 1, at: [222, 8], grip: [1.9, 4.6], lift: -0.1, turn: 100, pitch: 10, roll: 24, arc: 1.05, r: 0.75 },
    { az: -42, until: 1, at: [317, 5.5], grip: [1.95, 5.4], lift: -0.05, turn: 40, pitch: 92, roll: 0, arc: 0.45, r: 0 },
  ],
  /** a torn wing that is back, before Bolt drives it home: its low end stands off by so many degrees */
  ajar: 20,
  /** the new cover of the meteor hole: its lower edge, and how far it hangs open before he shuts it (degrees) */
  cover: { az: 180, r: 2.12, y: 0.92, open: 80 },
  /** the end of the story: so many degrees back from her lean of stage 1 to 4, on a longer leg */
  upright: { deg: 11.5 },
} as const;
/** Dust over her paint, by stage, its colour (linear), and how long it takes to fall in the test fire (s). */
export const DUST = { at: [0.8, 0.66, 0.5, 0.36, 0, 0], color: [0.125, 0.113, 0.098], fall: 2 } as const;

/** The holes: az from and to, y from and to. 0 is the tear, the first one to be mended. */
export const HOLES = [[82, 130, 6.11, 7.52], [72, 144, 8.83, 9.92], [-76, -31, 6.11, 7.52], [-174, -124, 6.11, 7.52], [0, 72, 8.83, 9.92], [-144, -72, 8.83, 9.92]] as const;
/** Plates (world/ship-plates.ts): plate n lies on hole floor(n / each); a plate is one bit of a number of 24 bits. */
export const PLATES = { each: 4, all: 24, fly: 1.6, cool: 2, gap: 0.5, color: [0.105, 0.062, 0.042], roughness: 0.55, metalness: 0.5 } as const;

/** In which order the plates of the tear come: left below, left above, then the right side, so that he changes his place only once. */
export const TEAR_ORDER = [0, 2, 1, 3] as const;
/** A plate that waits for his hammer: so far off the hull (m), so much askew and with its near edge so much farther out (degrees); it is there `fly` s after it left the hatch, and has settled into its place `home` s after he let it be. */
export const LOOSE = { out: 0.16, askew: 17, tip: 7, fly: 1.25, home: 0.35 } as const;

/** The torn line in hole 0: where its two ends nearly meet [az, y]. */
export const TEAR = { at: [111, 6.72] } as const;
/** In which order the plates of an old save, or of a debug pose, have come: the tear first, then a few on every side. */
export const PLATE_ORDER = [0, 2, 1, 3, 4, 5, 8, 12, 16, 6, 20, 9, 13, 7, 17, 21, 10, 14, 18, 22, 11, 15, 19, 23] as const;
