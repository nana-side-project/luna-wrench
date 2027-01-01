// Approved feel and look numbers. Everything here was tuned in the prototype the owner played
// (reference/prototype-v13.html); treat the values as approved and change them only when asked.
//
// Lighting note: the prototype ran on three r128 with legacy (non-physical) lights. three r187 only has
// physical lights, so the r128 values are kept here next to the factor that converts them:
//  - directional, hemisphere and environment light: set for the chapter-1 art (render/lighting.ts), no longer r128's;
//  - point and spot lights: the fall-off curve changed shape (r128: (1 - d/range)^decay, r187: 1/d^decay with a
//    soft cut at range), so each one is converted to match r128 exactly at one chosen distance (`matchAt`),
//    see legacyLightFactor() in core/three-helpers.ts. Nearer than that the r187 light is a little brighter,
//    further away a little dimmer.

/* ---------- renderer ---------- */
export const RENDER = {
  exposure: 1.25, // ACES filmic tone mapping exposure, by day while the sun is low ...
  exposureMorning: 0.8, // ... with the sun 17 deg up ...
  exposureNoon: 0.68, // ... and at its highest, 40 deg
  exposureNight: 1.9, // the eye adapts while the sun is down (puzzle 3)
  background: 0x020308, // clear colour (sRGB); the sky dome covers it
  hazeColor: [0.05, 0.062, 0.092], // cool tint of distant ground by day (linear); gold is added towards a low sun
  fogNear: 240, // distant ground starts to melt into the sky's horizon colour ...
  fogFar: 620, // ... and is gone here
  fov: 55,
  near: 0.1,
  far: 2600,
} as const;

/** Post-processing (render/post.ts). */
export const GRADE = {
  bloom: 0.12,
  bloomRadius: 0.5,
  bloomThreshold: 1.9, // scene units, brightest channel: sunlit paint stays under it, emissive colours of 2.5 and more glow
  contrast: 0.28, // mild S-curve; a high sun gets contrastNoon instead
  contrastNoon: 0.48,
  hue: 0.65, // how far bright paint keeps its own hue instead of ACES's drift to yellow
  shoulder: 1, // how strongly sunlit warm brights are held back
  vignette: 0.42,
  photoVignette: 0.2, // memory photos lie over the live view, which has its own
  grain: 0.02,
} as const;

/* ---------- sun shadow ---------- */
export const SHADOW = {
  reach: 34, // half-size of the sun's shadow box around Bolt (m)
  reachWide: 75, // puzzle 3: long shadows need a wider box
  casterHeight: 15, // things up to this high above Bolt cast into the box (the rocket is 12 m)
  below: 5, // ... and ground this far below him receives
  near: 1,
  far: 260,
  bias: -0.0004,
  normalBias: 2, // in texels: must cover the soft edge's radius, or faces that the light grazes turn speckled
  radius: 2, // softness of the edge (texels)
  bounce: 0.09, // share of a high sun that reaches its shadows by way of the lit ground
  sunDistance: 140, // the sun light sits this far from Bolt along SUN_DIR
} as const;

/** Painted metal (Bolt, the rocket, the base) is darkened by this, or white paint in the low sun clips and glows. */
export const PAINT = 0.72;

/** Highlights on paint (render/paint.ts): the share left with the light behind the camera; from / full: cosine between light and view. */
export const GLOSS = { front: 0.12, from: -0.2, full: 0.5 } as const;

/** Permanent shadow (render/cold.ts): the share of sunlight that still arrives, and what the sky's fill is multiplied by. */
export const COLD = { sun: 0.1, fill: [3.1, 3.0, 2.4] } as const;

/* ---------- lights ---------- */
export const LIGHTS = {
  /** the sun low over the horizon (gold) and high (nearly white; weaker, because flat ground then faces it) */
  sun: { low: 9.4, high: 4.3, lowColor: '#ffca92', highColor: '#ffe8cd', goldUntil: 8, whiteFrom: 30 },
  /** sky fill by day (low and high sun) and by night: neutral, slightly cool, so that shadowed soil stays grey */
  hemi: { day: 0.7, high: 0.42, night: 0.95, sky: '#b2bfd0', ground: '#3a3734' },
  /** a cool fill from the Earth's direction by day; at night it becomes the key light, with shadows */
  earthshine: { day: 0.42, night: 1.5, color: '#98bff5' },
  /** strength of scene.environment by day and by night */
  env: { day: 0.78, night: 0.55 },
  /**
   * Bolt's eye glow on what his face points at (matched ~0.9 m from it): a soft cone, so that no pool of light stands
   * round his feet. inSun and inShade are its share of full strength outside permanent shadow and night.
   */
  eye: { r128: 0.7, range: 4, decay: 2, newDecay: 1.2, matchAt: 0.9, color: '#b4eaf5', angle: 0.62, inSun: 0.15, inShade: 0.4 },
  /**
   * The same eyes on something he has noticed (bolt.ts `notice`): a narrow light that arrives with `power` whatever the
   * distance, on a spot of radius `spot` (m). near / far: from where to where (m) he keeps an eye on it;
   * `turn`: how far round (rad) he can look; inSun: its share where the sun shines on the thing. No light at all where the
   * land stands between: it would fall on the rise before it.
   */
  notice: { power: 12, inSun: 0.25, spot: 1.5, near: 1, far: 30, turn: 1.35, ease: 3 },
  /**
   * the spark flash when Bolt's wrench hits metal. newDecay: the r187 light's decay, chosen so its fall-off follows
   * r128's (1 - d/7)^2 within about 25% from 1 to 4 m (with decay 2 it was 6x too bright at 0.5 m and half as bright at 3 m)
   */
  flash: { r128Strike: 5, r128FadePerSecond: 28, range: 7, decay: 2, newDecay: 1, matchAt: 1.5 },
  /** test-fire flame light: matched to r128 3 m out, warm to about 8 m and gone by 16 m */
  flame: { r128: 9, range: 46, decay: 1.6, newDecay: 1.4, newRange: 16, matchAt: 3 },
  /**
   * work lamp at rest, lighting the rocket's side and the ground beside it. newDecay 0.55 follows r128's (1 - d/22)^1.4
   * within about 10% from 3 to 12 m (with 1.4 the ground 8-10 m out was 12% too dark)
   */
  lamp: { r128: 1.6, range: 22, angle: 0.7, penumbra: 0.6, decay: 1.4, newDecay: 0.55, matchAt: 5.5 },
  /** its head is turned as a hint */
  lampAimed: { turnMs: 2600 },
} as const;

