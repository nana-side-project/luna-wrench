// What Bolt's sight frames in play, and its words (the system is ui/sight.ts). Only things he knows already: nothing
// that tells an answer, and of a buried part no more than the sign it gives once its puzzle is solved. Whoever adds something to see (the workbench, the
// ship's port, a ball of sand, the first iron) puts one entry here.
import { V } from '../core/three-helpers';
import { notice } from '../actors/bolt';
import { S, sig } from '../game/state';
import { inLaterChapter } from '../game/chapters';
import { RABBIT } from '../world/layout';
import { heightAt } from '../world/terrain';
import { LAMP } from '../world/lamp';
import { rocket } from '../world/rocket';
import { lampAt, lastHintAt } from '../puzzles/last-hint';
import { p3State } from '../puzzles/p3-shadow';
import { photo } from '../ui/cards';
import { sightHooks, sightThings } from '../ui/sight';

const v = { sign: V(0, 0, 0), rock: V(0, 0, 0), ship: V(0, 0, 0) };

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
  sightHooks.busy = () => !S.gather && (photoAnswers() || (S.p === 2 && !S.found && sig.clear) || !!p3State.snap);
}
