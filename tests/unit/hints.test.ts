// chapter2.md 10 test 11: the hint clock runs on play time only, a progress event resets it and the step never goes
// down, なし still gives the idle nudge (and 「ミラに聞く」 still answers), relative directions are right in all 8
// sectors. Plus the double-tap guard, the improvement hold, distance rounding and chapter 1's hintEl scaling.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HINT_TIMES } from '../../src/config/tuning';
import {
  ask,
  canAsk,
  fillLine,
  hintAfter,
  hintClock,
  hintCfg,
  hintEl,
  hintOut,
  hintState,
  hintStep,
  inPlay,
  noteInput,
  phraseDist,
  progressEvent,
  registerHints,
  registerNudgeLines,
  registerPhrasing,
  relSector,
  resetHints,
  thresholds,
  tickHints,
} from '../../src/game/hints';
import { SETTINGS } from '../../src/game/state';
import type { HintLadder } from '../../src/game/puzzle';
import { IDLE_NUDGES, NEAR, REL_DIRS } from '../../src/chapters/common/lines';

const said: { text: string; kind: string }[] = [];
const pins: number[] = [];
let speaking = false;
let prog = 0;

const ladder: HintLadder = {
  lines: ['one', 'two', 'three {向き} {距離}メートル'],
  alt3: 'three again',
  marker: () => ({ x: 0, y: 0, z: 10 }),
  profile: 'normal',
};

/** advance the director by `secs` in 0.1 s frames */
function run(secs: number, playing = true): void {
  for (let i = 0; i < Math.round(secs * 10); i++) tickHints(0.1, playing);
}

beforeEach(() => {
  resetHints();
  said.length = 0;
  pins.length = 0;
  speaking = false;
  prog = 0;
  SETTINGS.hintSpeed = 'normal';
  registerNudgeLines(IDLE_NUDGES);
  registerPhrasing({ sectors: REL_DIRS, near: NEAR });
  hintOut.say = (text, kind) => {
    said.push({ text, kind });
  };
  hintOut.showPin = (_p, secs) => {
    pins.push(secs);
  };
  hintOut.glowAsk = () => {};
  hintOut.bolt = () => ({ x: 0, z: 0, face: 0 }); // facing +z
  hintOut.speaking = () => speaking;
  hintCfg.enabled = true;
  hintCfg.target = () => 'p';
  hintCfg.fallback = () => null;
  hintCfg.hasFallback = () => false;
  registerHints('p', ladder, () => prog);
});
afterEach(() => {
  SETTINGS.hintSpeed = 'normal';
});

describe('hint clock (7.2)', () => {
  it('runs on play time only: not while paused / in a cinematic, not while Mira speaks', () => {
    run(50, false); // a cinematic, the menu, a reward screen
    expect(hintClock('p')).toBe(0);
    speaking = true;
    run(20);
    expect(hintClock('p')).toBe(0);
    speaking = false;
    run(30);
    expect(hintClock('p')).toBeCloseTo(30, 5);
  });

  it('gives the automatic steps at 90 / 180 / 300 s (ふつう) and never more than step 3', () => {
    noteInput();
    for (let t = 0; t < 89; t++) {
      run(1);
      noteInput();
    }
    expect(hintStep('p')).toBe(0);
    run(1.5);
    expect(hintStep('p')).toBe(1);
    expect(said.filter((s) => s.kind === 'auto').map((s) => s.text)).toEqual(['one']);
    expect(hintClock('p')).toBeGreaterThan(89);
    // the clock keeps counting from the puzzle's start: step 2 at 180, step 3 at 300
    for (let t = 0; t < 220; t++) {
      run(1);
      noteInput();
    }
    expect(hintStep('p')).toBe(3);
    run(400);
    expect(hintStep('p')).toBe(3);
    expect(pins).toEqual([HINT_TIMES.pinSecs]);
  });

  it('a progress event resets the clock to 0 and the step does not go down', () => {
    ask();
    ask(); // ignored: within 1.5 s
    expect(hintStep('p')).toBe(1);
    run(40);
    progressEvent('p');
    expect(hintClock('p')).toBe(0);
    expect(hintStep('p')).toBe(1);
    // automatic hints go on from the next step not yet said (step 2 at 180 s on the clock)
    run(170);
    expect(hintStep('p')).toBe(1);
    run(11);
    expect(hintStep('p')).toBe(2);
  });

  it('holds the clock while progress() improved by 0.05 within 15 s', () => {
    run(10);
    const c0 = hintClock('p');
    for (let i = 0; i < 10; i++) {
      prog += 0.01; // 0.1 over 10 s: improving
      run(1);
    }
    expect(hintClock('p') - c0).toBeLessThan(6); // runs only until the 0.05 gain shows in the 15 s window
    const c1 = hintClock('p');
    run(20); // no more improvement: the window empties and the clock runs again
    expect(hintClock('p')).toBeGreaterThan(c1 + 3);
  });

  it('すぐ is half of ふつう; the short profile is 60 / 120 / 200', () => {
    expect(thresholds('normal', 'soon')).toEqual([45, 90, 150]);
    expect(thresholds('short', 'normal')).toEqual([60, 120, 200]);
    expect(thresholds('short', 'soon')).toEqual([30, 60, 100]);
    expect(thresholds('normal', 'off')).toBeNull();
  });
});