/* ---------- particles and ground marks ---------- */
export const FX = {
  gravity: 1.62, // m/s^2, lunar gravity for dust and sparks
  dust: { count: 420, size: 0.18, opacity: 0.62 }, // size: metres across at birth; a puff doubles as it spreads
  sparks: { count: 520, width: 0.02, streak: 0.05 }, // width in metres, streak: seconds of motion drawn as a line
  footprints: 1600, // FP_N: footprints kept on the ground (no wind on the Moon)
  digHoles: 80, // HOLE_N
  digHolesPhone: 30, // ... there each of them is simpler as well: a plain dug all over must not cost more than the ship
  digHoleApart: 0.6, // m: scoops of dark sand nearer than this share one hole
} as const;

/* ======================================================================================================
 * Gameplay feel. Every number below is from the prototype the owner approved.
 * ==================================================================================================== */

/* ---------- Bolt on foot (actors/controller.ts) ---------- */
export const MOVE = {
  run: 7.8, // m/s, top speed on foot
  carryFactor: 0.8, // top speed while carrying a part
  accelGround: 16, // how quickly velocity follows the stick on the ground (1/s)
  accelAir: 4.5, // ... and in the air
  turn: 16, // how quickly Bolt turns to face where he is going (1/s)
  arrowTurn: 2.4, // rad/s, left/right arrow keys turn the view
  jump: 2.7, // m/s, take-off speed
  jumpCarry: 1.3, // take-off speed while carrying
  gravityRise: 1.62, // m/s^2 on the way up (lunar gravity: floaty)
  gravityFall: 2.5, // m/s^2 on the way down (a quicker fall)
  jumpBuffer: 0.2, // s, a jump pressed this long before landing still happens
  stumbleAir: 3.4, // s in the air before landing makes him stumble
  bodyRadius: 0.55, // added to collider radii
  commsRadius: 128, // m from the rocket: beyond this Mira's signal is lost
  commsToastMs: 2000,
  dustStep: 0.05, // s between dust puffs while running
} as const;

/* ---------- camera (camera/rig.ts, input/input.ts) ---------- */
export const CAMERA = {
  targetHeight: 1.35, // third person looks at Bolt's chest ...
  lookAbove: 0.6, // ... plus this
  follow: 1.3, // auto-follow: the camera swings round behind the direction of travel at this rate ...
  followCap: 1.6, // ... capped (rad/s), so a held sideways input still makes a wide circle
  followMaxAngle: 2.3, // no follow when Bolt walks back toward the camera (rad)
  followMinSpeed: 1, // m/s
  manualPauseMs: 1000, // no auto-follow for this long after the player moved the camera
  pitchRest: 0.2, // pitch the camera returns to while moving ...
  pitchReturn: 0.9, // ... at this rate
  fov: 55,
  fovKickFp: 5, // degrees added at full speed in first person
  fovKickTp: 3, // ... and in third person
  fovLerp: 6,
  lerp: 10, // third-person position smoothing (1/s)
  fpLerp: 18, // first-person position smoothing
  cineLerp: 2.5, // cutscene camera smoothing
  groundClear: 0.6, // keep the camera this high over the ground
  overRim: 0.3, // a rise between the camera and his chest: the camera goes up until its view passes this high over it ...
  overRimMax: 4, // ... at most this much (m), then it comes nearer ...
  overRimEase: 3, // ... gently (1/s)
  colliderPad: 0.7, // and this far outside big colliders (r >= 1.5)
  rocketClear: 3.65, // ... but this far from the rocket's axis, whose skirt is wider than its collider ...
  rocketClearFar: 5.6, // ... and this far when the rocket stands between Bolt and the camera
  eyeHeight: 1.62, // first-person eye height standing (0.55 lying down)
  dragYaw: 0.005, // rad per pixel of drag
  dragPitch: 0.004,
  pitchMin: 0.04,
  pitchMax: 1.1,
  fpPitchMin: -0.5,
  fpPitchMax: 0.9,
  wheel: 0.006, // m per wheel unit
  distMin: 4,
  distMax: 13,
  portraitDist: 10, // narrow screens pull back at least this far
  waitPull: 4.5, // puzzle 3: the camera pulls back this far while time runs ...
  waitPitch: 0.14, // ... and tilts up this much
} as const;

