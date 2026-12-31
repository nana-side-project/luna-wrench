// Cards over the view: Mira's memory photo (with noise and the first-person ghost overlay),
// the signal arc (puzzle 2) and the words card (puzzle 4).
import { DPR, RM } from '../core/env';
import { rad, smooth } from '../core/math';
import { P1 } from '../config/tuning';
import { cam } from '../camera/state';
import { S, sig } from '../game/state';
import { D } from './dom';

/* ---------- the memory photo ---------- */
/** The current memory: its colour frame, its amber version, how clear it reads, and puzzle 1's match timers. */
export const photo = {
  color: null as HTMLCanvasElement | null,
  amber: null as HTMLCanvasElement | null,
  w: 0,
  h: 0,
  clarity: 0.4, // 0..1, how clearly the memory reads (warmer/colder)
  reveal: 0, // 0..1, amber -> colour once matched
  pulse: 0, // s left of a hint pulse that clears the photo
  hold: 0, // s Bolt has stood on the match spot
  ready: false,
};
/** Reset the clarity and timers (not the image). */
export function resetPhotoState(clarity = 0.4): void {
  Object.assign(photo, { clarity, reveal: 0, pulse: 0, hold: 0 });
}
/** Store a newly captured memory. */
export function setPhoto(color: HTMLCanvasElement, amber: HTMLCanvasElement): void {
  photo.color = color;
  photo.amber = amber;
  photo.w = color.width;
  photo.h = color.height;
  photo.ready = true;
}

const noiseC = document.createElement('canvas');
noiseC.width = 160;
noiseC.height = 120;
const nX = noiseC.getContext('2d')!;
export function refreshNoise(): void {
  const im = nX.createImageData(160, 120), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() * 255;
    d[i] = v;
    d[i + 1] = v * 0.84;
    d[i + 2] = v * 0.58;
    d[i + 3] = 255;
  }
  nX.putImageData(im, 0, 0);
}
refreshNoise();

const pC = D.photoC, pX = pC.getContext('2d')!;
function photoNoise(): number {
  return S.matched ? Math.max(0, 1 - photo.reveal) * 0.12 : 1 - photo.clarity;
}
export function drawPhotoCard(): void {
  if (!photo.ready || !photo.amber || !photo.color || D.photo.hidden) return;
  const cw = pC.clientWidth, ch = pC.clientHeight;
  if (!cw || !ch) return;
  if (pC.width !== Math.round(cw * DPR)) {
    pC.width = Math.round(cw * DPR);
    pC.height = Math.round(ch * DPR);
  }
  const W2 = pC.width, H2 = pC.height;
  let sw = photo.w, sh = (photo.w * 3) / 4;
  if (sh > photo.h) {
    sh = photo.h;
    sw = (photo.h * 4) / 3;
  }
  const sx = (photo.w - sw) / 2, sy = (photo.h - sh) / 2;
  pX.globalAlpha = 1;
  pX.drawImage(photo.amber, sx, sy, sw, sh, 0, 0, W2, H2);
  if (photo.reveal > 0) {
    pX.globalAlpha = photo.reveal;
    pX.drawImage(photo.color, sx, sy, sw, sh, 0, 0, W2, H2);
    pX.globalAlpha = 1;
  }
  const nz = photoNoise();
  if (nz > 0.2 && !RM) {
    const n = Math.floor(nz * 6);
    for (let i = 0; i < n; i++) {
      const yy = Math.random() * H2, hh = 2 + Math.random() * 10 * nz, off = (Math.random() - 0.5) * 40 * nz * DPR;
      pX.drawImage(pC, 0, yy, W2, hh, off, yy, W2, hh);
    }
  }
  pX.globalAlpha = Math.min(0.85, nz * 0.8);
  pX.drawImage(noiseC, 0, 0, W2, H2);
  pX.globalAlpha = 1;
  D.pnoise.textContent = Math.round(nz * 100) + '%';
}

/* first person, puzzle 1: the memory fades in over the view, matched by height (same vertical field of view) */
export const ghost = { op: 0 };
const gC = D.ghost, gX = gC.getContext('2d')!;
export function drawGhost(): void {
  const want = S.p === 1 && cam.fp && photo.ready && S.opened && !S.matched && S.phase === 'play' ? smooth(0.55, 0.86, photo.clarity) * P1.ghostMax : 0;
  ghost.op += (want - ghost.op) * 0.25;
  if (ghost.op < 0.01) {
    if (gC.style.opacity !== '0') gC.style.opacity = '0';
    return;
  }
  gC.style.opacity = ghost.op.toFixed(3);
  const sc = Math.min(DPR, 1.5), W2 = Math.round(D.stage.clientWidth * sc), H2 = Math.round(D.stage.clientHeight * sc);
  if (gC.width !== W2 || gC.height !== H2) {
    gC.width = W2;
    gC.height = H2;
  }
  if (!photo.amber) return;
  const s = H2 / photo.h, dw = photo.w * s;
  gX.globalAlpha = 1;
  gX.clearRect(0, 0, W2, H2);
  gX.drawImage(photo.amber, (W2 - dw) / 2, 0, dw, H2);
  gX.globalAlpha = (1 - photo.clarity) * 0.45;
  gX.drawImage(noiseC, 0, 0, W2, H2);
  gX.globalAlpha = 1;
}

/** Show the photo card (sliding in when anim). */
export function showPhoto(anim: boolean): void {
  const p = D.photo;
  p.hidden = false;
  if (anim && !RM) {
    p.classList.remove('in');
    void p.offsetWidth;
    p.classList.add('in');
  }
}

/** Tap or Enter/Space toggles the big view. */
export function initCards(): void {
  D.photo.addEventListener('click', () => D.photo.classList.toggle('big'));
  D.photo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      D.photo.classList.toggle('big');
    }
  });
}

/* ---------- puzzle 2: the signal arc ---------- */
export function drawSig(): void {
  const el = D.sig;
  if (el.hidden) return;
  let r = sig.rel, behind = false;
  if (r > 90) {
    r = 90;
    behind = true;
  } else if (r < -90) {
    r = -90;
    behind = true;
  }
  const x = 100 + 80 * Math.sin(rad(r)), y = 100 - 80 * Math.cos(rad(r));
  D.sigPip.setAttribute('cx', x.toFixed(1));
  D.sigPip.setAttribute('cy', y.toFixed(1));
  D.sigPip.setAttribute('r', (6 + sig.flash * 4).toFixed(1));
  if (el.classList.contains('clear') !== sig.clear) el.classList.toggle('clear', sig.clear);
  // where he can dig it up, the words above his head count: the arc steps back and points nowhere else
  if (el.classList.contains('here') !== sig.here) el.classList.toggle('here', sig.here);
  const lab = sig.here ? '足もと' : (sig.clear ? 'はっきり' : 'こもっている') + (behind ? '　うしろ' : '');
  if (sig.label !== lab) {
    D.sigL.textContent = lab;
    sig.label = lab;
  }
}

/* ---------- puzzle 4: the words card ---------- */
export function setWords(cold: boolean, hidden: boolean): void {
  D.w1.classList.toggle('on', cold);
  D.w2.classList.toggle('on', cold);
  D.w3.classList.toggle('on', hidden);
}
