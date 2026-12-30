// Movie B 「あと3日」, after puzzle 2: a memory. Bolt and the box ride home, three days from the Earth; a small stone touches
// the tail, and the stars begin to turn. Mira does all she can to bring him down safely: lamp by lamp she gives her power away to
// stop the turning, flies, looks for flat ground, turns his side away from the blow. The blow damages her memory unit (docs/design/landing.md).
// Then now: the furrows, the mended antenna finds the Earth, and Mira finds half of what she lost.
import { actor, putBolt, reach } from '../../actors/bolt-stage';
import { burning, cue, dragging, endLampChord, lampChord, lampChordLeft } from '../../audio/sfx';
import { smooth } from '../../core/math';
import { V } from '../../core/three-helpers';
import { G, playNow, reduced } from '../../game/state';
import { bars, darkWord, soundRing, veil } from '../../ui/movie-ui';
import { knockRing } from '../../ui/knock';
import { DOWN, LANDING_SHOTS, type LandingShot, type LandingShotName } from '../../config/landing';
import { MOVIE, PACK } from '../../config/tuning';
import { BRAKE, SPACE_SHOTS, STONE } from '../../config/space';
import { spaceHole, spaceReady, spaceShot, space } from '../../world/space';
import { cabin, cabinNode, cabinShot, exposeCabin, lightLamps, memoryUnit, shakeCabin, showProps, spin, swingCharm, write } from '../../world/cabin';
import { landingReady, landingShot, leaveLanding } from '../../world/landing';
import { leaveMemoryAlone, readyMemoryAlone, showMemoryAlone } from '../../world/memory-alone';
import { FAILS } from '../../world/memory-unit';
import { turnDish } from '../../world/dish';
import { EARTH_DIR } from '../../world/layout';
import { lightWindows } from '../../world/mira-lights';
import { BOLT_PANE, litSet } from '../../world/mira-panes';
import { heightAt } from '../../world/terrain';
import { cast } from '../../game/names';
import { seqState, type SeqCtx } from '../sequencer';
import type { Movie } from './index';
import { boltAt, enterCabin, goCabin, lookUpAt, moonShot, shipPoint } from './outside';

const ALL = Array.from({ length: 12 }, (_, i) => i);
/** The order in which they go out: his own last. */
const OUT = [9, 6, 11, 8, 1, 5, 10, 7, 0, 2, 3, BOLT_PANE];
const SCREEN = ['地球まで', 'あと3日'] as const;
const LINES = { near: 'ボルト。あと3日で、ユイに会えるね。', hold: 'ボルト。つかまって。', calm: 'だいじょうぶ。……ちゃんと、着陸してみせるから。' } as const;
const BACK = { pos: V(0.92, 1.46, 1.1), at: V(0.6, 1.33, -0.5), fov: 62 } as const;
const PORT = { pos: V(0.42, 1.6, -0.16), at: V(0.06, 1.68, 1.45), fov: 38 } as const;
/** The grip over his berth, seen from him. */
const GRIP = V(0.5, 2.02, 0.1);
/** The lamps over him and the porthole in one look, from low down: they go out while the stars slow. */
const LAMPS = { pos: V(-0.9, 0.4, 0.2), at: V(0.07, 2.3, 0.28), fov: 82 } as const;
/** Where the knock is seen: on the bare wall beside the screen. */
const KNOCK_AT = V(1.33, 1.47, 0.31);
/** How long the memory unit is seen (ms). */
const UNIT_MS = 2900;
/** What the cells of the memory unit sing as they fail (Hz). */
const CELL_NOTES = [1174.7, 987.8, 880, 740, 659.3] as const;