/* ---------- iron and reveals (real seconds; how long each hold lasts: HOLDS in config/line.ts) ---------- */
/** Dark iron sand (game/iron.ts, world/iron-dug.ts). cap and scoop are his bare hands and back: the tools raise them through `kit`. */
export const IRON = {
  cap: 40, // grains his back holds
  scoop: 4, // grains one scoop of dark sand gives
  layers: 3, // scoops until a place is empty (7 at most: three bits in the save)
  reach: 0.6, // m round the hand
  dark: 0.5, // ironAt() from which the sand counts as dark: what is seen is what is there
  giveR: 6.5, // m from the ship: he can hand it in, as near as he hears her ...
  giveKeep: 8.4, // ... and once begun it runs on as far as this
  digR: 4.7, // m: with dark sand under his hand he digs up to here; on pale sand not nearer than giveR
  pourLead: 0.15, // s of a hand-in in which he tips it for so long before the first grain runs, ...
  pourRush: 2, // ... then faster and faster (0: evenly)
  pourLeast: 0.4, // s: however short the press, so long it runs at least, and until one grain is over: no press goes unanswered
  scoopLeast: 0.5, // of a scoop: let go after this much of it, it comes up all the same
  strollRich: 0.5, // of a full scoop under his hand: with the button still down he digs on where he comes to so much
  saveEvery: 10, // s between two writes while he digs
} as const;
/** How gathering looks (fx/gather-feel.ts, actors/bolt-load.ts, world/intake.ts): seconds, metres. */
export const IRON_FEEL = {
  flight: 0.62, // s from the ground, by way of his hand, to his back
  perGrain: 3, atMost: 36, // specks drawn for a grain that comes up, and for one scoop
  heave: 0.34, // s: the hand comes up over his shoulder and goes down again
  unfold: 0.22, fold: 0.45, rest: 1.4, // the tray opens, closes, and stays open for so long once it is empty
  lamps: 10, // how full it is, on its back
  heavy: 0.75, // from this share on he feels the weight: sand rustles with his steps, and a full tray loses a speck now and then
  run: 0.5, // s a speck flies from the tray into the ship
  stream: [14, 110], // specks of a hand-in, of the smallest and of a full load
  open: 0.16, shut: 0.38, // s: the lid of the intake
  look: 1.5, // s he looks up at the ship when she has it all
  thanks: 0.55, // s the hatch then stays open, its throat warm, before the lid closes
  gauge: 10, // full backs until the sight glass beside each hatch is full
  told: 1.5, // s the amounts stand larger after a hand-in
} as const;
/** Gathering, in the line and in the puzzles (game/gather.ts). */
export const GATHER = {
  view: { dist: 8, pitch: 0.24 }, // the view as he sets out for the first dark sand
  noMovie: 1.6, // s in which the picture comes out of the dark where the story has no movie
  aside: 0.75, // rad that view looks past the streak before him: the ship stands at the edge of the picture
  light: 0.9, // s in which the picture comes out of the dark after a movie
  ballHint: 5, // s the one line about the first ball that came down short stays
  hintHold: 240, // s the hint clock of one puzzle may stand still for gathering, in all
  hintGrace: 1.5, // s it goes on standing still after a scoop
} as const;
/** What Bolt's sight frames of it (story/sight-things.ts): m from him; beside: rad on the picture from him; shipR: m the ship takes. */
export const GATHER_SIGHT = { ironNear: 3, ironFar: 16, portNear: 4, portFar: 60, beside: 0.2, shipR: 2.6 } as const;
export const CARRY = { reveal: 0.6, rise: 1.4, over: 0.5, overUp: 1.5 } as const; // a dug-up part floats up for 0.6 s before Bolt holds it; with a basket it then goes over his shoulder onto its rim, in so long (s) and so high (m)

/* ---------- Mira's text tempo (ui/text.ts) ---------- */
export const TEXT = {
  speed: 140, // ms per character of a subtitle line (her broken early voice)
  linger: 3000, // ms a line in play stays after it is typed, at least
  readBase: 2600, // a line in play stands this long in all (ms) ...
  readChar: 190, // ... and this much longer for each character
  beat: 1900, // ms a line of a scene (the films, the test fire) stays after it is typed
  beatBase: 1200, // the least such a line stands in all: this long ...
  beatChar: 100, // ... and this much for each character
  gap: 120, // ms between two lines
  heard: 1200, // a line that stood whole for this long counts as heard when another cuts in
  briefMs: 4000, // an answer to what Bolt did just then is not said later than this
  press: 600, // ms a line stands whole before pressing the talk button goes on from it
  sayHold: 1300, // opening lines: default hold after typing
  ellipsis: 1.6, // '…' takes this many characters' time (opening: 1.4)
  pause: 4, // '、' and '。' (opening: 3)
  sayEllipsis: 1.4,
  sayPause: 3,
  busyPoll: 120, // ms between checks while waiting for a line to finish
  half: 700, // a line too long for two rows is shown in two parts: ms the first part stays
} as const;

