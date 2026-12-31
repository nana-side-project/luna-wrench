// Debug hooks of chapter 2 beside the ship (window.__lw): __lw.boltPut({ x, z, face, lie }) puts him there at once; __lw.fit(): his boots and the old prints; __lw.boots(): where they stand.
import { B, bolt } from '../actors/bolt';
import { headlamp } from '../world/headlamp';
import { oldFit } from '../world/old-fit';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

addHooks({
  fit: () => ({ ...oldFit.now, on: oldFit.on }),
  lamp: () => ({ ...headlamp }),
  boots: () => bolt.anim.feet.map((f) => ({ x: f.x, z: f.z, yaw: f.yaw, down: f.down, side: f.side })),
  boltPut: ({ x = B.pos.x, z = B.pos.z, face = B.face, lie = 0 }: { x?: number; z?: number; face?: number; lie?: number }): void => {
    B.pos.set(x, heightAt(x, z), z);
    B.vel.set(0, 0, 0);
    B.face = face;
    B.lie = B.lieTarget = lie;
  },
});
