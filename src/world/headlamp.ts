// The lamp on his forehead out on the plain and in the valley: it lights by itself in the shade. The crater has its own (world/dark/set.ts).
// STUB (package ship).
export const HEADLAMP = { color: 0xfff0d8 } as const;
export const headlamp = {
  /** auto: on where the sun does not reach him; off: never */
  mode: 'off' as 'off' | 'auto',
  /** 0..1: how bright it is now (written here) */
  k: 0,
};
/** Once a frame while he is on the plain in chapter 2. */
export function stepHeadlamp(rdt: number): void {
  void rdt;
}
/** Dark at once, and off. */
export function resetHeadlamp(): void {
  headlamp.mode = 'off';
  headlamp.k = 0;
}
