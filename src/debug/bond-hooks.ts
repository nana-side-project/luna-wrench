// Debug hooks for what iron does in the puzzles (window.__lw): __lw.bonds() how things stand, __lw.takePart() the part of
// this puzzle in his arms, or on his basket, as if he had just dug it up, __lw.iron(n) just n grains on his back,
// __lw.dropBall(x, z) a ball that comes down there, thrown from 4 m beside it, __lw.sunDir() where the light comes from.
import { B, carryAnchor } from '../actors/bolt';
import { sandEars } from '../fx/sand-ears';
import { carriesInArms, strapped } from '../game/carry';
import { curPart, curPuzzle } from '../game/flow';
import { iron } from '../game/iron';
import { S, sig } from '../game/state';
import { arcOf } from '../game/throw-rules';
import { balls } from '../game/throwing';
import { keyDir } from '../render/renderer';
import { heightAt } from '../world/terrain';
import { V } from '../core/three-helpers';
import { addHooks } from './hooks';

const at = V(0, 0, 0);
addHooks({
  bonds: () => ({ ball: sig.ball, clear: sig.clear, beepT: sig.beepT, flash: sig.flash, heard: S.heard, arms: carriesInArms(), strapped: strapped(), part: B.carryMesh && { ...B.carryMesh.m.getWorldPosition(at).sub(B.pos) }, ears: sandEars() }),
  takePart: (): void => {
    const P = curPart();
    S.found = S.carry = true;
    curPuzzle().onFound();
    carryAnchor.add(P.m);
    P.m.visible = true;
    P.m.position.set(0, 0, 0);
    P.m.rotation.set(0, 0, 0);
    B.carryMesh = { m: P.m, gl: P.gl, t: 9, from: V(0, 0, 0) };
  },
  iron: (n: number): void => void (iron.back = n),
  dropBall: (x: number, z: number): void => {
    const from = { x: x + 4, y: heightAt(x + 4, z) + 1.5, z };
    balls.push({ n: 1, way: 'fly', at: { ...from }, t: 0, arc: arcOf(from, -Math.PI / 2, { x, y: heightAt(x, z), z }, null, heightAt), centre: false, hits: false });
  },
  sunDir: () => ({ x: keyDir.x, y: keyDir.y, z: keyDir.z }),
});
