// The fallen mirror is raised: ton-ten-kan, through the same runner as the ship's repairs (story/mending.ts), at another place. It lies
// on its face; he gets under its upper edge, walks it up in two pulls, then drives its foot home. The player watches.
import { Matrix4 } from 'three';
import type { Aim, Score, Shot } from '../../../config/mend';
import { play } from '../../../story/mending';
import { prepare, type Site } from '../../../story/mend-score';
import { S } from '../../../game/state';
import { MIRROR } from '../../../world/dark/plan';
import { LAID, dark, farPose } from '../../../world/dark/set';
import { OUTER } from '../../../world/ship-stance';

/** Round the foot, in directions of the world (rad, like his face), as the lists count them. */
const at = (w: number): number => ((w - OUTER) * 180) / Math.PI;
const HEAD = LAID.yaw, UPPER: Aim = { at: [0, 0, 1.93], joint: 'leg', dir: [-0.1, 0.12, 1], crouch: 0.9 };
const SIDE = HEAD + 1.0, FOOT: Aim = { at: [at(SIDE), 0.07, 0.2], dir: [-0.3, -0.8, 0.8], crouch: 1 };
const from = (w: number, r: number, h: number, look: number): Shot => ({ eye: [at(w), r, h], look: [at(HEAD), 0.7, look] });

export const RAISE: Score = {
  from: { on: [at(HEAD - 0.35), 3.7] },
  cam: from(1.95, 5.6, 2.3, 0.7),
  gaze: 1.5,
  beats: [
    { do: 'go', gap: 1.5, way: { secs: 1.15 }, spot: { on: [at(HEAD), 2.72] }, aim: UPPER },
    { do: 'heave', gap: 1.5, aim: UPPER, to: { part: 0.52 }, secs: 1.05, drive: { on: [at(HEAD), 2.05] }, note: 'D4', at: [at(HEAD), 1.8], soil: [[0.05, 16, 0.7, 2]], cam: { to: from(1.8, 5.4, 1.9, 1.0), secs: 2.6 } },
    { do: 'heave', gap: 1.75, aim: { ...UPPER, crouch: 0.4 }, to: { part: 0.1 }, secs: 1.0, drive: { on: [at(HEAD), 1.3] }, note: 'A4', at: [at(HEAD), 0.4], soil: [[0.05, 10, 0.5, 1]] },
    { do: 'go', gap: 1.45, way: { secs: 0.85 }, spot: { on: [at(SIDE), 0.98] }, aim: FOOT, cam: { to: from(1.62, 4.4, 1.35, 0.75), secs: 1.7 } },
    { do: 'ton', gap: 0.85, aim: FOOT, to: { part: 0.055 }, note: 'D5', at: [at(SIDE), 0.2], soil: [[0.02, 8, 0.6, 0]] },
    { do: 'ten', gap: 0.6, aim: FOOT, to: { part: 0.022 }, note: 'F#5', at: [at(SIDE), 0.2], soil: [[0.02, 6, 0.6, 0]] },
    { do: 'kan', gap: 0.92, aim: FOOT, to: { part: 0 }, note: 'A5', at: [at(SIDE), 0.2], soil: [[0.02, 16, 0.9, 1]] },
  ],
  wide: from(1.9, 6.2, 2.5, 1.15),
  view: { after: 0.5, secs: 1.9, rest: 0.7 },
  end: [at(HEAD + 0.35), 2.4],
};
const m = new Matrix4();
export const raiseSite: Site = {
  x: MIRROR.far.x, z: MIRROR.far.z,
  // from the world's directions into the list's, which `outer()` turns back
  turn: (p, v) => p.applyMatrix4(farPose(1 - v.part, m)).applyMatrix4(m.makeRotationY(-OUTER)),
};
/** up: called once when it counts (the save); ends true unless something else has begun meanwhile. */
export const raise = (up: () => void): Promise<boolean> => {
  S.p = 4;
  return play(prepare(4, RAISE, raiseSite), {
    site: raiseSite,
    seat: up,
    sing: () => {},
    settle: () => (dark.up = 1),
    shown: (v) => (dark.up = 1 - v.part),
  });
};
