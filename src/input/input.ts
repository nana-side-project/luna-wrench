// Input: keyboard, pointer drag to look, wheel zoom, the touch joystick and buttons, touch mode, and the
// portrait rotate notice (which pauses the game and the hint timers).
import { CAMERA, MOVE } from '../config/tuning';
import { audio, audioInit, toggleMute } from '../audio/sfx';
import { cam } from '../camera/state';
import { OP, S } from '../game/state';
import { actDown, actUp } from '../game/interact';
import { D } from '../ui/dom';
import { rwSkipOK, showRotate } from '../ui/overlays';
import { rwState } from '../ui/text';
import { IN, joy, keys, touch } from './controls';

const MOVE_KEYS = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

export function renderMute(): void {
  D.mute.textContent = audio.muted ? '音 OFF' : '音 ON';
}

function showTouch(): void {
  touch.mode = true;
  D.stage.classList.add('touchui');
  D.keys.hidden = true;
  if (S.opened || OP.touchOK) D.touch.hidden = false;
}

/** On phones and tablets: go full screen and lock landscape where the browser allows it. */
export function goLandscape(): void {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const lock = (): void => {
    try {
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (o && o.lock) o.lock('landscape').catch(() => {});
    } catch {
      /* not supported */
    }
  };
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    const fs = el.requestFullscreen || el.webkitRequestFullscreen;
    const r = fs && fs.call(el);
    if (r && (r as Promise<void>).then) (r as Promise<void>).then(lock, () => {});
    else lock();
  } catch {
    /* not supported */
  }
}

const portraitMQ = matchMedia('(orientation: portrait) and (pointer: coarse)');
/** Phones and tablets held upright get the rotate notice; the world waits, and hint timers don't run on. */
export function checkRotate(): void {
  const on = portraitMQ.matches;
  showRotate(on);
  if (on && !IN.rotPaused) {
    IN.rotPaused = performance.now();
    keys.clear();
    actUp();
    IN.waitHeld = false;
    joy.id = null;
    joy.x = joy.y = 0;
    D.joyK.style.transform = '';
  } else if (!on && IN.rotPaused) {
    S.t0 += performance.now() - IN.rotPaused;
    IN.rotPaused = 0;
  }
}

export function initInput(): void {
  const canvas = D.canvas;
  D.mute.addEventListener('click', () => {
    toggleMute();
    renderMute();
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (S.phase === 'op') {
      if (MOVE_KEYS.includes(k)) e.preventDefault();
      if ((k === 'e' || k === 'enter' || k === ' ') && !e.repeat) OP.press = true;
      if (OP.canMove && k !== 'e') {
        keys.add(k);
        if (k === ' ' && !e.repeat) IN.jumpBuf = MOVE.jumpBuffer;
      }
      return;
    }
    if (S.phase === 'reward') {
      if (['e', 'enter', ' '].includes(k) && !e.repeat) {
        if (D.rwNext.hidden) {
          e.preventDefault();
          if (rwSkipOK()) rwState.skip = true;
        } else if (k === 'e') D.rwNext.click();
      }
      return;
    }
    if (S.phase !== 'play') return;
    if (e.target && (e.target as HTMLElement).id === 'photo') return;
    if (MOVE_KEYS.includes(k)) e.preventDefault();
    if (k === 'e') {
      if (!e.repeat) {
        IN.eHeld = true;
        actDown();
      }
      return;
    }
    if (k === 'f' && !e.repeat) {
      cam.fp = !cam.fp;
      if (cam.fp) cam.fpPitch = 0.06;
      return;
    }
    if (k === 'escape') {
      D.photo.classList.remove('big');
      return;
    }
    if (k === ' ' && !e.repeat) IN.jumpBuf = MOVE.jumpBuffer;
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    keys.delete(k);
    if (k === 'e') actUp();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    actUp();
    IN.waitHeld = false;
  });

  // drag to look
  let drag: { id: number; x: number; y: number } | null = null;
  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    if (S.phase === 'op') OP.press = true;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || OP.lock) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (dx || dy) IN.camManualT = performance.now();
    cam.yaw -= dx * CAMERA.dragYaw;
    if (cam.fp) cam.fpPitch = Math.max(CAMERA.fpPitchMin, Math.min(CAMERA.fpPitchMax, cam.fpPitch - dy * CAMERA.dragPitch));
    else cam.pitch = Math.max(CAMERA.pitchMin, Math.min(CAMERA.pitchMax, cam.pitch + dy * CAMERA.dragPitch));
  });
  const endDrag = (e: PointerEvent): void => {
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      cam.dist = Math.max(CAMERA.distMin, Math.min(CAMERA.distMax, cam.dist + e.deltaY * CAMERA.wheel));
    },
    { passive: false },
  );

  // touch mode
  window.addEventListener('touchstart', showTouch, { once: true, passive: true });
  if (window.matchMedia('(pointer: coarse)').matches) showTouch();

  // joystick
  const joyEl = D.joy, joyK = D.joyK;
  const joyMove = (e: PointerEvent): void => {
    const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    joy.x = dx;
    joy.y = -dy;
    joyK.style.transform = `translate(${dx * 36}px,${dy * 36}px)`;
  };
  joyEl.addEventListener('pointerdown', (e) => {
    joy.id = e.pointerId;
    try {
      joyEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    joyMove(e);
  });
  joyEl.addEventListener('pointermove', (e) => {
    if (joy.id === e.pointerId) joyMove(e);
  });
  const joyEnd = (e: PointerEvent): void => {
    if (joy.id === e.pointerId) {
      joy.id = null;
      joy.x = joy.y = 0;
      joyK.style.transform = '';
    }
  };
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);

  // touch buttons: a quick tap, or one just before landing, still jumps
  D.tJump.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    IN.jumpQueued = true;
  });
  D.tWait.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audioInit();
    IN.waitHeld = true;
  });
  (['pointerup', 'pointercancel', 'pointerleave'] as const).forEach((n) =>
    D.tWait.addEventListener(n, () => {
      IN.waitHeld = false;
    }),
  );
  D.tEye.addEventListener('click', () => {
    cam.fp = !cam.fp;
    if (cam.fp) cam.fpPitch = 0.1;
  });
  D.tAct.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (S.phase === 'op') {
      OP.press = true;
      return;
    }
    IN.actHeld = true;
    IN.eHeld = true;
    actDown();
  });
  (['pointerup', 'pointercancel', 'pointerleave'] as const).forEach((n) =>
    D.tAct.addEventListener(n, () => {
      if (IN.actHeld) {
        IN.actHeld = false;
        actUp();
      }
    }),
  );

  // rotate notice
  if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', checkRotate);
  else (portraitMQ as MediaQueryList & { addListener: (f: () => void) => void }).addListener(checkRotate);
  window.addEventListener('resize', checkRotate);
  checkRotate();
}
