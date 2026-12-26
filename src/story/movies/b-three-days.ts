// Movie B 「あと3日」, after puzzle 2: a memory. Bolt and the box ride home, three days from the Earth; a small stone touches
// the tail, the stars begin to turn, and lamp by lamp the ship gives its power away to stop them. Then now: the mended
// antenna finds the Earth, and Mira finds half of what she lost. The inside needs the cabin, the outside the space set: each goes without the other.
import { actor, putBolt, reach } from '../../actors/bolt-stage';
import { cue, lampChord, lampChordLeft } from '../../audio/sfx';
import { V } from '../../core/three-helpers';
import { G, playNow, reduced } from '../../game/state';
import { bars, darkWord, soundRing, veil } from '../../ui/movie-ui';
import { knockRing } from '../../ui/knock';
import { MOVIE } from '../../config/tuning';
import { SPACE_SHOTS, STONE } from '../../config/space';
import { spaceHole, spaceReady, spaceShot, space } from '../../world/space';
import { cabin, cabinNode, cabinShot, exposeCabin, lightLamps, shakeCabin, showProps, spin, swingCharm, write } from '../../world/cabin';
import { turnDish } from '../../world/dish';
import { EARTH_DIR } from '../../world/layout';
import { lightWindows } from '../../world/mira-lights';
import { litSet } from '../../world/mira-panes';
import { heightAt } from '../../world/terrain';
import { cast } from '../../game/names';
import { pressState, seqState, type SeqCtx } from '../sequencer';
import type { Movie } from './index';
import { boltAt, enterCabin, goCabin, lookUpAt, moonShot, shipPoint } from './outside';

const ALL = Array.from({ length: 12 }, (_, i) => i);
/** The order in which they go out: the one by the box last. */
const OUT = [9, 6, 11, 8, 1, 5, 10, 7, 0, 4, 2, 3];
const SCREEN = ['地球まで', 'あと3日'] as const;
const LINES = { near: 'ボルト。あと3日で、ユイに会えるね。', hold: 'ボルト。つかまって。' } as const;
const BACK = { pos: V(0.92, 1.46, 1.1), at: V(0.6, 1.33, -0.5), fov: 62 } as const;
const PORT = { pos: V(0.42, 1.6, -0.16), at: V(0.06, 1.68, 1.45), fov: 38 } as const;
/** The grip over his berth, seen from him. */
const GRIP = V(0.5, 2.02, 0.1);
/** The lamps over him and the porthole in one look, from low down: they go out while the stars slow. */
const LAMPS = { pos: V(-0.9, 0.4, 0.2), at: V(0.07, 2.3, 0.28), fov: 82 } as const;
/** Where the knock is seen: on the bare wall beside the screen. */
const KNOCK_AT = V(1.33, 1.47, 0.31);
/** How long the lamps take to go out, one by one (ms). */
const LAMPS_MS = 9600;

/** From outside it is less a memory's amber than inside. */
const FAR = 0.3;
/** Which lamp is the first that is seen going out from outside, and how long before it the picture changes (ms): world/space.ts lets a window go dark at the same beat. */
const OUTSIDE = { lamp: 4, lead: 200 } as const;

/** The twelve lamps go out; with each the stars turn slower and one voice of the ship falls silent. He holds on, pressed or not. */
async function lampsOut(q: SeqCtx, seen: boolean, out: boolean): Promise<void> {
  const t0 = playNow(), at = (ms: number): Promise<void> => q.hold(t0 + ms - playNow()), fast = spin.want;
  const gap = (LAMPS_MS - 3400) / 11;
  await at(2400); // first his hand on the grip
  if (seen) cabinShot({ ...LAMPS, toPos: V(-0.85, 0.46, 0.21), secs: 7 });
  const away = 3000 + gap * OUTSIDE.lamp - OUTSIDE.lead, home = away + SPACE_SHOTS.B5.secs * 1000;
  for (let i = 0; i < OUT.length; i++) {
    if (out && i === OUTSIDE.lamp) {
      await at(away);
      spaceShot('B5', { amber: FAR, behind: seen ? cabin : undefined });
      if (!seen) veil(0, 0.25);
    }
    if (out && 3000 + gap * i > home && 3000 + gap * (i - 1) < home) {
      if (!seen) {
        await at(home - 250);
        veil(1, 0.25);
      }
      await at(home);
      if (seen) goCabin();
    }
    await at(3000 + gap * i);
    const left = OUT.length - 1 - i;
    lampChordLeft(left);
    if (!seen) continue;
    lightLamps(ALL.filter((l) => !OUT.slice(0, i + 1).includes(l)), 0.55);
    spin.want = fast * (left / 12) ** 1.4;
    actor.lean = 0.07 * (left / 12);
    if (left === 2) cabinShot({ pos: V(0.9, 1.46, 1.06), at: BACK.at, fov: BACK.fov, toPos: V(0.86, 1.45, 1.0), secs: 6 });
    if (left === 2) exposeCabin(2, 2);
    if (left === 1) actor.mood = 'worry';
  }
}
/** His hand: up to the grip when the player holds, and by itself a little later. */
async function holdOn(q: SeqCtx): Promise<void> {
  const t0 = playNow();
  let up = false;
  while (pressState.on) {
    if (!up && (pressState.held || playNow() - t0 > 1400)) {
      up = true;
      reach('L', GRIP, 0.75, 0.2);
      actor.mood = 'focus';
    }
    actor.squeeze += ((pressState.held ? 1 : up ? 0.45 : 0) - actor.squeeze) * 0.3;
    await q.hold(40);
  }
}

