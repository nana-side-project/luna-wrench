# Architecture

The game started as one 1,840-line HTML file (`reference/prototype-v13.html`). This codebase is that prototype split into typed modules, so that new chapters, puzzles and cinematics can be added without touching the core.

## Principles

- **Same game, new structure.** The port keeps every tuned number, line of dialogue, timing and layout rule of the prototype. Differences in behaviour are bugs unless they are listed under "Deliberate changes" below.
- **Systems vs content.** Systems (rendering, terrain, player, camera, input, audio, UI, saving) know nothing about specific puzzles. Content (chapters, puzzles, cinematics, dialogue) plugs into systems through small interfaces.
- **One shared game context.** Mutable game state lives in a few exported objects (`state.ts`), never in reassigned module-level `let`s that other modules import. Resetting state mutates in place (`Object.assign`).
- **Japanese text lives with the content that speaks it**, never in systems.

## Module map (`src/`)

| Folder | What it holds | From the prototype |
| --- | --- | --- |
| `config/tuning.ts` | Every approved feel number: run speed, carry factor, jump, gravity rise/fall, accelerations, holds, camera follow, FOV kick, text tempo, hint timings | constants spread through `moveBolt`, `updateCamera`, `HOLD`, `miraLine`, hint ladders |
| `core/` | `math.ts` (rad, smooth, lerp, angLerp, mulberry32, hash/noise/fbm), `env.ts` (reduced motion, DPR, delay, `$`), `three-helpers.ts` (col, V, canvasTex, dotTex, glowSprite, cyl, jitterGeo, toon, outline) | top of the script |
| `world/` | `layout.ts` (W, azOf, dirAzEl, ED2/EP2, all named places: RABBIT, VIEW, CRATERS, SHADOWZ, ROCKF, BASES, RILLES, T2, decorative craters), `terrain.ts` (heightAt, shadowAmt, inShadow, albedo, terrain mesh), `props.ts` (rocks, rabbit rock + EAR_TOP, ridge, base ruins, wall rock, COLLIDERS), `rocket.ts` (rocket, power, flicker, test-fire flame), `lamp.ts` (work lamp, aimLamp), `sky.ts` (stars, Earth, atmosphere, sun sprites, sun path: sunAt/setSun/sunEl/lunarClock) | world, terrain, rocks, rabbit, ridge, bases, rocket, lamp, sky, puzzle-3 sun path |
| `render/` | `renderer.ts` (renderer, scene, camera, lights, resize, shadow reach), `memory-photo.ts` (photoCam, grab43, amberize, photo capture helpers) | renderer, lights, capture |
| `actors/` | `bolt.ts` (robot model, `B` state, animateBolt, carry anchor, first-person hold), `controller.ts` (moveBolt: movement, jump buffer, collisions, auto camera follow) | Bolt, moveBolt, animateBolt |
| `camera/` | `rig.ts` (`cam` state, updateCamera: third person, first person, opening pull-out, cutscene camera, tweens, shake, FOV kick) | updateCamera, pullOut |
| `fx/` | `particles.ts` (dust, sparks, puffs, emit, stepPool), `ground-marks.ts` (footprints, dig holes), `frost.ts` | particles, footprints, holes, frost |
| `audio/` | `sfx.ts` (AudioContext, tone, noiseBurst, blip, alarm, rumble, impact, powerOn, pad, chime, swoosh, roar, sigBeep, mute) | audio section and opening sounds |
| `ui/` | `dom.ts` (element refs), `text.ts` (typeInto, sub line, miraLine, miraSay, say), `hud.ts` (status, goal, toast, hint, cue, prompt, compass, clock pill), `cards.ts` (photo card, ghost overlay, signal arc, words card), `overlays.ts` (reward, end, rotate notice) | text & HUD, compass, cards, overlays |
| `input/` | `input.ts` (keys, pointer drag look, wheel, joystick, touch buttons, touch mode, rotate pause) | input section, rotate |
| `game/` | `state.ts` (`S`, `OP`, Mira voice level, puzzle-shared flags), `interact.ts` (findInteract, holds, dig, carry, install, talk), `flow.ts` (puzzle registry, current part, rewards, reset, end screen), `save.ts` (autosave/restore) | state, interactions, reward/end, resetGame, hot-reload snapshot |
| `puzzles/` | one file per puzzle: `p1-photo.ts`, `p2-signal.ts`, `p3-shadow.ts`, `p4-words.ts`; each exports its part, start, update, talk lines and reward | puzzle sections |
| `story/` | `opening.ts` (cold open, eyes, sit-up pull-out, rocket whacks, Earth turn, title, photo arrives), `test-fire.ts` (ignition cutscene) | runOpening, igniteCine |
| `main.ts` | bootstrap, frame loop, the `window.__lw` debug hooks | boot, frame |

### Puzzle interface

```ts
interface Puzzle {
  id: number;                     // 1..n, order of play
  part: Part;                     // the buried part: mesh, glow, home position, name, hit/near radii
  start(): void;                  // called when the previous reward is dismissed
  update(rdt: number, now: number): void;
  talk(): string | null;          // Mira's line when Bolt talks to her at the rocket
  goal(): { title: string; detail: string };
  reward: Reward;                 // lines, typing speed, title, "what came back" line
  onFound?(): void; reset(): void;
}
```

New chapters add puzzles to the registry in `game/flow.ts`; systems never import a specific puzzle.

## three.js r128 → r187 notes for the port

- Color management is on by default: `new THREE.Color('#hex')` is already converted to linear, so `col()` must not call `convertSRGBToLinear()` again. Canvas textures that carry colour set `texture.colorSpace = THREE.SRGBColorSpace`. `renderer.outputColorSpace` defaults to sRGB.
- Lights are physically based (legacy mode removed in r165). Directional, hemisphere and ambient intensities need about ×π to match r128. Point and spot lights need re-tuning by eye against the reference screenshots.
- `ShaderMaterial` output is not colour-converted automatically, same as before.
- Shadow map type, tone mapping (ACES) and exposure (1.05) stay as they were unless the reference comparison says otherwise.

## Deliberate changes from the prototype

- The page is a normal web app (`index.html` + modules), not an artifact fragment.
- Saving: progress autosaves to `localStorage` after each repair and on leaving the page (the prototype only kept state across hot reloads).
