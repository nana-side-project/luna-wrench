// Quality tier: touch devices get a lower pixel ratio, smaller textures and a cheaper bloom. `?tier=phone|tablet|pc` overrides it.
export interface Tier {
  name: 'phone' | 'tablet' | 'pc';
  maxPixelRatio: number;
  samples: number; // multisampling of the scene render
  shadow: number;
  bloomScale: number; // relative to the drawing buffer
  /** Redraw the shadow map every N frames while Bolt welds and while he moves between bursts; 0 = only when a burst starts or ends. */
  shadowEvery: { weld: number; move: number };
  sparks: number; // share of the full spark emission
  blurTaps: number;
  smallTextures: boolean;
  dust: number;
  anisotropy: number;
}

const PHONE: Tier = {
  name: 'phone', maxPixelRatio: 1.5, samples: 2, shadow: 1024, bloomScale: 0.5, shadowEvery: { weld: 0, move: 6 },
  sparks: 1, blurTaps: 8, smallTextures: true, dust: 90, anisotropy: 4,
};
const TABLET: Tier = { ...PHONE, name: 'tablet', shadow: 2048, blurTaps: 14, dust: 130 };
const PC: Tier = {
  name: 'pc', maxPixelRatio: 2, samples: 4, shadow: 2048, bloomScale: 1, shadowEvery: { weld: 0, move: 3 },
  sparks: 1, blurTaps: 16, smallTextures: false, dust: 170, anisotropy: 8,
};

export function detectTier(): Tier {
  const forced = new URLSearchParams(location.search).get('tier');
  for (const t of [PHONE, TABLET, PC]) if (t.name === forced) return t;
  // The primary pointer decides, so a laptop with a touch screen still counts as a PC.
  if (!matchMedia('(pointer: coarse)').matches) return PC;
  return Math.min(screen.width, screen.height) <= 600 ? PHONE : TABLET;
}

/** The settings that change while the page runs. */
export interface Live { ratio: number; bloomScale: number; samples: number; move: number }

/** The next cheaper settings: the pixel ratio in steps down to 1, then everything else at once, because each part alone gains too little to measure. */
function cheaper(s: Live): Live | null {
  const ratio = [1.5, 1.25, 1].find((r) => r < s.ratio - 0.01);
  if (ratio) return { ...s, ratio };
  const low = { ...s, bloomScale: Math.min(s.bloomScale, 0.5), samples: Math.min(s.samples, 2), move: Math.max(s.move, 6) };
  return low.bloomScale < s.bloomScale || low.samples < s.samples || low.move > s.move ? low : null;
}

/**
 * Lowers quality one step at a time while frames stay slow. A step that does not make frames at least 10 % shorter is undone and
 * ends the search: then something else sets the pace, such as a phone's 30 fps power saving. It never raises quality otherwise, so the picture does not pulse.
 * Feed it every frame's real duration in ms with the settings in use; it returns new settings when they should change, else null.
 */
export function governor(): (ms: number, now: Live) => Live | null {
  const FRAMES = 60, SLOW = 24;
  let n = 0, sum = 0, skip = 30, done = false; // the first frames still upload textures
  let trial: { from: Live; mean: number } | null = null;
  return (ms, now) => {
    if (done || ms > 1000) return null; // over a second: the page was in the background
    if (skip > 0) { skip--; return null; }
    sum += ms;
    if (++n < FRAMES) return null;
    const mean = sum / n;
    n = sum = 0;
    if (trial && mean > trial.mean * 0.9) { done = true; return trial.from; }
    trial = null;
    const next = mean > SLOW ? cheaper(now) : null;
    if (next) { trial = { from: now, mean }; skip = 10; }
    return next;
  };
}
