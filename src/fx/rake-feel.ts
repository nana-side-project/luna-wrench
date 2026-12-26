// How raking feels: grains hop off the soil to the bar and on into the tray, those beside it leap over to the magnets, dust
// follows, prints under the bar take the new colour, and it is heard as long as dark sand comes up, quieter the longer he
// walks. The amounts are game/raking.ts's; what comes in on his back is told by fx/gather-feel.ts.
import { RAKE_FEEL as F } from '../config/throwing';
import { B, bolt } from '../actors/bolt';
import { drawRake, overRake } from '../actors/bolt-rake';
import { overTray } from '../actors/bolt-load';
import { SAND_BANDS, cue } from '../audio/sfx';
import { V } from '../core/three-helpers';
import { kit } from '../game/iron';
import { rake } from '../game/raking';
import { S, reduced } from '../game/state';
import { onTools } from '../game/tools';
import { getRenderer } from '../render/renderer';
import { ironAt } from '../world/iron';
import { heightAt } from '../world/terrain';
import { showLines } from '../world/terrain/comb-map';
import { fly } from './grains';
import { tintUnder } from './ground-marks';
import { dust, emit } from './particles';

/** owed: specks still to be sent, under the teeth and beside them; row: s of raking dark sand without a stop; hush: s since the last; sand, grain: s to the next sound. */
const run = { bar: 0, side: 0, row: 0, hush: 9, sand: 0, grain: 0 };
const at = V(0, 0, 0);
/** One speck from s m beside the middle of the bar (+: his left). */
function lift(s: number, beside: boolean): void {
  const { x, z, hx, hz } = rake.at, back = Math.random() * 0.4 + (beside ? 0.1 : 0), px = x + hz * s - hx * back, pz = z - hx * s - hz * back;
  if (ironAt(px, pz) < 0.3) return;
  const small = bolt.group.visible ? 1 : 0.6;
  at.set(px, heightAt(px, pz) + 0.03, pz);
  // the narrow rake lifts few: they are larger and hop higher, so that each is seen
  const few = Math.max(0, 1 - Math.max(0, kit.rake - 0.8) * 0.5);
  fly({ from: at, via: kit.rake ? overRake : undefined, to: overTray, secs: (beside ? 0.82 : 0.66 + 0.1 * few) + 0.12 * Math.random(), arc: 0.3 + 0.25 * Math.random(), size: (beside ? 0.05 : 0.036 + 0.018 * few) * small });
}

/** Once a frame, after stepRake() and animateBolt(). */
export function stepRakeFeel(dt: number, rdt: number): void {
  drawRake(dt, S.phase !== 'op' && S.phase !== 'cold' && S.phase !== 'cine');
  showLines(getRenderer(), rdt);
  const got = rake.bar + rake.side > 0;
  run.hush = got ? 0 : run.hush + dt;
  run.row = run.hush > 0.6 ? 0 : run.row + dt;
  if (rake.moved) {
    const { x, z, hx, hz } = rake.at, w = kit.rake;
    if (w) tintUnder(x, z, hx, hz, w / 2, 0.45);
    if (Math.random() < dt * F.dust * w) {
      const s = (Math.random() - 0.5) * w;
      emit(dust, x + hz * s, heightAt(x, z) + 0.05, z - hx * s, B.vel.x * 0.12, 0.25 + Math.random() * 0.3, B.vel.z * 0.12, 0.9 + Math.random() * 0.5, 0.6, 0.57, 0.53);
    }
    const k = (reduced() ? 1 / 3 : 1) * F.specks;
    run.bar = Math.min(8, run.bar + rake.bar * k);
    run.side = Math.min(6, run.side + rake.side * k * 1.3);
    for (; run.bar >= 1; run.bar--) lift((Math.random() - 0.5) * w, false);
    for (; run.side >= 1; run.side--) lift((Math.random() < 0.5 ? -1 : 1) * (w / 2 + Math.random() * kit.pull), true);
  }
  /* --- heard --- */
  run.sand -= rdt;
  run.grain -= rdt;
  if (run.hush > 0.14) return;
  const wide = Math.min(1, 0.55 + 0.25 * kit.rake), calm = 1 - 0.45 * Math.min(1, run.row / F.calmBy);
  if (run.sand <= 0) {
    // it swings with his steps
    run.sand = 0.1;
    cue('rakeSand', { hz: SAND_BANDS[Math.min(2, Math.floor(run.row / 3))]!, level: wide * calm * (0.75 + 0.25 * Math.sin(B.walkT * 2)) });
  }
  if (run.grain <= 0) {
    run.grain = 0.13 + 0.2 * Math.random();
    cue('rakeGrain', { level: calm * (0.6 + 0.4 * Math.random()), pan: (Math.random() - 0.5) * 0.4 });
  }
}
export function initRakeFeel(): void {
  onTools('set', () => Object.assign(run, { bar: 0, side: 0, row: 0, hush: 9 }));
}
