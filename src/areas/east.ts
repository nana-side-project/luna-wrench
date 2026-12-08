// The east (chapter 3, docs/design/chapter2.md 8.4): for now only what chapter 2 needs — the signal tower's light,
// seen from the crater's NE shoulder and the rim band at the end of chapter 2 (6.1 E-2), and the range of hills east
// of the rabbit plain that hides it from chapter 1's comms disc (section 10 test 8: 「山なみが隠す」).
// Pure data: no DOM, no three.js, no heightAt.
import { Wp, frame, type AreaBase, type FeatureSpec } from '../world/macro';

/** The east area's frame: L(0, 0) = the tower's foot W(420, 20). */
export const F_EAST = frame(420, 20);

/** The signal tower (8.4, 6.1): W(420, 20), a 40 m tower on a +12 m hill; its light at the top (world y 52). */
export const TOWER = { ...Wp(420, 20), hillY: 12, height: 40 };
export const TOWER_LIGHT = { x: TOWER.x, z: TOWER.z, y: TOWER.hillY + TOWER.height };

/**
 * The east range: a rocky ridge of hills 250 m east of the rocket, its crest at world y 39-40, from W(250, -50) north to
 * W(248, 88). Every sight line from chapter 1's comms disc (eye 1.55 m) to the tower's light crosses x = 250 between
 * n -45 and n +70 at most 36.5 m high, so the crest hides the light from all of the plain. Its south end is clear of
 * the lines from the NE shoulder and the rim band (they cross x = 250 near n -85, 33 m and higher): the gap south of
 * it is the "east gap" (8.4) the chapter-3 route will use. The whole ridge, flanks included, lies beyond x 221, outside
 * chapter 1's 440 m terrain mesh, so chapter 1 looks exactly as before.
 */
export const EAST_RANGE = { pts: [Wp(250, -50), Wp(250, 20), Wp(249, 70), Wp(248, 88)], crestY: 40, crestHalf: 5, flank: 22, jag: 0.03 };

const features: FeatureSpec[] = [
  {
    kind: 'ridge',
    id: 'east.range',
    pts: EAST_RANGE.pts,
    height: EAST_RANGE.crestY,
    crestHalf: EAST_RANGE.crestHalf,
    flank: EAST_RANGE.flank,
    jag: EAST_RANGE.jag,
    absolute: true,
  },
];

export const EAST: AreaBase = {
  id: 'east',
  frame: F_EAST,
  features,
  bounds: { x0: 220, z0: -100, x1: 520, z1: 80 },
};
