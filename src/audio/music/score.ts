// How the music is written down. A phrase is a line of text, times in seconds (rubato is composed, not computed):
//
//   '0 D3.34~A3.30 1.1 A4.46 | 4.1 G2.32~D3.28 4.2 B4.48'
//
// a number is the moment of the notes after it; D3.34 is a pitch and its touch (.01 a breath .. .99 full);
// ~ rolls a chord upwards in the order written; | lifts the pedal at the next moment, so the old harmony gives way.

export interface Note {
  at: number;
  /** MIDI number, 69 = A4 = 440 Hz. */
  midi: number;
  vel: number;
  /** Pedal span the note belongs to: 0, 1, 2... */
  span: number;
}

export interface Score {
  notes: readonly Note[];
  /** Moments at which the pedal is lifted. */
  lifts: readonly number[];
}

/** Seconds between the notes of a rolled chord. */
export const ROLL = 0.075;
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiOf(name: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) throw new Error(`not a pitch: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEP[m[1]] + (m[2] ? 1 : 0);
}

export function parse(text: string): Score {
  const notes: Note[] = [], lifts: number[] = [];
  let at = 0, lift = false;
  for (const word of text.trim().split(/\s+/)) {
    if (word === '|') lift = true;
    else if (/^\d+(\.\d+)?$/.test(word)) {
      at = Number(word);
      if (lift) lifts.push(at);
      lift = false;
    } else {
      word.split('~').forEach((w, i) => {
        const [pitch, touch] = w.split('.');
        const vel = Number(`0.${touch}`);
        if (!(vel > 0)) throw new Error(`no touch: ${w}`);
        notes.push({ at: at + i * ROLL, midi: midiOf(pitch), vel, span: lifts.length });
      });
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, lifts };
}

/** One key press as it will sound. */
export interface Press {
  at: number;
  midi: number;
  vel: number;
  /** When the damper falls (it fades over DAMP), or the end of the natural ring. */
  end: number;
}

/** Seconds a damped note needs to disappear: soft, but soon out of the new harmony's way. */
export const DAMP = 0.65;
/** Seconds the old harmony still rings into the new one before its dampers fall: about one rolled chord (legato pedal). */
const LEGATO = 0.17;
/** A note struck this shortly before the pedal lifts is held by its finger into the new harmony. */
const HELD = 0.9;
export const MAX_VOICES = 10;

/** Natural ring of a recorded note (art/audio/piano.py cuts them to this length); a shifted note is a little shorter or longer. */
export function ring(midi: number): number {
  const u = Math.min(1, Math.max(0, (midi - 33) / 60));
  return 8.2 - u - 3.1 * u * u;
}

/**
 * A performance of the score: tempo, moments and touch differ a little every time (a cue that has to meet the picture passes
 * tempo 1). Dampers fall just after the new harmony
 * has started (legato pedal). At most MAX_VOICES sound together: the oldest gives way.
 */
export function perform(score: Score, rnd: () => number, tempo = 0.97 + 0.08 * rnd()): Press[] {
  const touch = 0.95 + 0.1 * rnd();
  const swing = (): number => rnd() + rnd() - 1; // -1..1, mostly near 0
  const out: Press[] = score.notes.map((n) => {
    const at = Math.max(0, n.at * tempo + 0.014 * swing());
    const near = score.lifts[n.span], lift = near !== undefined && near - n.at < HELD ? score.lifts[n.span + 1] : near;
    const natural = at + ring(n.midi);
    return { at, midi: n.midi, vel: Math.min(1, n.vel * touch * (1 + 0.06 * swing())), end: lift === undefined ? natural : Math.min(natural, lift * tempo + LEGATO + DAMP) };
  });
  out.sort((a, b) => a.at - b.at);
  for (let i = 0; i < out.length; i++) {
    const t = out[i].at;
    // The same key struck again takes its own string.
    for (let j = 0; j < i; j++) if (out[j].midi === out[i].midi && out[j].end > t + 0.1) out[j].end = Math.max(out[j].at + 0.1, t + 0.1);
    let live = 0;
    for (let j = 0; j < i; j++) if (out[j].end > t) live++;
    for (let j = 0; live >= MAX_VOICES && j < i; j++) {
      if (out[j].end > t) {
        out[j].end = t;
        live--;
      }
    }
  }
  return out;
}

/** Last moment at which anything still rings. */
export const soundsUntil = (p: readonly Press[]): number => p.reduce((m, n) => Math.max(m, n.end), 0);
