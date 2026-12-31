// Input: keyboard, pointer drag to look, wheel zoom, the touch joystick and buttons, touch mode, and the
// portrait rotate notice (which pauses the game and the hint timers). From chapter 2's framework: Esc or a tap on
// the BOLT-7 status opens the pause menu, H asks Mira (chapter 2 on),
// the drag-look speed follows 「画面を回す速さ」, and every input resets the idle-nudge timer. M turns the sound off and on
// (the sound controls themselves are ui/volume.ts). While the player only watches (ui/watch.ts) nothing here reaches the game: what is
// held is let go when a scene begins, and what is still held when it is over does nothing until it is used anew.
import { CAMERA, MOVE } from '../config/tuning';
import { audioInit } from '../audio/sfx';
import { cam } from '../camera/state';
import { OP, S, SETTINGS, setPaused } from '../game/state';
import { actDown, actUp } from '../game/interact';
import { ask, noteInput } from '../game/hints';
import { inLaterChapter } from '../game/chapters';
import { seqState } from '../story/sequencer';
import { D } from '../ui/dom';
import { action, actionNow } from '../ui/hud';
import { closeMenu, menuOpen, menuTab, openMenu } from '../ui/menu';
import { rwSkipOK, showRotate } from '../ui/overlays';
import { rwState } from '../ui/text';
import { askLeave, leaveScene, onWatch, watch } from '../ui/watch';
import { initVolume, renderVolume, switchSound, volumeKey } from '../ui/volume';
import { bench, closeBench } from '../game/bench';
import { cancelThrow, throwDown, throwSlide, throwUp } from '../game/throwing';
import { IN, actHooks, joy, keys, touch } from './controls';

/**
 * The action press: the chapter's interactions first (chapter 2 on), then the framework's 「ミラの声」 by the rocket
 * (asks Mira, 7.1), then chapter 1's.
 */
function actPress(): void {
  if (actHooks.down()) return;
  const a = actionNow();
  if (a && a === action.dflt && a.verb === 'talk') {
    ask();
    return;
  }
  actDown();
}
function actRelease(): void {
  actHooks.up();
  actUp();
}

const MOVE_KEYS = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

/** Draw the sound controls from the current state (main.ts and the pause menu call this). */
export const renderMute = renderVolume;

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
    setPaused('rotate', true);
    releaseHeld();
  } else if (!on && IN.rotPaused) {
    IN.rotPaused = 0;
    setPaused('rotate', false); // shifts S.t0 by the paused time, as before
  }
}

/** Let go of everything held (the rotate notice, the pause menu or a scene took over). */
export function releaseHeld(): void {
  keys.clear();
  actRelease();
  cancelThrow();
  IN.waitHeld = IN.actHeld = IN.jumpQueued = false;
  IN.jumpBuf = 0;
  joy.id = null;
  joy.x = joy.y = 0;
  D.joyK.style.transform = '';
}

/**
 * The pause menu may open now: not on the cold screen, the end card or under the rotate notice, and not during
 * chapter 1's test fire (its waits are plain timers that would run on behind the menu; the sequencer's scenes hold).
 */
export function menuAllowed(): boolean {
  if (S.phase === 'cine' && !inLaterChapter() && !seqState.id) return false;
  return S.phase !== 'cold' && S.phase !== 'end' && !IN.rotPaused && D.cold.hidden;
}