async function memory(q: SeqCtx, seen: boolean, out: boolean): Promise<void> {
  G.mlv = 3; // her voice as it was, whole
  lampChord(2.6);
  bars(MOVIE.bars, 0);
  if (out) {
    // on her way home, the Earth ahead
    spaceShot('B0', { amber: FAR });
    veil(0, 0.9);
    await q.hold(SPACE_SHOTS.B0.secs * 1000 - 300);
    veil(1, 0.3);
    await q.hold(320);
    if (seen) goCabin();
  }
  if (seen) {
    showProps(['Seed_Box', 'Straps_On', 'Tag', 'Harness_On', 'Socket_Cover', 'Charm', 'Door']);
    write(SCREEN);
    lightLamps(ALL, 0);
    cabin.look.amber = 0.72;
    exposeCabin(1, 0);
    swingCharm(0.35, true);
    putBolt(cabin.scene, cabinNode('Bolt_Berth').position.clone().setY(0.012), (-35 * Math.PI) / 180, 'happy');
    actor.look = { yaw: 0.55, pitch: 0.02 };
    cabinShot({ ...BACK, toPos: V(0.88, 1.45, 1.02), secs: 11 });
    await q.hold(250);
    veil(0, out ? 0.8 : 1.5);
  } else darkWord(SCREEN.join('　'));
  await q.hold(1700);
  actor.look = { yaw: 0.9, pitch: -0.05 }; // to the screen, and back
  await q.say(LINES.near, { speed: 90 });
  actor.look = { yaw: 0.5, pitch: 0.02 };
  await q.hold(700);

  if (out) {
    // something small, outside: it is seen coming, and it touches
    darkWord(null);
    spaceShot('B2', { amber: FAR });
    if (!seen) veil(0, 0.3);
    await q.hold(STONE.touch * 1000);
    cue('hullKnock');
    knockRing(spaceHole(), space.camera, true);
    await q.hold((SPACE_SHOTS.B2.secs - STONE.touch) * 1000 - (seen ? 0 : 300));
    if (!seen) {
      veil(1, 0.3);
      await q.hold(320);
    } else goCabin();
  } else {
    cue('hullKnock');
    shakeCabin();
    if (seen) knockRing(KNOCK_AT, cabin.camera, true);
  }
  spin.ease = 2.2;
  spin.want = 0.42;
  swingCharm(1.2);
  actor.mood = 'calm';
  actor.look = { yaw: 0.2, pitch: -0.25 };
  if (out && seen) {
    // inside nothing is heard but her chord; the lamps breathe out once
    lightLamps([], 0.45);
    await q.hold(220);
    lightLamps(ALL, 0.6);
    await q.hold(980);
  } else await q.hold(750);
  if (seen) cabinShot({ ...PORT, toPos: V(0.4, 1.6, -0.1), secs: 6 });
  await q.hold(1500);
  await q.say(LINES.hold, { speed: 80 });
  actor.lean = 0.07;
  actor.look = { yaw: 0.35, pitch: -0.12 };
  if (seen) cabinShot({ ...BACK, toPos: V(0.95, 1.47, 1.05), secs: 8 });
  darkWord(null);
  await Promise.all([q.press({ label: '長押しで　つかまる', secs: 0.8, auto: LAMPS_MS, stay: true }), lampsOut(q, seen, out), holdOn(q)]);
  await q.hold(900);
}

async function body(q: SeqCtx): Promise<void> {
  cast.stage = 'new';
  const out = await spaceReady(() => seqState.skipped);
  await q.hold(0); // skipped meanwhile: no wait for the cabin as well
  await memory(q, await enterCabin(), out);
  veil(1, 0.5);
  await q.hold(1100);
  cue('buckle');
  soundRing('カチ');
  await q.hold(2400);
  if (out) {
    // the fall again, without a sound; its last picture is the first of the next
    spaceShot('B7', { amber: FAR });
    veil(0, 0.35);
    await q.hold(SPACE_SHOTS.B7.secs * 1000 - 150);
    veil(1, 0.15);
    await q.hold(350);
  }
  bars(0, 0);

  // now
  G.mlv = 2;
  boltAt(55, 5.8);
  turnDish(0);
  lightWindows(litSet(9), 0.01);
  lookUpAt(shipPoint(0.25, 5.3, 2.4)); // the antenna; then where it looks
  // from behind him, a little above: the ship, the antenna, and the Earth low over the rim
  const eye = V(4.2, heightAt(0, 0) + 2.7, 8.4);
  moonShot(eye, V(1.9, eye.y + 0.15, 0), eye.clone().add(V(-0.25, 0.05, -0.4)), 15);
  const t0 = playNow();
  const dish = (async () => {
    // it takes its time, like an old hand
    if (reduced()) turnDish(1);
    else for (let k = 0; k < 1; ) {
      await q.hold(16);
      k = Math.min(1, Math.max(0, playNow() - t0 - 900) / 6500);
      turnDish(k);
    }
  })();
  await Promise.all([dish, (async () => {
    await q.hold(150);
    veil(0, 1.1);
    await q.hold(2300);
    await q.say('帰り道、だったのね。……わたしたち。', { speed: 100 });
    lookUpAt(EARTH_DIR.clone().multiplyScalar(400));
    await q.hold(500);
    await q.say('……ユイ。……だれ、だったかしら。', { speed: 110, hesitate: true });
  })()]);
  veil(1, 0.8);
  await q.hold(850);
}

export const threeDays: Movie = { id: 'ch1-B', after: 2, title: 'あと3日', recap: '地球まであと3日で、落ちた', body };
