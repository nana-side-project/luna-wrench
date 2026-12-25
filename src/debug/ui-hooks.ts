// Debug hooks for chapter 2's framework (window.__lw; chapter2.md appendix C): __lw.hintSpeed(), and
// __lw.devChapter(), a stand-in chapter with three English test puzzles so the menu, the ask button, the checklist,
// the widget slot and the phone tab can be checked before any real chapter 2 content exists (tests/e2e/ch2-ui.mjs).
// Test strings are English on purpose: player-facing Japanese lives only in content files.
import { B } from '../actors/bolt';
import { heightAt } from '../world/terrain';
import { SETTINGS, S, type HintSpeed } from '../game/state';
import type { ChapterPuzzle } from '../game/puzzle';
import { CH, abilities, activePuzzles, enterChapter, getChapter, puzzleState, registerChapter, solve } from '../game/chapters';
import { hintClock, hintState, hintStep, ask } from '../game/hints';
import { flushSave, readSave, requestSave, safe, SAVE_KEY } from '../game/save';
import { trail, trailLength } from '../game/trail';
import { continueGame, hintTarget, showChecklist, talkCount } from '../game/flow';
import { menuOpen, openMenu, closeMenu } from '../ui/menu';
import { leftCards, layoutLeftCards } from '../ui/checklist';
import { widgetOwner } from '../ui/widget';
import { action, setAction, setJumpLabel, type ActionLabel } from '../ui/hud';
import { canSkip, isSeen, runSequence, skipSequence, seqState } from '../story/sequencer';
import { mline, miraLine, miraSay, type LineOpts } from '../ui/text';
import { fastText } from '../story/timing';
import { speech } from '../story/speech';
import { dimWorld, facing, lightWindows, miraWindows, swellWindows } from '../world/mira-lights';
import { light } from '../render/lighting';
import { rocketPower } from '../world/rocket';
import { shipShot } from '../story/first-word';
import { voice } from '../ui/mira-voice';
import { addHooks } from './hooks';

export const DEV_CHAPTER = 99;
const devSeqState = { result: '' };
/** The playable stand-in cinematic: go starts its playable shot, done ends it. */
const devPlay = { go: false, done: false };
const DEV_HINT = (): string => 'Dev chapter answer';

function devPuzzle(key: string, name: string, dx: number, dz: number, requires?: string[]): ChapterPuzzle {
  const at = { x: 0, y: 0, z: 0 };
  const where = (): { x: number; y: number; z: number } => {
    at.y = heightAt(at.x, at.z);
    return at;
  };
  let mountedEl: HTMLElement | null = null;
  return {
    key,
    title: `Dev ${name}`,
    requires,
    checklist: { label: `Test ${name}`, sub: `tap to ask about ${name}` },
    widget: {
      icon: name,
      mount: (el) => {
        el.className += ' dev-widget';
        el.textContent = `widget ${name}`;
        el.style.width = '200px'; // as wide as a real chapter-2 widget (thermometer, light chain, relay lamps)
        mountedEl = el;
      },
      update: () => {
        if (mountedEl) mountedEl.dataset.owner = key;
      },
    },
    anchor: () => where(),
    hints: {
      lines: [`${name}: step one`, `${name}: step two`, `${name}: step three, {向き}, {距離}m`],
      alt3: `${name}: step three again`,
      marker: () => where(),
      profile: 'short',
    },
    progress: () => 0,
    recap: () => `Dev recap ${name}`,
    start: () => {
      // anchors are placed around where Bolt stands when the dev chapter starts
      at.x = B.pos.x + dx;
      at.z = B.pos.z + dz;
    },
    goal: () => ({ t: `Dev goal ${name}`, p: 'English test strings' }),
  };
}

/** Register the stand-in chapter (and, unless enter is false, start it). */
function devChapter(enter = true): boolean {
  if (!getChapter(DEV_CHAPTER)) {
    registerChapter({
      id: DEV_CHAPTER,
      title: 'Dev chapter',
      order: 'free',
      puzzles: [devPuzzle('dev-a', 'A', 6, 0), devPuzzle('dev-b', 'B', -40, 0), devPuzzle('dev-c', 'C', 0, 30, ['dev-a'])],
      begin: () => {
        abilities.ask = true;
        S.done = true; // chapter 1's interactions stand down, as after the hand-off
        S.phase = 'play';
        leftCards.photoKey = 'dev-b';
        showChecklist(['dev-a', 'dev-b', 'dev-c']);
        layoutLeftCards();
      },
      resume: () => {},
      recap: () => 'Dev recap',
    });
  }
  if (enter) void enterChapter(DEV_CHAPTER);
  return true;
}

/** A stand-in cinematic that waits for ever (until skipped). */
function devSeqRun(id: string, skipFirst: boolean): void {
  devSeqState.result = 'running';
  void runSequence({ id, skipFirst }, async (q) => {
    await q.say('Dev cinematic line');
    await q.until(() => false);
  }).then((r) => {
    devSeqState.result = r;
  });
}

