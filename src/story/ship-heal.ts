// What is seen when a part has been fitted: the ship mends herself with it (docs/design/healing-ship/build.md, 2.4). The view
// goes to her, Bolt stands beside her, and she moves her own body: stands up, takes her wings back, lifts her head, folds the
// last wing in. Numbers: HEAL in config/ship.ts, poses: world/ship-pose.ts, sounds: audio/sfx.ts.
import { DUST, HEAL, POSE, type ShipStage } from '../config/ship';
import { cue } from '../audio/sfx';
import { note } from '../audio/synth';
import { B, gaze } from '../actors/bolt';
import { cam } from '../camera/state';
import { lerp, rad, smooth } from '../core/math';
import { V } from '../core/three-helpers';
import { dust, emit } from '../fx/particles';
import { OP, S, playNow, reduced } from '../game/state';
import { azOf } from '../world/layout';
import { pads, rocket, soilCloud } from '../world/rocket';
import { dustWaits, pose, setDust, shipPose } from '../world/ship-pose';
import { hullR, pol } from '../world/ship-stance';
import { heightAt } from '../world/terrain';
import { D } from '../ui/dom';
import { hideHint } from '../ui/hud';
import { fastText } from './timing';

type Part = 1 | 2 | 3 | 4;
/** 0 before a, 1 after b, eased. */
const from = (t: number, a: number, b: number): number => smooth(a, b, t);
/** A place on the hull, in the world. */
const onHull = (az: number, y: number, out = 0.1): ReturnType<typeof V> => rocket.inner.localToWorld(pol(az, hullR(y) + out, y));
/** A breath of dust from a place: n grains, flung `v` m/s. */
function puffAt(p: { x: number; y: number; z: number }, n: number, v: number, up = 0.5): void {
  for (let i = reduced() ? n / 3 : n; i > 0; i--) {
    const a = Math.random() * 6.28, k = v * (0.3 + 0.7 * Math.random());
    emit(dust, p.x + Math.cos(a) * 0.3, p.y + 0.05, p.z + Math.sin(a) * 0.3, Math.cos(a) * k, up * Math.random(), Math.sin(a) * k, 1.2 + Math.random() * 1.3, 0.8, 0.76, 0.69);
  }
}
/** Soil that is pressed away from under something heavy: low soft clouds that roll outward over the ground. n clouds, `v` m/s. */
function billow(p: { x: number; y: number; z: number }, n: number, v: number): void {
  const a0 = Math.random() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + Math.random() * 0.6) / n) * 6.28, k = v * (0.6 + 0.6 * Math.random());
    soilCloud(p.x + Math.cos(a) * 0.4, p.y + 0.12, p.z + Math.sin(a) * 0.4, Math.cos(a) * k, 0.1 + 0.12 * Math.random(), Math.sin(a) * k, 1.6 + Math.random() * 0.9, 0.5, 1.3 + v, 0.3);
  }
}
const lowFoot = (): ReturnType<typeof V> => V(pads[1]!.x, heightAt(pads[1]!.x, pads[1]!.z), pads[1]!.z);
/** Where a torn wing lies. */
const lying = (i: 0 | 1): ReturnType<typeof V> => {
  const p = rocket.outer.localToWorld(pol(POSE.torn[i].at[0], POSE.torn[i].at[1], 0));
  return p.setY(heightAt(p.x, p.z));
};
/** Dust that runs off her whole length when something sits. */
const shed = (n: number): void => {
  for (let i = 0; i < n; i++) puffAt(onHull(Math.random() * 360, 4 + Math.random() * 5), 2, 0.4, 0);
};

/** What happens at a moment (s): sounds and dust. */
type Moment = readonly [at: number, () => void];
interface Healing {
  /** her pose t seconds in; it has to end in the pose of the next stage */
  at: (t: number) => void;
  moments: readonly Moment[];
}
/** Something loose that swings on by `k` after a stop at `at` (s), and comes to rest. */
const swing = (t: number, at: number, k: number): number => (t < at ? 0 : k * Math.sin((t - at) * 8.5) * Math.exp(-(t - at) * 2.6));
const beat: Moment[1] = () => (cue('shipBeat'), shed(3));
const lift: Moment[1] = () => cue('shipLift');
const seat = (level = 1): void => (cue('shipSeat', { level }), shed(8));

