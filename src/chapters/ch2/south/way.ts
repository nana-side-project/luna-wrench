// From the ship to the hill: he takes the mast on his back, and on the way she tells him what she has found. Her lines go on by themselves
// while he runs; the last two wait until he is well on his way, or stands (docs/design/ch2-parts/south.md 4).
import { cue } from '../../../audio/sfx';
import { B } from '../../../actors/bolt';
import { cineShot, releaseCine } from '../../../camera/rig';
import { cam } from '../../../camera/state';
import { V } from '../../../core/three-helpers';
import { runSequence } from '../../../story/sequencer';
import { clearVoice, sayLine } from '../../../ui/mira-voice';
import { heightAt } from '../../../world/terrain';
import { putHim, sendHim } from './body';
import { photoIn } from './card';
import { kept } from './kept';
import { WAY } from './lines';
import { LEG, leanAtLeg, onBack, takeIt } from './relay';

/** s of quiet between two of her lines; m from the ship from which on she says why they go; s after which a line no longer waits for him to move. */
const PAUSE = 0.8, FAR = 40, WAITS = 5;
const AT = { x: 1.05, z: 4.0 }, FACE = Math.atan2(LEG.x - AT.x, LEG.z - AT.z);
/** ... and where he stands with it, turned to the south. */
const OFF = { x: 1.5, z: 5.6, face: 0.05 };
const words = { busy: false, quiet: 0, no: 0, said: Promise.resolve() };

export function resetWords(): void {
  words.no++;
  Object.assign(words, { busy: false, quiet: 0, said: Promise.resolve() });
}
function say(i: number): Promise<void> {
  const no = words.no;
  words.busy = true;
  return (words.said = sayLine({ text: WAY[i]!, prio: 'story', fits: () => no === words.no }).then(() => {
    if (no !== words.no) return;
    words.busy = false;
    words.quiet = 0;
    kept.line = Math.max(kept.line, i + 1);
    if (i === 1) photoIn();
  }));
}
export const allSaid = (): boolean => kept.line >= WAY.length;
/** Once a frame while he goes there. calm: nothing else goes on. */
export function stepWords(rdt: number, calm: boolean): void {
  if (words.busy || allSaid() || !calm) return;
  words.quiet += rdt;
  const i = kept.line, stands = B.moveAmt < 0.1;
  if (words.quiet < (i ? PAUSE : 0)) return;
  if (i > 0 && i < 3 && stands && words.quiet < WAITS) return; // he stands at something
  if (i >= 3 && !stands && Math.hypot(B.pos.x, B.pos.z) < FAR) return;
  void say(i);
}
/** What is still unsaid, now, one after the other. */
export async function sayRest(): Promise<void> {
  const no = words.no;
  await words.said;
  while (no === words.no && !allSaid()) await say(kept.line);
}

/** The first thing of the south, watched: from the crack he goes round to the leg and takes the mast on his back. */
export async function takeMast(mine: () => boolean): Promise<void> {
  leanAtLeg();
  if (Math.hypot(B.pos.x - AT.x, B.pos.z - AT.z) > 9 || Math.hypot(B.pos.x, B.pos.z) < 2.6) putHim(3.7, 1.3, -1.9);
  const end = (): void => {
    if (!mine()) return;
    putHim(OFF.x, OFF.z, OFF.face);
    B.pos.y = heightAt(OFF.x, OFF.z);
    onBack();
    Object.assign(cam, { yaw: 2.45, pitch: 0.2, fp: false }); // past the ship to the south, where he goes
  };
  const no = words.no;
  const how = await runSequence({ id: 'c2-mast', skipFirst: true, checkpoint: false, onSkip: () => {
    clearVoice();
    if (mine() && no === words.no) resetWords(); // cut off with the picture: she says it again on the way
    end();
    releaseCine(0);
  } }, async (q) => {
    sendHim(AT.x, AT.z, FACE, 0.75, { round: true });
    cineShot(V(3.3, 1.75, 6.6), V(0.95, 1.0, 3.3), 650);
    void say(kept.line);
    await q.hold(700);
    cue('mastTake');
    takeIt();
    await q.hold(560);
    sendHim(OFF.x, OFF.z, OFF.face, 0.55);
    await q.hold(450);
  });
  if (how !== 'done' || !mine()) return;
  end();
  releaseCine(700);
}