addHooks({
  /** Mira's voice as the game shows it: the signal, the lit windows (and whether a scene chose them) and the name tag. */
  mira: () => {
    const w = miraWindows(), d = document.getElementById('sub')!.dataset;
    return { who: speech.who, level: speech.level, far: speech.far, edge: speech.edge, place: speech.place, lit: rocketPower.on ? w.litIdx.length : 0, litIdx: w.litIdx, tag: d.tag ?? null, override: w.override, metRocket: S.metRocket };
  },
  /** Browser tests with reduced motion: chapter 1's subtitles pass quickly (players always get time to read). */
  fastText: (on = true): boolean => (fastText.on = on),
  /** How far a scene holds the picture back (1 = not at all). */
  hold: () => light.hold,
  /** Mira's windows by hand (null = as many as she has), at a light level of their own; and the shot of her first word. */
  windows: (list: number[] | null, level = 0, hold = 1): void => {
    dimWorld(hold, 0);
    lightWindows(list, 0.01);
    swellWindows(level, 0.01);
  },
  shipShot: () => {
    const { pos, look } = shipShot();
    return { pos: pos.toArray(), look: look.toArray(), three: facing(pos, 3) };
  },
  /** Say a line now, as the game would (tests, pictures). */
  sayAll: (lines: string[]): void => void miraSay(lines, 60),
  sayNow: (text: string, speed?: number, o?: LineOpts): void => void miraLine(text, speed, { now: true, ...o }),
  /** 「ヒントの早さ」 (appendix C): set it ('soon' | 'normal' | 'off') and/or read it. */
  hintSpeed: (s?: HintSpeed): HintSpeed => {
    if (s === 'soon' || s === 'normal' || s === 'off') {
      SETTINGS.hintSpeed = s;
      requestSave();
    }
    return SETTINGS.hintSpeed;
  },
  devChapter: (enter?: boolean) => devChapter(enter !== false),
  devSolve: (key: string) => solve(key),
  chapterState: () => ({ current: CH.current, states: { ...CH.states }, active: activePuzzles().map((p) => p.key), state: (k: string) => puzzleState(k) }),
  menu: (open?: boolean): boolean => {
    if (open === true) openMenu();
    else if (open === false) closeMenu();
    return menuOpen();
  },
  ask: (key?: string): boolean => ask(key),
  hints: () => {
    const t = hintTarget();
    return {
      target: t,
      step: t ? hintStep(t) : 0,
      clock: t ? hintClock(t) : 0,
      talks: hintState.talks,
      talkCount: talkCount(),
      speed: SETTINGS.hintSpeed,
      camSpeed: SETTINGS.camSpeed,
      reducedMotion: SETTINGS.reducedMotion,
      speaking: mline.busy || voice.busy,
      askShown: !(document.getElementById('ask') as HTMLElement).hidden,
    };
  },
  /** The stand-in chapter gets (true) or loses (false) its fallback answer for 「？ ミラに聞く」 (Chapter.hint). */
  devChapterHint: (on: boolean): boolean => {
    const ch = getChapter(DEV_CHAPTER);
    if (!ch) return false;
    if (on) ch.hint = DEV_HINT;
    else delete ch.hint;
    return true;
  },
  saveDoc: (): unknown => {
    flushSave();
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    } catch {
      return null;
    }
  },
  /** Save now and continue from that save in place (the resume path of a later chapter, without a reload). */
  continueSave: (): boolean => {
    flushSave();
    const s = readSave();
    if (s) void continueGame(s);
    return !!s;
  },
  widgetOwner: () => widgetOwner(),
  /** The remembered safe spots (7.3), oldest first. */
  safeSpots: () => safe.spots.map((p) => ({ x: p.x, z: p.z })),
  trail: () => ({ points: trailLength(), breaks: trail.breaks.length }),
  skip: () => {
    skipSequence();
    return seqState.id;
  },
  /** A stand-in cinematic: one line, then it waits for ever (until skipped); skippable from 3 s on a first viewing. */
  devSeq: (): void => devSeqRun('dev-seq', true),
  /** The same without skipFirst ('dev-replay'): not skippable on a first viewing; after 3 s once it was started before. */
  devSeqReplay: (): void => devSeqRun('dev-replay', false),
  /**
   * A stand-in cinematic with a playable shot ('dev-play'): it waits for devPlay({ go: true }), then plays (goal
   * 'Dev playable shot') until devPlay({ done: true }), then waits for ever (until skipped).
   */
  devSeqPlay: (): void => {
    devPlay.go = devPlay.done = false;
    devSeqState.result = 'running';
    void runSequence({ id: 'dev-play' }, async (q) => {
      await q.until(() => devPlay.go);
      await q.play(() => devPlay.done, { t: 'Dev playable shot', p: 'English test strings' });
      await q.until(() => false);
    }).then((r) => {
      devSeqState.result = r;
    });
  },
  devPlay: (o?: { go?: boolean; done?: boolean }) => {
    if (o) Object.assign(devPlay, o);
    return { ...devPlay, playing: seqState.playing };
  },
  devSeqState: () => ({ ...devSeqState, seen: isSeen('dev-seq'), id: seqState.id, phase: S.phase, canSkip: canSkip(), playing: seqState.playing }),
  setAction: (l: ActionLabel | null) => {
    setAction(l);
    return action.cur;
  },
  setJumpLabel: (t: string | null, pips?: number) => setJumpLabel(t, pips),
});