export function initInput(): void {
  const canvas = D.canvas;
  initVolume();
  // the BOLT-7 status opens the pause menu (not during the opening: its taps open Bolt's eyes)
  const statusOpen = (e: Event): void => {
    if (S.phase === 'op' || !menuAllowed()) return;
    e.preventDefault();
    openMenu();
  };
  D.status.addEventListener('click', statusOpen);
  D.status.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') statusOpen(e);
  });
  D.ask.addEventListener('click', () => {
    noteInput();
    ask();
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (!(k === 'e' && e.repeat)) noteInput(); // E still held is not a new input
    // the sound button or slider, reached with Tab (Esc closes the menu wherever the focus is)
    if (!(menuOpen() && k === 'escape') && volumeKey(e)) return;
    // M: sound off / on, any time after the start
    if (k === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && S.phase !== 'cold') {
      if (!e.repeat) switchSound();
      return;
    }
    if (menuOpen()) {
      if (k === 'escape' && !e.repeat) {
        e.preventDefault();
        closeMenu();
      } else if (k === 'tab') menuTab(e);
      return; // the menu's own buttons take Enter / Space
    }
    if (k === 'escape' && !e.repeat && S.phase !== 'play' && menuAllowed()) {
      e.preventDefault();
      openMenu();
      return;
    }
    if (watch.on && S.phase !== 'reward') {
      if (MOVE_KEYS.includes(k)) e.preventDefault();
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'enter' || (k === ' ' && e.target === D.leave)) {
        e.preventDefault();
        leaveScene();
      } else askLeave();
      return;
    }
    if (e.repeat && !keys.has(k) && (S.phase === 'op' || S.phase === 'play')) {
      if (MOVE_KEYS.includes(k)) e.preventDefault();
      return; // held since a scene: no step and no leap until it is pressed anew
    }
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
    if (bench.page && k === ' ') {
      if (!(e.target instanceof HTMLButtonElement)) e.preventDefault(); // on a card the browser presses it
      return;
    }
    if (MOVE_KEYS.includes(k)) e.preventDefault();
    if (k === 'e') {
      if (!e.repeat) {
        IN.eHeld = true;
        actPress();
      }
      return;
    }
    if (k === 'h' && !e.repeat && inLaterChapter()) {
      ask();
      return;
    }
    if (k === 'f' && !e.repeat) {
      if (actHooks.second()) return;
      cam.fp = !cam.fp;
      if (cam.fp) cam.fpPitch = 0.06;
      return;
    }
    if (k === 'r') {
      if (!e.repeat) throwDown();
      return;
    }
    if (k === 'escape') {
      if (bench.open) return closeBench();
      // a big photo shrinks first; otherwise Esc pauses
      if (D.photo.classList.contains('big')) D.photo.classList.remove('big');
      else if (!e.repeat && menuAllowed()) openMenu();
      return;
    }
    if (k === ' ' && !e.repeat) IN.jumpBuf = MOVE.jumpBuffer;
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    keys.delete(k);
    if (k === 'e') actRelease();
    if (k === 'r') throwUp();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    actRelease();
    cancelThrow();
    IN.waitHeld = false;
  });
  window.addEventListener('pointerdown', () => noteInput(), { capture: true, passive: true });

  // a finger that lay on the screen while a scene ended turns nothing; where the stick is, it is his thumb, and takes it up again once it moves
  const lay = new Map<number, { x: number; y: number }>(), thumbAt = { x: 0, y: 0 };
  const takesUp = (e: PointerEvent): boolean => {
    const p = lay.get(e.pointerId);
    if (!p) return false;
    if (watch.on) return Object.assign(p, { x: e.clientX, y: e.clientY }), true;
    const r = D.joy.getBoundingClientRect();
    if (joy.id !== null || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 14) return true;
    lay.delete(e.pointerId);
    stick(e);
    return true;
  };
  for (const n of ['pointerup', 'pointercancel'] as const) window.addEventListener(n, (e) => lay.delete(e.pointerId), true);
  onWatch.push(() => {
    if (joy.id !== null) lay.set(joy.id, { ...thumbAt });
    drag = null;
    IN.looking = false;
    releaseHeld();
  });

  // drag to look
  let drag: { id: number; x: number; y: number } | null = null;
  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    if (watch.on) return void lay.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (S.phase === 'op') OP.press = true;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    IN.looking = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (takesUp(e) || !drag || drag.id !== e.pointerId || OP.lock) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (dx || dy) {
      IN.camManualT = performance.now();
      noteInput();
    }
    const sp = SETTINGS.camSpeed; // 「画面を回す速さ」 (1 = chapter 1's speed)
    cam.yaw -= dx * CAMERA.dragYaw * sp;
    if (cam.fp) cam.fpPitch = Math.max(CAMERA.fpPitchMin, Math.min(CAMERA.fpPitchMax, cam.fpPitch - dy * CAMERA.dragPitch * sp));
    else cam.pitch = Math.max(CAMERA.pitchMin, Math.min(CAMERA.pitchMax, cam.pitch + dy * CAMERA.dragPitch * sp));
  });
  const endDrag = (e: PointerEvent): void => {
    if (!drag || drag.id !== e.pointerId) return;
    drag = null;
    IN.looking = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (watch.on) return;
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
    Object.assign(thumbAt, { x: e.clientX, y: e.clientY });
    joy.x = dx;
    joy.y = -dy;
    noteInput();
    joyK.style.transform = `translate(${dx * 36}px,${dy * 36}px)`;
  };
  const stick = (e: PointerEvent): void => {
    joy.id = e.pointerId;
    try {
      joyEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    joyMove(e);
  };
  joyEl.addEventListener('pointerdown', stick);
  joyEl.addEventListener('pointermove', (e) => {
    if (joy.id === e.pointerId) joyMove(e);
    else takesUp(e);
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
  // what a chapter does with it comes at once, as with the other buttons: with a thumb on the stick a browser makes no click of a tap
  let took = false;
  D.tEye.addEventListener('pointerdown', () => void (took = actHooks.second()));
  D.tEye.addEventListener('click', () => {
    if (took) return void (took = false);
    cam.fp = !cam.fp;
    if (cam.fp) cam.fpPitch = 0.1;
  });
  const thumb = { id: -1, x: 0 };
  D.tThrow.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Object.assign(thumb, { id: e.pointerId, x: e.clientX });
    try {
      D.tThrow.setPointerCapture(e.pointerId); // a finger that slides off still aims
    } catch {
      /* ignore */
    }
    audioInit();
    throwDown();
  });
  D.tThrow.addEventListener('pointermove', (e) => {
    if (e.pointerId !== thumb.id) return;
    throwSlide((e.clientX - thumb.x) * SETTINGS.camSpeed);
    thumb.x = e.clientX;
    noteInput();
  });
  D.tThrow.addEventListener('pointerup', throwUp);
  D.tThrow.addEventListener('pointercancel', cancelThrow);
  D.tAct.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (S.phase === 'op') {
      OP.press = true;
      return;
    }
    IN.actHeld = true;
    IN.eHeld = true;
    actPress();
  });
  (['pointerup', 'pointercancel', 'pointerleave'] as const).forEach((n) =>
    D.tAct.addEventListener(n, () => {
      if (IN.actHeld) {
        IN.actHeld = false;
        actRelease();
      }
    }),
  );

  // rotate notice
  if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', checkRotate);
  else (portraitMQ as MediaQueryList & { addListener: (f: () => void) => void }).addListener(checkRotate);
  window.addEventListener('resize', checkRotate);
  checkRotate();
}
