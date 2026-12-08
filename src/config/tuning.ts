// Approved feel and look numbers. Everything here was tuned in the prototype the owner played
// (reference/prototype-v13.html); treat the values as approved and change them only when asked.
//
// Lighting note: the prototype ran on three r128 with legacy (non-physical) lights. three r187 only has
// physical lights, so the r128 values are kept here next to the factor that converts them:
//  - directional, hemisphere and ambient lights: r187 intensity = r128 intensity x PI;
//  - point and spot lights: the fall-off curve changed shape (r128: (1 - d/range)^decay, r187: 1/d^decay with a
//    soft cut at range), so each one is converted to match r128 exactly at one chosen distance (`matchAt`),
//    see legacyLightFactor() in core/three-helpers.ts. Nearer than that the r187 light is a little brighter,
//    further away a little dimmer.

const PI = Math.PI;

/* ---------- renderer ---------- */
export const RENDER = {
  maxPixelRatio: 2,
  exposure: 1.05, // ACES filmic tone mapping exposure
  background: 0x020308, // clear colour (sRGB)
  fogColor: 0x03040a,
  fogNear: 190,
  fogFar: 430,
  fov: 55,
  near: 0.1,
  far: 2600,
} as const;

/* ---------- sun shadow ---------- */
export const SHADOW = {
  mapSize: 2048,
  reach: 34, // half-size of the sun's shadow box around Bolt (m)
  reachWide: 75, // puzzle 3: long shadows need a wider box
  near: 1,
  far: 260,
  bias: -0.0004,
  normalBias: 0.04,
  sunDistance: 140, // the sun light sits this far from Bolt along SUN_DIR
} as const;

/* ---------- lights ---------- */
export const LIGHTS = {
  /** sky fill: blue from above, near-black from the ground (r128: 0.26) */
  hemi: 0.26 * PI,
  /** the low sun (r128: 2.7) */
  sun: 2.7 * PI,
  /** a cool fill from the Earth's direction (r128: 0.38) */
  earthshine: 0.38 * PI,
  /**
   * Bolt's eye glow on his own body and the ground in front of him (matched on his chest, ~0.9 m from it).
   * newDecay 1.2 follows r128's (1 - d/3)^2 within about 10% from 1 to 2 m, so the cyan pool on the ground stays.
   */
  eye: { r128: 0.7, range: 3, decay: 2, newDecay: 1.2, matchAt: 0.9 },
  /**
   * the spark flash when Bolt's wrench hits metal. newDecay: the r187 light's decay, chosen so its fall-off follows
   * r128's (1 - d/7)^2 within about 25% from 1 to 4 m (with decay 2 it was 6x too bright at 0.5 m and half as bright at 3 m)
   */
  flash: { r128Strike: 5, r128Repair: 4, r128FadePerSecond: 28, range: 7, decay: 2, newDecay: 1, matchAt: 1.5 },
  /**
   * test-fire flame light under the rocket. newDecay 0.4 with an r187 cut-off range of 44 m follows r128's (1 - d/46)^1.6
   * within about 20% from 2 to 40 m (decay 0.25 matched at 8 m was 1.4-2.4x too bright on the ground 20-40 m out)
   */
  flame: { r128: 9, range: 46, decay: 1.6, newDecay: 0.4, newRange: 44, matchAt: 3 },
  /**
   * work lamp at rest, lighting the rocket's side and the ground beside it. newDecay 0.55 follows r128's (1 - d/22)^1.4
   * within about 10% from 3 to 12 m (with 1.4 the ground 8-10 m out was 12% too dark)
   */
  lamp: { r128: 2.6, range: 22, angle: 0.7, penumbra: 0.6, decay: 1.4, newDecay: 0.55, matchAt: 5.5 },
  /** work lamp swung round as a hint (matched at the spot it points to) */
  lampAimed: { r128: 4.2, range: 95, angle: 0.2, turnMs: 2600 },
} as const;

