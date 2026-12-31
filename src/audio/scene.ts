// What the music needs to know about the game, read once per frame: where Bolt stands, the time of day, the part of the
// story, whether Mira speaks. The one place that lets the piano hear the game (follow.ts does the same for Bolt's sounds).
import { B } from '../actors/bolt';
import { place } from '../game/place';
import { G, S, isPaused } from '../game/state';
import { D } from '../ui/dom';
import { mline } from '../ui/text';
import { sunState } from '../world/sky';
import { duck } from './mixer';
import { updateMusic, type MusicScene } from './music';
import { phaseOf, placeAt, timeAt } from './music/where';
import { voiceSounding } from './sfx';

const scene: MusicScene = { place: 'plain', time: 'dawn', phase: 'opening', moving: false, speaking: false, carrying: false };

/** Every frame with its real time (s, uncapped: the piano rings on however slow the picture is), in the pause menu too: there the music goes on, and does not dip for a line that waits. */
export function followScene(dt: number): void {
  const paused = isPaused();
  const here = place.now ? place.now.music() : placeAt(B.pos.x, B.pos.z);
  scene.place = here ?? 'plain';
  scene.time = timeAt(sunState.tau);
  scene.phase = here ? phaseOf(S.phase, !D.rwNext.hidden) : 'opening'; // silent but for its cues
  scene.moving = !paused && B.moveAmt > 0.1;
  // a line that has been typed but still stands belongs to her: no phrase starts between two of her sentences
  scene.speaking = G.speaking > 0 || mline.busy;
  scene.carrying = S.carry;
  duck(voiceSounding() && !paused); // for her voice, not for the silent dots she begins with
  updateMusic(dt, scene);
}
