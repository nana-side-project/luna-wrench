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
| `core/` | `math.ts` (rad, smooth, lerp, angLerp, mulberry32, hash/noise/fbm), `env.ts` (reduced motion, DPR, delay, `$`), `three-helpers.ts` (col, V, canvasTex, dotTex, glowSprite, cyl, jitterGeo, toon, outline), `r128-shading.ts` (r128Diffuse: r128 diffuse lighting for matte Standard materials) | top of the script |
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

Defined in `game/puzzle.ts`:

```ts
interface Puzzle {
  id: number;                     // 1..n, order of play
  part(): Part;                   // the buried part: mesh, glow, home position, name, hit/near radii
  start(): void;                  // called when the previous reward is dismissed
  update(rdt: number, now: number): void;
  talk(): void;                   // Mira answers when Bolt talks to her at the rocket
  goal(): { t: string; p: string }; // mission text while the part is neither found nor carried
  reward: Reward;                 // lines, typing speed, title, "what came back" line
  onFound(): void;                // the part was just dug up
  foundLine: [string, number];    // Mira's line when it is found, and its typing speed
  onDigNear?(): void; onDigFar?(farDigs: number): void;
  install?(): Promise<void>;      // after installing, before the reward (puzzle 4: the test fire)
  reset(): void;                  // back to the state before the chapter started
  restore(data: SaveData): void;  // rebuild scene state from a save
  save?(): Record<string, unknown>; // extra values to keep in a save
}
```

New chapters add puzzles to the registry in `game/flow.ts`; systems never import a specific puzzle.

### Shared state and import order

- Mutable state lives in exported objects: `S`, `OP`, `G`, `sig` (`game/state.ts`), `cam` (`camera/state.ts`), `B` (`actors/bolt.ts`), raw input `keys`, `joy`, `IN`, `touch` (`input/controls.ts`, a leaf module), `photo`/`ghost` (`ui/cards.ts`), `sunState.tau` (`world/sky.ts`), `mline`/`rwState` (`ui/text.ts`), `opCtl` (`story/timing.ts`).
- Puzzles never import `game/flow.ts`, `game/interact.ts` or `input/input.ts`; they refresh the goal through `ui/hud.renderGoal()`, whose text comes from `goalSource.get`, set by `flow.initFlow()`. This keeps the module graph free of cycles.
- `puzzles/common.ts` holds the part meshes, the light column, the ground glint and the match chime that several puzzles share.

## three.js r128 → r187 notes for the port

- Color management is on by default: `new THREE.Color('#hex')` is already converted to linear, so `col()` must not call `convertSRGBToLinear()` again. Canvas textures that carry colour set `texture.colorSpace = THREE.SRGBColorSpace`. `renderer.outputColorSpace` defaults to sRGB.
- Lights are physically based (legacy mode removed in r165). Directional, hemisphere and ambient intensities need about ×π to match r128. Point and spot lights need re-tuning by eye against the reference screenshots.
- `ShaderMaterial` output is not colour-converted automatically, same as before.
- Shadow map type, tone mapping (ACES) and exposure (1.05) stay as they were unless the reference comparison says otherwise.
- r187's `MeshStandardMaterial` takes the specular share out of the diffuse light (direct × (1 − F), ambient/hemisphere × (1 − single − multi scattering)); r128 did not, so the matte ground came out about 2% darker. `core/r128-shading.ts` `r128Diffuse()` patches that out of the shader for the matte dielectric materials only: terrain, scattered rocks, rabbit rock, ridge, wall rock, footprints and dig holes. Bolt, the rocket, the base ruins (partly metallic) and the Earth already match the reference and are left alone. Do not raise exposure or light intensities to compensate instead.
- The terrain also restores r128's bump-map derivatives (`useR128Bump` in `world/terrain.ts`), so the small craters stay sharp near Bolt.

## Deliberate changes from the prototype

- The page is a normal web app (`index.html` + modules), not an artifact fragment.
- Saving: progress autosaves to `localStorage` (`lw-save-v1`) after each repair, at each puzzle start, at the end card and on leaving the page (the prototype only kept state across hot reloads). With a save, the cold screen offers 「▶　つづきから」 and 「はじめから」 instead of the single 「▶　はじめる」. A save made between a repair and its 「続ける」 shows that reward again on continue.
- Point and spot lights use a lower r187 `decay` than r128 had (`newDecay` in `config/tuning.ts` LIGHTS), because r187's inverse-power fall-off cannot follow r128's near-linear one otherwise; each is matched to the reference screenshots. The test-fire flame light also gets its own r187 cut-off range (`newRange`, 44 m instead of 46) so that it follows r128 over its whole 2-40 m reach.
- Puzzle 3: `S.waiting` is cleared once the shadow has matched or the core is found (and on puzzle 4's start). In the prototype, holding Q (or 「待つ」) through the match or the dig left it true for good, so Bolt could no longer move or jump (a soft lock); `tests/e2e/p3-wait-lock.mjs` covers it.
- On touch screens, 「オープニングを飛ばす」 (`#skip`) sits at the bottom centre (`#stage.touchui #skip` in `styles/main.css`) instead of the bottom right. In the prototype it covered the 「叩く」 button on a landscape phone, so following the opening's prompt 「「叩く」で、パネルを叩く」 skipped the rest of the opening. Awaiting the owner's confirmation; `tests/e2e/mobile.mjs` checks that a tap on 「叩く」 whacks the panel.
- The built CSS lists `-webkit-backdrop-filter` before `backdrop-filter` (the minifier keeps only the last of the pair, and Chromium ignores the prefixed one).

## Chapter 2 systems

The binding design is `docs/design/chapter2.md`. Systems added for chapter 2 are described here, one block per work package, each written by the package that owns it. Debug hooks for tests are registered with `addHooks()` from `src/debug/hooks.ts` (merged into `window.__lw` at boot) rather than added to `main.ts`.

### World, terrain, comms and light data (WP-A)

### Framework, movement and lighting (WP-B)
