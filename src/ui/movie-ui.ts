// What the short movies lay over the picture: the dark it opens from and closes into, a memory's black bars, a word that
// stands in the dark, and the small ring of light of a sound. No words of its own: they come from story/movies.
import { smooth } from '../core/math';
import { reduced } from '../game/state';
import { D } from './dom';

const ease = { veil: { v: 0, from: 0, to: 0, t: 0, secs: 0 }, bars: { v: 0, from: 0, to: 0, t: 0, secs: 0 } };
type What = keyof typeof ease;
let el: { veil: HTMLElement; bars: HTMLElement; word: HTMLElement; ring: HTMLElement } | null = null;

function parts(): NonNullable<typeof el> {
  if (el) return el;
  const make = (cls: string): HTMLElement => {
    const d = document.createElement('div');
    d.className = cls;
    d.hidden = true;
    return d;
  };
  el = { veil: make('mv-veil'), bars: make('mv-bars'), word: make('mv-word'), ring: make('mv-ring') };
  D.canvas.after(el.veil, el.bars, el.word, el.ring); // over the picture, under everything that is read or pressed
  return el;
}
function draw(k: What): void {
  const p = parts(), v = ease[k].v;
  p[k].hidden = v <= 0.001;
  if (k === 'veil') p.veil.style.opacity = v.toFixed(3);
  else {
    p.bars.style.setProperty('--h', (v * 100).toFixed(2) + '%');
    D.stage.classList.toggle('barred', v > 0.001);
  }
}
function go(k: What, to: number, secs: number): void {
  const e = ease[k];
  Object.assign(e, { from: e.v, to, t: 0, secs });
  if (secs <= 0) {
    e.v = to;
    draw(k);
  }
}
/** The dark over the picture: 1 all dark, 0 none. A fade is no movement, so reduced motion keeps it. */
export const veil = (to: number, secs: number): void => go('veil', to, secs);
export const veilNow = (): number => ease.veil.v;
/** His lids in a movie seen through his eyes: 0 open, 1 shut; null: given back, open. The caller moves them, frame by frame. */
export function lids(k: number | null): void {
  D.lids.classList.toggle('led', k !== null);
  D.lids.classList.add('open');
  D.lids.style.setProperty('--lid', k === null ? '' : (Math.min(1, Math.max(0, k)) * 102).toFixed(1) + '%');
}
let lamp: HTMLElement | null = null;
/** His small blue lamp breathes on the black: for every wait there of more than a second, so that it does not look like the end. */
export function breathe(on: boolean): void {
  if (!lamp) {
    if (!on) return;
    lamp = document.createElement('div');
    lamp.className = 'mv-breath';
    parts().veil.after(lamp);
  }
  lamp.hidden = !on;
}
/** Black bars, share of the height each. */
export const bars = (to: number, secs: number): void => go('bars', to, reduced() ? 0 : secs);

/** A word in the dark (null: gone). It comes and goes softly. */
export function darkWord(text: string | null): void {
  const w = parts().word;
  if (text === null) {
    w.classList.remove('on');
    return;
  }
  w.textContent = text;
  w.hidden = false;
  void w.offsetWidth;
  w.classList.add('on');
}
/** A small sound seen: its word in a thin ring of light. at: where in the picture (0..1); null: its middle. */
export function soundRing(text: string, at: { x: number; y: number } | null = null): void {
  const r = parts().ring;
  placeRing(at);
  r.innerHTML = '<i></i><b></b>';
  r.lastElementChild!.textContent = text;
  r.hidden = false;
  ring = 0;
  drawRing();
}
/** It stays by the thing that sounded while the picture moves. */
export function placeRing(at: { x: number; y: number } | null): void {
  const r = parts().ring;
  r.style.left = at ? `${(at.x * 100).toFixed(2)}%` : '';
  r.style.top = at ? `${(at.y * 100).toFixed(2)}%` : '';
}
let ring = -1; // s since the ring began; it runs on the game's frames, so a pause holds it
const RING = { secs: 2.4, rise: 0.25 };
function drawRing(): void {
  const r = parts().ring, i = r.firstElementChild as HTMLElement | null, b = r.lastElementChild as HTMLElement | null;
  if (!i || !b) return;
  const k = Math.min(1, ring / RING.secs), up = smooth(0, 1, Math.min(1, ring / RING.rise));
  i.style.transform = `scale(${(reduced() ? 1 : 0.45 + 1.05 * (1 - (1 - k) ** 3)).toFixed(3)})`;
  i.style.opacity = (0.75 * up * (1 - k)).toFixed(3);
  b.style.opacity = (0.8 * up * (1 - smooth(0.5, 1, k))).toFixed(3);
  if (k >= 1) {
    ring = -1;
    r.hidden = true;
  }
}
/** Everything away at once (the veil and bars go their own way). */
export function clearMovieUi(): void {
  if (!el) return;
  el.word.hidden = el.ring.hidden = true;
  el.word.classList.remove('on');
  ring = -1;
}
/** Once a frame, with the frame's real time (nothing moves while the game is paused). */
export function tickMovieUi(rdt: number): void {
  if (ring >= 0) {
    ring += rdt;
    drawRing();
  }
  for (const k of ['veil', 'bars'] as const) {
    const e = ease[k];
    if (e.t >= e.secs) continue;
    e.t += rdt;
    e.v = e.from + (e.to - e.from) * smooth(0, 1, Math.min(1, e.t / e.secs));
    draw(k);
  }
}
