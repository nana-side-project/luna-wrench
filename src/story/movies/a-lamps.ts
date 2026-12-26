// Movie A 「灯りの部屋」, after puzzle 1: the pump runs again, three lamps of the ship's dark room become six, and their light
// falls on a silver box that somebody has tied down with care. Now; Mira's voice is still broken.
import { cue } from '../../audio/sfx';
import { note } from '../../audio/synth';
import { V } from '../../core/three-helpers';
import { darkWord, veil } from '../../ui/movie-ui';
import { aimKey, cabinShot, exposeCabin, lightLamps, showProps, write } from '../../world/cabin';
import { dimWorld, lightWindows, swellWindows } from '../../world/mira-lights';
import { nearest } from '../../world/mira-panes';
import { cast } from '../../game/names';
import type { SeqCtx } from '../sequencer';
import type { Movie } from './index';
import { boltAt, enterCabin, lookUpAt, moonShot, shipPoint, showRim } from './outside';

const FIRST = [1, 5, 9], NEXT: [number, string][] = [[3, 'A4'], [7, 'D5'], [11, 'F#5']];
const RECAP = '船の中に、大事な箱がある';

/** Outside, without a sound: far below, somebody small looks up at `n` lit windows. The view comes a little nearer, and goes on doing so the second time. */
function windows(n: number, from: number, to: number): void {
  boltAt(-20, 5.8);
  lightWindows(nearest(0.2).slice(0, n), 0.01); // on this side of her, so that three are seen, and then six (in the game they stand round the whole ship)
  lookUpAt(shipPoint(0, 7, 1.55));
  showRim(false);
  dimWorld(0.5, 0); // the hull held back, so that the windows are what shines
  swellWindows(n > 3 ? 0.4 : 0.7, 0);
  const at = (k: number): ReturnType<typeof V> => shipPoint(2.2 - 0.18 * k, 13.4 - 0.55 * k, 9.2 - 0.42 * k);
  moonShot(at(from), shipPoint(-0.5, 4.9, 2.2), at(to), 3);
}

async function body(q: SeqCtx): Promise<void> {
  cast.stage = 'new'; // she has just said her name
  windows(3, 0, 1);
  await q.hold(100);
  veil(0, 0.45);
  await q.hold(1450);
  veil(1, 0.3);
  await q.hold(320);
  if (await enterCabin()) {
    showProps(['Seed_Box', 'Straps_On', 'Tag', 'Scuff', 'Harness_Off', 'Socket_Cover', 'Charm', 'Door']);
    write([]);
    lightLamps(FIRST, 0);
    exposeCabin(0.7, 0);
    cabinShot({ pos: V(0.8, 0.42, 1.22), at: V(0, 2.1, 0), fov: 74, toPos: V(0.74, 0.5, 1.12), toAt: V(0, 2.15, 0), secs: 8 });
    await q.hold(250);
    veil(0, 1.3);
    await q.hold(1700);
    exposeCabin(1.25, 3.4); // each lamp makes the room lighter
    const lit = [...FIRST];
    for (const [lamp, tone] of NEXT) {
      lit.push(lamp);
      lightLamps(lit, 0.8);
      cue('lampOn', { hz: note(tone) });
      await q.hold(950);
    }
    await q.hold(550);
    // the new light finds the box
    cabinShot({ pos: V(0.3, 1.16, 0.62), at: V(1.24, 0.62, 0.12), fov: 41, toPos: V(0.38, 1.12, 0.58), secs: 7 });
    aimKey(null, 0);
    exposeCabin(1.15, 0);
    exposeCabin(1.5, 1.8);
    aimKey({ pos: V(0.55, 2.9, 0.6), at: V(1.2, 0.6, 0.1) }, 1.8);
    await q.hold(900);
    await q.say('……ダイジ……ナ、ハコ。', { speed: 140, hesitate: true });
    veil(1, 0.6);
    await q.hold(700);
  } else {
    for (const [, tone] of NEXT) {
      cue('lampOn', { hz: note(tone) });
      await q.hold(700);
    }
    darkWord(RECAP);
    await q.hold(1500);
    await q.say('……ダイジ……ナ、ハコ。', { speed: 140, hesitate: true });
    darkWord(null);
    await q.hold(900);
  }
  // the same picture as at the start, three windows richer
  windows(6, 1.5, 2.5);
  await q.hold(100);
  veil(0, 0.4);
  swellWindows(1, 0.8);
  await q.hold(1000);
  swellWindows(0.4, 0.9);
  await q.hold(500);
  veil(1, 0.5);
  await q.hold(550);
}

export const lamps: Movie = { id: 'ch1-A', after: 1, title: '灯りの部屋', recap: RECAP, body };