/**
 * How a machine speaks, not a person (the ship's own alarm, Mira when she steers the ship, an old machine later): one pitch, a syllable
 * every `letter` ms, and the words in blocks, a new one on every `beat` (ms), whatever stands in it. Always the same two numbers: by them it is known again.
 */
export const CONTROL = { letter: 120, beat: 750 } as const;

/** 「ミラのことば」 in the pause menu: how many lines are kept, and the longest text taken from a save. */
export const WORDS = { keep: 60, longest: 200 } as const;

/** Bolt's sight in play (ui/sight.ts) and the words above his head (ui/overhead.ts). Lengths on the screen in px. */
export const SIGHT = {
  most: 2, // circles at a time
  sure: 0.35, // s in full view before a circle comes
  least: 0.9, // s it stays at least
  show: 4, // s until it has been read and leaves
  forget: 7, // s out of view after which it comes again
  ahead: 0.8, // s: what is about to run behind Bolt or out of the picture in this time is not framed
  calm: 1, // s after a sign of the puzzle, a hold or a scene
  settle: 0.42, // s in which it closes round the thing, from 2.3 times its size
  letter: 0.07, // s for each letter of the word
  edge: 30, // it fades within this distance of the edge of the screen
  bigH: 560, // screens higher than this are read from farther away
  minR: { phone: 13, pc: 17 },
  pad: 5,
  tight: 0.7, // beside a panel it may draw in to this much of its size ...
  tightStays: 0.5, // ... and one that stays to this much
  slide: 12, // px between his head and the circle of a direction that has slid up over it ...
  wayR: 0.12, // of the screen's height: the circle of a direction is no larger
  slideTop: 34, // ... which stays this far from the top of the picture
  slideDown: 50, // px it comes down at most to stand clear under a panel
  maxR: 0.3, // of the screen's height: a thing that large needs no circle
  hideR: 1.2, // m: rocks at least this wide hide what is behind them
  boxes: 0.6, // s between two looks at where the panels are
  things: 0.12, // s between two looks at what there is
  headRest: 0.235, // the words above his head: of the screen's height, unless his head or the panels need another
  headGap: 12, // clear of his antenna
  headSnap: 60, // Bolt this near the middle: the words stand in the middle
  headSide: 120,
} as const;

/* ---------- Mira's light: the ship's twelve windows follow her voice (story/speech.ts, world/mira-lights.ts) ---------- */
export const MIRA_LIGHT = {
  // the signal
  attack: 0.12, // s from dark to full
  release: 0.35,
  fade: 0.6, // s to dark after a line
  tickHold: 0.18, // s a character keeps the light up
  rest: 0.35, // level in the pauses of a line
  riseGap: 0.5, // s between two swings up: never more than two in a second
  steady: 0.8, // reduced motion: one level for the whole line
  far: 25, // m from the ship: her voice comes over the radio
  nearAgain: 23,
  edgeBand: 10, // m inside MOVE.commsRadius where the radio crackles
  // the windows (times a lit pane's colour; above 1 it blooms)
  silent: 1.4,
  speak: [2.6, 6.4], // at level 0, and what level 1 adds
  glowSilent: 0.5,
  glowSpeak: [1, 3.4],
  paneIn: 0.5, // s a newly lit window takes
  paneStep: 0.12, // s between one new window and the next
  late: 0.4, // s the hesitating window joins after the others
  band: { from: 18, full: 35, size: 6, gain: 6, rest: 0.1, level: 0.8, few: 0.9, toCamera: 1.5 }, // the halo that stands for the ring far away (m); few: its share with hardly a window lit
  ground: 0.1, // the amber sheet on the soil at level 1
} as const;
/** The camera and the lights at Mira's first word (story/first-word.ts). Metres, ms. */
export const FIRST_WORD = {
  back: 4.6, // behind Bolt, away from the ship
  side: 3, // to the viewer's left of him
  up: 0.8,
  clear: 0.6,
  lookUp: 5.2, // on the ship
  lookSide: -1.9, // so that the subtitle has room between the stick and Bolt
  hold: 0.45, // the picture is held back to this while the ship speaks: her white hull would outshine the windows
  holdBack: 1, // s to the usual brightness afterwards
  ease: 900,
  easeMost: 1200, // when the view has to swing round a long way
  swellUp: 400,
  swellDown: 600,
  dark: 400,
  charFade: 200, // each window with its character
  floor: 0.5, // the windows never sink under this light level between her words here
  breathe: 600, // up, and down again, after the word
  reducedOn: 800,
  listenLine: 600, // the same shot for players who skipped the opening: her line begins
  listenMost: 7000, // it stays until the line has gone, at most this long
  leave: 700, // from the shot back behind Bolt
} as const;
/** The ring drawn where the wrench hits (for players without sound): px, s. */
export const KNOCK = { from: 12, to: 64, secs: 0.5, opacity: 0.7, stillSecs: 0.4, bold: 1.8 } as const; // bold: that much longer in the cabin, on its light wall

