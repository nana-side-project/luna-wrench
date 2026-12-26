// What Bolt can do where he stands: talk to Mira at the rocket, dig anywhere (holding E), install a part at the
// rocket (holding E). Holds use real elapsed time so they last the same on slow devices.
import { IRON } from '../config/tuning';
import { cueMusic } from '../audio/music';
import { audioInit, cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { dust, emit } from '../fx/particles';
import { addHole } from '../fx/ground-marks';
import { aimLamp } from '../world/lamp';
import { heightAt } from '../world/terrain';
import { B } from '../actors/bolt';
import { cam } from '../camera/state';
import { IN } from '../input/controls';
import { D } from '../ui/dom';
import { actionNow, actText, hideHint, renderGoal, toast, updatePrompt } from '../ui/hud';
import { bench, benchHere, pressBench } from './bench';
import { needOf } from './holds';
import { rocketName } from './names';
import { canMend, mending } from '../story/mending';
import { lookAgain } from '../ui/sight';
import { goOn, miraLine } from '../ui/text';
import { darkUnder, ironLeft, richAt } from '../world/iron-dug';
import { askNext, curPart, curPuzzle, finishInstall } from './flow';
import { asking, canGather, endCalm, gather, gatherText, gathering, justGave, scoopAt } from './gather';
import { beginPour, endPour, iron, isFull, pour, stepPour } from './iron';
import { G, OP, S, type Interaction } from './state';
import { throwing } from './throwing';

const NOTHING = ['何もなかった', '出てきたのは、ただの石ころ', 'さらさらの砂だけ', '何もない。掘った跡だけが残った'];

/** What she says to something Bolt did just now. */
const REACT = { now: true, brief: true } as const;

/**
 * The button of the hold under way. down: he has dug dark sand with it and it is still held, so he digs on wherever his
 * hand comes over more of it; let: it was let go, but what he has begun comes to its least end (never an empty press).
 */
const press = { down: false, let: false };

/** Where his hand goes into the ground. */
const hand = (): { x: number; z: number } => ({ x: B.pos.x + Math.sin(B.face) * 0.8, z: B.pos.z + Math.cos(B.face) * 0.8 });

export function findInteract(): Interaction | null {
  if (S.done || asking.on) return null;
  // on the bench's own page there is only handing in (its button calls actDown and actUp); while he aims his hands are full
  if (bench.open) return bench.page && iron.back >= 1 ? { type: 'give' } : null;
  if (throwing.aiming) return null;
  const d = Math.hypot(B.pos.x, B.pos.z);
  if (d < 6.5 && S.carry) return { type: 'install' };
  const at = hand(), dark = canGather() && !S.carry && !S.found && ironLeft(at.x, at.z);
  // digging goes on until he lets go: what he has just scooped up is not handed in under the same finger
  if (dark && !isFull() && (G.holdKind === 'dig' || press.down)) return digHere(true);
  // by the ship, what comes first (gathering.md, D): the part in his arms (above), the workbench, the sand on
  // his back, and with empty hands her voice; but where he stands on dark sand a few steps off, he may dig it first.
  // Handing in, once begun, runs on a little farther out.
  const here = S.carry || G.holdKind === 'give' ? null : benchHere();
  if (here) return { type: 'bench', raise: here === 'raise' };
  if (!S.carry && canGather() && iron.back >= 1 && d < (G.holdKind === 'give' ? IRON.giveKeep : IRON.giveR)) return { type: 'give' };
  if (d < 6.5 && !gathering()) return { type: 'talk' };
  if (d < IRON.askR || (d < 6.5 && !dark)) return justGave() ? null : { type: 'ask' };
  return S.carry || S.found ? null : digHere(dark);
}
function digHere(iron: boolean): Interaction {
  if (gathering()) return { type: 'dig', iron }; // of the next part nobody has spoken yet
  const P = curPart();
  return { type: 'dig', iron, near: Math.hypot(B.pos.x - P.home.x, B.pos.z - P.home.z) < 12 };
}

/** E pressed (or the touch action button). */
export function actDown(): void {
  if (S.phase !== 'play' || !G.inter) return;
  audioInit();
  if (G.inter.type === 'talk') {
    talkMira();
    return;
  }
  if (G.inter.type === 'ask') {
    if (gather.calm) endCalm(); // the button does not say yet what it would do
    else if (goOn()) void askNext();
    return;
  }
  if (G.inter.type === 'bench') {
    pressBench();
    return;
  }
  press.let = false;
  if (G.inter.type === 'install' && canMend(S.p)) {
    void finishInstall(); // the press decides, his hands do the rest
    return;
  }
  G.holdKind = G.inter.type;
}
/** E released. */
export function actUp(): void {
  IN.eHeld = press.down = false;
  // sand that is on its way comes up, or in: a hand-in runs a moment at least, a scoop more than half done is one
  if (G.holdKind === 'give' || (G.holdKind === 'dig' && G.inter?.iron && G.holdT >= needOf('dig', true) * IRON.scoopLeast)) {
    press.let = true;
    return;
  }
  G.holdKind = null;
  G.holdT = 0;
}

/** Content may stage the talk (main.ts: story/first-word.ts). True when it did; it calls talk() itself. */
export const talkHooks = { stage: (talk: () => void): boolean => (void talk, false) };

function talkMira(): void {
  if (!goOn()) return;
  const talk = (): void => curPuzzle().talk();
  if (!talkHooks.stage(talk)) talk();
}

function finishDig(held: boolean): void {
  const PZ = curPuzzle(), P = curPart(), { x: hx, z: hz } = hand(), gy = heightAt(hx, hz);
  press.down = false;
  cue('dug', { level: canGather() && darkUnder(hx, hz) ? 0.55 : 1 });
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * 6.28, v = 0.5 + Math.random() * 1.6;
    emit(dust, hx, gy + 0.1, hz, Math.cos(a) * v, 0.9 + Math.random() * 2, Math.sin(a) * v, 1.8 + Math.random() * 1.4, 0.75, 0.72, 0.66);
  }
  const d = Math.hypot(hx - P.home.x, hz - P.home.z), dark = darkUnder(hx, hz);
  addHole(hx, hz, dark && canGather());
  if (d < P.hit && !gathering()) {
    hideHint(); // whatever it still said about the search
    S.found = true;
    S.times[S.p - 1] = (performance.now() - S.t0) / 1000;
    PZ.onFound();
    aimLamp(null); // found by himself or not: nothing is left to point at
    if (!P.m.visible) P.m.position.set(hx, gy + 0.05, hz);
    P.m.visible = true;
    P.gl.material.opacity = 0.8;
    B.carryMesh = { m: P.m, gl: P.gl, t: 0, from: P.m.position.clone() };
    toast(`${P.name}を見つけた！　ロケットまで運ぼう`, 'good', 3200);
    cue('found', { at: 0.12 });
    cueMusic('found');
    renderGoal();
    const [line, speed] = PZ.foundLine;
    setTimeout(() => void miraLine(line, speed, { now: true }), 300);
    return;
  }
  // dark sand is never a miss: it gives iron, and only where a part is near as well does the search answer too
  const got = dark && canGather() ? scoopAt(hx, hz) : 0;
  if (d < P.near && !gathering()) {
    PZ.onDigNear?.();
    B.tilt = 0.8;
    cue('digNear', { at: 0.1 });
    toast('ここじゃない。でも、近い気がする', '', 2000);
    void miraLine('……チカイ……', undefined, REACT);
  } else if (got) {
    // he keeps holding, he keeps digging; when this place is empty he goes on where his hand comes over more
    press.down = held && !isFull();
    IN.eHeld = press.down && ironLeft(hx, hz);
  } else if (dark && canGather() && isFull()) {
    toast(gatherText.full, '', 1600);
  } else {
    B.tilt = 0.9;
    cue('digNothing', { at: 0.1 });
    toast(NOTHING[G.nothings++ % NOTHING.length], '', 1800);
    if (gathering() && !iron.dug) lookAgain('iron'); // he is looking for something: his eye goes to the dark sand once more
    if (dark || gathering()) return; // counted for nothing
    G.farDigs++;
    PZ.onDigFar?.(G.farDigs);
  }
}