/** From outside it is less a memory's amber than inside. */
const FAR = 0.3;
/** Inside, seven go out one after another (ms between two); outside four more, with the beats of B5 (config/space.ts). His own is the last and stays. */
const INSIDE = { lamps: 7, gap: 330, first: 250, secs: 2700 } as const;
/** She has caught the ship: he sits in his belt under his one lamp, and the room swings level. */
const HELD = { pos: V(0.84, 1.02, 0.98), at: V(0.64, 1.6, -0.5), fov: 78 } as const;
/** The memory unit, close. */
const UNIT = { pos: V(0.6, 1.56, 0.45), at: V(1.45, 1.56, 0.25), fov: 50 } as const;
/** His whole face, and the whole memory unit beside it, past Mira's column. */
const FACE = { pos: V(0.52, 1.5, 0.94), at: V(0.96, 1.52, -0.1), fov: 55 } as const;
/** The room while she catches the ship: thrown over, too far back, level; then the engine shakes it. */
const caught = (t: number): { roll: number; shake: number } => ({
  roll: 13 * Math.exp(-1.5 * t) * Math.cos(3.1 * t) + 2.2 * Math.sin(1.9 * t) * smooth(1.6, 2.4, t),
  shake: 0.9 * Math.exp(-((t - 0.45) ** 2) / 0.02) + 0.35 * smooth(1.5, 1.8, t),
});
/** The blow, felt inside; she stays leaning. */
const struck = (t: number): { roll: number; shake: number } => ({ roll: -13 + 9 * Math.exp(-7 * t) * Math.cos(15 * t), shake: 1.6 * Math.exp(-4.5 * t) });