/* ---------- the reward screen (ui/overlays.ts) ---------- */
export const REWARD_PACE = {
  before: 600, // ms before the first line
  between: 700, // ms after each line
  dark: 900, // ms the screen takes from the open picture to its usual dark (main.css .reward)
  skipGuardMs: 1500, // a tap in the first moment does not skip (so a stray press can't eat the message)
} as const;

/* ---------- toasts and hints ---------- */
export const TOAST = { defaultMs: 2600 } as const;

/** Hint ladders: seconds into a puzzle before each hint. */
export const HINTS = {
  p1: { pulse: 45, rabbitEars: 100, lamp: 160, west: 215, afterMatch: 50, pulseSecs: 2.8, talkPulse: 2.2, digNearPulse: 1.8, ghostHintEff: 22, hintMs: 6500 },
  // introDelay: ms until her first words; introHintDelay: from there (puzzle 2: from her call) to the line on the screen
  // puzzle 2 counts on the clock of the lost player: s of free search from the one before (or from a step forward) to each
  p2: { jump: 21, echo: 35, again: 35, way: 35, rille: 35, lamp: 38, near: 30, flewLately: 25, lineMs: 9000, echoRadius: 15, jumpHintMs: 5200, introDelay: 400, introHintDelay: 1600, introHintMs: 6000 },
  p3: { waitHint: 20, pulse: 70, shadowTurns: 125, lamp: 180, afterMatch: 50, pulseSecs: 2.2, introDelay: 1500, matchLineDelay: 500 },
  p4: { compare: 15, cold: 60, wall: 120, lamp: 180, afterMatch: 40, compareMs: 7000, zoneRepeatMs: 15000, warmRepeatMs: 25000, introDelay: 1500 },
} as const;
/** The clock of a player who is lost (game/lost.ts): s, m. */
export const LOST = {
  again: 80, // s of free search between two hints once every step has been given (puzzles 1 to 4)
  breath: 6, // s after her last words before a hint ...
  breathShort: 2, // ... before the first one of puzzle 2, which must not come late
  record: 10, // m nearer than ever: a step forward
  sample: 0.5, // s ...
  samples: 6, // ... so many of them: the last 3 s
  heading: 5, // m nearer in that time, all the way: he is going there
} as const;

/* ---------- puzzle mechanics ---------- */
export const P1 = {
  matchOff: 7, // m from the photo's strip that counts as standing where it was taken
  matchHold: 0.3, // s standing there (on the ground) before it matches
  revealSecs: 0.8, // the photo turns from amber to colour
  // the moment it matches (fx/photo-match.ts), s: the card grows (to `grow` at most, `clear` px from everything), the Earth in it
  // glints, the light leaves for the pipe and lies on it; `word`: she begins, so that her 「ココ」 comes as the light lands
  moment: { glint: [0.3, 1.15], leave: 1.05, fly: 0.6, pipe: 0.95, word: 1.15, end: 2.4, ahead: 1.2, grow: 1.45, clear: 8, lampSize: 2.6 },
  scarMin: 1.8, // m: the pump does not lie nearer to him than this when the photo matches
  scarBehind: 5, // m a scar behind the camera counts as farther away
  pipeRise: 0.7, // s its pipe takes to come out of the sand
  ghostMax: 0.62, // first-person ghost overlay opacity at full clarity
} as const;
/** "There it is" (puzzles/common.ts lookThere): how the view comes round to what Bolt has just noticed. */
export const LOOK_THERE = {
  off: 0.42, // rad: farther out of the view's middle than this, the view turns to it, ...
  past: 0.32, // ... nearer to the middle, where Bolt stands before it, a little aside, ...
  close: 0.6, // ... and more so, by this / its distance (m), close by: his sight needs room for a circle beside him ...
  ms: 1400, // ... gently
  hands: 1000, // ms since the player looked round himself: his view is left alone
  wait: 6, // s it waits for him to stand still
} as const;
/** Grains of iron that stand up where he steps on dark sand (fx/filings.ts): seconds, metres. */
export const FILINGS = { max: 60, perStep: 14, ring: [0.24, 0.72], size: 0.125, clear: 7, far: 2, clearFar: 4.5, up: 0.28, stand: 0.45, down: 0.8, soundGap: 0.7 } as const;
/** Puzzles 1 and 2: for this long (ms) after the start the repeating signal never steps back, even if Bolt stands still. */
export const SIGNAL_INSIST = 20000;
export const P2 = {
  clearNear: 12, // within 12 m ...
  flyAir: 0.9, // ... or higher than 0.9 m the signal is clear
  ballBeat: 0.45, // s between two beats while a ball of sand is up there and passes it on: a flight has room for six or more
  call: { aside: 0.3, pitch: -0.12, hold: 1500, ms: 1800, clear: 0.1 }, // the start: the view on the calling windows (rad), for this long (ms) once the dark is thinner than `clear`, then round to the signal
} as const;
/** The small rabbit rock of iron sand that stands up beside him while he waits in puzzle 3 (fx/sand-ears.ts). */
export const SAND_EARS = {
  sizes: [[260, 1.8], [40, 1.4], [12, 0.9]], // from so many grains on his back, so high (m)
  after: 0.15, rise: 0.9, fall: 0.5, linger: 0.25, // s until it begins, comes up and flows back; how much of the wait's view is left when it does
  specks: 34, // a second, on their way there and back
  far: 9, // m its shadow is drawn at most
  dark: 0.86,
} as const;
export const P3 = {
  waitAccel: 0.045, // lunar day fraction per s^2 while holding "wait"
  waitMax: 0.065, // top speed (day fraction per second)
  nightBoost: 2.2, // the night runs faster
  slowZone: 0.03, // time slows within this of the moment
  cueZone: 0.015, // "let go now" window, and the snap window
  snapMs: 500,
  waitEase: 2.5,
  bed: 0.02, // m: the middle of the core over the soil once it answers: the upper half with the screen shows
  tip: 0.35, // rad it leans back, so that the screen looks up
  replyAfter: 1.5, // s from the match (the ship calls meanwhile) to the first answer
  glow: 2.6, glowFar: 0.09, // m: size of the glow round the screen near by, and its share of the distance far off
  glowUp: 0.014, // it hangs this much higher per m of distance, over the rises between
} as const;
export const P4 = { sparkEvery: 1.1, sparkHear: 45 } as const;

