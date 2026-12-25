// Sound made visible: one thin amber ring where the wrench hits the ship (or a stone her hull, in a movie), for players who have no sound on.
import type * as THREE from 'three';
import { KNOCK } from '../config/tuning';
import { V } from '../core/three-helpers';
import { reduced } from '../game/state';
import { camera } from '../render/renderer';
import { D } from './dom';

const at = V(0, 0, 0);

/** Draw the ring at a point of the world (of the cabin, with its camera; bold: on a light wall). It opens and fades; with reduced motion it stands still for a moment. */
export function knockRing(world: THREE.Vector3, eye: THREE.Camera = camera, bold = false): void {
  eye.updateMatrixWorld();
  at.copy(world).project(eye);
  if (at.z > 1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.1) return; // behind the view or outside it
  const el = document.createElement('i'), still = reduced();
  el.className = 'knock' + (still ? ' still' : '') + (bold ? ' bold' : '');
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${((at.x + 1) / 2) * 100}%`;
  el.style.top = `${((1 - at.y) / 2) * 100}%`;
  el.style.width = el.style.height = `${KNOCK.to}px`;
  D.stage.append(el);
  const secs = (still ? KNOCK.stillSecs : KNOCK.secs) * (bold ? KNOCK.bold : 1), opacity = bold ? 1 : KNOCK.opacity;
  const end = { transform: 'translate(-50%,-50%) scale(1)' };
  if (still) el.style.opacity = String(opacity * 0.7);
  else el.animate([{ transform: `translate(-50%,-50%) scale(${KNOCK.from / KNOCK.to})`, opacity }, { ...end, opacity: 0 }], { duration: secs * 1000, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
  setTimeout(() => el.remove(), secs * 1000);
}
