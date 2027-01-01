// The dark crater, before chapter 2 is there to lead to it: `?try=dark`, or `<html data-try="dark">` in a
// page made for it (a single file is opened without an address of its own), puts the visit behind the start button
// (chapters/ch2/dark/), and keeps the player's own save out of it. The hooks below set the place by hand for pictures and tests.
import { B, gaze } from '../actors/bolt';
import { cam } from '../camera/state';
import { DARK_TAU } from '../config/ch2-dark';
import { OP, S } from '../game/state';
import { setSun } from '../world/sky';
import { BLADES, DOWN, ORIGIN, PLAN, faceOf, stand, toWorld, groundAt } from '../world/dark/plan';
import { anew, dark, darkSet, him, enterDark, leaveDark, prepareCrater } from '../world/dark/set';
import { HOME, homePixels } from '../world/dark/home';
import { mirrorAModel } from '../world/dark/rim-mirror';
import { dust } from '../fx/particles';
import { heightAt } from '../world/terrain';
import { camera, scene } from '../render/renderer';
import { stage } from '../render/stage';
import { place } from '../game/place';
import { action } from '../ui/hud';
import { actHooks, standStill } from '../input/controls';
import { U } from '../world/dark/shade';
import { air } from '../world/dark/air';
import { GLOW } from '../world/dark/things';
import { play, run as chapter } from '../chapters/ch2';
import { enter, load, registerDark, visit } from '../chapters/ch2/dark/visit';
import { continueGame } from '../game/flow';
import { entry } from '../game/entry';
import { CH, puzzleState } from '../game/chapters';
import { emptySave, safe, saveCur, useStorage } from '../game/save';
import { seqState, skipSequence } from '../story/sequencer';
import { addHooks } from './hooks';

/** The trial keeps what it saves under a name of its own, so the player's game is as it was afterwards. The first trial kept its own under `try-dark:`, the second, with its things in other places, under `try-dark2:`; none knows of the others. */
const asked = (): boolean =>
  typeof location !== 'undefined' && (new URLSearchParams(location.search).get('try') === 'dark' || document.documentElement.dataset.try === 'dark');
if (asked()) {
  const own = (k: string): string => 'try-dark3:' + k;
  try {
    const l = localStorage;
    useStorage({ getItem: (k) => l.getItem(own(k)), setItem: (k, v) => l.setItem(own(k), v), removeItem: (k) => l.removeItem(own(k)) });
  } catch {
    useStorage(null);
  }
  registerDark();
  const at = toWorld({ ...PLAN.start, h: 0 });
  entry.play = () => continueGame({ ...emptySave(), chapter: 2, bolt: { x: at.x, z: at.z, face: faceOf(PLAN.start.az) } });
}