/* ---------- the opening (story/opening.ts): waits in ms ---------- */
export const OPENING = {
  flightIn: 1200, // the first picture comes out of the dark
  flightOut: 250,
  flightLast: 1500, // the falling ship goes into the dark with 「3、」「2……」, two beats of CONTROL: it is black when she hits
  plainFirst: 1050, // she comes down over the plain so long before 「ショウトツ マデ」: with its five beats 4.8 s, all of the picture (LANDING_SHOTS.L0)
  plainLate: 700, // so long the last line waits for the plain to be ready
  dark: 1500, // the dark ship falls in silence, then the alarm
  start: 700, // the same without the pictures
  afterImpact: 2600, // black, on a device that cannot show the night; else NIGHT
  peek: 800,
  peekGap: 380,
  lidsOpen: 250,
  afterEyes: 3500, // time for Bolt's self-check (ui/robot-view-timing.ts)
  sitUp: 3200,
  afterSitUp: 3000,
  tilt: 2200, // he recognises the rocket
  zoom: { wait: 250, in: 450, hold: 1050, out: 400, fov: 30, pitch: 0.065 }, // within `tilt`: he looks closer at the wreck
  /** the view over the plain (ms, m): behind and to the right of Bolt; it looks ahead of him, a little to the left and below his ground (further right the rabbit rock would stand in the picture) */
  overview: { rise: 2600, hold: 1000, fall: 2600, still: 1600, back: 17, right: 6, up: 15, ahead: 24, aim: -2, below: 3, eyes: 3600 }, // eyes: his sight closes and meets his head
  walkHint: 4, // m walked before the walk hint goes
  rocketReach: 6.5,
  ridgeHint: 9, // m from the ridge to show the jump hint
  strikeHit: 470,
  betweenWhacks: 1300,
  hatchOn: 300,
  portOn: 350,
  lampOn: 300,
  afterFirstWord: 1500,
  earthTurn: 2600,
  earthPitch: 0.28, // the gaze at its end: the Earth stands between the rim and the title
  afterTurn: 3000,
  title: 5600,
  afterTitle: 1000,
  dip: 900,
  dipHold: 250,
  afterDip: 1300,
  photoDelay: 500,
  afterPhoto: 1000,
  lookTween: 2400,
  afterLook: 1700,
  end: 400,
  reducedMotionWait: 400, // with reduced motion every wait is at most this
} as const;

/**
 * After the crash: the light of days goes over the plain in one picture (story/night-passes.ts). s of the picture, but dark
 * (ms of black before it and after it).
 */
export const NIGHT = {
  dark: [700, 500],
  secs: 4.6,
  dusk: [0.95, 1.5], // the shadow comes over the prints and up the ship
  night: [1.5, 3.1], // 1.6 s, never shorter: one night must be seen to pass
  dawn: [3.1, 4.05], // the sun on her tip, down her, and along the prints to the hand
  stills: [0.5, 2.35, 4.3], // reduced motion: evening, night, morning
  stars: -0.75, // rad they turn
  exposure: 0.85, // of the blue night: darker than the evening, and still her shape must be seen on a phone in a bright room
  earthShadow: 0.35, // how dark the shadows are that the Earth's light throws in it
  light: { slope: 1.6, soft: 1.6, from: 27, to: -52, near: 16, far: 2400 }, // the edge of the sun's light, m along the ground from her (south +): from above her tip to behind the hand; near, far: how far south there is sun
  camera: { at: [12.35, 45.35], up: 0.98, look: [8.3, 27.5], lookUp: 0.55, fov: 44 },
  bolt: { at: [9.02, 43.07], face: 190, sunk: 0.14, side: -1 as number }, // where he lies in it, and the compass way his feet point: only a hand is in the picture
} as const;

/* ---------- what he left before the beginning (world/old-tracks.ts, story/old-way-glance.ts) ---------- */
export const OLD_TRACKS = {
  swept: 26, // m round the ship that the test fire blows clean ...
  sweep: 2.4, // ... in so many seconds
  near: 5, // m: he looks after the way south when he first comes so near to it ...
  glance: 1.2, // s: ... for so long, with his head alone
  ahead: 14, // m further along it
} as const;

