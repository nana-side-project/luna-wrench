// The first iron, in line: the time between movie A and puzzle 2, in which there is one thing to do at a time
// (docs/design/healing-ship/build.md, section 3; numbers: config/line.ts; which step it is: line-rules.ts). This file holds
// what is seen round the steps: the view on the tear at the beginning and at the end, the ship that tries to speak, and what
// helps whoever does not go on. flow.ts begins it and is told when it is over.
import { LINE } from '../config/line';
import { CAMERA, GATHER } from '../config/tuning';
import { V } from '../core/three-helpers';
import { rad } from '../core/math';
import { B, turnBolt } from '../actors/bolt';
import { cineShot, releaseCine } from '../camera/rig';
import { cam } from '../camera/state';
import { IN, joy, keys, standStill } from '../input/controls';
import { D } from '../ui/dom';
import { glowGoal } from '../ui/hud';
import { veil } from '../ui/movie-ui';
import { lookAgain } from '../ui/sight';
import { firstLook } from '../world/iron-ahead';
import { callOut } from '../world/mira-lights';
import { holeAt, tearSpeak } from '../world/ship-plates';
import { heightAt } from '../world/terrain';
import { gather, gathering, isOccupied, leadStep } from './gather';
import { iron, onIron, pour } from './iron';
import { requestSave } from './save';
import type { LeadStep } from './line-rules';
import { OP, S } from './state';
import { tools } from './tools';

/**
 * mode: dark (he is put before the tear), view (on the tear), work (the steps), end (the view on it once more). t: s in this
 * mode; seen: the view on the tear stands; free: no key has been held since it began, so that a movement is a new one;
 * again, stuck: s since the ship tried to speak, and since something went on; calls: what the tear was asked to do so far.
 */
export const line = { mode: 'off' as 'off' | 'dark' | 'view' | 'work' | 'end', t: 0, seen: false, free: false, again: 0, stuck: 0, calls: { call: 0, again: 0, rise: 0 }, begun: false, swelled: false };
/** The tear is closed: puzzle 2 begins (flow.ts). */
export const lineHooks = { done: (): void => {} };
const shot = { pos: V(0, 0, 0), look: V(0, 0, 0) };
/** How things stood when something last went on, and which step it was. */
let mark = '', last = '';

function speak(how: 'call' | 'again' | 'rise'): void {
  line.calls[how]++;
  tearSpeak(how);
}
function go(mode: typeof line.mode): void {
  Object.assign(line, { mode, t: 0, free: false });
}

/** From behind him up to the tear, a little aside of him. */
function onTear(ms: number): void {
  const W = LINE.view, hole = holeAt(0, shot.look), tear = Math.atan2(hole.x, hole.z), at = Math.atan2(B.pos.x, B.pos.z);
  const off = Math.atan2(Math.sin(at - tear), Math.cos(at - tear)), side = off + (off < 0 ? -W.side : W.side);
  const a = tear + Math.max(-W.aside, Math.min(W.aside, side)), r = Math.max(Math.hypot(B.pos.x, B.pos.z) + W.back, W.least);
  shot.pos.set(Math.sin(a) * r, 0, Math.cos(a) * r);
  shot.pos.y = Math.max(heightAt(shot.pos.x, shot.pos.z) + CAMERA.groundClear, heightAt(0, 0) + W.over);
  shot.look.y += (heightAt(0, 0) - shot.look.y) * W.down;
  cineShot(shot.pos, shot.look, ms);
  line.seen = true;
}
/** Back behind him, the view towards yaw. */
function leaveTear(yaw: number, pitch: number): void {
  if (!line.seen) return;
  line.seen = false;
  if (OP.cineCam?.pos !== shot.pos) return; // a scene has taken over
  Object.assign(cam, { fp: false, yaw, pitch, dist: GATHER.view.dist });
  releaseCine(LINE.back);
}
/** Whether a movement of his begins now (one that was already under way does not count at once). */
function moves(after: number): boolean {
  const on = Math.hypot(joy.x, joy.y) > 0.3 || IN.eHeld || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].some((k) => keys.has(k));
  if (!on) line.free = true;
  return on && line.free && line.t >= after;
}