/** Two scoops in one hold, each with a wooden tick, the second higher: progress from u0 to u1 (0..1). */
function digSound(u0: number, u1: number, iron: boolean): void {
  if (iron) {
    // dark sand only sifts through his hand: he does it many times on end, and it answers with notes of its own
    if (u0 === 0) cue('ironSift');
    return;
  }
  if (u0 === 0 || (u0 < 0.5 && u1 >= 0.5)) {
    cue('scoop');
    cue('digTick', { hz: note(u0 === 0 ? 'A4' : 'D5'), at: 0.06 });
  }
}

/** What the button on a touch screen reads. */
const LABEL: Record<Interaction['type'], (i: Interaction) => string> = {
  talk: () => `${rocketName()}の声`,
  install: () => '長押しで取付',
  // with a full back there is nothing to dig for, unless a part may lie here
  dig: (i) => (isFull() && (gathering() || (i.iron && !i.near)) ? '…' : i.iron ? gatherText.digButton : '長押しで掘る'),
  give: () => gatherText.giveButton,
  ask: () => gatherText.askButton,
  bench: (i) => (i.raise ? gatherText.benchRaiseButton : gatherText.benchOpenButton),
};

/** Per frame, with real elapsed time: holds, the prompt and the touch action label. */
export function updateInteract(dt: number): void {
  const inter = (G.inter = S.phase === 'play' ? findInteract() : null);
  if (G.holdKind && (!inter || inter.type !== G.holdKind)) G.holdKind = null;
  if (G.holdKind === 'dig' && !B.ground) G.holdKind = null;
  if (S.phase !== 'play') press.down = press.let = false;
  if (press.down && !G.holdKind && inter?.iron && !isFull()) {
    const { x, z } = hand();
    if (richAt(x, z) >= IRON.strollRich) IN.eHeld = true;
  }
  if (IN.eHeld && !G.holdKind && inter && inter.type !== 'talk' && inter.type !== 'ask' && inter.type !== 'bench' && S.phase === 'play' && (inter.type !== 'dig' || B.ground)) G.holdKind = inter.type;
  if (G.holdKind === 'install' && canMend(S.p)) {
    // he came to her with the button held
    G.holdKind = null;
    void finishInstall();
    G.inter = null;
  }
  if (G.holdKind === 'install' && cam.fp) cam.fp = false;
  if (press.let && G.holdKind === 'give' && pour.out > 0 && pour.t >= IRON.pourLeast) G.holdKind = null;
  if (!G.holdKind) press.let = false;
  if (G.holdKind !== 'give') endPour(); // he let go, or was taken away: the rest stays on his back
  else {
    beginPour();
    stepPour(dt);
    if (!pour.on) {
      G.holdKind = null;
      IN.eHeld = false;
      G.inter = findInteract();
    }
  }
  if (G.holdKind === 'dig' || G.holdKind === 'install') {
    const need = needOf(G.holdKind, !!inter?.iron), u0 = G.holdT / need;
    G.holdT += dt;
    if (G.holdKind === 'dig') digSound(u0, G.holdT / need, !!inter?.iron && !isFull());
    if (G.holdT >= need) {
      const k = G.holdKind;
      G.holdKind = null;
      G.holdT = 0;
      if (k === 'dig') {
        const held = IN.eHeld;
        IN.eHeld = false;
        finishDig(held);
      } else void finishInstall();
      G.inter = S.phase === 'play' ? findInteract() : null; // the prompt goes with it: the line about the find stands low
    }
  } else G.holdT = 0;
  updatePrompt(gather.calm || bench.open ? null : G.inter, G.holdKind, G.holdKind === 'give' ? pour.out / Math.max(1, pour.whole) : G.holdKind ? G.holdT / needOf(G.holdKind, !!G.inter?.iron) : 0, gathering() ? '' : curPart().name);
  if (mending.on && !OP.actLabel) return; // the word he pressed stays until the part sits
  if (S.phase === 'op' || mending.on) {
    D.tAct.textContent = OP.actLabel || '…';
    D.tAct.classList.toggle('idle', D.tAct.textContent === '…');
    return;
  }
  // chapter 2 on, the chapter's interactions name the button (「長押しで　拾う」, 「向ける」, 「…」)
  const ov = actionNow();
  const lab = ov ? actText(ov) : !G.inter || gather.calm ? '…' : LABEL[G.inter.type](G.inter);
  if (D.tAct.textContent !== lab) {
    D.tAct.textContent = lab;
    D.tAct.classList.toggle('idle', lab === '…'); // on a phone it steps back while there is nothing to do
  }
}
