// What Bolt can do where he stands: talk to Mira at the rocket, dig anywhere (holding E), install a part at the
// rocket (one press: story/mending.ts does the rest). Holds use real elapsed time so they last the same on slow devices; how
// long each lasts: holds.ts.
import { HOLDS } from '../config/line';
import { IRON } from '../config/tuning';
import { cueMusic } from '../audio/music';
import { audioInit, cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { dust, emit } from '../fx/particles';
import { addHole } from '../fx/ground-marks';
import { aimLamp } from '../world/lamp';
import { heightAt } from '../world/terrain';
import { B, turnBolt } from '../actors/bolt';
import { IN } from '../input/controls';
import { D } from '../ui/dom';
import { actionNow, actText, hideHint, renderGoal, toast, updatePrompt } from '../ui/hud';
import { bench, benchHere, pressBench } from './bench';
import { faceTo, handAt, landing, reach, within } from './dig-rules';
import { giveSecs, needOf, newPress, scooped } from './holds';
import { line } from './line';
import { sealLack } from './line-rules';
import { rocketName } from './names';
import { lookAgain } from '../ui/sight';
import { watching } from '../ui/watch';
import { goOn, miraLine } from '../ui/text';
import { darkUnder, ironLeft, richAt } from '../world/iron-dug';
import { curPart, curPuzzle, finishInstall } from './flow';
import { canGather, gather, gatherText, gathering, leadStep, scoopAt } from './gather';
import { beginPour, endPour, iron, isFull, kit, pour, stepPour } from './iron';
import { amounts } from './patching';
import { plating } from './plating';
import { G, OP, S, type HoldKind, type Interaction } from './state';
import { throwing } from './throwing';

const NOTHING = ['何もなかった', '出てきたのは、ただの石ころ', 'さらさらの砂だけ', '何もない。掘った跡だけが残った'];

/** What she says to something Bolt did just now. */
const REACT = { now: true, brief: true } as const;

/**
 * The button of the hold under way. down: he has dug dark sand with it and it is still held, so he digs on wherever his
 * hand comes over more of it; let: it was let go, but what he has begun comes to its least end (never an empty press).
 * here: 「ここを掘る」 has stood during it, so it finds the part, also if he slides a step on meanwhile or has yet to turn to it.
 */
const press = { down: false, let: false, here: false };

/** Where his hand goes into the ground. */
const hand = (): { x: number; z: number } => handAt(B.pos, B.face);

export function findInteract(): Interaction | null {
  if (S.done || line.seen || gather.calm || plating.on) return null; // the view is on the ship, or he is up at his plates
  const step = leadStep();
  if (gathering() && !step && !pour.on) return null; // the tear is closed: the view goes there with the next picture
  // on the bench's own page there is only handing in (its button calls actDown and actUp), and in the first iron only the
  // one tool; while he aims his hands are full
  if (bench.open) return bench.page && !bench.film && !step && iron.back >= 1 ? { type: 'give' } : null;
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
  // in line, he brings it only when it is iron that is wanted; and while more is wanted, dark sand under his hand comes first where he may dig
  const wanted = step !== 'raise' && step !== 'open' && !(dark && d >= IRON.digR && (step === 'dig' || step === 'comb'));
  if (!S.carry && canGather() && iron.back >= 1 && (wanted || G.holdKind === 'give') && d < (G.holdKind === 'give' ? IRON.giveKeep : IRON.giveR)) return { type: 'give' };
  if (d < 6.5 && !gathering()) return { type: 'talk' };
  if (d < IRON.digR || (d < 6.5 && !dark)) return null; // in the first iron she has no words yet
  return S.carry || S.found ? null : digHere(dark);
}
function digHere(iron: boolean): Interaction {
  if (gathering()) return { type: 'dig', iron }; // of the next part nobody has spoken yet
  if (G.holdKind === 'dig' && press.here) return { type: 'dig', iron: !!G.inter?.iron, here: true };
  const P = curPart();
  // he digs only once he is down again: over it in a long jump, nothing is promised that he flies past
  const down = B.ground || reach(landing(B.pos, B.pos.y - heightAt(B.pos.x, B.pos.z), B.vel.x, B.vel.z, B.vy), B.face, P.home, P.hit);
  const at = down ? reach(B.pos, B.face, P.home, P.hit) : null;
  // he turns round for it only on pale soil: on dark sand he digs where his hand is, for iron
  return { type: 'dig', iron, here: at === 'hand' || (at === 'turn' && !iron) };
}
/** The button is down on something that is held. */
function beginHold(i: Interaction): void {
  G.holdKind = i.type as HoldKind;
  press.here = i.type === 'dig' && !!i.here;
}

/** E pressed (or the touch action button). */
export function actDown(): void {
  if (S.phase !== 'play' || !G.inter) return;
  audioInit();
  if (G.inter.type === 'talk') {
    talkMira();
    return;
  }
  if (G.inter.type === 'bench') {
    pressBench();
    return;
  }
  press.let = false;
  if (G.inter.type === 'install') {
    void finishInstall(); // the press decides, his hands do the rest
    return;
  }
  newPress();
  beginHold(G.inter);
}
/** E released. */
export function actUp(): void {
  IN.eHeld = press.down = false;
  // sand that is on its way comes up, or in: a hand-in runs a moment at least, a scoop more than half done is one
  if (G.holdKind === 'give' || (G.holdKind === 'dig' && G.inter?.iron && G.holdT >= needOf(true) * IRON.scoopLeast)) {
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
  const talk = (): void => {
    if (curPuzzle().talk() !== false) S.lost = 0; // she has just helped
  };
  if (!talkHooks.stage(talk)) talk();
}

/** A part lies within reach of his hand there. */
function partAt(x: number, z: number): boolean {
  const P = curPart();
  return !gathering() && within({ x, z }, P.home, P.hit);
}

/** He looks at what he digs up, if his hand would miss it otherwise. */
function turnToPart(): void {
  const { home, hit } = curPart();
  if (reach(B.pos, B.face, home, hit) !== 'hand') turnBolt(faceTo(B.pos, home));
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
  if (press.here || partAt(hx, hz)) {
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
    scooped();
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

/**
 * Pale soil: a long stroke and a shorter one, each with a wooden tick, the second higher; and with the second his hand
 * strikes metal, if a part lies there. Progress from u0 to u1 (0..1).
 */
function digFeel(u0: number, u1: number, iron: boolean): void {
  if (iron) {
    // dark sand only sifts through his hand: he does it many times on end, and it answers with notes of its own
    if (u0 === 0) cue('ironSift');
    return;
  }
  const second = u0 < HOLDS.second && u1 >= HOLDS.second;
  if (u0 !== 0 && !second) return;
  cue('scoop', { level: second ? 0.75 : 1 });
  cue('digTick', { hz: note(second ? 'D5' : 'A4'), at: 0.06 });
  const { x, z } = hand(), y = heightAt(x, z) + 0.05;
  for (let i = 0; i < (second ? 5 : 9); i++) emit(dust, x, y, z, (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.6, 1.1, 0.75, 0.72, 0.66);
  if (second && (press.here || partAt(x, z))) cue('tapIron', { hz: note('A5'), at: 0.12 });
}

/** What the button on a touch screen reads. */
const LABEL: Record<Interaction['type'], (i: Interaction) => string> = {
  talk: () => `${rocketName()}の声`,
  install: () => '取り付ける',
  // with a full back there is nothing to dig for, unless a part may lie here
  dig: (i) => (isFull() && (gathering() || (i.iron && !i.here)) ? '…' : i.iron ? gatherText.digButton : '長押しで掘る'),
  give: () => gatherText.giveButton,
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
  if (IN.eHeld && !G.holdKind && inter && S.phase === 'play') {
    if (inter.type === 'install') {
      // he came to her with the button held
      void finishInstall();
      G.inter = null;
    } else if (inter.type === 'give' || (inter.type === 'dig' && B.ground)) beginHold(inter);
  }
  if (press.let && G.holdKind === 'give' && pour.out > 0 && pour.t >= IRON.pourLeast) G.holdKind = null;
  if (!G.holdKind) press.let = false;
  if (G.holdKind !== 'give') endPour(); // he let go, or was taken away: the rest stays on his back
  else {
    // in line it takes its time, and the last one stops by itself when the tear is closed: the rest is for his first throw
    const step = leadStep();
    beginPour(giveSecs(iron.back, kit.cap, !!step), step === 'comb' || step === 'seal' ? sealLack(amounts()) : Infinity);
    stepPour(dt);
    if (!pour.on) {
      G.holdKind = null;
      IN.eHeld = false;
      G.inter = findInteract();
    }
  }
  if (G.holdKind === 'dig') {
    if (inter?.here) press.here = true; // he slid into its reach with the button down: from the moment the words stand they are kept
    if (press.here && B.moveAmt < 0.1) turnToPart();
    const need = needOf(!!inter?.iron), u0 = G.holdT / need;
    G.holdT += dt;
    digFeel(u0, G.holdT / need, !!inter?.iron && !isFull());
    if (G.holdT >= need) {
      const held = IN.eHeld;
      G.holdKind = null;
      G.holdT = 0;
      IN.eHeld = false;
      finishDig(held);
      G.inter = S.phase === 'play' ? findInteract() : null; // the prompt goes with it: the line about the find stands low
    }
  } else G.holdT = 0;
  updatePrompt(bench.open ? null : G.inter, G.holdKind, G.holdKind === 'give' ? pour.out / Math.max(1, pour.whole) : G.holdKind ? G.holdT / needOf(!!G.inter?.iron) : 0, gathering() ? '' : curPart().name);
  if (watching()) return; // the buttons are going, with the word he has pressed
  if (S.phase === 'op') {
    D.tAct.textContent = OP.actLabel || '…';
    D.tAct.classList.toggle('idle', D.tAct.textContent === '…');
    return;
  }
  // chapter 2 on, the chapter's interactions name the button (「長押しで　拾う」, 「向ける」, 「…」)
  const ov = actionNow();
  const lab = ov ? actText(ov) : !G.inter ? '…' : LABEL[G.inter.type](G.inter);
  if (D.tAct.textContent !== lab) {
    D.tAct.textContent = lab;
    D.tAct.classList.toggle('idle', lab === '…'); // on a phone it steps back while there is nothing to do
  }
}
