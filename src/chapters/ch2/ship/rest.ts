// 2-1 `rest`: no fuel, an empty battery; he lies down in the evening sun (docs/design/ch2-parts/movie.md 1). Only watched, 22 s, four
// pictures: the bell that cools, the gauge, his eyes, his sleep. Everything runs on one clock, which stands still with the game.
import { cue, craterTone } from '../../../audio/sfx';
import { note } from '../../../audio/synth';
import { hushMusic, pianoNotes } from '../../../audio/music';
import { B, gaze } from '../../../actors/bolt';
import { pace } from '../../../actors/controller';
import { cam } from '../../../camera/state';
import { zoomCam } from '../../../camera/rig';
import { BED, REST as R } from '../../../config/ch2-ship';
import { lerp, rad, smooth } from '../../../core/math';
import { dust, emit } from '../../../fx/particles';
import { OP, S, reduced } from '../../../game/state';
import { camera, markShadowsDirty, setShadowReach } from '../../../render/renderer';
import { runSequence } from '../../../story/sequencer';
import { D } from '../../../ui/dom';
import { veil } from '../../../ui/movie-ui';
import { evening } from '../../../world/evening';
import { EVENING_TRACKS, faintTracks } from '../../../world/old-tracks';
import { ignite } from '../../../world/rocket';
import { breath, gaugeFrame, setGauge } from '../../../world/ship-gauge';
import { heightAt } from '../../../world/terrain';
import type { Station } from '../station';
import { WAY, before, layPrints, lieThere, putBolt, walked } from './bed';
import { SAY } from './lines';

/** Mira, in a picture that is only watched: ms a character. */
const SLOW = 95;
let t = 0, run = 0, on = false, tasks: [at: number, run: () => void][] = [];
type P3 = { x: number; y: number; z: number };
const shot = (eye: P3, look: P3): void => {
  OP.cineCam = { pos: camera.position.clone().set(eye.x, eye.y, eye.z), look: camera.position.clone().set(look.x, look.y, look.z) };
  camera.position.copy(OP.cineCam.pos);
  camera.lookAt(OP.cineCam.look);
};

/* ---------- the four pictures: each set once, then moved by the clock ---------- */
const S1 = R.bell, S2 = R.gauge, S3 = R.eyes, S4 = R.sleep;
const p3 = ([x, y, z]: readonly [number, number, number]): P3 => ({ x, y, z });
function stand(): void {
  const a = rad(R.stand.az), x = Math.sin(a) * R.stand.r, z = Math.cos(a) * R.stand.r;
  putBolt(x, z, Math.atan2(-x, -z));
}
function bell(): void {
  zoomCam(S1.fov, 0);
  shot(p3(S1.eye), p3(S1.look));
  // what the fire has shaken loose falls straight down: there is no air to carry it
  for (let i = 0; i < S1.grains; i++) {
    const a = i * 2.4, r = 0.5 + 1.5 * ((i * 0.618) % 1), y = 1.2 + 3.4 * ((i * 0.38) % 1);
    emit(dust, Math.sin(a) * r, y, Math.cos(a) * r, 0, -0.15, 0, 2.6 + (i % 5) * 0.2, 0.78, 0.74, 0.68);
  }
}
function gaugeShot(k: number): void {
  const f = gaugeFrame(), at = (v: readonly [number, number, number], near: number): P3 => f.mid.clone().addScaledVector(f.right, v[0]).addScaledVector(f.up, v[1]).addScaledVector(f.out, v[2] - near);
  shot(at(S2.eye, reduced() ? 0 : S2.nearer * k), at(S2.look, 0));
}
function eyesShot(): void {
  zoomCam(S3.fov, 0);
  const a = B.face + rad(S3.aside), x = B.pos.x + Math.sin(a) * S3.off, z = B.pos.z + Math.cos(a) * S3.off;
  shot({ x, y: heightAt(x, z) + S3.h, z }, { x: B.pos.x, y: B.pos.y + S3.look, z: B.pos.z });
}
function sleepShot(): void {
  zoomCam(S4.fov, 0);
  const [x, h, z] = S4.eye, p = before(S4.near);
  putBolt(p.x, p.z, WAY.yaw);
  layPrints(S4.near + 0.25);
  B.lids = S3.to;
  B.tired = 1;
  faintTracks(R.faint);
  setShadowReach(true);
  shot({ x, y: heightAt(x, z) + h, z }, p3(S4.look));
}