/** The lamps go out, one by one, evenly: she needs the power to push the ship. With each one voice of hers falls silent. */
async function lampsOut(q: SeqCtx, seen: boolean, out: boolean): Promise<void> {
  const gone = (n: number, secs: number): void => {
    lampChordLeft(OUT.length - n);
    if (!seen) return;
    lightLamps(ALL.filter((l) => !OUT.slice(0, n).includes(l)), secs);
    spin.want = 0.42 * (1 - n / 12) ** 1.4;
    actor.lean = 0.07 * (1 - n / 12);
  };
  if (seen) cabinShot({ ...LAMPS, toPos: V(-0.85, 0.46, 0.21), secs: 5 });
  await q.hold(INSIDE.first);
  for (let n = 1; n <= INSIDE.lamps; n++) {
    gone(n, 0.4);
    await q.hold(INSIDE.gap);
  }
  await q.hold(INSIDE.secs - INSIDE.first - INSIDE.gap * INSIDE.lamps);
  if (out) spaceShot('B5', { amber: FAR });
  if (out && !seen) veil(0, 0.25);
  let t = 0;
  for (const [i, at] of BRAKE.at.entries()) {
    await q.hold((at - t) * 1000);
    t = at;
    gone(INSIDE.lamps + 1 + i, 0.3);
    cue('gas', { level: [0.8, 0.9, 1, 0.7][i] });
  }
  await q.hold((SPACE_SHOTS.B5.secs - t) * 1000);
}
/** She brings the ship down. on: the plain can be shown. */
async function down(q: SeqCtx, seen: boolean, on: boolean): Promise<void> {
  /** one shot on the plain, with the engine and the gas one sees */
  const plain = async (name: LandingShotName, secs?: number): Promise<void> => {
    const s: LandingShot = LANDING_SHOTS[name];
    if (on) {
      landingShot(name, FAR);
      veil(0, 0);
    }
    if (s.burn) burning(s.burn);
    for (const g of s.gas ?? []) cue('gas', { at: g[0], level: g[4]! * (g[1]! > 1 ? 1.2 : 0.9) });
    await q.hold((secs ?? s.secs) * 1000);
  };
  // his one lamp, his belt; and she says so
  if (seen) {
    goCabin();
    veil(0, 0);
    actor.mood = 'worry';
    actor.look = { yaw: 0.1, pitch: -0.2 };
    cabin.look.amber = FAR; // from here on her amber lamps and the blue of the memory unit are told apart
    lightLamps([BOLT_PANE], 0);
    exposeCabin(2.3, 0);
    cabinShot({ ...HELD, toPos: V(0.81, 1.04, 0.92), secs: 5.5, sway: caught });
  } else veil(1, 0.2);
  cue('gas', { at: 0.4, level: 1.2 });
  cue('gas', { at: 0.95, level: 0.8 });
  burning([[0, 0], [1.6, 0], [1.75, 0.8], [2.6, 0.7], [3.4, 0.9], [4.95, 0.7], [5.05, 0]], 0.55);
  await q.hold(700);
  if (seen) {
    exposeCabin(3.1, 0.12); // the power goes through her: his lamp flares, and settles
    actor.look = { yaw: 0.35, pitch: 0.16 };
  }
  const t0 = playNow();
  await Promise.all([q.say(LINES.calm, { speed: 85 }), (async () => {
    await q.hold(300);
    if (seen) exposeCabin(2.3, 0.5);
    await q.hold(900);
    actor.mood = 'focus';
  })()]);
  await q.hold(Math.max(0, 3300 - (playNow() - t0)));
  if (on) {
    await plain('L1');
    await plain('L2');
    await plain('L3');
  }
  // dark: he has done something. What, is told much later
  veil(1, 0);
  await q.hold(250);
  cue('buckle');
  soundRing('カチ');
  await q.hold(1500);
  const T = DOWN, from4 = -LANDING_SHOTS.L4.from!, from5 = LANDING_SHOTS.L5.from!;
  cue('touchDown', { at: from4 });
  cue('touchDown', { at: from4 + T.hop, level: 0.6 });
  if (on) {
    await plain('L4', from4 + T.hop);
    dragging(T.blow - T.hop - 0.1);
    await q.hold((LANDING_SHOTS.L4.secs - from4 - T.hop) * 1000);
    cue('blow', { at: T.blow - from5 });
    await plain('L5');
  } else {
    await q.hold((from4 + T.hop) * 1000);
    dragging(2);
    await q.hold(2000);
    cue('blow');
  }
  // the same blow inside: it bends the memory unit, and its lights fail
  if (seen) {
    goCabin();
    veil(0, 0);
    write([]);
    memoryUnit('struck');
    lightLamps([BOLT_PANE], 0);
    exposeCabin(2.6, 0);
    actor.mood = 'worry';
    cabinShot({ ...UNIT, toPos: V(0.76, 1.57, 0.41), secs: 3, sway: struck });
  } else {
    showMemoryAlone(FAR, struck); // without the cabin it is seen by itself
    veil(0, 0);
  }
  if (on) cue('touchDown', { level: 0.5 });
  FAILS.forEach((at, i) => at < 9 && cue('cellOut', { at, hz: CELL_NOTES[i % CELL_NOTES.length], level: 1 - at * 0.15 }));
  await q.hold(UNIT_MS);
  veil(1, 0.12);
  endLampChord(0.6);
  await q.hold(700);
  if (!seen) leaveMemoryAlone();
  if (on) {
    veil(0, 0.5);
    landingShot('L6', FAR);
    await q.hold(LANDING_SHOTS.L6.secs * 1000 - 300);
    veil(1, 0.3);
    await q.hold(320);
  }
  if (seen) {
    // he is whole; and he looks for her
    goCabin();
    memoryUnit('broken');
    exposeCabin(2.2, 0);
    actor.mood = 'worry';
    actor.look = { yaw: 0.4, pitch: 0.03 };
    cabinShot({ ...FACE, toPos: V(0.52, 1.5, 0.89), secs: 5, sway: () => ({ roll: -9, shake: 0 }) });
    veil(0, 0.5);
    await q.hold(1300);
    actor.look = { yaw: 0.58, pitch: 0.27 };
    await q.hold(1300);
    veil(1, 0.4);
    await q.hold(500);
  }
}
/** His hand: up to the grip, there it closes, and tighter while the lamps go out: he holds on until it is over. */
async function holdOn(q: SeqCtx, over: () => boolean): Promise<void> {
  const t0 = playNow();
  await q.hold(900);
  reach('L', GRIP, 0.75, 0.2);
  actor.mood = 'focus';
  while (!over()) {
    const t = playNow() - t0, to = t < 1700 ? 0 : t < 5000 ? 0.6 : 1;
    actor.squeeze += (to - actor.squeeze) * 0.16;
    await q.hold(40);
  }
}

