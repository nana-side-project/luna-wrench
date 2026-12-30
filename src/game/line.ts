// The first iron, in line: the time between movie A and puzzle 2, in which there is one thing to do at a time
// (docs/design/healing-ship/build.md, section 3; numbers: config/line.ts; which step it is: line-rules.ts). This file holds
// what is seen round the steps: the view on the tear at the beginning and at the end, the ship that tries to speak, and what
// helps whoever does not go on. flow.ts begins it and is told when it is over.
import { LINE } from '../config/line';
import { GATHER } from '../config/tuning';
import { V } from '../core/three-helpers';
import { rad } from '../core/math';
import { B, turnBolt } from '../actors/bolt';
import { cineShot, releaseCine } from '../camera/rig';
import { cam } from '../camera/state';
import { standStill } from '../input/controls';
import { glowGoal } from '../ui/hud';
import { veil } from '../ui/movie-ui';
import { lookAgain } from '../ui/sight';
import { miraLine, sayRest } from '../ui/text';
import { scenes, watching } from '../ui/watch';
import { firstLook } from '../world/iron-ahead';
import { callOut } from '../world/mira-lights';
import { tearSpeak } from '../world/ship-plates';
import { heightAt } from '../world/terrain';
import { gather, gatherText, gathering, isOccupied, leadStep } from './gather';
import { iron, onIron, pour } from './iron';
import { plating, tearView } from './plating';
import { requestSave } from './save';
import { clearOfShip, type LeadStep } from './line-rules';
import { OP, S } from './state';
import { tools } from './tools';

/**
 * mode: dark (he is put before the tear), view (on the tear), work (the steps), end (the view on it once more). t: s in this
 * mode; seen: the view on the tear stands; over: the player has left it;
 * cut: s until the tear cuts her voice off (0: it has); again, stuck: s since the ship tried to speak, and since something went on; calls: what the tear was asked to do so far.
 */
export const line = { mode: 'off' as 'off' | 'dark' | 'view' | 'work' | 'end', t: 0, seen: false, over: false, cut: 0, again: 0, stuck: 0, calls: { call: 0, again: 0, rise: 0 }, begun: false, swelled: false };
/** The tear is closed: puzzle 2 begins (flow.ts). */
export const lineHooks = { done: (): void => {} };
const shot = { pos: V(0, 0, 0), look: V(0, 0, 0) };
/** How things stood when something last went on, and which step it was. */
let mark = '', last = '';

function speak(how: 'call' | 'again' | 'rise'): void {
  line.calls[how]++;
  tearSpeak(how);
}
/** Her voice, until the tear cuts it off. */
function tryToSpeak(): void {
  line.cut = LINE.spark;
  if (line.mode === 'view') void miraLine(gatherText.torn);
  else sayRest([gatherText.torn]); // a game that goes on: only if it was left before she had said it
}
function go(mode: typeof line.mode): void {
  Object.assign(line, { mode, t: 0, over: false });
}

/** From behind him up to the tear, a little aside of him. */
function onTear(ms: number): void {
  tearView(B.pos.x, B.pos.z, shot.pos, shot.look, plating.how ? plating.eye : undefined);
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

/** It begins: in the dark after the movie he is put before the tear. */
export function startLine(): void {
  const [x, z] = LINE.start;
  B.pos.set(x, heightAt(x, z), z);
  B.vel.set(0, 0, 0);
  B.face = Math.atan2(-x, -z);
  resetLine();
  go('dark');
  gather.calm = true;
  veil(1, 0);
  onTear(0);
}
/** A save from the middle of it: at once at the step it is at. */
export function resumeLine(): void {
  resetLine();
  go('work');
  tryToSpeak();
}
/** Another game, another save, or a leap in the story. */
export function resetLine(): void {
  if (line.seen && OP.cineCam?.pos === shot.pos) (OP.cineCam = null), (OP.snap = true);
  if (line.mode === 'dark') veil(0, 0);
  if (line.mode === 'dark' || line.mode === 'view') endCalm();
  go('off');
  Object.assign(line, { seen: false, cut: 0, again: 0, stuck: 0, calls: { call: 0, again: 0, rise: 0 }, begun: false, swelled: false });
  mark = last = '';
}
function endCalm(): void {
  gather.calm = false;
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
  if (watching()) return; // he drives his plates home or makes a tool, and nothing else is wanted of him
  const step = leadStep();
  if (!step) {
    if (pour.on) return;
    go('end');
    S.lined = 1;
    requestSave();
    // after his last blow the view stands on the tear already, and she answers at once
    onTear(plating.how === 'seen' ? 0 : LINE.back);
    if (plating.how === 'seen') line.t = LINE.end.swell;
    line.over = plating.how === 'left'; // who has left the work need not leave this too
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
  const E = LINE.end, now = line.over && line.t >= E.act;
  if (!line.swelled && (line.t >= E.swell || now)) {
    line.swelled = true;
    callOut();
  }
  if (!line.begun && (line.t >= E.voice || now)) {
    line.begun = true;
    lineHooks.done();
  }
  if (line.t < E.most && !now) return;
  leaveTear(clearOfShip(-rad(330), B.pos), 0.18); // where the signal's echo comes from (puzzles/p2-signal.ts)
  go('off');
}

/** Once a frame (main.ts), after stepGather(). */
export function stepLine(rdt: number): void {
  if (line.mode === 'off' || S.phase !== 'play') return;
  if (line.mode === 'end' ? S.p !== 2 : !gathering()) return resetLine();
  line.t += rdt;
  if (line.cut > 0 && (line.cut -= rdt) <= 0) {
    line.cut = 0;
    speak('call');
  }
  if (line.mode === 'end') finish();
  else if (line.mode === 'work') work(rdt);
  else if (line.mode === 'dark') {
    if (line.t < LINE.dark) return;
    go('view');
    veil(0, LINE.light);
    tryToSpeak();
  } else if (line.t >= LINE.look || line.over) setOff();
}
export function initLine(): void {
  // the view is on the tear: he stands still, and the player watches
  const shown = (): boolean => line.mode === 'dark' || line.mode === 'view' || (line.mode === 'end' && line.seen);
  standStill.push(shown);
  scenes.push({ on: shown, can: () => line.mode !== 'dark' && !line.over, leave: () => void (line.over = true) });
  onIron('set', resetLine);
}