/* ---------- the test fire (story/test-fire.ts) ---------- */
export const TEST_FIRE = {
  standOff: 10, camAngle: -28, camDist: 17, // m, degrees
  near: [14.4, 5], // m from her, and how high over the ground the eye looks, while the windows sink ...
  room: 0.9, // ... but only so near that this much (m) beside Bolt's middle is still in the picture: on a tablet it stays further off
  beside: 1, // m past her middle, to Bolt's side, where the eye looks
  before: 700, count: 900, burn: 4700, sputter: 1300, after: 600, roar: 4.6,
  // all her electricity goes into the igniter (ms): her windows shine, the picture held back a little; they sink together, one stays; a breath; the fire
  shine: 0.75, // how bright they are at 「1」, as when she speaks
  held: 0.55, // the picture's light by then (1: as always)
  sink: 1700,
  breath: 900,
  ember: 0.12, // the light in the bell when all of it has gone there (1: the fire)
  catches: 0.9, // s in which the fire grows: after the dark nothing may dazzle
  opens: 2.2, // s in which the picture's light comes back
  glow: 0.16, // the warm light over the whole screen, at its most
  refill: 1000, // so long after the fire began the windows come back ...
  one: 330, // ... one every so many ms
  lead: 2700, // the low strings begin so long before the fire (audio/music/phrases.ts)
} as const;

/* ================= chapter 2 (docs/design/chapter2.md, Appendix A) =================
   Each work package adds its numbers inside its own block below, never elsewhere in this file. */

/* ---------- chapter 2: world, terrain, comms, light data (WP-A) ---------- */

/** Chapter 2's time of day: the sun at azimuth 254, elevation 16 (16:57). It does not move during the chapter. */
export const CH2 = { tau: 0.73 } as const;
/** The evening of chapter 2 (render/lighting.ts, light.gold): it looks as if the sun stood so low (degrees). To be tuned between 8 and 12. */
export const GOLD = { el: 9 } as const;

/** Comms shapes (3.4, 9 #1): the rocket disc, relay 1's wedge (aimed from where it stands at the north rim's middle), relay 2's disc. */
export const COMMS = {
  rocket: 128, // m, chapter 1's disc
  relay1: { r: 145, halfDeg: 40, aimX: -25, aimN: -236 }, // wedge; from the hill top's middle the axis is 198.6 deg
  relay2: 70, // m disc around where relay 2 stands
  edge: 10, // m inside a boundary: crackle and the ground line
} as const;

/** The relay sight test (2-1): head 1.2 m above the ground under it, carried or standing; sampled every 2 m, 0.3 m clearance. */
export const RELAY = { headH: 1.2, losStep: 2, losTol: 0.3, tryS: 1.5, foldS: 1.0, lampHz: 4, beaconUp: 12, pinUp: 2 } as const;

/** Crater temperatures (2-5, 9 #14): -250 + 520 w + 0.12 d (d = m from the pit's centre), pit -2, clamped. */
export const THERMAL_CH2 = {
  base: -250,
  wK: 520,
  dK: 0.12,
  pit: -2,
  min: -248,
  max: -205,
  frostFrom: -232, // Bolt's frost starts
  frostFull: -245,
  crackFrom: -225, // the ice crackle starts: every 2.0 s, down to 0.4 s at the coldest
  crackSlow: 2.0,
  crackFast: 0.4,
  shade: -150, // 日かげ in the valley (not a permanent shadow)
} as const;

/** Light-relay mirrors (2-6, Appendix A): beam heights, hit radii, reach. */
export const MIRROR = { stepDeg: 45, turnS: 0.18, near: 2.5, beamH: 1.2, beamHA: 2.0, hitMirror: 0.9, hitEnd: 1.4, rockMin: 0.8, nearMiss: 3, maxLen: 60, clearance: 0.5 } as const;

/* ---------- chapter 2: framework, movement, lighting (WP-B) ---------- */
/* (WP-B1) hints, Mira's voice queue, holds, text tempo, trail, saving, widget owner, sequencer */

/** Automatic hints and 「ミラに聞く」 (chapter2.md 7.1, 7.2): seconds of play time before each step. */
export const HINT_TIMES = {
  normal: [90, 180, 300], // the "normal" set at ふつう
  soon: [45, 90, 150], // ... at すぐ
  shortNormal: [60, 120, 200], // the short set (a chapter's first puzzle, body puzzles) at ふつう
  shortSoon: [30, 60, 100], // ... at すぐ
  soonFactor: 0.5, // chapter 1's HINTS table is ふつう; すぐ reaches each step in half the time
  nudge: 40, // s without any input before Mira's idle nudge (not a hint: also at なし)
  nudgeEvery: 180, // at most one nudge per 3 minutes
  improve: 0.05, // progress() improved this much ...
  improveWindow: 15, // ... within this many seconds: the hint clock waits
  doubleTap: 1.5, // s: a second ask within this is ignored (no skipping two steps by accident)
  pinSecs: 20, // step 3's pin shows this long
} as const;

