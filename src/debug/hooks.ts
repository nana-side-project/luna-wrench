// Debug hooks for tests (window.__lw). Systems and content add their own hooks here instead of editing main.ts,
// so several modules can contribute without touching one shared file. main.ts merges them into window.__lw at boot;
// hooks added later (lazy-loaded areas, chapters) are copied onto window.__lw straight away.
export const hooks: Record<string, unknown> = {};

export function addHooks(o: Record<string, unknown>): void {
  Object.assign(hooks, o);
  const w = (globalThis as unknown as { __lw?: Record<string, unknown> }).__lw;
  if (w) Object.assign(w, o);
}
