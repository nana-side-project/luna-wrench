// Movie C 「下の字」, after puzzle 3: her new core has found the way home, a thin line runs from her to the Earth. Then Bolt wipes the soot
// off the small name on her tail, and she reads it by the touch of his finger: HOME, brushed by hand, and under it OUT, struck out with
// one stroke. She cannot see it, she feels it. All of it is on the Moon, so it needs neither the cabin nor the space set.
import { hand, hangAt, hanging, leadHand, leaveHull, standAtHull } from '../../actors/bolt-wipe';
import { B } from '../../actors/bolt';
import { cue } from '../../audio/sfx';
import { note } from '../../audio/synth';
import { zoomCam } from '../../camera/rig';
import { V } from '../../core/three-helpers';
import { dust, emit } from '../../fx/particles';
import { cast } from '../../game/names';
import { G, playNow, reduced } from '../../game/state';
import { TAU3 } from '../../puzzles/p3-shadow';
import { camera } from '../../render/renderer';
import { veil } from '../../ui/movie-ui';
import { earthLine } from '../../world/earth-line';
import { EARTH_DIR } from '../../world/layout';
import { lightWindows } from '../../world/mira-lights';
import { PANES, litSet } from '../../world/mira-panes';
import { cleanShare, nameAt, showName, sootBack, wipe, wipeAlong, type UV } from '../../world/ship-name';
import { setSun } from '../../world/sky';
import { heightAt } from '../../world/terrain';
import { place } from '../mend-score';
import { pressState, type SeqCtx } from '../sequencer';
import type { Movie } from './index';
import { lookUpAt, moonShot, shipPoint } from './outside';

/** Places on the patch, in pixels of its picture (2048 x 512). */
const at = (x: number, y: number): UV => [x / 2048, y / 512];
const path = (...p: [number, number][]): UV[] => p.map(([x, y]) => at(x, y));
/** The palm: over HOME, back, along WARD-7 and home again; OUT stays under its soot. Then once more, lower: OUT. */
const WIPES = {
  home: path([70, 130], [330, 120], [600, 150], [800, 130], [620, 215], [330, 220], [90, 225], [420, 180], [830, 210], [1000, 300], [1330, 290], [1600, 330], [1860, 320], [1700, 390], [1300, 380], [960, 390]),
  out: path([250, 350], [480, 330], [820, 300], [800, 390], [560, 400], [260, 405], [500, 370], [840, 350]),
} as const;
/** The strokes of the letters, as a finger follows them. */
const HOME: UV[][] = [
  path([102, 112], [102, 282], [102, 195], [205, 192], [205, 112], [205, 282]),
  path([335, 108], [275, 150], [270, 235], [330, 285], [392, 240], [395, 150], [335, 108]),
  path([455, 280], [470, 112], [527, 240], [585, 112], [598, 280]),
  path([770, 102], [668, 112], [664, 280], [775, 275], [668, 192], [755, 186]),
];
const OUT: UV[][] = [
  path([372, 256], [296, 290], [296, 375], [372, 408], [450, 375], [450, 290], [372, 256]),
  path([498, 256], [500, 370], [560, 408], [622, 370], [624, 256]),
  path([680, 260], [792, 260], [725, 262], [723, 408]),
];
const NOTES = { home: ['D5', 'E5', 'F#5', 'A5'], out: ['F#5', 'E5', 'D5'] } as const;

/** A place `k` (0..1) of the way along a path, by its length. */
function along(p: readonly UV[], k: number): UV {
  const len = p.slice(1).map((q, i) => Math.hypot((q[0] - p[i]![0]) * 2.7, q[1] - p[i]![1])), all = len.reduce((a, b) => a + b, 0);
  let s = Math.max(0, Math.min(1, k)) * all;
  for (const [i, l] of len.entries()) {
    if (s <= l || i === len.length - 1) return [p[i]![0] + (p[i + 1]![0] - p[i]![0]) * Math.min(1, s / l), p[i]![1] + (p[i + 1]![1] - p[i]![1]) * Math.min(1, s / l)];
    s -= l;
  }
  return p[0]!;
}

