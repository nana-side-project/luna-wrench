// The music of LUNA WRENCH: an original composition for a soft upright piano, in D. See score.ts for the notation.
//
// Everything grows from Mira's motif, four notes for the four syllables of the word she says only at the very end
// (o-ka-e-ri): a sixth up, like looking up at the Earth, a step down, a fall:   A4  F#5  E5  B4 ... and then, at home,  D5
// The title shows it once, far away. After that each repair gives her one more note of it (REWARDS), and it stays open: the
// step home to D is first heard in the test fire, then in the fourth reward and at the end. A third up, then a fifth up or
// a fourth down (B D A) is never written: a famous lullaby begins like that.
//
// Harmony: open fifths, ninths and added sixths; the bass moves mostly in fifths and thirds. Lydian G# is the wonder of the
// place, Mixolydian C the memory of it. Inner notes are softer than the top line. Bolt's and Mira's sounds use D E F# A B.
import { parse, type Score } from './score';

export type Place = 'plain' | 'rocket' | 'cold' | 'ruin' | 'rabbit' | 'well' | 'lit';
export type Time = 'dawn' | 'day' | 'dusk' | 'night';

export interface Phrase {
  id: string;
  score: Score;
  where: readonly Place[];
  when: readonly Time[];
  /** Id of the phrase that answers this one. */
  answer?: string;
  /** Only ever heard as an answer. */
  isAnswer?: boolean;
}

const ALWAYS: readonly Time[] = ['dawn', 'day', 'dusk', 'night'];
const LIGHT: readonly Time[] = ['dawn', 'day', 'dusk'];

/** [id, score, answer id?] */
type Row = readonly [string, string, string?];
const group = (where: readonly Place[], when: readonly Time[], rows: readonly Row[]): Phrase[] =>
  rows.map(([id, s, answer]) => ({ id, score: parse(s), where, when, answer }));

/** Answers are listed with the others and marked here. */
function mark(list: Phrase[]): readonly Phrase[] {
  for (const p of list) {
    const a = p.answer && list.find((q) => q.id === p.answer);
    if (p.answer && !a) throw new Error(`no answer ${p.answer}`);
    if (a) a.isAnswer = true;
  }
  return list;
}

