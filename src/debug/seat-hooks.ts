// 「いない席」, before chapter 4 is there to lead to it: `?try=seat`, or `<html data-try="seat">` in a page made for it, puts it behind the
// start button. The player's own save is neither read nor written. The hooks set the place by hand for pictures and tests.
import * as THREE from 'three';
import { B, bolt } from '../actors/bolt';
import { isStill } from '../audio/mixer';
import { cam } from '../camera/state';
import { continueGame } from '../game/flow';
import { entry } from '../game/entry';
import { OP, S } from '../game/state';
import { emptySave, useStorage } from '../game/save';
import { registerSeat, visit } from '../chapters/ch4/seat/visit';
import { PILLAR, STRAP } from '../world/round/drawing';
import { FIT, ROOM, SEAT, outward, place2 } from '../world/round/plan';
import { inRound, round, roundSet } from '../world/round/set';
import { U } from '../world/round/shade';
import { addHooks } from './hooks';

const asked = (): boolean =>
  typeof location !== 'undefined' && (new URLSearchParams(location.search).get('try') === 'seat' || document.documentElement.dataset.try === 'seat');
if (asked()) {
  useStorage(null);
  void import('../styles/seat.css');
  registerSeat();
  const at = place2(-105, 1.35);
  entry.play = () => continueGame({ ...emptySave(), chapter: 4, bolt: { x: at.x, z: at.z, face: 0 } });
}

const p = new THREE.Vector3();
/** Where in the picture (0..1) a point of the wall, or of the room, is. */
const seen = (x: number, y: number, z: number): { x: number; y: number; on: boolean } => {
  p.set(x, y, z).project(roundSet().camera);
  return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, on: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 };
};
const wall = (u: number, v: number): ReturnType<typeof seen> => seen(Math.sin(u / ROOM.R) * ROOM.R, v, -Math.cos(u / ROOM.R) * ROOM.R);
addHooks({
  /** Everything about the visit. */
  seat: () => {
    const { phi, d } = visit.him(), c = roundSet().camera, foot = place2(phi, d), sh = place2(phi, ROOM.R), hy = ROOM.lamp + (1.9 - ROOM.lamp) * (ROOM.R / d);
    return {
      ...visit.run, in: inRound(), phi, d, at: visit.past.at, off: visit.off(), solved: visit.solved(), still: isStill(), fp: cam.fp, face: B.face, out: outward(phi), moveAmt: B.moveAmt, phase: S.phase, round: { off: round.off, up: round.up, lamp: round.lamp },
      eye: { x: c.position.x, y: c.position.y, z: c.position.z, r: Math.hypot(c.position.x, c.position.z), bolt: c.position.distanceTo(p.copy(B.pos).setY(1.2)) },
      u: { all: U.uAll.value, drawn: U.uDrawn.value, hole: U.uHole.value, join: U.uJoin.value, mend: U.uMend.value, bend: U.uBend.value, shake: U.uShake.value, strap: U.uStrap.value },
      high: B.pos.y,
      seen: { crown: seen(foot.x, B.pos.y + 2, foot.z), head: seen(foot.x, 1.75, foot.z), feet: seen(foot.x, 0, foot.z), lamp: seen(0, ROOM.lamp, 0), seat: wall(SEAT.u, 1.4), strap: wall(STRAP[0], STRAP[1]), hole: wall(PILLAR.u, 1.5), top: wall(PILLAR.u, PILLAR.top), shadow: seen(sh.x, hy, sh.z) },
    };
  },
  /** Stand at (phi, d); at: put the past there as well. */
  seatAt: (phi: number, d: number, at?: number) => {
    const q = place2(phi, d);
    B.pos.set(q.x, 0, q.z);
    B.vel.set(0, 0, 0);
    B.face = outward(phi);
    if (at !== undefined) visit.past.at = at;
    OP.snap = true;
    round.off = round.up = 0;
    cam.fp = false;
  },
  /** Skip the beginning: the lines are there. clicked: the seat has been seen to become empty. */
  seatBegun: (clicked = false) => {
    const r = visit.run;
    r.t = Math.max(r.t, 30);
    r.begun = r.t - 20;
    if (clicked) Object.assign(r, { clicked: true, clickT: 9, saidLamp: true, saidHeld: true });
  },
  /** His triangles as the lamp throws them on the wall, u from his own middle: pairs (u, v), three to a triangle (tools/seat-gap.mjs). */
  seatShadow: () => {
    const { phi } = visit.him(), a0 = (phi * Math.PI) / 180, out: number[] = [], q = new THREE.Vector3(), H = ROOM.lamp;
    const g = bolt.skin.geometry, ix = g.index!, n = 3 * (bolt.skin.userData.castTris as number);
    bolt.skin.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      bolt.skin.getVertexPosition(ix.getX(i), q).applyMatrix4(bolt.skin.matrixWorld);
      let a = Math.atan2(q.x, -q.z) - a0;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      out.push(+(a * ROOM.R).toFixed(4), +(H + ((q.y - H) * ROOM.R) / Math.hypot(q.x, q.z)).toFixed(4));
    }
    return out;
  },
  seatFit: () => ({ ...FIT }),
});
