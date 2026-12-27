// Debug hooks for the mending (window.__lw): __lw.mending() what the runner knows (null: nothing runs), __lw.mendSeek(n, t) second t of part n, in one
// jump, (null: gives Bolt and the camera back), __lw.mendTip() how far the wrench's head is from a point of the ship [az, r, y] on a
// joint, __lw.plateSeek(plates, t, bits) second t of his work on these iron plates while `bits` are on her already, from the ground beside her, __lw.partTop() where the part he carries is and where its upper side looks (null: he carries none), __lw.dishTop() the same of the antenna on her, __lw.mendBlows(n) the second and the point of every blow of part n, __lw.steel() the new pieces on her, __lw.boltFeet() how high his lower foot is, __lw.mendPlay(n) the scene from where he stands, __lw.sounds(on) the list of all sounds since then: [game second, name, options].
import * as THREE from 'three';
import { B, bolt } from '../actors/bolt';
import { onCue, onLong } from '../audio/sfx';
import { onCueMusic } from '../audio/music';
import { MENDS } from '../config/mend';
import { G, S } from '../game/state';
import { clockOf, isBlow, prepare } from '../story/mend-score';
import { mend, mendState, seek, seekIn, unseek, type Part } from '../story/mending';
import { hangAt, plateScore, viewOn } from '../story/plate-score';
import { hangPlate, setPlates } from '../world/ship-plates';
import { rocket, setRepaired, ship } from '../world/rocket';
import { joints } from '../world/ship-pose';
import { NEW_STEEL, shownPiece } from '../world/ship-mend';
import { pol, type Joint } from '../world/ship-stance';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

const heard: [number, string, unknown][] = [];
let on = false;
onCue.push((name, o) => on && heard.push([performance.now() / 1000, name, o]));
onLong.push((name, args) => on && heard.push([performance.now() / 1000, 'long:' + name, args]));
onCueMusic.push((name, n) => on && heard.push([performance.now() / 1000, 'music:' + name, n]));
addHooks({
  mending: () => mendState() && { ...mendState(), T: G.T, bolt: B.pos.toArray(), high: B.pos.y - heightAt(B.pos.x, B.pos.z), raise: B.mend?.raise, work: B.mend?.work },
  mendSeek: (n: Part | null, t = 0): number[] | null => {
    if (n === null) return unseek(), null;
    S.phase = 'cine';
    setRepaired(n);
    return seek(n, t).spots.at(-1)!.toArray();
  },
  plateSeek: (list: number[], t: number, bits = 0): { blows: number[]; secs: number } => {
    const { az } = hangAt(list), down = [az, 4.4] as const;
    const p = prepare(S.p as Part, plateScore({ plates: list, from: down, down, wide: viewOn(list[0]!) })), c = clockOf(p);
    setPlates(bits);
    for (const n of list) hangPlate(n);
    seekIn(p, t, c);
    return { blows: p.score.beats.flatMap((b, i) => (isBlow(b.do) ? [c.at[i]!] : [])), secs: c.at.at(-1)! };
  },
  mendTip: (at: [number, number, number], joint?: Joint): number => {
    const p = pol(...at);
    if (joint) p.applyMatrix4(joints[joint]);
    return bolt.tipMarker.getWorldPosition(new THREE.Vector3()).distanceTo(rocket.inner.localToWorld(p));
  },
  partTop: (): number[][] | null => {
    const m = B.carryMesh?.m;
    m?.updateWorldMatrix(true, false);
    return m ? [m.getWorldPosition(new THREE.Vector3()).toArray(), new THREE.Vector3(0, 1, 0).transformDirection(m.matrixWorld).toArray()] : null;
  },
  dishTop: (): number[][] => {
    const { dish } = ship.bones;
    dish.updateWorldMatrix(true, false);
    return [dish.getWorldPosition(new THREE.Vector3()).toArray(), dish.getWorldDirection(new THREE.Vector3()).toArray()];
  },
  mendBlows: (n: Part) => {
    const p = prepare(n, MENDS[n]), c = clockOf(p);
    return p.score.beats.flatMap((b, i) => (isBlow(b.do) ? [{ i, do: b.do, t: c.at[i]!, at: b.aim!.at, joint: b.aim!.joint }] : []));
  },
  /** The new steel that is on her. */
  steel: (): string[] => Object.values(NEW_STEEL).flat().filter(shownPiece),
  boltAt: () => ({ x: B.pos.x, y: B.pos.y, z: B.pos.z }),
  /** The lowest edge of his two soles above the soil under it (m). */
  boltFeet: (): number => Math.min(
    ...(['FootL', 'FootR'] as const).flatMap((n) =>
      [0.24, -0.17].map((z) => {
        const f = bolt.anim.joints[n], p = new THREE.Vector3(0, -0.135, z).applyQuaternion(f.q).add(f.p).applyMatrix4(bolt.group.matrixWorld);
        return p.y - heightAt(p.x, p.z);
      }),
    ),
  ),
  mendPlay: async (n: Part): Promise<boolean> => {
    S.p = n;
    const whole = await mend(n, () => setRepaired(n));
    if (whole) S.phase = 'play';
    return whole;
  },
  sounds: (now?: boolean): typeof heard => {
    if (now) heard.length = 0;
    if (now != null) on = now;
    return heard;
  },
});
