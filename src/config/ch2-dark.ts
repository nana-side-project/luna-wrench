// The numbers of the dark crater as a part of the run (docs/design/ch2-parts/dark.md); its places are world/dark/plan.ts.

/** The hour of the visit: a low evening sun that only touches the rim. */
export const DARK_TAU = 0.73;

/** s without a new sight: the world gives a sign, she can be asked, she says one thing about light. It stands still while his stick turns something. dark: while no light has come down yet. */
export const LOST = { dark: [20, 45, 75], lit: [25, 45, 120] } as const;
/** Coming down the dust: m along it from which the view lifts, and from which he turns to what he has lit; s after it for which he does; the rest angle of the view and how fast it goes there (1/s). */
export const LANDING = { lift: 16, turn: 19, secs: 0.6, pitch: 0.1, keen: 3.5 } as const;
/** The far edge of the rim: s he pushes on, s he then looks back, s until it can come again. */
export const EDGE = { push: 0.6, look: 1.2, again: 8 } as const;
/** His hand in the last scene: s after which he lifts it by himself, s it takes, s it stays up. */
export const HAIL = { self: 9, up: 0.9, stays: 5 } as const;
/** s the view rests at the end, before anything else comes. */
export const REST = 4;
/** The two scenes at the old mirror: his face, and the hand. m, s, degrees. */
export const FACE = { up: 1.52, ahead: 0.72, right: 0.1, lamp: 0.35, tilt: 900, first: 500, second: 600, rest: 900 } as const;
export const FIT = { lens: 40, back: 0.5, side: -0.45, up: 0.14, reach: 1100, lay: 0.7, line: 2600, after: 800, off: 40, dist: 3.4, eye: 1.2, rock: 0.5, lift: 3, rest: 300, lamp: 0.6 } as const;
/** For each level of the basket: how much further out than on his bare pack a mirror or the globe rides, and how much higher, so that it stands on the rim of the basket and not in its wall (m; the sizes are those of actors/bolt-load.ts). */
export const RIDES = [[0, 0], [0.29, 0], [0.31, 0.05], [0.34, 0.14], [0.36, 0.23]] as const;
