// What Bolt's sight frames in play, and its words (the system is ui/sight.ts). Only things he knows already: nothing
// that tells an answer, and of a buried part no more than the sign it gives once its puzzle is solved. Whoever adds something to see (the workbench, the
// ship's port, a ball of sand, the first iron) puts one entry here.
import { GATHER_SIGHT } from '../config/tuning';
import { V } from '../core/three-helpers';
import { B, notice } from '../actors/bolt';
import { camera } from '../render/renderer';
import { gather, gatherText, gathering, isOccupied } from '../game/gather';
import { balls } from '../game/throwing';
import { benchStage, leadToBench } from '../game/tools';
import { benchAt } from '../world/bench';
import { iron, isFull } from '../game/iron';
import { S, sig } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { RABBIT } from '../world/layout';
import { heightAt } from '../world/terrain';
import { LAMP } from '../world/lamp';
import { inReach, ironAhead } from '../world/iron-ahead';
import { ironLeft } from '../world/iron-dug';
import { intakeFrom } from '../world/intake';
import { rocket } from '../world/rocket';
import { lampAt, lastHintAt } from '../puzzles/last-hint';
import { p3State } from '../puzzles/p3-shadow';
import { photo } from '../ui/cards';
import { sightHooks, sightThings } from '../ui/sight';

const v = { sign: V(0, 0, 0), rock: V(0, 0, 0), ship: V(0, 0, 0), iron: V(0, 0, 0), dir: V(0, 0, 0), ball: V(0, 0, 0) };

/** The dark sand he has his eye on: the same place as long as it lies before him. */
const eye = { on: false };
function firstIron(): typeof v.iron | null {
  if (!gathering() || iron.dug > 0) {
    eye.on = false;
    return null;
  }
  camera.getWorldDirection(v.dir);
  const dx = v.iron.x - B.pos.x, dz = v.iron.z - B.pos.z, d = Math.hypot(dx, dz);
  if (eye.on && d > GATHER_SIGHT.ironNear && d < GATHER_SIGHT.ironFar && inReach(B.pos, v.iron) && dx * v.dir.x + dz * v.dir.z > 0 && ironLeft(v.iron.x, v.iron.z)) return v.iron;
  const p = ironAhead(B.pos, camera.position, v.dir.x, v.dir.z);
  eye.on = !!p;
  return p && v.iron.set(p.x, heightAt(p.x, p.z) + 0.05, p.z);
}

/** The hatch that would open for him, unless the hull hides it from the camera. */
function hatch(): typeof v.iron | null {
  const h = intakeFrom(B.pos.x, B.pos.z), c = camera.position;
  return h.x * (c.x - h.x) + h.z * (c.z - h.z) > 0 ? h : null;
}

export function initSight(): void {
  sightThings.push(
    {
      // what his eyes have just found (he turns his head to it as well): the pump's pipe in puzzle 1, the screen that
      // answers in puzzle 3, the sparks in puzzle 4. On a phone, where the goal is one line, this also says where to dig
      id: 'noticed',
      name: () => (S.p === 1 ? 'ポンプの管' : S.p === 3 ? '返事をした部品' : '火花'),
      at: () => (S.p !== 2 && !S.found && !inLaterChapter() ? notice.at : null),
      r: 0.6,
      near: 1.8,
      far: 999,
    },
    {
      // the very last hint: the way the work lamp points. Not a thing but a direction, and gone before the place itself
      id: 'lamp-way',
      name: () => 'ライトの先',
      at: () => {
        const p = lastHintAt();
        return p && v.sign.set(p.x, heightAt(p.x, p.z) + (p === RABBIT ? 6 : 4), p.z);
      },
      r: 5,
      near: 16,
      far: 999,
      stays: true,
      through: true,
    },
    {
      // 「ライトを見て」: which light she means
      id: 'lamp',
      name: () => '作業灯',
      at: () => (lampAt() ? LAMP.head.position : null),
      r: 0.45,
      near: 3,
      far: 70,
    },
    {
      // with a part in his arms: where it goes (her middle; she leans)
      id: 'ship',
      name: () => 'ロケット',
      at: () => (S.carry ? rocket.inner.localToWorld(v.ship.set(0, 7.25, 0)) : null),
      r: 2,
      near: 22,
      far: 999,
    },
    {
      // between two puzzles, until he has dug some: what the dark sand is
      id: 'iron',
      name: () => gatherText.iron,
      at: firstIron,
      r: 0.8,
      near: GATHER_SIGHT.ironNear,
      far: GATHER_SIGHT.ironFar,
    },
    {
      // the workbench: he is led there until the first tool is made; after that it is only named when he comes upon it
      id: 'bench',
      name: () => gatherText.bench,
      at: () => (gathering() && (benchStage() === 'ready' || benchStage() === 'up') ? benchAt : null),
      r: 1.3,
      get stays() {
        return leadToBench();
      },
      near: 3.2,
      far: 60,
    },
    {
      // a ball of sand that came down short of the ship: he may take it up again
      id: 'ball',
      name: () => gatherText.ball,
      at: () => {
        const b = gathering() ? balls.filter((o) => o.way === 'lie' && o.t > 0.8).sort((p, q) => Math.hypot(p.at.x - B.pos.x, p.at.z - B.pos.z) - Math.hypot(q.at.x - B.pos.x, q.at.z - B.pos.z))[0] : undefined;
        return b ? v.ball.set(b.at.x, b.at.y + 0.15, b.at.z) : null;
      },
      r: 0.4,
      near: 2.2,
      far: 40,
    },
    {
      // where the sand goes: until the first hand-in, and when his back is full. Only between puzzles, so that nothing pushes
      id: 'port',
      name: () => gatherText.port,
      at: () => (gathering() && iron.back > 0 && (!iron.given || isFull()) ? hatch() : null),
      r: 0.5,
      // the first time it waits for him
      get stays() {
        return !iron.given;
      },
      near: GATHER_SIGHT.portNear,
      far: GATHER_SIGHT.portFar,
    },
    {
      // puzzle 3 is about its shadow, and she calls it by its name; once the shadow has matched, the answer counts, not the rock
      id: 'rabbit',
      name: () => 'うさぎ岩',
      at: () => (S.p === 3 && !S.gather && !S.matched && !S.found && !S.done && !inLaterChapter() ? v.rock.set(RABBIT.x, heightAt(RABBIT.x, RABBIT.z) + 3.8, RABBIT.z) : null),
      r: 4.8,
      near: 18,
      far: 160,
    },
  );
  // in chapter 1 pale blue is also the colour of 「あっている」: no circle while the photo, the signal or the shadow answers
  // (the numbers of the photo stand still once its puzzle is solved: they count only before that)
  const photoAnswers = (): boolean => (S.p === 1 || S.p === 3) && !S.matched && !S.found && (photo.pulse > 0 || photo.hold > 0);
  sightHooks.busy = () => gather.calm || isOccupied() || (!S.gather && (photoAnswers() || (S.p === 2 && !S.found && sig.clear) || !!p3State.snap));
}
