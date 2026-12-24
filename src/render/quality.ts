// Quality tier, decided once at load: touch devices get smaller buffers, shadows and textures. `?tier=phone|tablet|pc`
// overrides it and switches the governor off; `?tier=test` is the phone tier with the smallest buffers, for the e2e scripts under software GL.
// Also the governor, which steps the running settings down while frames stay slow.

export interface Tier {
  name: 'phone' | 'tablet' | 'pc';
  /** ?tier=test: no multisampling, pixel ratio 1, small bloom. */
  test: boolean;
  maxPixelRatio: number;
  samples: number; // multisampling of the scene buffer
  shadow: number; // shadow map size (px)
  /** Redraw the shadow map at most every N frames while Bolt moves. */
  shadowEvery: number;
  bloomScale: number; // relative to the drawing buffer
  anisotropy: number;
  /** Halve the large model textures (render/shrink.ts). */
  smallTextures: boolean;
  /** 0..1: how many small rocks, motes and particles to show. */
  density: number;
}

const PHONE: Tier = {
  name: 'phone', test: false, maxPixelRatio: 1.5, samples: 2, shadow: 1536, shadowEvery: 3, bloomScale: 0.5,
  anisotropy: 4, smallTextures: true, density: 0.55,
};
const TABLET: Tier = { ...PHONE, name: 'tablet', shadow: 2048, density: 0.75 };
const PC: Tier = {
  name: 'pc', test: false, maxPixelRatio: 2, samples: 4, shadow: 2048, shadowEvery: 2, bloomScale: 0.5,
  anisotropy: 8, smallTextures: false, density: 1,
};
const TEST: Tier = { ...PHONE, test: true, maxPixelRatio: 1, samples: 0, shadow: 1024, bloomScale: 0.25 };

function detect(): Tier {
  if (typeof window === 'undefined') return PC; // unit tests
  const forced = new URLSearchParams(location.search).get('tier');
  if (forced === 'test') return TEST;
  for (const t of [PHONE, TABLET, PC]) if (t.name === forced) return t;
  // The primary pointer decides, so a laptop with a touch screen still counts as a PC.
  if (!matchMedia('(pointer: coarse)').matches) return PC;
  return Math.min(screen.width, screen.height) <= 600 ? PHONE : TABLET;
}

export const tier: Tier = detect();
/** A tier picked by hand stays as it is: tests and screenshots under software GL would otherwise see the cheapest settings. */
export const tierFixed = typeof window !== 'undefined' && new URLSearchParams(location.search).has('tier');

/** The settings that change while the page runs. */
export interface Live {
  ratio: number;
  bloomScale: number;
  samples: number;
  shadowEvery: number;
}

/** The next cheaper settings: the pixel ratio in steps down to 1, then everything else at once, because each part alone gains too little to measure. */
function cheaper(s: Live): Live | null {
  const ratio = [1.5, 1.25, 1].find((r) => r < s.ratio - 0.01);
  if (ratio) return { ...s, ratio };
  const low = { ...s, bloomScale: Math.min(s.bloomScale, 0.25), samples: Math.min(s.samples, 2), shadowEvery: Math.max(s.shadowEvery, 5) };
  return low.bloomScale < s.bloomScale || low.samples < s.samples || low.shadowEvery > s.shadowEvery ? low : null;
}

/**
 * Lowers quality one step at a time while frames stay slow. A step that does not make frames at least 10 % shorter is
 * undone and ends the search: then something else sets the pace, such as a phone's 30 fps power saving. It never raises
 * quality otherwise, so the picture does not pulse. Feed it every frame's real duration in ms with the settings in use;
 * it returns new settings when they should change, else null.
 */
export function governor(): (ms: number, now: Live) => Live | null {
  const FRAMES = 60, SLOW = 24;
  let n = 0, sum = 0, skip = 30, done = false; // the first frames still upload textures
  let trial: { from: Live; mean: number } | null = null;
  return (ms, now) => {
    if (done || ms > 1000) return null; // over a second: the page was in the background
    if (skip > 0) {
      skip--;
      return null;
    }
    sum += ms;
    if (++n < FRAMES) return null;
    const mean = sum / n;
    n = sum = 0;
    if (trial && mean > trial.mean * 0.9) {
      done = true;
      return trial.from;
    }
    trial = null;
    const next = mean > SLOW ? cheaper(now) : null;
    if (next) {
      trial = { from: { ...now }, mean };
      skip = 10;
    }
    return next;
  };
}