/** It begins: in the dark after the movie he is put before the tear. */
export function startLine(): void {
  const [x, z] = LINE.start;
  B.pos.set(x, heightAt(x, z), z);
  B.vel.set(0, 0, 0);
  B.face = Math.atan2(-x, -z);
  resetLine();
  go('dark');
  gather.calm = true;
  D.goal.classList.add('goal-waits');
  veil(1, 0);
  onTear(0);
}
/** A save from the middle of it: at once at the step it is at. */
export function resumeLine(): void {
  resetLine();
  go('work');
  speak('call');
}
/** Another game, another save, or a leap in the story. */
export function resetLine(): void {
  if (line.seen && OP.cineCam?.pos === shot.pos) (OP.cineCam = null), (OP.snap = true);
  if (line.mode === 'dark') veil(0, 0);
  if (line.mode === 'dark' || line.mode === 'view') endCalm();
  go('off');
  Object.assign(line, { seen: false, again: 0, stuck: 0, calls: { call: 0, again: 0, rise: 0 }, begun: false, swelled: false });
  mark = last = '';
}
function endCalm(): void {
  gather.calm = false;
  D.goal.classList.remove('goal-waits');
}

/** Round to the dark sand, and the first thing to do. */
function setOff(): void {
  const { face, look } = firstLook(B.pos);
  go('work');
  endCalm();
  turnBolt(Math.PI / 2 - face);
  leaveTear(-Math.PI / 2 - look, GATHER.view.pitch);
}
/** What each step wants, by its name in Bolt's sight (story/sight-things.ts). */
const WANTS: Record<LeadStep, string> = { dig: 'iron', bring: 'port', raise: 'bench', open: 'bench', comb: 'iron', seal: 'port' };
/** While there is something to do. */
function work(rdt: number): void {
  const step = leadStep();
  if (!step) {
    if (pour.on) return;
    go('end');
    S.lined = 1;
    requestSave();
    onTear(LINE.back);
    return;
  }
  if (step !== last) {
    last = step;
    lookAgain(WANTS[step]); // what is wanted next is named once more
  }
  // she tries again to speak, unless he looks at the bench or fills her just now
  if (!isOccupied() && !pour.on && (line.again += rdt) >= LINE.speakEvery) {
    line.again = 0;
    speak('again');
  }
  const now = [step, iron.back, iron.given, tools.up, tools.visits].join();
  if (now !== mark) {
    mark = now;
    line.stuck = 0;
  } else if ((line.stuck += rdt) >= LINE.stuck) {
    line.stuck = 0;
    glowGoal();
    speak('rise');
    lookAgain(WANTS[step]);
  }
}
/** The tear is closed: her windows rise, she speaks, and the view goes back to him. */
function finish(): void {
  const E = LINE.end, now = line.seen && moves(E.act);
  if (!line.swelled && (line.t >= E.swell || now)) {
    line.swelled = true;
    callOut();
  }
  if (!line.begun && (line.t >= E.voice || now)) {
    line.begun = true;
    lineHooks.done();
  }
  if (line.t < E.most && !now) return;
  leaveTear(-rad(330), 0.18); // where the signal's echo comes from (puzzles/p2-signal.ts)
  go('off');
}

/** Once a frame (main.ts), after stepGather(). */
export function stepLine(rdt: number): void {
  if (line.mode === 'off' || S.phase !== 'play') return;
  if (line.mode === 'end' ? S.p !== 2 : !gathering()) return resetLine();
  line.t += rdt;
  if (line.mode === 'end') finish();
  else if (line.mode === 'work') work(rdt);
  else if (line.mode === 'dark') {
    if (line.t < LINE.dark) return;
    go('view');
    veil(0, LINE.light);
    speak('call');
  } else if (line.t >= LINE.look || moves(LINE.light * 0.5)) setOff();
}
export function initLine(): void {
  // he stands still in the dark, and while a movement from before it is still held
  standStill.push(() => line.mode === 'dark' || line.mode === 'view' || (line.mode === 'end' && line.seen));
  onIron('set', resetLine);
}