/** Soot runs down from under his hand. */
function soot(p: UV): void {
  const q = nameAt(p, 0.05), R = (a: number): number => (Math.random() - 0.5) * a;
  emit(dust, q.x + R(0.1), q.y, q.z + R(0.1), R(0.15), -0.05 - Math.random() * 0.1, R(0.15), 0.8 + Math.random() * 0.6, 0.16, 0.15, 0.14);
}
/** Where he hangs so that his right hand lies at this place of the name. */
const azFor = (u: number): number => 151 + 17 * u;
const HANG_Y = 2.66;

/** The palm wipes along a path: by itself after `alone` ms, and at once and a little faster while the player holds. */
async function wiping(q: SeqCtx, p: readonly UV[], secs: number, alone: number): Promise<void> {
  const t0 = playNow(), offered = pressState.on; // the second time nobody is asked
  let k = 0, last = t0, rub = 0, was = p[0]!, grain = 0;
  hand.flat = 1;
  leadHand(() => {
    const now = playNow(), dt = Math.min(0.25, (now - last) / 1000), on = pressState.held || now - t0 > alone;
    last = now;
    if (!on || k >= 1) return;
    k = Math.min(1, k + dt / (secs * (pressState.held ? 1 : 1.25)));
    const to = along(p, k);
    for (let i = 1; i <= 8; i++) wipe([was[0] + ((to[0] - was[0]) * i) / 8, was[1] + ((to[1] - was[1]) * i) / 8]);
    was = to;
    hand.at = nameAt(to, 0.03);
    hand.look = hand.at;
    if ((rub -= dt) <= 0) (rub = 0.36), cue('palmRub');
    if (!reduced() && (grain -= dt) <= 0) (grain = 0.07), soot(to);
    if (pressState.on) pressState.t = Math.max(pressState.t, k * pressState.secs - 0.001);
  });
  await q.until(() => k >= 1 || (offered && !pressState.on));
  leadHand(null);
  wipeAlong(p);
}
/** His fingers stand off the paint, and the picture is taken from his right and a little above: so much further on they lie over the letter in it. */
const FINGER = [0.022, -0.19] as const;
/** One finger follows the letters, each just before she says it, with its own soft note when it is whole; then the hand goes away, so that the word can be read. */
async function tracing(q: SeqCtx, letters: readonly (readonly UV[])[], notes: readonly string[], secs: number, rest: number): Promise<void> {
  const t0 = playNow(), one = secs + rest;
  let sung = 0;
  const sing = (whole: number): void => { // also when a slow frame jumps over the end of a letter
    while (sung < Math.min(letters.length, whole)) cue('lampOn', { hz: note(notes[sung++]!) });
  };
  hand.flat = 0;
  leadHand(() => {
    const t = (playNow() - t0) / 1000, i = Math.min(letters.length - 1, Math.floor(t / one)), u = Math.min(1, (t - i * one) / secs);
    const p = along(letters[i]!, reduced() ? 0.5 : u);
    hand.at = nameAt([p[0] + FINGER[0], p[1] + FINGER[1]], 0.015);
    hand.look = nameAt(p);
    sing(Math.floor((t + rest) / one));
  });
  await q.hold(letters.length * one * 1000);
  sing(letters.length);
  leadHand(null);
  hand.at = null;
}

