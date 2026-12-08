// What Bolt can do where he stands: talk to Mira at the rocket, dig anywhere (holding E), install a part at the
// rocket (holding E). Holds use real elapsed time so they last the same on slow devices.
import { HOLD } from '../config/tuning';
import { audioInit, noiseBurst, tone } from '../audio/sfx';
import { dust, emit } from '../fx/particles';
import { addHole } from '../fx/ground-marks';
import { heightAt } from '../world/terrain';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { IN } from '../input/controls';
import { D } from '../ui/dom';
import { actionNow, actText, renderGoal, toast, updatePrompt } from '../ui/hud';
import { mline, miraLine } from '../ui/text';
import { curPart, curPuzzle, finishInstall } from './flow';
import { G, OP, S, type Interaction } from './state';

const NOTHING = ['何もなかった', '出てきたのは、ただの石ころ', 'さらさらの砂だけ', '何もない。掘った跡だけが残った'];

export function findInteract(): Interaction | null {
  if (S.done) return null;
  if (Math.hypot(B.pos.x, B.pos.z) < 6.5) return S.carry ? { type: 'install' } : { type: 'talk' };
  if (S.carry || S.found) return null;
  const P = curPart();
  return { type: 'dig', near: Math.hypot(B.pos.x - P.home.x, B.pos.z - P.home.z) < 12 };
}

/** E pressed (or the touch action button). */
export function actDown(): void {
  if (S.phase !== 'play' || !G.inter) return;
  audioInit();
  if (G.inter.type === 'talk') {
    talkMira();
    return;
  }
  G.holdKind = G.inter.type;
}
/** E released. */
export function actUp(): void {
  IN.eHeld = false;
  G.holdKind = null;
  G.holdT = 0;
}

function talkMira(): void {
  if (mline.busy) return;
  curPuzzle().talk();
}

function finishDig(): void {
  const PZ = curPuzzle(), P = curPart(), fx = Math.sin(B.face), fz = Math.cos(B.face), hx = B.pos.x + fx * 0.8, hz = B.pos.z + fz * 0.8, gy = heightAt(hx, hz);
  addHole(hx, hz);
  noiseBurst(420, 0.12, 0.35);
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * 6.28, v = 0.5 + Math.random() * 1.6;
    emit(dust, hx, gy + 0.1, hz, Math.cos(a) * v, 0.9 + Math.random() * 2, Math.sin(a) * v, 1.8 + Math.random() * 1.4, 0.75, 0.72, 0.66);
  }
  const d = Math.hypot(hx - P.home.x, hz - P.home.z);
  if (d < P.hit) {
    S.found = true;
    S.times[S.p - 1] = (performance.now() - S.t0) / 1000;
    PZ.onFound();
    if (!P.m.visible) P.m.position.set(hx, gy + 0.05, hz);
    P.m.visible = true;
    P.gl.material.opacity = 0.8;
    B.carryMesh = { m: P.m, gl: P.gl, t: 0, from: P.m.position.clone() };
    toast(`${P.name}を見つけた！　ロケットまで運ぼう`, 'good', 3200);
    tone(660, 'triangle', 0.08, 0.25);
    setTimeout(() => tone(880, 'triangle', 0.08, 0.35), 140);
    renderGoal();
    const [line, speed] = PZ.foundLine;
    setTimeout(() => void miraLine(line, speed), 300);
  } else if (d < P.near) {
    PZ.onDigNear?.();
    B.tilt = 0.8;
    tone(520, 'sine', 0.03, 0.12);
    toast('ここじゃない。でも、近い気がする', '', 2000);
    void miraLine('……チカイ……');
  } else {
    B.tilt = 0.9;
    tone(260, 'triangle', 0.035, 0.14);
    setTimeout(() => tone(200, 'triangle', 0.035, 0.16), 110);
    toast(NOTHING[G.farDigs % NOTHING.length], '', 1800);
    G.farDigs++;
    PZ.onDigFar?.(G.farDigs);
  }
}

/** Per frame, with real elapsed time: holds, the prompt and the touch action label. */
export function updateInteract(dt: number): void {
  const inter = (G.inter = S.phase === 'play' ? findInteract() : null);
  if (G.holdKind && (!inter || inter.type !== G.holdKind)) G.holdKind = null;
  if (G.holdKind === 'dig' && !B.ground) G.holdKind = null;
  if (IN.eHeld && !G.holdKind && inter && inter.type !== 'talk' && S.phase === 'play' && (inter.type !== 'dig' || B.ground)) G.holdKind = inter.type;
  if (G.holdKind === 'install' && cam.fp) cam.fp = false;
  if (G.holdKind) {
    G.holdT += dt;
    const need = HOLD[G.holdKind];
    if (G.holdKind === 'dig' && Math.random() < dt * 14) tone(900 + Math.random() * 400, 'sine', 0.015, 0.04);
    if (G.holdT >= need) {
      const k = G.holdKind;
      G.holdKind = null;
      G.holdT = 0;
      if (k === 'dig') {
        IN.eHeld = false;
        finishDig();
      } else finishInstall();
    }
  } else G.holdT = 0;
  updatePrompt(G.inter, G.holdKind, G.holdT, curPart().name);
  if (S.phase === 'op') {
    D.tAct.textContent = OP.actLabel || '…';
    return;
  }
  // chapter 2 on, the chapter's interactions name the button (「長押しで　拾う」, 「向ける」, 「…」)
  const ov = actionNow();
  const lab = ov ? actText(ov) : !G.inter ? '…' : G.inter.type === 'talk' ? 'ミラの声' : G.inter.type === 'install' ? '長押しで取付' : '長押しで掘る';
  if (D.tAct.textContent !== lab) D.tAct.textContent = lab;
}
