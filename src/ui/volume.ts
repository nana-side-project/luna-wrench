// The sound controls: the speaker button (#mute) and the slider for the whole volume at the top right, and the
// sliders of the pause menu. A slider is a native range input (keys, screen readers) under a drawn track; the mouse
// or finger is handled here, not by the input, so using it never takes the focus away from the game, never turns
// the camera, and works the same on iOS. Positions live in audio/volume.ts, mute in audio/sfx.ts.
import { audio, toggleMute } from '../audio/sfx';
import { DEFAULT_VOLUME, onVolume, setVolume, volume, type Channel } from '../audio/volume';
import { D } from './dom';

/** Wiring (the game sets it). */
export const volumeHooks = {
  /** A slider was let go (or moved by a key), with sound on: play a short soft sample cue for that channel. */
  sample: (ch: Channel): void => void ch,
};

const STEP = 5; // slider units, 0..100
const LABELS: Record<Channel, string> = { master: '全体の音量', music: '音楽', sfx: '効果音' };
const sliders: { ch: Channel; root: HTMLElement; input: HTMLInputElement; num: HTMLElement | null }[] = [];
const changed = new Set<() => void>();
/** The last audible whole volume, to come back to from 0. */
let lastMaster = volume.master || DEFAULT_VOLUME;

/** Nothing is heard: muted, or the whole volume at 0. */
export const silent = (): boolean => audio.muted || volume.master === 0;

/** Sound on or off (the button, the M key, the menu). On from a volume of 0 goes back to the last audible one. */
export function setSound(on: boolean): void {
  if (audio.muted === on) toggleMute();
  if (on && volume.master === 0) setVolume('master', lastMaster);
  renderVolume();
}
export const switchSound = (): void => setSound(silent());

function move(ch: Channel, v: number): void {
  if (v > 0 && audio.muted) toggleMute();
  setVolume(ch, v);
  renderVolume();
}
const sample = (ch: Channel): void => {
  if (!silent() && volume[ch] > 0) volumeHooks.sample(ch);
};

/** The markup of one slider. */
export const sliderHTML = (ch: Channel): string =>
  `<div class="lw-slider" data-ch="${ch}"><input type="range" min="0" max="100" step="${STEP}" aria-label="${LABELS[ch]}"><span class="lw-track" aria-hidden="true"><i></i></span></div>`;

/** The volume rows of the pause menu. */
export const volumeRowsHTML = (): string =>
  (Object.keys(LABELS) as Channel[]).map((ch) => `<div class="lw-vrow"><span aria-hidden="true">${LABELS[ch]}</span>${sliderHTML(ch)}<span class="num" data-num="${ch}" aria-hidden="true"></span></div>`).join('');

/** Bring the sliders inside `root` to life. */
export function bindSliders(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.lw-slider').forEach((el) => {
    const ch = el.dataset.ch as Channel;
    const input = el.querySelector('input') as HTMLInputElement, track = el.querySelector('.lw-track') as HTMLElement;
    sliders.push({ ch, root: el, input, num: root.querySelector<HTMLElement>(`[data-num="${ch}"]`) });
    let id: number | null = null, from = 0, wasMuted = false;
    const at = (e: PointerEvent): void => {
      const r = track.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
      move(ch, (Math.round((x * 100) / STEP) * STEP) / 100);
    };
    el.addEventListener('mousedown', (e) => e.preventDefault()); // the focus stays where it is (the game)
    el.addEventListener('pointerdown', (e) => {
      if (id !== null || e.button > 0) return;
      id = e.pointerId;
      from = volume[ch];
      wasMuted = audio.muted;
      try {
        el.setPointerCapture(id);
      } catch {
        /* ignore */
      }
      at(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (id === e.pointerId) at(e);
    });
    el.addEventListener('pointerup', (e) => {
      if (id !== e.pointerId) return;
      id = null;
      sample(ch);
    });
    // the browser took the finger over (scrolling the menu): as if it had not been touched
    el.addEventListener('pointercancel', (e) => {
      if (id !== e.pointerId) return;
      id = null;
      setVolume(ch, from);
      if (audio.muted !== wasMuted) toggleMute();
      renderVolume();
    });
    input.addEventListener('input', () => move(ch, Number(input.value) / 100));
    input.addEventListener('change', () => sample(ch));
  });
  renderVolume();
}

/** Something else that shows the sound state (the menu's ON / OFF). */
export function onSoundChange(cb: () => void): void {
  changed.add(cb);
}

/** Draw the button and every slider from the current state. */
export function renderVolume(): void {
  if (volume.master > 0) lastMaster = volume.master;
  const off = silent();
  for (const s of sliders) {
    const pc = Math.round(volume[s.ch] * 100);
    s.input.value = String(pc);
    s.input.setAttribute('aria-valuetext', `${pc}%${audio.muted ? '（音は消えています）' : ''}`);
    s.root.style.setProperty('--v', String(pc / 100));
    s.root.classList.toggle('off', audio.muted);
    if (s.num) s.num.textContent = String(pc);
  }
  D.mute.dataset.level = off ? 'x' : volume.master <= 0.45 ? '1' : '2';
  const label = off ? '音を出す' : '音を消す';
  D.mute.setAttribute('aria-label', label);
  D.mute.title = `${label}（M）`;
  changed.forEach((cb) => cb());
}

/** The keys a focused sound control keeps for itself (it was reached with Tab); every other key is the game's. */
export function volumeKey(e: KeyboardEvent): boolean {
  const t = e.target;
  if (!(t instanceof HTMLElement) || !t.closest('#vol')) return false;
  if (t === D.mute) return e.key === 'Enter' || e.key === ' ';
  if (e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault();
    D.canvas.focus(); // done: back to the game
    return true;
  }
  return /^(Arrow|Page|Home$|End$)/.test(e.key);
}

export function initVolume(): void {
  D.mute.addEventListener('mousedown', (e) => e.preventDefault()); // a click leaves the focus with the game
  D.mute.addEventListener('click', switchSound);
  bindSliders(D.vol);
  onVolume(renderVolume);
}
