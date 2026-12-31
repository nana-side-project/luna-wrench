// The twelve windows of the ship as numbers: which are lit, how far each has faded in, how bright each is now.
// Pure (no three.js); world/mira-lights.ts draws them.
import { MIRA_LIGHT as M } from '../config/tuning';

export const PANES = 12;
/** Azimuth of a window in the ship's own frame (radians, 0 = the porthole). */
export const paneAz = (i: number): number => ((15 + 30 * i) * Math.PI) / 180;

/** The window over Bolt's seat, and the lamp behind it: the one she keeps on for him while she comes down. */
export const BOLT_PANE = 4;

/** Which windows are lit for a count of 3, 6, 9 or 12: always spread round the whole ship. */
export function litSet(count: number): number[] {
  const all = Array.from({ length: PANES }, (_, i) => i);
  if (count >= 12) return all;
  if (count >= 9) return all.filter((i) => i % 4 !== 1);
  if (count >= 6) return all.filter((i) => i % 2 === 0);
  if (count >= 3) return all.filter((i) => i % 4 === 0);
  return [];
}

/** The windows of `among`, nearest first to an azimuth in the ship's frame. */
export function nearest(az: number, among: readonly number[] = litSet(12)): number[] {
  const off = (i: number): number => Math.abs(Math.atan2(Math.sin(paneAz(i) - az), Math.cos(paneAz(i) - az)));
  return [...among].sort((a, b) => off(a) - off(b));
}

export interface Panes {
  /** wanted lit */
  want: boolean[];
  /** 0..1, how far it has come on */
  on: Float32Array;
  wait: Float32Array;
  /** seconds a change takes */
  fade: number;
  /** the window that joins this line late, or -1 */
  late: number;
}
export const newPanes = (): Panes => ({ want: Array<boolean>(PANES).fill(false), on: new Float32Array(PANES), wait: new Float32Array(PANES), fade: M.paneIn, late: -1 });

/** Light exactly these windows: new ones come on `step` s apart, in the order of the list; the others go out together. */
export function setLit(p: Panes, list: readonly number[], fade: number = M.paneIn, step: number = M.paneStep): void {
  const fresh = list.filter((i) => !p.want[i]);
  p.fade = Math.max(1e-3, fade);
  for (let i = 0; i < PANES; i++) {
    const lit = list.includes(i);
    if (lit && !p.want[i]) p.wait[i] = fresh.indexOf(i) * step;
    if (!lit) p.wait[i] = 0;
    p.want[i] = lit;
  }
}
/** The windows wanted lit now. */
export const litNow = (p: Panes): number[] => p.want.flatMap((w, i) => (w ? [i] : []));

export function stepPanes(p: Panes, dt: number): void {
  for (let i = 0; i < PANES; i++) {
    if (p.wait[i] > 0) {
      p.wait[i] -= dt;
      continue;
    }
    p.on[i] = Math.max(0, Math.min(1, p.on[i] + (p.want[i] ? dt : -dt) / p.fade));
  }
}

/**
 * How bright a window and its glow are at `level`. `level` 0 is lit and silent; the first third of it lifts the window to
 * its speaking brightness, so that nothing jumps when a line begins or ends. t: seconds into the line.
 */
export function brightness(p: Panes, i: number, level: number, t: number): [pane: number, glow: number] {
  const on = p.on[i], late = i === p.late ? Math.max(0, Math.min(1, (t - M.late) / M.attack)) : 1, L = level * late, s = Math.min(1, L / M.rest);
  return [on * (M.silent + (M.speak[0] + M.speak[1] * L - M.silent) * s), on * (M.glowSilent + (M.glowSpeak[0] + M.glowSpeak[1] * L - M.glowSilent) * s)];
}