async function body_(q: SeqCtx): Promise<void> {
  cast.stage = 'known';
  setSun(TAU3); // the hour in which he found her core
  G.mlv = 2;
  sootBack();
  showName(true);
  lightWindows(litSet(9), 0.01);

  // the way home: a line from her nose to the Earth
  B.pos.set(-3, heightAt(-3, 9), 9);
  B.face = 2.9;
  lookUpAt(EARTH_DIR.clone().multiplyScalar(400));
  const g = heightAt(0, 0), nose = shipPoint(0, 11.9, 0);
  moonShot(V(-13, g + 11, 27), V(2.5, g + 8.2, -10), V(-12.4, g + 10.8, 26), 6);
  await q.hold(100);
  veil(0, 0.9);
  await q.hold(1000);
  cue('ping', { hz: note('A5') });
  const t0 = playNow();
  while (playNow() - t0 < 2000) {
    earthLine(nose, reduced() ? 1 : Math.min(1, (playNow() - t0) / 2000));
    await q.hold(16);
  }
  earthLine(nose, 1);
  await q.hold(1550);
  veil(1, 0.35);
  await q.hold(370);
  earthLine(null);
  lookUpAt(null);

  // her tail, in her own shadow: he leaps up to the small sooty name
  standAtHull(150, 3.9);
  hand.look = nameAt(at(700, 256));
  moonShot(place(206, 5.6, 2.3), place(170, 1.7, 2.6), place(203, 5.2, 2.5), 4);
  veil(0, 0.4);
  await q.hold(500);
  cue('jump', { level: 0.45 });
  hangAt(azFor(0), HANG_Y, 0.95, 0.35);
  await q.until(hanging);
  cue('tapWood', { hz: note('D4'), level: 0.7 });
  await q.hold(350);

  // his hand, near
  near(at(700, 250), 1.35);
  hand.at = nameAt(WIPES.home[0]!, 0.03);
  hand.look = hand.at;
  const offer = q.press({ label: '長押しで　ぬぐう', secs: 3.6, auto: 9000 });
  // she feels it while he is still at it
  await Promise.all([
    offer,
    wiping(q, WIPES.home, 3.6, 1300).then(() => void (pressState.done = true)),
    q.until(() => cleanShare() > 0.06 || !pressState.on).then(() => q.say('……いま、さわった？', { speed: 110, hesitate: true })),
  ]);

  near(at(760, 215), 0.76);
  await Promise.all([q.say('なぞって。……H、O、M、E。ホームワード。『うちへ』。', { speed: 115 }), q.hold(650).then(() => tracing(q, HOME, NOTES.home, 0.64, 0.06))]);

  near(at(745, 280), 0.76);
  await Promise.all([q.say('下にも、ある。……O、U、T。『外へ』。', { speed: 115 }), (async () => {
    hand.at = nameAt(WIPES.out[0]!, 0.03); // his palm is there before the soot goes
    await wiping(q, WIPES.out, 1.2, 350);
    hand.at = null; // a moment to see it, before she counts
    await q.hold(300);
    await tracing(q, OUT, NOTES.out, 0.58, 0.06);
  })()]);

  // who? He wonders; one window comes late
  leadHand(null);
  hand.at = null;
  hand.look = shipPoint(0, 9, 0);
  moonShot(place(178, 8.6, 1.7), place(161, 0.6, 4.6), place(177, 8.2, 1.8), 9);
  B.tilt = 2.4;
  cue('huh');
  await q.hold(900);
  await q.say('だれが、書きかえたのかしら。', { speed: 110 });
  lightWindows(Array.from({ length: PANES }, (_, i) => i).filter((i) => i === 5 || litSet(9).includes(i)), 0.9); // the one over him
  cue('lampOn', { hz: note('A4') });
  await q.hold(1300);
  veil(1, 0.8);
  await q.hold(850);
}
/** The near view: before this place of the name, `d` metres off (farther on a narrower screen, so that the word is as whole there), from its right, where his arm hides nothing. */
function near(p: UV, d: number): void {
  const look = nameAt(p, 0), out = nameAt([p[0] + 0.2, p[1]], d * Math.max(1, 2.1 / camera.aspect)).add(V(0, 0.12, 0));
  moonShot(out, look, out.clone().lerp(look, 0.05), 9);
}

async function body0(q: SeqCtx): Promise<void> {
  const pos = B.pos.clone(), face = B.face;
  try {
    await body_(q);
  } finally {
    // however it ended: he stands where he stood, and the name stays clean from now on
    leaveHull();
    B.pos.copy(pos);
    B.face = face;
    B.tilt = 0;
    earthLine(null);
    zoomCam(null, 0);
    wipeName();
  }
}
/** The name as it is once he has wiped it. */
export function wipeName(): void {
  for (const p of Object.values(WIPES)) wipeAlong(p);
}

export const lowerLetters: Movie = { id: 'ch1-C', after: 3, title: '下の字', recap: 'だれかが、船の名前を書きかえていた', body: body0 };
