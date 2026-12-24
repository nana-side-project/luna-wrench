// HUD bindings: the world-space marker, the sound button and the loading cover. The markup lives in pilot.html.
import * as THREE from 'three';
import { initAudio, isAudioOn, setMuted } from './audio';

const el = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`pilot: #${id} is missing`);
  return e as T;
};

export function setProgress(done: number, total: number): void {
  el('pl-load-bar').style.width = `${Math.round((done / total) * 100)}%`;
}
export function hideCover(): void { el('pl-load').classList.add('pl-gone'); }
export function showError(): void { el('pl-load-text').textContent = '読み込めませんでした。ページを開き直してください。'; }

const p = new THREE.Vector3();
const mark = el('pl-mark');
export function placeMarker(at: THREE.Object3D, camera: THREE.Camera, w: number, h: number): void {
  at.getWorldPosition(p).project(camera);
  mark.style.transform = `translate(${((p.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((0.5 - p.y * 0.5) * h).toFixed(1)}px)`;
  mark.style.visibility = p.z < 1 ? 'visible' : 'hidden';
}

// An iPad reports itself as a Mac, but only the iPad has a touch screen.
const isIOS = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function bindSound(): void {
  const b = el<HTMLButtonElement>('pl-sound'), text = el('pl-sound-text'), hint = el('pl-hint');
  let started = false, muted = false;
  const label = (): void => {
    text.textContent = !started ? '音を出す' : muted ? '音 OFF' : '音 ON';
    if (started) b.dataset.state = muted ? 'off' : 'on';
    b.setAttribute('aria-pressed', String(started && !muted));
  };
  b.addEventListener('click', () => {
    if (!started) {
      b.disabled = true;
      initAudio()
        .then(() => {
          started = isAudioOn(); muted = false; label(); // still off if the browser refused: the label then invites another tap
          if (!started || !isIOS()) return;
          // The iPhone's silent switch mutes web sound without telling the page.
          hint.textContent = '聞こえないときは、消音モードを解除してください';
          hint.hidden = false;
          setTimeout(() => { hint.hidden = true; }, 6000);
        })
        .finally(() => { b.disabled = false; });
      return;
    }
    muted = !muted;
    setMuted(muted);
    label();
  });
  label();
}