/* ---------- particles and ground marks ---------- */
export const FX = {
  gravity: 1.62, // m/s^2, lunar gravity for dust and sparks
  dust: { count: 420, size: 0.09, opacity: 0.75 },
  sparks: { count: 260, size: 0.09 },
  footprints: 1600, // FP_N: footprints kept on the ground (no wind on the Moon)
  digHoles: 80, // HOLE_N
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
  installTurn: 8, // turning to face the rocket while installing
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
  printStep: 0.5, // m between pairs of track prints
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
  colliderPad: 0.7, // and this far outside big colliders (r >= 1.5)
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

/* ---------- holds and reveals (real seconds) ---------- */
export const HOLD = { dig: 0.45, install: 0.8 } as const;
export const CARRY = { reveal: 0.6, rise: 1.4 } as const; // a dug-up part floats up for 0.6 s before Bolt holds it

/* ---------- Mira's text tempo (ui/text.ts) ---------- */
export const TEXT = {
  speed: 140, // ms per character of a subtitle line (her broken early voice)
  linger: 1900, // ms a subtitle stays after it is typed
  sayHold: 1300, // opening lines: default hold after typing
  ellipsis: 1.6, // '…' takes this many characters' time (opening: 1.4)
  pause: 4, // '、' and '。' (opening: 3)
  sayEllipsis: 1.4,
  sayPause: 3,
  busyPoll: 120, // ms between checks while waiting for a line to finish
} as const;

/* ---------- the reward screen (ui/overlays.ts) ---------- */
export const REWARD_PACE = {
  before: 600, // ms before the first line
  between: 700, // ms after each line
  skipGuardMs: 1500, // a tap in the first moment does not skip (so a stray press can't eat the message)
} as const;

/* ---------- toasts and hints ---------- */
export const TOAST = { defaultMs: 2600 } as const;

/** Hint ladders: seconds into a puzzle before each hint. */
export const HINTS = {
  p1: { pulse: 45, rabbitEars: 100, lamp: 160, west: 230, pulseSecs: 2.8, talkPulse: 2.2, digNearPulse: 1.8, ghostHintEff: 22, hintMs: 6500 },
  p2: { echo: 40, high: 90, jumpHint: 150, north: 170, lamp: 240, echoRadius: 15, jumpHintMs: 5200, introDelay: 400, introHintDelay: 2000, introHintMs: 6000 },
  p3: { waitHint: 20, pulse: 70, shadowTurns: 130, lamp: 200, afterMatch: 50, pulseSecs: 2.2, introDelay: 700, matchLineDelay: 500 },
  p4: { compare: 15, cold: 60, wall: 120, lamp: 180, afterMatch: 40, compareMs: 7000, zoneRepeatMs: 15000, warmRepeatMs: 25000, introDelay: 700 },
} as const;

/* ---------- puzzle mechanics ---------- */
export const P1 = {
  matchOff: 7, // m from the photo's strip that counts as standing where it was taken
  matchHold: 0.3, // s standing there (on the ground) before it matches
  revealSecs: 0.8, // the photo turns from amber to colour
  ghostMax: 0.62, // first-person ghost overlay opacity at full clarity
} as const;
export const P2 = { clearNear: 12, flyAir: 0.9 } as const; // within 12 m, or higher than 0.9 m, the signal is clear
export const P3 = {
  waitAccel: 0.045, // lunar day fraction per s^2 while holding "wait"
  waitMax: 0.065, // top speed (day fraction per second)
  nightBoost: 2.2, // the night runs faster
  slowZone: 0.03, // time slows within this of the moment
  cueZone: 0.015, // "let go now" window, and the snap window
  snapMs: 500,
  waitEase: 2.5,
} as const;
export const P4 = { sparkEvery: 1.1, sparkHear: 45 } as const;

/* ---------- the opening (story/opening.ts): waits in ms ---------- */
export const OPENING = {
  start: 700,
  afterImpact: 2600,
  peek: 800,
  peekGap: 380,
  lidsOpen: 250,
  afterEyes: 2800,
  sitUp: 3200,
  afterSitUp: 3500,
  tilt: 1500,
  pullOut: 4000,
  afterPull: 4600,
  walkHint: 4, // m walked before the walk hint goes
  rocketReach: 6.5,
  ridgeHint: 9, // m from the ridge to show the jump hint
  strikeHit: 470,
  betweenWhacks: 1300,
  hatchOn: 300,
  portOn: 350,
  lampOn: 300,
  afterPower: 1300,
  afterFirstWord: 1500,
  earthTurn: 2600,
  afterTurn: 3000,
  title: 5600,
  afterTitle: 1500,
  dip: 900,
  dipHold: 250,
  riseTween: 2600,
  afterDip: 1300,
  photoDelay: 500,
  afterPhoto: 1000,
  lookTween: 2400,
  afterLook: 3000,
  end: 800,
  reducedMotionWait: 400, // with reduced motion every wait is at most this
} as const;

/* ---------- the test fire (story/test-fire.ts) ---------- */
export const TEST_FIRE = { standOff: 10, camAngle: 42, camDist: 17, before: 700, count: 900, burn: 4700, sputter: 1300, after: 600, roar: 4.6 } as const;

/* ================= chapter 2 (docs/design/chapter2.md, Appendix A) =================
   Each work package adds its numbers inside its own block below, never elsewhere in this file. */

/* ---------- chapter 2: world, terrain, comms, light data (WP-A) ---------- */

/* ---------- chapter 2: framework, movement, lighting (WP-B) ---------- */