export const PHRASES: readonly Phrase[] = mark([
  // ---- The plain at dawn: wide and hopeful. Tenths and stacked fifths, the top line keeps looking up.
  ...group(['plain'], ['dawn'], [
    ['horizon', '0 D2.34~A2.29~E3.30 1.3 F#4.40 2.0 B4.50 3.6 E5.56 | 5.6 G2.32~D3.27~A3.28 5.8 A4.48 7.4 D5.38', 'horizon-a'],
    ['horizon-a', '0 E3.30~B3.28 0.9 F#5.53 2.4 D5.40 3.1 B4.45 | 4.9 A2.32~E3.28~B3.26 5.2 A4.47 6.9 E4.33 | 8.7 D3.29~A3.26'],
  ]),
  ...group(['plain'], ['dawn', 'day'], [
    ['first-light', '0 A2.32 0.7 E3.29 1.4 B3.33 2.2 F#4.39 3.15 C#5.46 4.9 E5.54 | 6.7 D3.30~A3.28 6.9 F#5.44', 'first-light-a'],
    ['first-light-a', '0 F#5.45 0.8 E5.41 1.7 A4.49 | 3.6 G2.32~D3.28~B3.30 4.6 F#4.35 5.5 D5.43 7.5 A5.34'],
    ['long-shadows', '0 D3.32~A3.28 1.0 G#4.35 1.7 A4.43 2.9 E5.53 4.7 C#5.39 5.4 B4.43 | 7.6 B2.31~F#3.27 7.8 D4.29 8.6 F#4.36'],
    // The Earth's chords (CUES.earth) going on, each reaching higher.
    ['earth-again', '0 D3.31~A3.28~E4.31 1.2 G#4.33 2.0 B4.42 3.1 E5.49 | 5.2 B2.30~F#3.27~D4.28 5.7 A4.36 6.6 C#5.41 7.8 F#5.48 | 9.9 G2.31~D3.27~B3.28 10.4 E4.30 11.3 A5.38'],
    ['two-bells', '0 D4.29 D5.45 1.9 A4.37 2.6 B4.43 | 4.6 G3.30~D4.28 4.9 A5.40 6.7 F#5.35 | 9.2 D2.29~A2.25~F#3.26'],
  ]),
  // ---- By day: a walking calm, closer intervals.
  ...group(['plain'], ['day'], [
    ['footpath', '0 D3.33~F#3.27 0.5 A3.28 1.2 D4.34 2.1 E4.39 3.0 B4.51 | 5.0 E3.30~B3.27 5.3 G4.33 5.95 A4.43', 'footpath-a'],
    ['footpath-a', '0 F#4.35 0.7 A4.41 1.5 D5.53 3.4 B4.41 | 4.5 G2.32~D3.26~B3.28 5.7 E4.42 | 7.7 D3.28~A3.25~F#4.34'],
    ['far-blue', '0 C3.30~G3.27~E4.31 1.4 B4.43 2.2 E5.50 | 4.3 G2.30~D3.27 4.6 A4.43 5.4 B4.37 | 7.5 D2.31~A2.27~F#3.27 7.9 E4.29 8.8 A4.37'],
  ]),
  ...group(['plain'], ['day', 'dusk'], [
    ['footprints', '0 B4.45 0.6 D4.31 1.7 E4.35 2.4 A4.47 | 4.3 B2.31~F#3.27~A3.26 4.7 D5.49 6.2 C#5.39 6.9 A4.37 | 8.9 G2.29~D3.26~F#3.25 9.2 B4.40'],
  ]),
  // ---- Dusk: the same sky, lower and slower.
  ...group(['plain'], ['dusk'], [
    ['low-sun', '0 B2.32~F#3.28~D4.28 1.2 A4.45 2.0 C#5.49 3.7 B4.41 | 5.5 G2.32~D3.26~A3.26 5.9 F#4.36 7.0 B4.43', 'low-sun-a'],
    ['low-sun-a', '0 E3.30~G3.26 0.5 D4.29 1.3 F#4.35 2.1 B4.47 3.9 A4.39 | 5.6 A2.31~E3.27 5.95 D4.28 6.7 E4.33 | 8.8 D2.28~A2.25~F#3.26'],
    ['last-colour', '0 F#5.46 1.1 E5.41 1.8 C#5.38 3.3 A4.45 | 4.9 F#2.30~C#3.26~A3.28 5.3 E4.31 6.9 G#4.35 8.4 B4.37'],
  ]),
  // ---- Night: deep and still. Few notes; the space between them is the music.
  ...group(['plain', 'rocket', 'rabbit', 'ruin'], ['night'], [
    ['still', '0 D2.30~A2.26 2.4 E4.35 3.4 A4.40 | 6.2 B1.29~F#2.27 7.9 D4.29 8.8 F#4.34', 'still-a'],
    ['still-a', '0 G2.31~D3.27 1.8 B3.28 2.7 F#4.36 | 5.5 D2.30~A2.26 7.3 E4.32 9.2 D4.27'],
    ['one-star', '0 A4.38 1.6 D5.42 3.9 A4.29 | 6.4 G2.28~D3.25~B3.26 8.5 E5.33'],
    ['deep-field', '0 E2.30~B2.26~G3.26 2.2 B3.28 3.0 D4.32 4.6 F#4.38 | 7.7 A2.28~E3.25 8.2 B3.26 10.1 D4.30'],
    ['slow-orbit', '0 G2.30~D3.27~F#3.26 1.9 B3.29 2.8 E4.34 4.7 C#4.28 | 7.2 F#2.28~C#3.25 7.7 A3.28 8.7 E4.33', 'slow-orbit-a'],
    ['slow-orbit-a', '0 B4.37 1.5 F#4.31 2.5 E4.34 | 5.0 D2.29~A2.26 5.6 F#3.26 7.4 A4.32'],
    ['breathing', '0 D4.36 1.3 F#4.34 2.9 E4.31 4.8 A3.32 | 7.0 D2.28~D3.24 8.8 A4.30'],
  ]),
  // ---- In the cold shadow: high, sparse, glassy. Almost no bass; fifths and seconds left hanging.
  ...group(['cold'], ALWAYS, [
    ['frost', '0 A5.37 0.7 E5.30 2.6 B5.41 | 5.4 F#5.31 6.2 C#5.34', 'frost-a'],
    ['frost-a', '0 E5.33 0.8 B5.39 2.9 G#5.33 4.9 F#5.30 | 7.5 D4.26~A4.26 9.3 E6.28'],
    ['ice-glitter', '0 E4.26~B4.28 1.6 F#5.38 2.2 A5.33 4.7 D6.36 7.1 B5.27'],
    ['no-earth', '0 C#6.34 1.0 G#5.30 3.3 E5.32 | 6.0 F#4.26~C#5.26 6.9 A5.33 9.2 B5.27'],
    ['splinter', '0 F#5.35 0.55 B5.38 1.1 C#6.34 3.4 A5.31 | 5.7 G4.25~D5.27 7.4 E5.31 9.5 A5.27'],
    ['breath-of-ice', '0 D3.27 1.2 A5.35 1.9 B5.29 3.9 E6.32 | 7.1 G3.27 8.3 F#5.30 9.3 D5.28'],
  ]),
  // ---- The dark floor of the crater: a few low tones far apart, and nothing over them.
  ...group(['well'], ALWAYS, [
    ['well-stone', '0 D2.30~A2.25 4.4 E3.27 | 8.8 B1.28~F#2.24'],
    ['well-below', '0 A1.29 3.2 E3.26 5.6 B3.24 | 9.6 D2.28~A2.24'],
    ['well-breath', '0 G2.28~D3.24 4.8 F#3.26 | 9.0 D2.28 11.4 A3.23'],
    ['well-far-up', '0 D2.29~A2.24 3.6 A3.26 6.8 E4.25'],
  ]),
  // ---- The same floor once the sun has come down to it: the low tones stay, and one voice walks over them, step by step upward.
  ...group(['lit'], ALWAYS, [
    ['lit-steps', '0 D2.31~A2.27 1.6 D4.34 2.4 E4.36 3.2 F#4.40 4.8 A4.44 | 6.8 G2.30~D3.27 7.6 B4.42 9.2 D5.44', 'lit-steps-a'],
    ['lit-steps-a', '0 E5.44 1.6 D5.40 2.4 B4.37 | 4.0 A2.29~E3.26 4.8 A4.40 6.4 E4.32 | 8.4 D2.29~A2.25~F#3.26'],
    ['lit-glass', '0 G2.30~D3.27~B3.27 1.2 F#5.40 2.8 E5.42 3.6 D5.38 5.2 A5.42 | 7.2 D2.30~A2.26 8.0 F#5.36'],
    ['lit-grains', '0 A2.29~E3.26 1.0 A4.37 1.8 B4.39 2.6 E5.44 4.2 C#5.38 | 6.2 D2.30~A2.26 7.0 F#5.42 8.6 E5.36'],
  ]),
  // ---- The ruined base: low and nostalgic, a tune somebody used to hum here. Middle register, a hint of three-time.
  ...group(['ruin'], LIGHT, [
    ['someone-was-here', '0 B2.30~F#3.27 0.9 D4.35 1.5 E4.39 2.1 F#4.46 3.6 A4.41 4.5 F#4.35 | 6.0 G2.33~D3.29 6.4 B3.29 7.2 D4.35', 'someone-was-here-a'],
    ['someone-was-here-a', '0 E3.31 0.6 G3.27 1.2 B3.29 1.8 D4.39 | 3.0 A2.28~E3.25 3.15 C#4.34 3.8 A3.30 | 5.4 F#2.31~C#3.27~A3.27 5.9 E4.39 7.7 D4.32 | 9.4 B2.29~F#3.26'],
    ['empty-chairs', '0 D4.41 0.65 F#4.37 1.3 B4.45 3.0 A4.39 | 4.8 G2.31~D3.26~B3.27 5.4 D4.31 5.95 E4.36 | 8.0 A2.30~E3.27~A3.26 8.4 C#4.33'],
    ['old-door', '0 D3.40 1.2 A3.43 2.1 B3.39 2.9 F#3.40 | 5.0 G2.31 5.3 E4.32 6.0 D4.35 | 8.2 D2.30~A2.26 8.6 F#4.31 9.4 A4.28'],
    ['dust-on-glass', '0 C3.30~G3.27 0.8 E4.36 1.5 B3.29 3.2 D4.40 | 4.9 A2.30~E3.27 5.3 C4.30 6.1 G4.37 7.9 E4.30'],
  ]),
  // ---- The rabbit rock: playful wonder. Little hops, then standing still with big eyes.
  ...group(['rabbit'], LIGHT, [
    ['ears-up', '0 A4.44 0.28 D5.40 0.62 F#5.49 1.9 B5.41 2.3 A5.36 | 3.9 G3.29~D4.27 4.15 E5.41 4.5 F#5.35 5.4 D5.39', 'ears-up-a'],
    ['ears-up-a', '0 E5.41 0.3 C#5.35 0.65 A4.43 1.8 B4.38 2.15 E5.45 | 3.6 D3.30~A3.27 3.9 F#5.45 5.1 B5.33 5.5 E5.31'],
    ['hop', '0 D3.29 0.4 A4.39 0.75 E4.33 1.1 A4.39 2.2 E5.47 3.3 B4.35 3.65 E5.39 | 5.4 B2.28~F#3.26 5.9 A5.37 6.25 F#5.33'],
    ['who-is-there', '0 B4.41 0.35 D5.37 0.9 B4.34 1.25 E5.39 2.5 A5.42 | 4.2 E3.28~B3.26 4.7 E5.35 5.05 F#5.39 6.2 B4.33 | 8.0 D3.27~A3.25~E4.28'],
  ]),
  // ---- At the rocket, with Mira: warm, and always the motif, never brought home.
  ...group(['rocket'], LIGHT, [
    ['mira', '0 D3.33~A3.29 0.9 A4.43 1.45 F#5.55 2.65 E5.45 3.3 B4.49 | 5.2 G2.31~D3.27~A3.26 5.7 F#4.33 6.5 B4.36', 'mira-a'],
    ['mira-a', '0 G3.30~B3.27 0.6 D4.29 1.3 B4.41 1.85 A5.45 3.05 F#5.43 3.7 D5.45 | 5.6 A2.31~E3.27~B3.27 6.1 E4.32 7.6 A4.40'],
    ['humming', '0 A3.37 0.6 F#4.47 1.9 E4.39 2.6 B3.38 | 4.5 G2.30~D3.26 5.0 A4.36 6.1 D5.40 7.9 B4.30'],
    ['small-lamp', '0 D3.31~F#3.27~C#4.28 1.2 E4.34 2.0 A4.45 3.7 F#4.35 | 5.2 B2.30~F#3.26~A3.26 5.7 D4.31 6.4 E4.35 7.6 C#5.43 9.3 B4.34'],
  ]),
  ...group(['rocket'], ['night', 'dusk'], [
    ['mira-asleep', '0 D2.31~A2.27 1.6 A4.37 2.4 F#5.44 4.0 E5.36 5.0 B4.38 | 7.6 G2.28~D3.25 8.3 D4.28'],
  ]),
]);