const HEALINGS: Record<Part, Healing> = {
  // the pump: two slow beats, her foot is drawn in and she comes half up, a breath, up; the terminal slides home
  1: {
    at: (t) => {
      const beats = 0.045 * (Math.exp(-(((t - 0.45) / 0.13) ** 2)) + Math.exp(-(((t - 1.15) / 0.13) ** 2)));
      const half = 0.5 * from(t, 1.45, 2.4), sag = 0.05 * from(t, 2.4, 2.65) * (1 - from(t, 2.85, 3.2)), up = 0.5 * from(t, 2.85, 3.7), over = 0.035 * Math.max(0, Math.sin(((t - 3.55) / 0.5) * Math.PI)) * (t < 4.05 ? 1 : 0);
      // what hangs on her comes after: her head and the loose wing swing on when she stops
      const hang = reduced() ? 0 : swing(t, 2.35, 0.022) + swing(t, 3.62, 0.04) * (1 - from(t, 4.1, 4.5));
      pose({ lean: 1 - half - up - beats + sag - over, terminal: 1 - from(t, 3.6, 3.95), nose: 1 + hang, loose: 1 + 1.6 * hang });
    },
    moments: [[0.4, beat], [1.1, beat], [1.5, lift], [1.75, () => (puffAt(lowFoot(), 14, 1.1), billow(lowFoot(), 3, 0.5))], [2.1, () => (puffAt(lowFoot(), 14, 1.1), billow(lowFoot(), 2, 0.4))], [2.9, lift], [3.2, () => (puffAt(lowFoot(), 14, 1.2), billow(lowFoot(), 3, 0.5))], [3.62, () => (seat(), puffAt(lowFoot(), 26, 1.8), billow(lowFoot(), 9, 1.3))], [3.95, () => cue('snapOn', { level: 0.8 })]],
  },
  // the antenna: the two torn wings rise out of the sand and sit
  2: {
    at: (t) => pose({ fin110: 1 - from(t, 0.5, 2.1), finL: 1 - from(t, 1.5, 3) }),
    moments: [[0.5, lift], [0.6, () => (puffAt(lying(0), 20, 0.9), billow(lying(0), 6, 0.6))], [1.5, () => (lift(), puffAt(lying(1), 16, 0.8), billow(lying(1), 6, 0.6))], [2.05, () => seat()], [2.95, () => seat(0.8)]],
  },
  // the core: her head stirs, swings up a little too far, and sits
  3: {
    at: (t) => {
      const stir = 0.05 * Math.max(0, Math.sin(((t - 0.6) / 0.7) * Math.PI)) * (t > 0.6 && t < 1.3 ? 1 : 0), u = Math.max(0, Math.min(1, (t - 1.4) / 1.5));
      pose({ nose: 1 - stir - (1 + 0.12 * Math.sin(u * Math.PI) * u ** 5) * u * u * (3 - 2 * u) });
    },
    moments: [[0.6, () => cue('shipLift', { level: 0.5 })], [1.4, lift], [2.88, () => (seat(), puffAt(onHull(60, 9.9), 14, 0.6, 0.1))]],
  },
  // the igniter: the loose wing lifts, trembles, folds in
  4: {
    at: (t) => pose({ loose: 1 - 0.12 * from(t, 0.6, 1.1) - 0.88 * from(t, 1.7, 2.7) + (t > 1 && t < 1.7 && !reduced() ? 0.02 * Math.sin(t * 38) * Math.sin(((t - 1) / 0.7) * Math.PI) : 0) }),
    moments: [[0.6, lift], [1.7, lift], [2.65, () => (seat(), puffAt(onHull(222, 5.5, 0.3), 16, 0.7, 0.1))]],
  },
};
/** For the debug hooks: her pose t seconds into healing n, nothing else. */
export const healPose = (n: Part, t: number): void => HEALINGS[n].at(t);
/** The voices under the two home notes: one more with every part. */
const VOICES = ['D4', 'A3', 'F#4', 'A4'];
function home(n: Part): void {
  cue('shipHome');
  for (const v of VOICES.slice(0, n)) cue('shipVoice', { hz: note(v), at: 0.34 });
}

