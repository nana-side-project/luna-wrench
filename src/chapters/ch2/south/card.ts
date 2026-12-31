// Two small things on the glass: the three lamps of the relay (under the compass), and the photo she cannot place.
import '../../../styles/ch2-south.css';
import type { WidgetSpec } from '../../../game/puzzle';
import { S, reduced } from '../../../game/state';
import { cue } from '../../../audio/sfx';
import { floorPhoto } from '../../../world/dark/floor-photo';
import { LABEL } from './lines';

/** Small pictures instead of words: the ship; the way between the valley's two walls; the crater, black inside its rim. */
const PICS = [
  '<path d="M16 5c3 2.7 4.200 6 4.200 10v6H11.800v-6C11.800 11 13 7.7 16 5z"/><path d="M11.800 17 8.5 24M20.200 17l3.300 7M16 21v3"/><circle class="w" cx="16" cy="13" r="1.7"/>',
  '<path d="M2.5 23 9 8.5l4.5 8.5V23M29.5 23 23 8.5l-4.5 8.5V23"/><path d="M16 23v-2M16 17.5v-1.5M16 13v-1" opacity=".8"/>',
  '<ellipse class="hole" cx="16" cy="15" rx="8.5" ry="4.200"/><ellipse cx="16" cy="15" rx="12" ry="6.5"/><path d="M8.5 13.5c2-2.5 13-2.5 15 0" opacity=".7"/>',
].map((p) => `<svg viewBox="0 0 32 28" aria-hidden="true">${p}</svg>`);
const lamps: HTMLElement[] = [];
export const relayCard: WidgetSpec = {
  icon: '',
  mount: (el) => {
    el.innerHTML = `<div class="c2-lamps">${PICS.map((p) => `<i>${p}</i>`).join('')}</div>`;
    lamps.splice(0, 9, ...el.querySelectorAll<HTMLElement>('i'));
    was = -1;
  },
};
let was = -1;
/** on: a bit for each lamp. */
export function showLamps(on: number): void {
  if (on === was || !lamps.length) return;
  was = on;
  lamps.forEach((el, i) => el.classList.toggle('on', !!(on & (1 << i))));
}
/** All three at once: the card and the button breathe together, and that is all that is said about it. */
export function showReady(on: boolean): void {
  if (on !== ready) document.querySelector('#stage')?.classList.toggle('c2-ready', (ready = on));
}
let ready = false;
/** One of them answers: its line has got there, or he stands at the edge of her voice (then only the ship's). */
export function blinkLamp(i: number, how: 'rings' | 'edge' = 'rings'): void {
  const el = lamps[i];
  if (!el) return;
  el.classList.remove('rings', 'edge');
  void el.offsetWidth;
  el.classList.add(how);
}

/* ---------- the photo ---------- */
let photo: HTMLButtonElement | null = null, large = 0;
/** Seconds it stays large when it comes. */
const LARGE = 4;
/** It slides in, large, and then goes small into its corner. small: at once (from a save). Shows nothing while there is no picture yet. */
export function photoIn(small = false): void {
  const src = floorPhoto();
  if (!src || photo) return;
  photo = document.createElement('button');
  photo.type = 'button';
  photo.className = 'c2-photo';
  photo.setAttribute('aria-label', LABEL.photo);
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  photo.append(img);
  photo.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    large = photo!.classList.toggle('big') ? Infinity : 0;
    cue('tick');
  });
  large = small ? 0 : LARGE;
  photo.classList.toggle('big', !small);
  if (!small && !reduced()) photo.classList.add('in');
  // in a watched picture the glass is away, but this belongs to what she says there
  document.querySelector(S.phase === 'cine' ? '#stage' : '.hud')?.append(photo);
}
/** rdt: real seconds; he walks on: a card he has opened himself does not stay in his way for ever. */
export function stepPhoto(rdt: number, walks: boolean): void {
  if (!photo || large <= 0) return;
  if (large === Infinity) {
    if (walks) large = 2.5;
    return;
  }
  if ((large -= rdt) <= 0) photo.classList.remove('big');
}
export function photoOut(): void {
  photo?.remove();
  photo = null;
  large = 0;
}
