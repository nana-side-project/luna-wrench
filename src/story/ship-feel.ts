// What is seen and heard of the ship while she is mended (story/mending.ts): soil under her foot, dust that runs off her, her home notes.
import { cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { V } from '../core/three-helpers';
import { dust, emit } from '../fx/particles';
import { reduced } from '../game/state';
import { pads, rocket, soilCloud } from '../world/rocket';
import { hullR, pol } from '../world/ship-stance';
import { heightAt } from '../world/terrain';

/** A place on the hull, in the world. */
export const onHull = (az: number, y: number, out = 0.1): ReturnType<typeof V> => rocket.inner.localToWorld(pol(az, hullR(y) + out, y));
/** A breath of dust from a place: n grains, flung `v` m/s. */
export function puffAt(p: { x: number; y: number; z: number }, n: number, v: number, up = 0.5): void {
  for (let i = reduced() ? n / 3 : n; i > 0; i--) {
    const a = Math.random() * 6.28, k = v * (0.3 + 0.7 * Math.random());
    emit(dust, p.x + Math.cos(a) * 0.3, p.y + 0.05, p.z + Math.sin(a) * 0.3, Math.cos(a) * k, up * Math.random(), Math.sin(a) * k, 1.2 + Math.random() * 1.3, 0.8, 0.76, 0.69);
  }
}
/** Soil that is pressed away from under something heavy: low soft clouds that roll outward over the ground. n clouds, `v` m/s. */
export function billow(p: { x: number; y: number; z: number }, n: number, v: number): void {
  const a0 = Math.random() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + Math.random() * 0.6) / n) * 6.28, k = v * (0.6 + 0.6 * Math.random());
    soilCloud(p.x + Math.cos(a) * 0.4, p.y + 0.12, p.z + Math.sin(a) * 0.4, Math.cos(a) * k, 0.1 + 0.12 * Math.random(), Math.sin(a) * k, 1.6 + Math.random() * 0.9, 0.5, 1.3 + v, 0.3);
  }
}
export const lowFoot = (): ReturnType<typeof V> => V(pads[1]!.x, heightAt(pads[1]!.x, pads[1]!.z), pads[1]!.z);
/** Dust that runs off her whole length when something sits. */
export const shed = (n: number): void => {
  for (let i = 0; i < n; i++) puffAt(onHull(Math.random() * 360, 4 + Math.random() * 5), 2, 0.4, 0);
};

/** The voices under the two home notes: one more with every part. */
export const VOICES = ['D4', 'A3', 'F#4', 'A4'];
export function home(n: 1 | 2 | 3 | 4): void {
  cue('shipHome');
  for (const v of VOICES.slice(0, n)) cue('shipVoice', { hz: note(v), at: 0.34 });
}