/** Everything that depends on the clock alone. */
function frame(): void {
  while (tasks.length && tasks[0]![0] <= t) tasks.shift()![1]();
  ignite.ember = lerp(S1.glow[0], S1.glow[1], smooth(0, S2.at, t)) * (t < S3.at ? 1 : 0);
  if (t >= S2.at && t < S3.at) gaugeShot(smooth(S2.at - 1, S3.at + 1, t) * 1.0);
  if (t >= S3.at && t < S4.at) {
    // his eyes sink, catch themselves once, and sink again
    const u = t - S3.at, k = smooth(0, S3.catch, u) * 0.75 - 0.35 * smooth(S3.catch, S3.catch + 0.2, u) + 0.6 * smooth(S3.catch + 0.3, S3.sink + 0.3, u);
    B.lids = lerp(1, S3.to, Math.min(1, k));
    B.tired = smooth(0.2, 1.6, u);
    const w = t - S3.sways;
    if (w > 0) {
      B.sway = rad(S3.sway) * smooth(0, 0.45, w) * (1 - smooth(0.6, 1.3, w));
      // one step to his left holds him
      const v = w > 0.3 && w < 0.65 ? S3.step / 0.35 : 0;
      pace.walk = v ? { vx: Math.cos(B.face) * v, vz: -Math.sin(B.face) * v } : null;
    }
  }
  if (t >= S4.at) {
    if (t < S4.sits) {
      // he walks in, tired, and slower to the end; his boots print as always
      const left = (BED.x - B.pos.x) * Math.sin(WAY.yaw) + (BED.z - B.pos.z) * Math.cos(WAY.yaw), v = Math.max(0, Math.min(S4.speed + 0.35, left / Math.max(0.1, S4.sits - t)));
      pace.walk = { vx: Math.sin(WAY.yaw) * v, vz: Math.cos(WAY.yaw) * v };
    } else {
      if (pace.walk) (pace.walk = null), B.vel.set(0, 0, 0);
      B.face = lerp(WAY.yaw, BED.face, smooth(S4.sits, S4.lies, t));
      B.lieTarget = t < S4.lies ? 0.45 : 1;
    }
    B.lids = lerp(S3.to, S4.shutTo, smooth(S4.shut, S4.shut + 1.2, t)) * (1 - smooth(S4.dark, S4.dark + 0.5, t));
    B.sign = Math.max(...S4.yes.map((a) => Math.sin(Math.PI * Math.min(1, Math.max(0, (t - a) / S4.lift)))));
    const k = reduced() ? (t < S4.sun + 0.6 ? 0 : 1) : smooth(S4.sun, S4.sun + S4.sunFor, t);
    if (k > 0 && !(sunK === 1 && k === 1)) {
      evening(k);
      faintTracks(lerp(R.faint, EVENING_TRACKS, k));
      markShadowsDirty();
      sunK = k;
    }
  }
}
let sunK = 0;

/** What his sleep leaves behind, watched or not. */
function asleep(): void {
  tidy();
  lieThere();
  veil(1, 0);
  evening(1);
  setShadowReach(true);
  faintTracks(EVENING_TRACKS);
  markShadowsDirty();
}
function tidy(): void {
  on = false;
  pace.walk = null;
  tasks = [];
  ignite.ember = 0;
  breath.k = 0;
  gaze.at = null;
  B.lids = null;
  B.sway = B.sign = B.tired = 0;
  zoomCam(null, 0);
  craterTone(0, 2);
}

export const restStation: Station = {
  at: 'rest',
  async enter() {
    const no = ++run;
    S.phase = 'cine';
    D.lids.classList.add('open');
    cam.fp = false;
    sunK = 0;
    hushMusic(1);
    setGauge({ percent: 3, small: true, big: false });
    await runSequence({ id: 'c2-rest', skipFirst: true, movie: true, checkpoint: false }, async (q) => {
      t = 0;
      on = true;
      const say = (text: string, speed = SLOW) => (): void => void q.say(text, { speed }).catch(() => {});
      tasks = [
        [0, () => (stand(), bell())],
        ...S1.ticks.map((at, i): [number, () => void] => [at, () => cue('tapIron', { hz: note('A4'), level: 0.3 / (i + 1) })]),
        [S2.at, () => (zoomCam(S2.fov, 0), (breath.k = 1))],
        [S2.click, () => cue('lampClick', { level: 0.35 })],
        [S2.line, say(SAY.fuel)],
        [S3.at, () => ((breath.k = 0), eyesShot())],
        [S3.at + 0.1, () => cue('peep', { hz: note('D4') * 0.8, level: 0.7 })],
        [S3.at + 0.42, () => cue('peep', { hz: note('A3') * 0.8, level: 0.6 })],
        [S3.sways + 0.62, () => cue('stepL', { level: 0.9 })],
        [S3.line, say(SAY.battery)],
        [S4.at, sleepShot],
        [S4.sits, walked],
        [S4.bed, () => craterTone(0.6, 3)],
        [S4.line, say(SAY.record, 84)],
        ...S4.yes.map((at): [number, () => void] => [at, () => cue('tapWood', { hz: note('A4'), level: 0.16 })]),
        ...(reduced() ? [[S4.sun, () => veil(1, 0.3)], [S4.sun + 0.6, () => veil(0, 0.4)]] as [number, () => void][] : []),
        [S4.piano, () => pianoNotes('0 D2.34')],
        [S4.dark, () => (veil(1, S4.darkFor), craterTone(0, 3))],
      ];
      frame();
      veil(0, 0); // a cut: the fire's last picture, then this one
      await q.until(() => t >= S4.dark + S4.darkFor);
    });
    if (no !== run) return;
    asleep();
    S.phase = 'cine';
  },
  update(rdt) {
    if (!on) return;
    t += rdt;
    frame();
  },
  leave() {
    run++;
    if (on) tidy();
    OP.cineCam = null;
    faintTracks(EVENING_TRACKS);
  },
};
