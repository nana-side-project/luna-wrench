// Browser environment: element lookup, reduced motion, pixel ratio, and a motion-aware delay.

/** querySelector that assumes the element exists (every id used by the game is in index.html). */
export function $<T extends Element = HTMLElement>(s: string): T {
  return document.querySelector(s) as T;
}

/** The player asked for reduced motion: text appears at once, waits are shortened, no screen flashes. */
export const RM: boolean = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Device pixel ratio, capped at 2 to keep phones fast. */
export const DPR: number = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

/** Wait ms milliseconds (at most 60 ms with reduced motion). */
export const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, RM ? Math.min(ms, 60) : ms));