describe('なし (off)', () => {
  it('gives no automatic hint, but the idle nudge still comes (≤ 1 per 3 min) and asking still answers', () => {
    SETTINGS.hintSpeed = 'off';
    run(600);
    expect(said.filter((s) => s.kind === 'auto')).toEqual([]);
    const nudges = said.filter((s) => s.kind === 'nudge');
    expect(nudges.length).toBe(4); // 40 s, then every 180 s: 40, 220, 400, 580
    expect(IDLE_NUDGES).toContain(nudges[0].text);
    expect(ask()).toBe(true);
    expect(said[said.length - 1]).toEqual({ text: 'one', kind: 'ask' });
  });

  it('no nudge while the player keeps giving input', () => {
    for (let i = 0; i < 300; i++) {
      run(1);
      noteInput();
    }
    expect(said.filter((s) => s.kind === 'nudge')).toEqual([]);
  });
});

describe('「ミラに聞く」 (7.1)', () => {
  it('steps 1→2→3, then repeats step 3 (alt3) with the pin again; double taps inside 1.5 s are ignored', () => {
    expect(ask()).toBe(true);
    expect(ask()).toBe(false);
    run(1.6);
    expect(ask()).toBe(true);
    run(1.6);
    expect(ask()).toBe(true);
    run(1.6);
    expect(ask()).toBe(true);
    expect(said.map((s) => s.text)).toEqual(['one', 'two', 'three 正面 10メートル', 'three again']);
    expect(pins.length).toBe(2);
    expect(hintState.talks).toBe(4);
  });

  it('is off when hints are not enabled (chapter 1, before R-5)', () => {
    hintCfg.enabled = false;
    expect(ask()).toBe(false);
    expect(canAsk()).toBe(false);
    expect(said).toEqual([]);
  });

  it('with no ladder to climb, the chapter\'s fallback answers (counted); without one the button is not offered', () => {
    hintCfg.target = () => null;
    expect(canAsk()).toBe(false);
    expect(ask()).toBe(false);
    hintCfg.fallback = () => 'between puzzles';
    hintCfg.hasFallback = () => true;
    expect(canAsk()).toBe(true);
    expect(ask()).toBe(true);
    expect(ask()).toBe(false); // the 1.5 s guard holds here too
    expect(said).toEqual([{ text: 'between puzzles', kind: 'ask' }]);
    expect(hintState.talks).toBe(1);
    expect(hintStep('p')).toBe(0); // no ladder was climbed
  });
});