async function memory(q: SeqCtx, seen: boolean, out: boolean, plain: boolean): Promise<void> {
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
    memoryUnit('whole');
    lightLamps(ALL, 0);
    cabin.look.amber = 0.72;
    exposeCabin(1, 0);
    swingCharm(0.35, true);
    putBolt(cabin.scene, cabinNode('Bolt_Berth').position.clone().setY(0.012), (-35 * Math.PI) / 180, 'happy');
    actor.look = { yaw: 0.55, pitch: 0.02 };
    cabinShot({ ...BACK, toPos: V(0.88, 1.45, 1.02), secs: 11 });
    await q.hold(250);
    veil(0, out ? 0.8 : 1.5);
  } else {
    darkWord(SCREEN.join('　'));
    void readyMemoryAlone();
  }
  await q.hold(1200);
  actor.look = { yaw: 0.9, pitch: -0.05 }; // to the screen, and back
  await q.say(LINES.near, { speed: 90 });
  actor.look = { yaw: 0.5, pitch: 0.02 };
  await q.hold(400);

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
  await q.hold(900);
  await q.say(LINES.hold, { speed: 80 });
  actor.lean = 0.07;
  actor.look = { yaw: 0.35, pitch: -0.12 };
  if (seen) cabinShot({ ...BACK, toPos: V(0.95, 1.47, 1.05), secs: 8 });
  darkWord(null);
  let over = false;
  await Promise.all([(async () => {
    await q.hold(1700); // first his hand on the grip
    await lampsOut(q, seen, out);
    await down(q, seen, plain);
    over = true;
  })(), holdOn(q, () => over)]);
}

async function body(q: SeqCtx): Promise<void> {
  cast.stage = 'new';
  const out = await spaceReady(() => seqState.skipped);
  await q.hold(0); // skipped meanwhile: no wait for the cabin as well
  const inside = await enterCabin();
  await memory(q, inside, out, out && (await landingReady(PACK.late, () => seqState.skipped)));
  veil(1, 0);
  leaveLanding();
  bars(0, 0);

  // now
  G.mlv = 2;
  boltAt(55, 5.8);
  turnDish(0);
  lightWindows(litSet(9), 0.01);
  // where she came from: the furrows of her feet, up to where she lies
  lookUpAt(shipPoint(0, 5, 0));
  const g = heightAt(0, 0), over = V(-15.5, g + 5.6, 6.6);
  moonShot(over, V(-4.6, g + 2.9, -0.4), over.clone().add(V(0.7, -0.15, -0.3)), 9);
  await q.hold(150);
  veil(0, 0.9);
  await q.hold(1200);
  await q.say('……着陸、あまり上手じゃなかったわね。', { speed: 100 });
  await q.hold(300);
  veil(1, 0.3);
  await q.hold(320);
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
    await q.hold(1600);
    await q.say('帰り道、だったのね。……わたしたち。', { speed: 100 });
    lookUpAt(EARTH_DIR.clone().multiplyScalar(400));
    await q.hold(500);
    await q.say('……ユイ。……だれ、だったかしら。', { speed: 110, hesitate: true });
  })()]);
  veil(1, 0.8);
  await q.hold(850);
}

export const threeDays: Movie = { id: 'ch1-B', after: 2, title: 'あと3日', recap: '地球まであと3日。石が当たって、不時着した', body };
