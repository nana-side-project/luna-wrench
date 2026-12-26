// Debug hooks for the ship that heals (window.__lw): __lw.shipStage(n) her fitted parts and her pose as in stage n (0..4, 5: the end of the story; power: her lights on or off), at
// once; without n, how many parts are on her. __lw.shipParts() every part of her with its bone and group.
// __lw.shipPose() what is wrong with her now (world/ship-stance.ts, Hurt), the parts on her, her dust.
// __lw.shipSoil(bone) how high what hangs on a bone is above the soil: the lowest point in every quarter of a metre [x, z, m].
// __lw.shipBone(name, { deg, axis, x, y, z }) turn or move one bone from its rest, __lw.shipShow({ torn: false }) groups of parts,
// __lw.pastShip(x, y, z) the ship of the memories stood on the Moon beside her (null: away). __lw.testFire() the scene of the test fire from where Bolt stands. __lw.plates(bits) the plates on her, and exactly these,
// __lw.closePlate(hole) one more, __lw.plateInFlight(n, t) one t seconds after it left, __lw.tearSpeak(how) the torn line. __lw.heal(n) a healing, __lw.heal(n, t) her pose t seconds into it.
import * as THREE from 'three';
import type { ShipStage } from '../config/ship';
import { markShadowsDirty, scene } from '../render/renderer';
import { S } from '../game/state';
import { heal, healPose } from '../story/ship-heal';
import { igniteCine } from '../story/test-fire';
import { applyPower, rocket, setRepaired, ship } from '../world/rocket';
import { partList, type Bone, type Group } from '../world/ship-parts';
import { pastShip } from '../world/ship-past';
import { shipDust } from '../world/ship-dust';
import { closePlate, plateInFlight, plates, setPlates, tearSpeak } from '../world/ship-plates';
import { falls, hurt, pose, shipPose } from '../world/ship-pose';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

addHooks({
  shipStage: (n?: ShipStage, power?: number): number => {
    if (n != null) {
      setRepaired(Math.min(4, n));
      if (power != null) applyPower(power);
      shipPose(n);
    }
    return (['rep1', 'rep2', 'rep3', 'rep4'] as const).filter((g) => ship.shown[g]).length;
  },
  shipPose: () => ({ ...hurt, parts: (['rep1', 'rep2', 'rep3', 'rep4'] as const).filter((g) => ship.shown[g]).length, dust: shipDust.k.value, above: shipDust.line.value, waits: falls.on }),
  shipParts: partList,
  shipSoil: (name: Bone): [x: number, z: number, high: number][] => {
    const low = new Map<string, [number, number, number]>(), v = new THREE.Vector3();
    rocket.outer.updateMatrixWorld(true);
    for (const m of [ship.meshes.hull, ship.meshes.mech]) {
      const at = m.geometry.getAttribute('position'), slot = m.geometry.getAttribute('skinIndex');
      const to = m.skeleton.bones.map((b, i) => (b === ship.bones[name] ? b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]!) : null));
      for (let i = 0; i < at.count; i++) {
        const t = to[slot.getX(i)];
        if (!t) continue;
        v.fromBufferAttribute(at, i).applyMatrix4(t);
        const x = Math.round(v.x * 4) / 4, z = Math.round(v.z * 4) / 4, high = v.y - heightAt(v.x, v.z), k = `${x} ${z}`;
        if (high < (low.get(k)?.[2] ?? Infinity)) low.set(k, [x, z, Math.round(high * 1000) / 1000]);
      }
    }
    return [...low.values()];
  },
  shipBone: (name: Bone, { deg = 0, axis = [0, 1, 0], x = 0, y = 0, z = 0 }: { deg?: number; axis?: [number, number, number]; x?: number; y?: number; z?: number } = {}): void => {
    ship.home();
    pose({}); // from where it is in this stage
    const b = ship.bones[name];
    b.position.add(new THREE.Vector3(x, y, z));
    b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis).normalize(), THREE.MathUtils.degToRad(deg)));
    markShadowsDirty();
  },
  shipShow: (what: Partial<Record<Group, boolean>>): void => {
    ship.show(what);
    markShadowsDirty();
  },
  pastShip: (x: number | null, y = 0, z = 0): void => {
    if (x === null) return void pastShip().root.removeFromParent();
    pastShip().root.position.set(x, y, z);
    scene.add(pastShip().root);
  },
  /** The healing after part n (2..4; the first: mendPlay in mend-hooks.ts), as in the game (ends as it does there); with t: only her pose t seconds into it. */
  heal: async (n: 2 | 3 | 4, t?: number): Promise<void> => {
    if (t != null) return healPose(n, t);
    S.p = n;
    S.phase = 'reward';
    setRepaired(n);
    await heal(n);
    S.phase = 'play';
  },
  closePlate,
  plateInFlight,
  tearSpeak,
  testFire: (): void => void igniteCine(),
  plates: (bits?: number): number => {
    if (bits != null) setPlates(bits);
    return plates.bits;
  },
});