export type CueName = 'dawn' | 'title' | 'earth' | 'match' | 'found' | 'installed' | 'reward' | 'fire' | 'end' | 'seated' | 'after' | 'light';

/** After her lines, what came back: the motif, one note longer with every part and left open. Only the fourth is whole, and home. */
export const REWARDS: readonly Score[] = [
  '0 D3.31~A3.28 0.55 A4.44 1.1 F#5.52',
  '0 D3.31~A3.28 0.55 A4.44 1.1 F#5.53 2.3 E5.46 | 3.5 B2.28~F#3.26~D4.27',
  '0 D3.32~A3.28 0.55 A4.45 1.1 F#5.54 2.3 E5.46 2.95 B4.50 | 4.1 G2.30~D3.27~A3.28',
  '0 G3.31~B3.28~D4.30 0.6 A4.43 1.15 F#5.56 2.4 E5.47 3.05 B4.49 | 4.7 B2.31~F#3.28~D4.30 5.1 E4.33 5.7 F#4.37 6.4 A4.44 7.5 D5.52 | 9.4 D3.29~A3.26~E4.29 9.8 F#4.34',
].map(parse);

export const CUES: Readonly<Record<Exclude<CueName, 'reward'>, Score>> = {
  // Fourteen days in five seconds: as the sun comes back, one low note, and nothing after it.
  dawn: parse('0 D3.40'),
  // The motif for the first time, over a very wide chord; it does not come home. Comes out of `earth` as the title appears.
  title: parse('0 D2.38~A2.33~E3.32 1.5 A4.47 2.2 F#5.60 4.0 E5.48 4.9 B4.51 | 6.6 G2.34~D3.30~B3.30 7.1 F#4.36 8.2 A4.42'),
  // The Earth comes into view: one Lydian chord that looks up, for the three seconds before the title.
  earth: parse('0 D3.33~A3.30~E4.33 1.0 G#4.35 1.7 B4.45 2.5 E5.54'),
  // Something fits: first the chime of cue('match'), then Mira's word, then this answer.
  match: parse('1.5 A4.42 1.72 D5.40 2 E5.45 2.5 D3.27~A3.26~A5.45'),
  // A part in the dust, glinting: after the two notes of cue('found') and Mira's word.
  found: parse('2 D3.33~A3.29 2.3 F#4.38 2.65 B4.45 3.2 E5.55 4.45 D5.41 5.1 F#5.45'),
  // The part clicks home: one chord that settles and is out of the way before Mira speaks (REWARD_PACE.before).
  installed: parse('0 D3.31~A3.28~E4.29 0.45 A4.42'),
  // The engine burns for a moment: a small bloom of warmth, from the lowest string to the motif, home, and quiet.
  fire: parse('0 D2.40~A2.35~D3.34 0.7 F#3.34 1.2 A3.36 1.7 E4.40 2.2 F#4.43 3.0 A4.49 3.6 F#5.62 5.0 E5.52 5.7 B4.54 | 5.9 G2.38~D3.34~B3.34 7.2 E4.36 7.7 A4.42 8.35 D5.58 | 10.3 D2.34~A2.30~F#3.31 10.8 A5.42 12.4 F#5.33'),
  // The round room of chapter 4: his shadow lies over somebody who sits there; and, after a long silence, one low note.
  seated: parse('0 D3.30'),
  after: parse('0 B2.23~F#3.18'),
  // Sunlight reaches the old ice: it climbs with the grains, one step after the other, over the lowest strings, and looks up where they go.
  light: parse('0 D2.38~A2.32 1.6 D4.36 2.4 E4.38 3.2 F#4.42 4.8 A4.48 6.4 D5.52 7.2 E5.54 8.4 F#5.58 | 10.0 G2.36~D3.32~B3.32 10.8 A4.42 11.6 D5.46 13.2 A5.54 14.8 G5.40 15.6 F#5.48 | 17.2 A2.32~E3.29 18.0 E5.44 19.6 B4.40 | 21.4 D2.32~A2.28~F#3.29 22.6 D5.42 24.2 F#5.36 26.2 A5.32'),
  // End of the chapter: her lullaby, once through.
  end: parse('0 D3.32~A3.28 0.9 A4.41 1.5 F#5.50 2.8 E5.43 3.5 B4.46 | 5.3 G2.31~D3.27~B3.27 5.9 D4.29 6.6 E4.34 7.5 A4.42 | 9.3 E3.29~B3.27~G4.33 10.0 A4.37 11.1 B4.43 | 12.9 A2.30~E3.27~D4.29 13.7 E5.41 15.3 D5.45 | 17.3 D2.29~A2.26~F#3.27 17.9 A4.32'),
};

/** For the volume slider. */
export const SAMPLE = parse('0 D4.34 0.18 A4.42');