describe('what counts as play (the game gates the hint clock, the chapter tick, the ask button and the widget)', () => {
  it('play is phase play with the tab visible; a cinematic is not, but its playable shot (q.play) is', () => {
    expect(inPlay('play', false, null, false)).toBe(true);
    expect(inPlay('play', true, null, false)).toBe(false); // hidden tab
    for (const ph of ['cine', 'reward', 'cold', 'op', 'end']) expect(inPlay(ph, false, null, false)).toBe(false);
    expect(inPlay('cine', false, 'c2-R', false)).toBe(false); // a cinematic's shot
    expect(inPlay('play', false, 'c2-R', false)).toBe(false); // content set play inside a sequence without q.play
    expect(inPlay('play', false, 'c2-R', true)).toBe(true); // R-5: Bolt walks inside the R cinematic
  });

  it('driven by that gate, the clock stands still in a cinematic shot and runs in its playable shot', () => {
    const frame = (phase: string, seq: string | null, shot: boolean): void => tickHints(0.1, inPlay(phase, false, seq, shot));
    for (let i = 0; i < 50; i++) frame('cine', 'c2-R', false);
    expect(hintClock('p')).toBe(0);
    for (let i = 0; i < 50; i++) frame('play', 'c2-R', true);
    expect(hintClock('p')).toBeCloseTo(5, 5);
    for (let i = 0; i < 50; i++) frame('reward', null, false);
    expect(hintClock('p')).toBeCloseTo(5, 5);
  });
});

describe('relative phrasing (8 sectors from Bolt facing)', () => {
  it('names all 8 directions from where Bolt faces, for any facing', () => {
    // forward = (sin f, cos f); the player's right (the D key, actors/controller.ts) = (-cos f, sin f)
    for (const f of [0, 1.1, Math.PI, -2.5]) {
      for (let s = 0; s < 8; s++) {
        const fx = Math.sin(f), fz = Math.cos(f), rx = -Math.cos(f), rz = Math.sin(f);
        const ang = (s * Math.PI) / 4; // s * 45° clockwise (towards the right) from facing
        const tx = 20 * (fx * Math.cos(ang) + rx * Math.sin(ang));
        const tz = 20 * (fz * Math.cos(ang) + rz * Math.sin(ang));
        expect(relSector(0, 0, f, tx, tz)).toBe(s);
        // up to 22° either side of a sector's centre still names it
        const a2 = ang + 0.38;
        expect(relSector(0, 0, f, 20 * (fx * Math.cos(a2) + rx * Math.sin(a2)), 20 * (fz * Math.cos(a2) + rz * Math.sin(a2)))).toBe(s);
      }
    }
    expect(REL_DIRS[relSector(0, 0, 0, -10, 0)]).toBe('右'); // facing +z, -x is to the right (three.js, camera behind)
    expect(REL_DIRS[relSector(0, 0, 0, 10, 0)]).toBe('左');
    expect(REL_DIRS[relSector(0, 0, 0, 0, -10)]).toBe('うしろ');
  });

  it('rounds distances: under 6 m is "near", to 5 m under 30 m, to 10 m beyond', () => {
    expect(phraseDist(4)).toEqual({ near: true, n: 0 });
    expect(phraseDist(7)).toEqual({ near: false, n: 5 });
    expect(phraseDist(13)).toEqual({ near: false, n: 15 });
    expect(phraseDist(29)).toEqual({ near: false, n: 30 });
    expect(phraseDist(44)).toEqual({ near: false, n: 40 });
    expect(phraseDist(46)).toEqual({ near: false, n: 50 });
    const from = { x: 0, z: 0, face: 0 };
    expect(fillLine('{向き}、{距離}メートルくらい', from, { x: 0, y: 0, z: 3 })).toBe('正面、すぐそこ');
    expect(fillLine('{向き}、{距離}メートル', from, { x: -30, y: 0, z: 30 })).toBe('右ななめ前、40メートル');
  });
});

describe('chapter 1 HINTS under the setting', () => {
  it('ふつう leaves the elapsed time unchanged; すぐ doubles it (so every threshold comes at half); なし never', () => {
    expect(hintEl(37.25, 'normal')).toBe(37.25);
    expect(hintEl(30, 'soon')).toBe(60);
    expect(hintEl(1e9, 'off')).toBe(-Infinity);
    expect(hintAfter(91, 40, 50, 'normal')).toBe(true);
    expect(hintAfter(89, 40, 50, 'normal')).toBe(false);
    expect(hintAfter(66, 40, 25, 'soon')).toBe(true); // 26 s after the match, half of 50
    expect(hintAfter(1e9, 0, 50, 'off')).toBe(false);
  });
});