/** One tap, or one key; the finger that fitted the part and the stick already pushed do not count. */
function listen(): { pressed: boolean; end: () => void } {
  const l = { pressed: false, end: (): void => {} };
  const down = (e: Event): void => {
    const k = e as KeyboardEvent;
    if (k.repeat || k.key?.toLowerCase() === 'm' || (e.target instanceof Element && e.target.closest('#vol'))) return;
    l.pressed = true;
  };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('keydown', down, true);
  l.end = () => {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('keydown', down, true);
  };
  return l;
}
const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

/**
 * The healing of part n (1..4). flow.finishInstall() calls it when the part is on her and the save is made, before the test fire
 * and the reward. One tap or push of the stick ends it at once; however it ends, she stands as shipPose(n) has her (after the
 * igniter her dust waits for the fire). S.phase and the camera are given back; Bolt stays where he has watched it. It never rejects.
 */
export async function heal(n: Part): Promise<void> {
  const part = S.p, was = S.phase, input = listen(), mine = (): boolean => S.phase === 'cine' && S.p === part;
  const over = (): void => {
    input.end();
    gaze.at = null;
  };
  try {
    const { secs, cam: [az, r, up, look], rise, bolt } = HEAL[n], h = HEALINGS[n], r0 = heightAt(0, 0), wb = (a: number): number => rad(a) + rocket.outer.rotation.y;
    S.phase = 'cine';
    hideHint();
    D.prompt.hidden = true;
    shipPose((n - 1) as ShipStage);
    // Bolt beside the view, looking up at her
    const a = wb(bolt), x = Math.sin(a) * HEAL.boltR, z = Math.cos(a) * HEAL.boltR;
    B.pos.set(x, heightAt(x, z), z);
    B.vel.set(0, 0, 0);
    B.vy = 0;
    B.ground = true;
    B.face = a + Math.PI;
    gaze.at = V(0, r0 + 6.5, 0);
    Object.assign(cam, { fp: false, yaw: -rad(azOf(-x, -z)), pitch: 0.16, dist: 7.5 });
    // a cut to her, then the view comes a little closer
    const c = wb(az), place = (far: number): ReturnType<typeof V> => {
      const p = V(Math.sin(c) * (r + far), 0, Math.cos(c) * (r + far));
      p.y = Math.max(r0 + up, heightAt(p.x, p.z) + 0.7);
      return p;
    };
    const eye = V(0, r0 + look, 0), start = place(reduced() ? 0 : 1);
    OP.tween = OP.release = null;
    OP.cineCam = { pos: place(0), look: eye, move: { t0: performance.now(), dur: reduced() ? 0 : secs * 1000, from: start, fromLook: V(0, eye.y - (reduced() ? 0 : rise), 0) } };
    const t0 = playNow(), dirty = [DUST.at[n - 1]!, n === 4 ? DUST.at[3] : DUST.at[n]!] as const;
    // reduced motion: before, half way, after, each held for a third of the time
    const stills = [0, 0.5, 1], fast = fastText.on && reduced() ? 0.04 : 1;
    let done = 0, sung = false;
    for (let t = 0; t < secs && !input.pressed; ) {
      await nextFrame();
      if (!mine()) return over();
      t = (playNow() - t0) / 1000 / fast;
      const u = Math.min(secs, t), shown = reduced() ? secs * stills[Math.min(2, Math.floor((u / secs) * 3))]! : u;
      h.at(shown);
      setDust(lerp(dirty[0], dirty[1], shown / secs));
      if (input.pressed) break;
      while (done < h.moments.length && h.moments[done]![0] <= shown) h.moments[done++]![1]();
      if (!sung && u >= secs - 0.55) {
        sung = true;
        home(n);
      }
    }
    if (!sung) home(n);
    shipPose(n);
    if (n === 4) {
      setDust(DUST.at[3]);
      dustWaits();
    }
  } catch (e) {
    console.error(e);
    shipPose(n);
  }
  over();
  if (!mine()) return;
  OP.cineCam = null;
  OP.snap = true;
  S.phase = was;
}
