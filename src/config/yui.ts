// The movie 「ユイの工房」 (story/movies/e-yui.ts): its lights, its places and its times. No words.
// The workshop: x to the bench, -z to the window wall, the floor at y 0. Angles of poses are in degrees.

export type LightKind = 'night' | 'dark';
/** What glows, in its colour (linear); times the strength in LIT or in a shot. */
export const GLOWS = {
  Lamp_Ceiling_Glow: [1, 0.6, 0.25], Desk_Lamp_Glow: [1, 0.62, 0.28], Lantern_Glow: [1, 0.52, 0.16], Radio_Lamp: [1, 0.36, 0.08], Radio_Dial: [1, 0.66, 0.3], Stove_Glow: [1, 0.26, 0.04], Out_Ship_Window: [1, 0.62, 0.26],
} as const;
export const LIT: Record<LightKind, { key: [number, number]; up: [number, number]; hemi: [number, number, number]; stove: number; glow: Partial<Record<keyof typeof GLOWS, number>> }> = {
  night: { key: [52, 0xffca94], up: [7.5, 0xffbe84], hemi: [0.42, 0xffd9b0, 0x3a2414], stove: 2.6, glow: { Lamp_Ceiling_Glow: 3.4, Stove_Glow: 2.2, Radio_Dial: 0.55 } },
  dark: { key: [0, 0xffca94], up: [0, 0xffbe84], hemi: [0.62, 0x86a0d4, 0x30261c], stove: 1.2, glow: { Radio_Dial: 0.5, Stove_Glow: 1 } },
};
export const SHADOW = { bias: -0.0015, normalBias: 0.022, radius: 3.5 } as const;
/** Places of the shots: [from, to] of the camera and the height of its picture (degrees). */
type N3 = readonly [number, number, number];
export interface Eye { pos: N3; at: N3; fov: number }
export const EYES = {
  heap: { pos: [-6, 0.5, -12], at: [-6.4, 3.2, -19], fov: 58 },
  wave: { pos: [1.8, 1.63, 0], at: [0.6, 1.5, 0.02], fov: 58 },
  name: { pos: [3.62, 1.52, 0.42], at: [2.9, 1.13, -0.1], fov: 48 },
  chest: { pos: [0.95, 1.78, -0.05], at: [0.95, 1.24, -0.72], fov: 56 },
  chestNear: { pos: [0.95, 1.62, -0.2], at: [0.95, 1.2, -0.68], fov: 56 },
  window: { pos: [0.95, 1.78, -0.05], at: [0.2, 1.74, -3], fov: 48 },
  windowNear: { pos: [0.95, 1.78, -0.05], at: [0.42, 1.8, -3], fov: 27 },
  radio: { pos: [0.95, 1.78, -0.05], at: [-2.4, 1.2, -2.55], fov: 44 },
  post: { pos: [0.62, 1.02, 1.72], at: [0.1, 1, 2.66], fov: 46 },
  postHigh: { pos: [0.55, 1.68, 1.55], at: [0.25, 1.72, 2.66], fov: 46 },
  ship: { pos: [0.62, 1.5, 1.14], at: [-0.22, 1.3, 0], fov: 62 },
  moon: { pos: [0.95, 1.42, -0.62], at: [-1.35, 1.62, -3], fov: 60 },
  spot: { pos: [1.85, 1.6, 0], at: [-0.8, 0.25, -0.6], fov: 62 },
  charm: { pos: [1.85, 1.5, 0], at: [1, 1.16, 0.03], fov: 50 },
  dark: { pos: [1.85, 1.6, 0], at: [-0.6, 0.45, -0.15], fov: 64 },
} as const satisfies Record<string, Eye>;

/** [second, value]: a light that comes and goes. */
export type Curve = readonly (readonly [number, number])[];
export function curve(c: Curve, t: number): number {
  let i = c.findIndex(([at]) => at > t);
  if (i < 0) return c[c.length - 1]![1];
  if (i === 0) return c[0]![1];
  const [t0, a] = c[--i]!, [t1, b] = c[i + 1]!, k = (t - t0) / (t1 - t0);
  return a + (b - a) * k * k * (3 - 2 * k);
}
/** A window that says yes: it comes on hesitantly, sinks back, stands; and once more, at once. Always these two, never one or three. */
export const blinkTwice: Curve = [[0, 0], [0.12, 0.5], [0.3, 0.15], [0.55, 1], [1, 1], [1.3, 0], [1.85, 0], [2, 1], [2.7, 1], [3.1, 0]];
/** His lids between two shots: they fall, stay shut and open again (s). */
export const BLINK = { shut: 0.12, black: 0.1, open: 0.22 } as const;
/** The receiver sounds and its lamp flashes once in so many ms, through the whole movie; it comes up and goes down in so many. */
export const RADIO = { every: 2000, up: 60, down: 340 } as const;
export const radioAt = (ms: number): number => {
  const p = ((ms % RADIO.every) + RADIO.every) % RADIO.every;
  return p < RADIO.up ? p / RADIO.up : p < RADIO.up + RADIO.down ? 1 - (p - RADIO.up) / RADIO.down : 0;
};
/** The light of a mirror on the floor; the same as the one in the crater. */
export const SPOT = { color: 0xffe0b0, k: 190, angle: 0.085, soft: 0.25, from: [-2.3, 1.6, -1.6] } as const;
/** How far his eye is from the round thing, before it (out) and over it (up): the same for the hole and for his chest, so that both lie at the same place of the picture. */
export const NOTCH_VIEW = { out: 0.62, up: 0.25, fov: 34, low: 0.02, chest: 0.945 } as const;