/** 7.1: within this many metres of the rocket (chapter 1's 「ミラの声」 range) the action button asks Mira too. */
export const ASK_NEAR_ROCKET = 6.5;

/** New holds (Appendix A): pick up / dig / receive / retrace, and stand / put / install. */
export const HOLD_CH2 = { pickup: 0.45, place: 0.8 } as const;

/**
 * Text tempo from chapter 2 on: Mira 60 ms per character, Yui 75 ms (her line colour is warm white). With reduced
 * motion a line shows whole and stays its typing time + TEXT.linger, in every chapter. Only the browser tests ask for the
 * prototype's short cap in chapter 1 (ch1ReducedCap ms; __lw.fastText).
 */
export const TEXT_CH2 = { mira: 60, yui: 75, ch1ReducedCap: 60 } as const;

/** Mira's voice queue (3.6, 9 #7): seconds. */
export const MIRA_VOICE = {
  wrongGap: 8, // the same kind of wrong-attempt reply at least this far apart
  quietGap: 12, // Mira's-eye and ambient lines wait this long after any line
  staleGaze: 10, // a Mira's-eye line queued longer than this is dropped
  staleAmbient: 30, // an ambient line (idle nudge) queued longer than this is dropped
  crackleGlyphs: 0.35, // at crackle 1, this share of typing steps flashes a noise glyph (the text itself never changes)
} as const;

/** たどる (Appendix A): Bolt's own trail is recorded every 2 m; points within 3 m link; retracing runs 2.5x. */
export const RETRACE = { record: 2, link: 3, speed: 2.5, maxPoints: 12000 } as const;

/** Save v2 (7.3, 9 #25). */
export const SAVE_V2 = {
  debounceMs: 500, // writes are gathered for this long
  periodic: 15, // s: position and trail while playing
  safeEvery: 5, // s: remember a safe spot (on the ground, not in a cinematic, 2 m from a cliff edge)
  cliffClear: 2, // m from a cliff edge
  maxSlopeDeg: 40, // steeper than this is a cliff (the walking limit, 9 #11)
  slopeProbe: 0.3, // m: central-difference step for the slope
  safeSpots: 12, // recent safe spots kept for snapping back
  longAwayDays: 3, // away this long: Mira adds the chapter's aim to her resume greeting
  fadeMs: 1000, // resume: dark to bright
} as const;

/** The widget slot's owner rule (3.8). */
export const WIDGET_OWNER = { tapHold: 60, hysteresis: 8, minSwitch: 5 } as const;

/** Cinematic sequencer (9 #17): reduced motion caps waits (ms). */
export const SEQ = { reducedWait: 60 } as const;
/** The word that leaves a scene (ui/watch.ts): it stays so long after the last touch (s), and is heard only after `least`. */
export const WATCH = { stays: 4, least: 0.4 } as const;

/* ---------- later packs and the short movies (core/packs.ts, story/movies) ---------- */
/**
 * startAfter: s of play before the first later pack is fetched. retry: s before each new try after a failure. stepGap: s
 * between two steps of getting it ready, taken while Bolt stands still or after stepPatience s. late: ms a movie holds the
 * dark for a pack that is not there yet, before it tells itself in words. stalled: s after which a server that does not
 * answer counts as a failure.
 */
export const PACK = { startAfter: 6, retry: [4, 15, 60], stepGap: 0.4, stepPatience: 5, late: 4000, stalled: 45 } as const;
/**
 * Chapter 2's own frame. late: ms in the black for a movie's files at most, then on without it; first: the same for Yui's, when it is to be seen for the first time; cabin: of that, for the one shot in the cabin; lamp: ms of black after which his small lamp breathes on it; still: ms
 * of silence before the movie; lost: s without a step forward until 「ミラに聞く」 stands by his thumb, everywhere (the crater counts for itself: config/ch2-dark.ts); title: ms the chapter's name stands; card: s the last card takes to come.
 */
export const RUN_CH2 = { build: 14, late: 8000, first: 20000, cabin: 8000, lamp: 1000, still: 800, lost: 45, title: 4000, card: 1.2 } as const;
/** bars: height of a memory's upper black bar, share of the picture (the lower one is higher, main.css: the words stand in it). recap: s the line for those who skipped stays over the goal. */
export const MOVIE = {
  bars: 0.09, recap: 16, musicFade: 2.5,
  /** the cabin's own lights: a lit lamp's colour, the glow it keeps when off (linear), and how Mira's voice lifts it */
  lampOn: [4.6, 2.7, 1.05], lampOff: [0.035, 0.022, 0.012], speak: 0.22,
  shake: 0.9, // s a knock is felt
  dip: [0.3, 0.3], // and the lamps sink by this share, for so many s
} as const;

/** Pause menu: 画面を回す速さ choices (1 = the approved look sensitivity and auto-follow rate). */
export const CAM_SPEEDS = [0.6, 1, 1.5] as const;

/** Ability card, chapter title and banner (R-4, R-11, T-1): ms on screen. rewardFade: T-1, the reward screen fades out. */
export const CARDS_CH2 = { ability: 3000, chapterTitle: 4000, banner: 3000, rewardFade: 600 } as const;