addHooks({
  /** Go there (or back with null) and change anything of `dark`. */
  dark: (o: Partial<typeof dark> | null = {}) => {
    if (!o) return visit.leave(), leaveDark();
    setSun(DARK_TAU);
    enterDark();
    Object.assign(dark, o);
    anew();
    return dark;
  },
  /** Stand at (u, v) of the plan and look along `az` (degrees from north). */
  darkAt: (u: number, v: number, az = 0, h = groundAt(u, v)) => {
    const p = toWorld({ u, v, h });
    B.pos.set(p.x, p.y, p.z);
    B.vel.set(0, 0, 0);
    B.face = faceOf(az);
    B.lie = B.lieTarget = 0;
    cam.fp = OP.lock = false;
    cam.yaw = B.face + Math.PI;
    OP.snap = true;
    return { ...p, phase: S.phase, stand: stand(u, v) };
  },
  darkU: (o: Record<string, number[] | number>) => {
    for (const [k, v] of Object.entries(o)) {
      const u = (U as unknown as Record<string, { value: { fromArray(a: number[]): void } | number }>)[k]!;
      if (typeof v === 'number') u.value = v;
      else (u.value as { fromArray(a: number[]): void }).fromArray(v);
    }
  },
  darkSet: () => darkSet(),
  /** The rim's mirror as the plain sees it, put where South stands it. */
  rimMirror: () => {
    const m = mirrorAModel();
    m.position.set(-19, heightAt(-19, 239.2), 239.2);
    scene.add(m);
    return m;
  },
  /** How far the visit has come, and what the light does. */
  visit: () => {
    const l = dark.lit, eye = darkSet().camera, head = B.pos.clone().setY(B.pos.y + 1.5).project(eye);
    return {
      /** he is in the picture (rocks and ice are not asked) */
      shown: Math.abs(head.x) < 0.95 && Math.abs(head.y) < 0.95 && head.z < 1,
      ...visit.run, seen: { ...visit.run.seen }, chapter: CH.current, seq: seqState.id, phase: S.phase, state: puzzleState('c2-light'), deed: visit.deed(), goal: visit.goal(), him: him(), face: B.face,
      light: { A: { ...dark.light.A }, B: { ...dark.light.B }, C: { ...dark.light.C }, G: { ...dark.light.G } }, on: l ? [...l.on] : [], blades: l ? Object.fromEntries(l.blades) : {}, all: !!l?.all, thaw: !!l?.thaw,
      legs: l ? l.legs.map((x) => ({ self: x.self, on: x.on, t: x.t, az: x.az, slope: x.slope })) : [],
      // how clearly every way of the light shows in the air
      airs: [...air.shown.value],
      free: dark.free, warm: dark.warm, palm: B.palm.k, carried: dark.carried, down: dark.down, great: dark.great, lift: dark.lift, landed: dark.landed, close: dark.close, noFace: dark.noFace, aside: dark.aside, lamp: dark.lamp, sees: dark.sees, bright: dark.bright, hail: B.hail, cage: dark.cage,
      // metres of every blade that burn, as the ice itself is told
      burns: BLADES.map((b, i) => (GLOW.value[i]!.x > 0.1 ? Math.max(0, ORIGIN.y + b.top - Math.max(GLOW.value[i]!.y, ORIGIN.y + DOWN)) : 0)),
    };
  },
  visitDo: (what: 'finale' | 'letGo' | 'lay' | 'leave' | 'skip') => (what === 'skip' ? skipSequence() : void visit[what]()),
  /** grains of dust in flight */
  darkDust: () => dust.data.filter((d) => d.l > 0).length,
  /** What she answers now, with all that goes with it, as from the pause menu. */
  darkAnswer: () => visit.answer(),
  /** Where a place of the plan stands in the picture, 0..1 from the left and from above; in: before the eye. */
  darkSee: (u: number, v: number, h: number) => { const w = toWorld({ u, v, h }), p = B.pos.clone().set(w.x, w.y, w.z).project(darkSet().camera); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, in: p.z < 1 }; },
  /** As if the page had been closed with this in the save, and opened again: he stands at (u, v). In the run of chapter 2 the station begins again as it does from a save; the trial alone just enters. */
  darkFrom: async (data: unknown, u: number, v: number, az = 180): Promise<void> => {
    const p = toWorld({ u, v, h: 0 }), at = { x: p.x, z: p.z, face: faceOf(az) };
    const whole = chapter.on !== null;
    chapter.no++; // the run that was on does not take his leaving for the end of the station
    visit.leave();
    load(data);
    B.pos.set(p.x, groundAt(u, v) + ORIGIN.y, p.z); // the run writes him down where he is before the station begins
    B.face = at.face;
    B.ground = true;
    safe.spots.splice(0, safe.spots.length, { ...at, t: 0 } as (typeof safe.spots)[number]);
    if (saveCur.save) saveCur.save.bolt = at;
    void (whole ? play('dark', false) : enter(false));
    for (let i = 0; i < 20 && !place.now; i++) await Promise.resolve(); // play() begins a breath later
    B.face = at.face;
    cam.yaw = B.face + Math.PI;
  },
  /** What is left of the place once he is out of it. */
  darkLeft: () => ({ in: !!place.now, stage: !!stage.now, work: !!dark.work, down: actHooks.down === visit.press, palm: B.palm.k, hail: B.hail, lamp: dark.lamp, fov: camera.fov, action: !!action.cur, gaze: !!gaze.at, lock: standStill.some((f) => f()), hand: dark.hand }),
  /** The still picture of the plain that stands round the rim: whether there is one, how much of it shows; `pixels`: itself, upside down. */
  home: (pixels = false) => ({ there: HOME.uHome.value !== null, north: HOME.uNorth.value, tone: HOME.uTone.value, ...(pixels ? homePixels() : {}) }),
  /** The building of the set in its steps, for whoever wants to time them. */
  buildDark: (): Generator<void> => prepareCrater(),
});
