// Decides what is played and when: pure, seeded, no audio. Silence is the ground; a group of one or two phrases rises out
// of it, then it is quiet again for 24-60 s, and no phrase returns within five minutes. Time only passes while update() is called, so a stopped page or a sleeping
// audio context piles nothing up.
import { mulberry32 } from '../../core/math';
import { PHRASES, type Phrase, type Place, type Time } from './phrases';
import { perform, soundsUntil, type Press, type Score } from './score';

export interface MusicScene {
  place: Place;
  time: Time;
  phase: 'opening' | 'play' | 'reward' | 'end';
  moving: boolean;
  speaking: boolean;
  carrying: boolean;
}

export interface Scheduler {
  /** Advance by dt seconds. Returns what must start now, or null. */
  update(dt: number, scene: MusicScene): Press[] | null;
  /** Something composed takes the stage now: returns its performance; the silence after it starts anew. */
  cue(score: Score): Press[];
  /** Everything was stopped. */
  hush(): void;
  /** For tests and checking. */
  readonly state: { playing: string | null; soundLeft: number; rest: number };
}

/** Seconds after Mira's last word before a phrase may start. */
const AFTER_SPEECH = 1.2;
/** Play time after which the silences have grown to their longest. */
const LONG_PLAY = 25 * 60;
/** Seconds before a phrase (or its answer) may be heard again. If a place has nothing else to say, it says nothing. */
const TIRED = 300;

export function createScheduler(seed: number, phrases: readonly Phrase[] = PHRASES): Scheduler {
  const rnd = mulberry32(seed);
  const between = (a: number, b: number): number => a + (b - a) * rnd();
  /** When each phrase was last heard, on `clock`. */
  const heard = new Map<string, number>();
  const visited: Partial<Record<Place, number>> = {};
  const state = { playing: null as string | null, soundLeft: 0, rest: Infinity };
  let clock = 0, played = 0, sinceSpeech = 99, still = 0, sinceSound = 99;
  let next: Phrase | null = null;
  let phase: MusicScene['phase'] = 'opening', place: Place | null = null;

  const fits = (p: Phrase, s: MusicScene): boolean => p.where.includes(s.place) && p.when.includes(s.time);

  function choose(s: MusicScene): Phrase | null {
    // The chapter's end and rewards belong to Mira, wherever Bolt stands.
    const at: MusicScene = s.phase === 'play' ? s : { ...s, place: 'rocket' };
    let pool = phrases.filter((p) => !p.isAnswer && fits(p, at));
    if (!pool.length) pool = phrases.filter((p) => !p.isAnswer && p.where.includes(at.place));
    const last = (id: string | undefined): number => (id && heard.get(id)) || -Infinity;
    const fresh = pool.filter((p) => clock - Math.max(last(p.id), last(p.answer)) >= TIRED);
    if (!fresh.length) return null;
    const oldest = fresh.reduce((a, b) => (last(b.id) < last(a.id) ? b : a));
    // With a part in his arms the way is towards home: phrases that ask and are answered.
    // And what has been silent longest comes first more often.
    const weight = (p: Phrase): number => (s.carrying && p.answer ? 2 : 1) * (p === oldest ? 2 : 1);
    let k = rnd() * fresh.reduce((m, p) => m + weight(p), 0);
    for (const p of fresh) if ((k -= weight(p)) <= 0) return p;
    return fresh[fresh.length - 1];
  }

  /** Silence after a group: 24-42 s at first, 34-60 s after a long while. */
  const silence = (): number => {
    const k = Math.min(1, played / LONG_PLAY);
    return between(24 + 10 * k, 42 + 18 * k);
  };

  function start(p: Phrase): Press[] {
    const notes = perform(p.score, rnd);
    state.playing = p.id;
    state.soundLeft = soundsUntil(notes);
    heard.set(p.id, clock);
    const answer = p.answer ? phrases.find((q) => q.id === p.answer) ?? null : null;
    // A question gets its answer; any other phrase stands alone.
    next = answer;
    state.rest = answer ? between(1.5, 4.5) : silence();
    return notes;
  }

  return {
    state,
    update(dt, s) {
      clock += dt;
      const enter = s.phase !== phase;
      phase = s.phase;
      if (s.phase === 'opening') {
        // The opening (and any cutscene) is silent except for its cues.
        sinceSound = state.soundLeft > 0 ? 0 : sinceSound + dt;
        state.soundLeft = Math.max(0, state.soundLeft - dt);
        if (state.soundLeft === 0) state.playing = null;
        state.rest = Infinity;
        place = null;
        return null;
      }
      if (s.phase === 'play') played += dt;
      sinceSpeech = s.speaking ? 0 : sinceSpeech + dt;
      still = s.moving ? 0 : still + dt;
      for (const k in visited) visited[k as Place]! += dt;
      // First notes soon after control begins (or a new part of the story), later when a cue has only just been heard.
      if (enter && !next) state.rest = Math.min(state.rest, state.soundLeft > 0 || sinceSound < 5 ? silence() : between(3, 6));
      if (s.place !== place) {
        // A place not heard for a while greets Bolt soon, but never cuts the shortest silence.
        const greet = place !== null && (visited[s.place] ?? 999) > 90;
        if (place) visited[place] = 0;
        place = s.place;
        if (greet && !next) state.rest = Math.min(state.rest, Math.max(24 - sinceSound, between(3, 6)));
      }
      if (state.soundLeft > 0) {
        state.soundLeft = Math.max(0, state.soundLeft - dt);
        sinceSound = 0;
        if (state.soundLeft === 0) state.playing = null;
        return null;
      }
      sinceSound += dt;
      // Standing and looking brings the music a little sooner.
      state.rest -= still > 6 ? dt * 1.25 : dt;
      if (state.rest > 0 || sinceSpeech < AFTER_SPEECH) return null;
      const answer: Phrase | null = next && fits(next, s) ? next : null;
      next = null;
      const p = answer ?? choose(s);
      if (p) return start(p);
      state.rest = between(20, 40);
      return null;
    },
    cue(score) {
      const notes = perform(score, rnd, 1);
      state.playing = 'cue';
      state.soundLeft = soundsUntil(notes);
      state.rest = silence();
      next = null;
      return notes;
    },
    hush() {
      state.playing = null;
      state.soundLeft = 0;
      next = null;
      if (state.rest < Infinity) state.rest = silence();
    },
  };
}
