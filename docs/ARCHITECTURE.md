# Architecture

The game started as one 1,840-line HTML file (`reference/prototype-v13.html`). This codebase is that prototype split into typed modules, so that new chapters, puzzles and cinematics can be added without touching the core.

## Principles

- **Same game, new structure, new look.** The port keeps every tuned number, line of dialogue, timing and layout rule of the prototype. Differences in behaviour are bugs unless they are listed under "Deliberate changes" below. The prototype is no longer the reference for how things look (that is the approved pilot, `pilot.html` and `src/pilot/`, from which the game never imports) or sound (see "Sound").
- **Systems vs content.** Systems (rendering, terrain, player, camera, input, audio, UI, saving) know nothing about specific puzzles. Content (chapters, puzzles, cinematics, dialogue) plugs into systems through small interfaces.
- **One shared game context.** Mutable game state lives in a few exported objects (`state.ts`), never in reassigned module-level `let`s that other modules import. Resetting state mutates in place (`Object.assign`).
- **Japanese text lives with the content that speaks it**, never in systems.

## Module map (`src/`)

| Folder | What it holds | From the prototype |
| --- | --- | --- |
| `config/tuning.ts` | Every approved feel number: run speed, carry factor, jump, gravity rise/fall, accelerations, holds, camera follow, FOV kick, text tempo, hint timings | constants spread through `moveBolt`, `updateCamera`, `HOLD`, `miraLine`, hint ladders |
| `core/` | `math.ts` (rad, smooth, lerp, angLerp, mulberry32, hash/noise/fbm), `env.ts` (reduced motion, DPR, delay, `$`), `three-helpers.ts` (col, V, canvasTex, glowSprite, legacyLightFactor), `models.ts` (getModel, getTexture, getNode: see "Models and textures"), `packs.ts` (the later packs of assets: when they are fetched and made ready) | top of the script |
| `world/` | `layout.ts` (W, azOf, dirAzEl, ED2/EP2, all named places: RABBIT, VIEW, CRATERS, SHADOWZ, ROCKF, BASES, RILLES, T2, decorative craters), `terrain.ts` (heightAt, shadowAmt, inShadow, albedo: the rules), `terrain/mesh*.ts` (the drawn ground: nested grids round Bolt, soil and rock materials), `iron.ts` (dark sand: `ironAt(x, z)`, pure; see "Dark iron sand") with `terrain/iron-map.ts` (the same for the ground's shader), `props.ts` (rocks, gravel, rabbit rock + EAR_TOP, ridge, base ruins, wall rock, COLLIDERS), `rocket.ts` (rocket near and far, power, `setRepaired`, test-fire flame), `lamp.ts` (work lamp, aimLamp), `banks.ts` (soil banked against landmarks), `clutter.ts` (small stones without colliders), `broad.ts` (large-scale normals of a landmark), `casters.ts` (limitCasters: caps a mesh's triangles in the shadow map and at a distance), `halo.ts` (glow of a lamp), `dish.ts` (the mended antenna turns to the Earth), `cabin.ts` (the inside of the ship: a set of its own), `mira-lights.ts` and `mira-panes.ts` (the twelve windows that follow Mira's voice; the second is pure), `sky.ts` (dome with the sun, stars, Earth, sun path: sunAt/setSun/sunEl/lunarClock) | world, terrain, rocks, rabbit, ridge, bases, rocket, lamp, sky, puzzle-3 sun path |
| `render/` | `renderer.ts` (renderer, scene, camera, lights, resize, shadow box), `stage.ts` (what a frame shows: the Moon or a set), `post.ts` (renderFrame / renderPhoto: float buffer, bloom, grading, governor), `lighting.ts` (light by the sun's height, environment map), `haze.ts` (distance tint and horizon), `cold.ts` (permanent shadow on every lit material), `paint.ts` (holds back the sun's highlight on paint in front light), `quality.ts` (tiers), `shrink.ts` (smaller textures on touch devices), `memory-photo.ts` (photoCam, grab43, amberize, photo capture helpers) | renderer, lights, capture |
| `actors/` | `bolt.ts` (robot model, `B` state, animateBolt, eyes, `boltHooks`), `bolt-anim.ts` (BoltAnim: gait, IK, poses; pure, tested), `bolt-stage.ts` (Bolt as an actor inside a set: place, look, mood, a hand that reaches), `controller.ts` (moveBolt: movement, jump buffer, collisions, auto camera follow) | Bolt, moveBolt, animateBolt |
| `camera/` | `rig.ts` (`cam` state, updateCamera: third person, first person, opening pull-out, cutscene camera, tweens, shake, FOV kick) | updateCamera, pullOut |
| `fx/` | `particles.ts` (dust, sparks, emit, stepPool), `flare.ts` (glow at the flash light, motes), `fire.ts` (the test fire's jet, flames and dust sheet), `ground-marks.ts` (footprints, dig holes), `filings.ts` (grains of iron that stand up at Bolt's boots), `beats.ts` (how small things swell and sink, pure), `frost.ts` | particles, footprints, holes, frost |
| `audio/` | `sfx.ts` (AudioContext, mute, named cues `cue('found')`, `blip` for the voices, rumble / impact / roar / swoosh, welding, `hush`), `synth.ts` and `voice.ts` (instruments and syllables, pure), `mixer.ts`, `volume.ts` (slider positions), `follow.ts` (Bolt's steps, murmurs, torch), `repeat.ts` (repeating signals), `scene.ts` (tells the music where Bolt is, when, and who speaks), `music.ts` and `music/` (the piano): see "Sound" | audio section and opening sounds |
| `ui/` | `dom.ts` (element refs), `text.ts` (typeInto, sub line, miraLine, miraSay, say), `hud.ts` (status, goal, toast, hint, cue, prompt, compass, clock pill), `cards.ts` (photo card, ghost overlay, signal arc, words card), `overlays.ts` (reward, end, rotate notice), `knock.ts` (the ring where the wrench hits), `movie-ui.ts` (the movies' dark, bars, word and ring), `line-queue.ts` (the lines that wait, how long one stands; pure), `words.ts` (「ミラのことば」; pure), `view.ts` (where Bolt and any point of the world stand on the screen), `overhead.ts` (the words above his head), `sight.ts` (his circles in play; the rules, pure, in `sight-rules.ts`), `robot-view.ts` (Bolt's sight in the opening: see below; its beats and shapes, pure, in `robot-view-timing.ts`), `volume.ts` (speaker button and volume sliders) | text & HUD, compass, cards, overlays |
| `input/` | `input.ts` (keys, pointer drag look, wheel, joystick, touch buttons, touch mode, rotate pause) | input section, rotate |
| `game/` | `state.ts` (`S`, `OP`, Mira voice level, puzzle-shared flags), `interact.ts` (findInteract, holds, dig, carry, install, talk), `flow.ts` (puzzle registry, current part, rewards, reset, end screen), `save.ts` (autosave/restore), `names.ts` (what the game calls Mira) | state, interactions, reward/end, resetGame, hot-reload snapshot |
| `puzzles/` | one file per puzzle: `p1-photo.ts`, `p2-signal.ts`, `p3-shadow.ts`, `p4-words.ts`; each exports its part, start, update, talk lines and reward | puzzle sections |
| `story/` | `opening.ts` (cold open, eyes, sit-up pull-out, rocket whacks, Earth turn, title, photo arrives), `bolt-sight.ts` (what Bolt's sight shows and says in the story), `first-word.ts` (the shot of the ship at Mira's first word), `speech.ts` (who speaks, how strongly: pure), `test-fire.ts` (ignition cutscene), `movies/` (the short movies: see "Short movies") | runOpening, igniteCine |
| `world/terrain/` | chapter 2 ground and light (WP-A): `features.ts` (terrain feature kinds: knob, ridge, valley, crater, shelf, pit, flat, trench, cut, cap, sunSlot), `hash.ts` (32 m SpatialHash), `light.ts` (slow reference horizon / sun / Earth / view factor), `sun.ts` (sunAzEl, clockOf, EARTH_AZEL), `bake-compute.ts` (the bake itself), `bake.ts` (loads and reads the baked data), `bake-data.ts` (generated by `npm run bake`; do not edit) | — (chapter 2) |
| `areas/` | area data, no logic (WP-A): `south.ts` (the relay hill, valley, crater, platforms, ice, mirrors, props, colliders, tracks, anchors, comms shapes, bake boxes), `east.ts` (the chapter-3 tower's light and the east range that hides it from the plain), `index.ts` (`AREAS`, which `world/terrain.ts` compiles at load; `bakeInputs()` for the bake hash) | — (chapter 2) |
| `chapters/` | content from chapter 2 on: `common/lines.ts` (the idle nudges, the 8 direction words, the resume greeting's first line; registered by `main.ts`), later `ch2/*` | — (chapter 2) |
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
- `puzzles/common.ts` holds the part meshes, the pump's torn pipe, the twinkle of puzzle 4, the match chime and `lookThere(p)` (Bolt turns to a place he has just noticed, and the view comes round gently if it would miss it; while he runs it waits, because the stick steers by the view).

## three.js r128 → r187 notes for the port

- Color management is on by default: `new THREE.Color('#hex')` is already converted to linear, so `col()` must not call `convertSRGBToLinear()` again. Canvas textures that carry colour set `texture.colorSpace = THREE.SRGBColorSpace`. `renderer.outputColorSpace` defaults to sRGB.
- Lights are physically based (legacy mode removed in r165). `legacyLightFactor` converts the point and spot lights that still start from an r128 number.
- `ShaderMaterial` output is not colour-converted automatically, same as before.
- The scene's lights, exposure and grading are no longer matched to r128: they follow the approved pilot.

## Rendering

- `render/post.ts` draws every frame and every memory photo; nothing calls `renderer.render()` on the game scene directly. Lights, exposure and grading are numbers in `config/tuning.ts`; how they work is in `docs/art/README.md`, "Frame".
- `main.ts` exports `ready`: `boot.ts` keeps the loading text until `warmUp()` (`render/post.ts`) has built every shader. Keep the number of visible lights constant afterwards (intensity 0, never hidden).
- Quality tiers (`render/quality.ts`) are chosen by device, and a governor lowers the cost while frames are slow. `?tier=phone|tablet|pc|test` picks a tier by hand and switches the governor off.
- Budget for a chapter-1 frame on a phone: 300k triangles including the shadow pass, 120 draw calls, one shadow-casting light, textures up to 2048. `__lw.gfx()` measures a frame, `__lw.meshes()` lists the largest meshes.
- `LW_URL=... LW_SHOTS=<folder> npm run gallery` plays chapter 1 through the debug hooks and photographs every important view on a PC and on a phone (about 7 minutes for both; add `pc` or `phone` and shot names to take fewer), with the cost of each in `<mode>.json`. Run it after any change to the look.

## Dark iron sand

The landing burn blew the light dust away; the iron grains stayed. `world/iron.ts` is the one truth, pure and cheap (an 8 m grid of what can reach a cell): `ironAt(x, z)` 0..1, `ironLanding` (streaks and scars), `ironOld` (patches of old meteorites). Anything that wants to know about it asks there.

- The ground reads it from one texture (`terrain/iron-map.ts`, built once from the same function, with mipmaps), so near and far agree and it costs no draw call. Near by, the soil's own grain frays the edge. It darkens and warms the soil and never adds light: in the shade it stays warm black, unlike the frost of puzzle 4. Footprints, holes and dust take its colour.
- **Rules of the layout** (tests in `iron.test.ts`): none within 13 m of the answers of puzzles 2 to 4; none in or beside a cold place (`SHADOWZ`), where the frost is the clue, but for puzzle 1's hollow; only the pump's own scars on the line of puzzle 1's photo; the streak towards the rabbit rock ends early; no patch near the way of the ear's shadow.
- The ship's memories are older than the landing: `beforeLanding(take)` takes their pictures without streaks and scars, with the old patches.
- `fx/filings.ts`: where he steps on it, grains stand up and lie down again (the magnets in his palms). One draw call while they stand, none within 7 m of the ship, where the picture is full.
- Debug: `__lw.iron(x, z)`, `__lw.filings()`, `__lw.scars()`.

## The gathering time

Step 2 of `docs/design/gathering.md`: dark iron sand is dug up, carried and handed in, between the puzzles and during them (from the end of puzzle 1 on). Nothing in the game needs it: whoever only asks Mira plays the four puzzles as before.

**The phase.** `S.gather` in phase `play`, with `S.p` already counting the next puzzle and `found`, `carry`, `matched`, `heard` all false. `flow.startGather()` enters it after 「続ける」 and the movie, `flow.askNext()` leaves it when Bolt asks (short dip into the dark, then `startPuzzle(S.p)`, whose own first line is her answer). It never ends by itself. `gathering()` in `game/gather.ts` asks for it; code that reads `S.p` as "the puzzle being played" must ask `S.gather` too. No part can be dug up in it.

**Files.**

| File | What | Side |
|---|---|---|
| `game/iron.ts` | amounts, `kit` (what his gear gives), `takeUp`, `beginPour/stepPour/endPour`, `spend`, events (`onIron`), `ext.iron` | shared contract, pure |
| `world/iron-dug.ts` | coarse map of the dug ground: `digOut`, `richAt`, `darkUnder`, `ironLeft`, `dugAt`, `dug.version`, text form | shared contract, pure |
| `fx/gather-feel.ts` | everything seen and heard: listens to the events, changes no amount | feel |
| `fx/grains.ts` | specks in flight, one instanced mesh, `fly()` with goals that may move; drawn only while some fly | feel |
| `actors/bolt-load.ts` | the tray that folds out of his pack, the heap, ten small lamps; `load` says what it shows | feel |
| `world/intake.ts` | three hatches on the hull and a sight glass beside each (`gaugeIntake`, by `iron.given`, full after `IRON_FEEL.gauge` full backs), `openIntake(x, z)` the nearest; `intakeFrom(x, z)` where it is, also for the circle 「砂の入れ口」 | feel |
| `audio/gather.ts` | which note when (pure); the sounds are cues in `sfx.ts` | feel |
| `game/gather.ts`, `game/interact.ts`, `game/flow.ts` | rules, hint clock, reminder, saving; order of the action button; the phase | flow |
| `ui/amounts.ts`, `styles/gather.css`, `chapters/ch1/gather-text.ts` | the line of amounts, the words | flow |
| `game/ch1-save.ts` | `mendCh1()`: any old or damaged snapshot to one the game goes on from | flow |

**Events** (`onIron(name, fn)`): `scoop {x,z,got,full,first}`, `pourStart {whole}`, `pour {n,k}`, `pourEnd {n,all,first}`, `set` (amounts from a save or a restart: show, do not celebrate). `pour` (the object) and `kit` may be read each frame. A hand-in takes `IRON.pourSecs` for any amount, speeds up, moves whole grains only, and stops where he lets go.

**Digging.** Dark sand gives `kit.scoop` grains times the share of untouched cells under the hand, `IRON.layers` times a place; holding on digs on, and with the button still down he digs again wherever he strolls over more (`press.down` in `interact.ts`; never in pale sand). Beside the ship he digs down to `IRON.askR` if dark sand lies under his hand; nearer by, and on pale sand from `giveR`, the button is for her. A scoop let go after half its time still comes up, and the shortest press on the hand-in pours for `IRON.pourLeast`. Scoops nearer than `FX.digHoleApart` share one hole mark. A dig in dark sand is never a miss (`G.farDigs`, `onDigFar`). In puzzle 1 it gives nothing.

**Hint clock.** `S.held` (and `S.heldM` after the match) is taken off in `hintEl`/`hintAfter`: the time he digs dark sand or hands in, with a moment of grace, 120 s a puzzle at most. A hint that compares the plain elapsed time takes off `S.held` itself.

**Save.** `ch1.gather/held/heldM`; `ext.iron` with its own `v`; the ground in `lw-ground-v1`, known by `iron.id`, written only at the end of a hand-in and on leaving the page, after the save itself. When the storage is full the ground is given up first (`registerAside` in `game/save.ts`, whose callback marks it unsaved again). On the title screen only the settings are written, over the save as it lies there now, so a second tab left open takes nothing back; two tabs that both play still overwrite each other. A save from before has `iron.old` = parts already fitted, for the grant of step 6. An older build reads a gathering save as the start of the next puzzle.

**What is said and shown.** For `GATHER.calm` seconds, or until he moves or presses, nothing at all (`gather.calm`: no goal, no words, no circle, the button 「…」), and he is seen from farther off (`GATHER.first`); the view comes closer as he walks. Where there is no movie the picture comes out of the dark. Until the first hand-in the words over his head name dark sand under his hand. Until he has dug some, his sight names one place in the dark sand 「鉄」 (`world/iron-ahead.ts` picks it: beside him on the picture, not behind the ship, and where he can dig when he walks straight up to it; a dig that finds nothing brings it back, `lookAgain`; the grains stand up from two metres off; `firstLook()` there turns the first view so that such a place is in it wherever he stood). Until the first hand-in (it stays), and whenever his back is full, it names where the sand goes in (`intakeFrom()` in `world/intake.ts`: the hatch that will open for him, so circle, stream and the ship's answer are one place; none while it faces away from the camera). With a full back the ship's mark on the compass is lit as well, at the edge when she is behind him (`shipMark.home`). All only between puzzles: in a puzzle they would look like a clue, or push. After 60 s without a hold her windows rise and she calls him with words she already has (`gather-text.ts`, `CALLS`), once in a gathering time; after that only the windows, every 3 minutes. For `GATHER.afterGive` after a hand-in she is not to be asked: he looks up at her first, and tapping on is not taken for the question.

**How it feels** (`IRON_FEEL` in `config/tuning.ts`). What is seen trails the amounts by the flight of the specks: `inTray()` is `iron.back` less what is still in the air, and the ship answers when the last speck is in, not at `pourEnd`. A scoop: he throws it over his shoulder (`heaved()` in `bolt-anim.ts`), specks go by way of his hand, the heap grows, each lamp has the next note of the scale, the tenth is `trayFull`. A scoop without room runs off the heap, softly: nothing scolds. A hand-in: he turns, tips the tray, the hatch opens, `pourRun()` climbs to E5, the hum resolves on D, her windows rise (`callOut`), he looks up. The throat of the hatch glows (`IntakeGlow`, the disc itself, nothing over the paint) and stays open a moment before the lid closes. The amounts stand larger and say what has just gone over. Let go: the hatch closes, no hum. With reduced motion a third of the specks fly, and nothing trembles or breathes. The tray is hidden in the movies, the opening and the test fire, where he has no gear. `set` snaps all of it.

**Dug ground.** `showDug()` uploads the map when `dug.version` changed; the soil loses its iron down to `STAIN`, lies a little lower, and is hidden with `uLanded` for the memory photos. Whoever takes the soil's colour asks `ironNow()`, not `ironAt()`. `turnSoil()` clears the prints where he digs.

**Debug.** `gather()`, `toGather(k)`, `askMira()`, `toIron(from)`, `giveIron(n)`, `scoop(x, z)`, `dug(x, z)`, `ironLeft(x, z)`, `quietFor(s)`; `feel()`, `intake(x, z)`. `npm run audio:check` has a scene `gather`. e2e scripts go from 「続ける」 to the next puzzle through `tests/e2e/gather-helper.mjs`; `tests/e2e/gather.mjs` plays the gathering itself, `gather-reload.mjs` leaves the page in every state of it and goes on, and `budget.mjs` fills every hole and print the plain keeps and fails over 300,000 triangles or 120 calls on a phone, `run-all.mjs` goes through the chapter without a grain, or with `LW_GATHER=1` gathering before and in every puzzle from the second on.

## The workbench, throwing and raking

Step 3 of `docs/design/gathering.md`. Nothing in the game needs it either. A frame is laid first and plays with placeholders; two sides build on it at the same time and meet only in the shared files.

**Who owns what.**

| Side | Files |
|---|---|
| shared (change only by agreement) | `config/tools.ts`, `game/tools.ts`, `game/iron.ts`, `game/bench-reminder.ts`, `game/gather.ts`, `game/interact.ts`, `world/iron-dug.ts`, `world/cell-map.ts`, `ui/touch-buttons.ts`, `ui/menu.ts`, `ui/hud.ts`, `input/input.ts`, `main.ts`, `debug/tool-hooks.ts`, `chapters/ch1/gather-text.ts` (each side its own words) |
| bench | `game/bench.ts`, `world/bench.ts`, `fx/bench-work.ts`, `ui/bench-menu.ts`, `ui/bench-remind.ts`, `styles/bench.css`, `config/bench.ts`, `audio/bench.ts`, `core/hardware.ts`, the circle `bench` in `story/sight-things.ts`, and what Bolt wears for each level (`actors/bolt-gear.ts`, `actors/bolt-load.ts`), its sounds |
| throwing and raking | `game/throwing.ts`, `game/raking.ts`, `config/throwing.ts`, the balls, the rake behind him, the combed lines in the soil (`world/terrain/iron-map.ts`, `mesh-material.ts`), turning while he aims, their sounds |

**Data and rules (pure).** `TOOLS` in `config/tools.ts` holds each level as `{ price, v, ch, part, made? }`; only this file knows prices and values. `ready: false` marks a line whose effect is not in the game yet (legs, teeth, aim, auto: steps 4 and 5): the bench never speaks of it. `game/tools.ts`: `offers()` is the page (`can`, `short` with `missing`, `later` without a price, `max`), `make(id)` buys, `benchStage()` is `none`, `wreck` (after the first part), `ready` (12 grains handed in altogether), `up`. Where the story stands is `story.now()`. Values are never read from the levels: `make`, a load and a reset write them into `kit` of `game/iron.ts`, and every system reads `kit` when it needs it.

**Events.** `onTools`: `up`, `open {first}`, `close`, `made {id,lv,price,first}`, `set`. New in `onIron`: `comb {x,z,n,first}`, `toss {n}`, `land {n,extra,first}`, `back {n}`. `set` always means: show it, do not celebrate.

**Grains in the air.** `toss()` takes all of his back and returns the ball's grains, `land(n, extra)` puts them into the ship, `pickUp(n)` back onto his back as far as there is room. Until then they are in `iron.out`; a save made meanwhile gives them to the ship when it is loaded, so none is lost. `iron.hits` counts the balls that went in (the first one always does).

**The ground.** `rakeOut(x0, z0, x1, z1, width, layers, draw, most)` takes the dark sand on the way and returns square metres; cells on the way are taken once, however short the steps are. With `draw` it also keeps, for each cell, that it was combed and which way (`combedAt`, `eachCombed`). That map is for a save: the fine lines are drawn from where he walks and live as long as the page. `dug.loads` changes when the whole ground is another one, and drawn lines must begin anew.

**The action button by the ship** (`findInteract()`): the part in his arms, the workbench, the sand on his back, Mira. A hold that has begun goes on. While the page is open there is only handing in (its button calls `actDown`/`actUp`), while he aims there is nothing. Each side adds its question to `occupied` (he is busy: hint clock, her calls and the reminder wait) or `absorbed` (only the hint clock waits), and what makes him stand although the stick is pushed (the open page, a throw he aims) to `standStill` (`input/controls.ts`). In puzzle 2 the signal rests while he is at the bench (`atBench()`, class `rests`).

**Throwing and the view.** Once he may gather and has had iron (`canThrow()`), 「投げる」 stands where 「視点」 was and the view is a row in the pause menu; where nothing is gathered it is 「視点」 again. On a PC R throws, F stays the view, and the line of keys names R.

**Leading him.** Until the first tool is made `leadStep()` gives one line under the goal (`dig`, `bring`, `raise`, `open`), and the circle on the bench stays. After that nothing says what to make. `stepReminder()` is the clock of the faint 「作業台で強化する」: 90 s of gathering time with the bench closed and something within reach, 6 s long, then every 3 minutes; it begins anew when the bench opens or nothing can be made, and does not run before the first tool. Puzzles, movies and pauses are not counted, and it steps back for her lines.

**The bench.** Its pieces are the ship's torn skin and a broken landing leg. They lie in a heap beside her from the start (never in her memories, and nothing speaks of it before the first part is fitted). `world/bench.ts` is one mesh whose pieces each know two places, in the heap and in the bench; `assemble(n)` leads them from the one to the other. `onTools('up')`: `game/bench.ts` walks him to his place (`BENCH_FEEL.stand`), turns the view to the side (`cineShot`) and `fx/bench-work.ts` lets him hammer. The first time the page then opens by itself, later only when he opens it. `bench.open` holds from the first step to the bench until he is free again, `bench.page` only while the page is up. Between the viewer and Bolt the bench is thinned out dot by dot.

**Making a tool.** The level counts from the paying on; what is seen comes after: a job in `fx/bench-work.ts` (blows, the piece hops onto him, `wear()`, a snap, he shows it and is pleased). Several bought at once are made one after another, faster. Closing the page, or a tap beside the cards, finishes everything at once. The runs of blows (`audio/bench.ts`) have five or more: two knocks alone belong to the story, and `tests/unit/bench.test.ts` keeps it so.

**What he wears.** `wear(id, snap)` puts on the level he has; `worn` is what is seen. The basket is the tray grown (`setBasket`); width and pull sit at the foot of his pack (`HITCH`: where a rod may be hooked in), throwing on his right forearm. In the opening, the movies and the test fire he goes without. `B.pack` and `B.haul` change his gait (`bolt-anim.ts`): the rake makes him lean, a full basket bends and sways him; his speed is the same.

**Save.** `ext.tools` `{ v, lv, up, visits }`, absent until there is something to keep, read before `ext.iron` because the basket limits the back. `lw-ground-v1` has `comb` beside `map`. A save without them simply has no tools; whoever has a tool has a bench. Saved at once when the bench rises and when a level is made.

**Not in her memories.** What stands by the ship only since she came down goes into `sinceLanding` (`terrain/iron-map.ts`).

**Debug.** `tools()`, `giveShip(n)`, `toBench()`, `raiseBench()`, `openBench(on)`, `make(id)`, `setTools({ id: lv })`, `throwNow()`, `rakeTo(x, z)`, `remindIn(s)`; `drawn()` tells what each mesh costs in one frame. `tests/e2e/bench.mjs` plays all of it (`LW_PC=1` with keys, `LW_W`, `LW_H`, `LW_SHOTS`).

**Room on a phone.** The plain is drawn in blocks, only those in view (`terrain/mesh.ts`). `limitCasters()` takes steps of `[triangles, distance]`; the first also holds for a mesh whose middle is behind the camera. Stones that look as small as a pebble are drawn as one, and gravel finer than a pixel is left out (`props.ts`).

What the two sides may add on a phone, shadow included, so that both fit together (the frame costs at worst 261,000 triangles and, in the test fire, 112 calls without the bench):

| | Triangles | Calls |
|---|---|---|
| bench (also seen in the test fire) | 9,000 | 4 |
| what Bolt wears (hidden in the test fire, as the tray is) | 9,000 | 5 |
| rake and its lines | 7,000 | 4 |
| balls and what flies with them | 5,000 | 4 |

## Reasons for the light (puzzles 1 to 3)

Nothing glows by itself over an answer. What Bolt notices there (`notice.at`) is said once in three ways that belong together: he turns his head, near by his eye light lies on it (only if the land leaves it a clear way, and weakly in sunlight), and his sight frames it with a circle and a word (`story/sight-things.ts`, `noticed`). The work lamp, if a hint had turned it, goes back to rest at the match.

- **1, the pump.** It bounced three times: three dark scars (`PUMP_SCARS`) lie on the photo's line from the start. Rows of scars like them lie elsewhere (`OTHER_SCARS`) and the pipe is hidden until the photo matches, so a scar alone tells nothing. At the match the pump is put into the nearest scar that is not under his feet, its pipe comes out of the sand, and Bolt's eyes find it: `notice.at` (`actors/bolt.ts`) turns his head and puts his eye light on it, up to 30 m, as long as it is before him.
- **2, the antenna.** The ship's windows rise once at the start (`callOut()` in `mira-lights.ts`): she calls, and the signal is the answer. The call waits until the dark the movie closed into has gone (`veilNow()`). The view begins on them and comes round to the old starting view after 1.5 s, unless the player has set off or looked round himself; with reduced motion it is the old view at once.
- **3, the core.** At the match the ship calls again; 1.5 s later the core's screen answers, two beats every 3 s and a glow between (`replyLevel`). The glow keeps a least size on the picture from afar. The sound `reply` is softer each time and steps back while he rests.
- **4, the igniter.** After the match it clicks and throws sparks; the view comes a little aside, because Bolt would stand before them, and the sparks get the circle (`sparkAt` in `p4-words.ts`).
- Debug: `__lw.pipe()`, `__lw.noticed()`, `__lw.reply()`.

## Who is speaking

A new player must see that the rocket speaks. The spec is `docs/design/mira-voice-staging.md`.

- **One signal** (`story/speech.ts`, pure). Every line, wherever it is typed (`ui/text.ts`: `miraLine`, `say`, `typeInto`, `showSub`), is wrapped in `speechBegin(who)` / `speechEnd()`, with `speechTick()` for each sounding character. `main.ts` steps it once a frame. `speech.level` (0..1) is the light of Mira's voice: it never rises more than twice in a second, and is 0 within 0.7 s after a line. `speech.place` (`near`, `far` from 25 m, `edge` in the last 10 m of the radio's reach) is fixed when a line begins. New things that react to her voice read this object, never the DOM or the audio.
- **Speakers**: `mira`; `ship`, the rocket's alarm before she woke (grey, no tag, one pitch, no light); `yui` from chapter 2 on. Pass `{ who, hesitate }` as a line's options.
- **The windows** (`world/mira-lights.ts`, numbers in `MIRA_LIGHT`): 3, 6, 9, then 12 are lit (`3 * (G.mlv + 1)`). A scene chooses its own with `lightWindows(list)`, lifts them with `swellWindows()`, holds the rest of the picture back with `dimWorld()`, and ends with `resetWindows()`. Four draw calls, no light, no shadow.
- **The first word** (`story/first-word.ts`): the opening shows it in full. A player who skipped the opening gets the same shot, as long as her line stands (7 s at most), at the first talk in puzzle 1 (`S.metRocket`; `talkHooks.stage` in `game/interact.ts`). `shipView()` shows the ship again for the two lines after the title and behind the lines in which she says her name (`Reward.view`: the screen stays open while the lines type and darkens for the title). `camera/rig.ts releaseCine()` eases from such a shot to the camera behind Bolt. The game stays in phase `play` meanwhile, and any input ends the shot.
- **Names** (`game/names.ts`): 「ロケット」 until she has said her name at the end of puzzle 1, then 「ミラ　ロケットのAI」, and 「ミラ」 from puzzle 3 on. Use `rocketName()` for labels and never write ミラ in a chapter-1 text that can be seen before.
- **The subtitle** (`#sub`): `textContent` is only what has been typed. The name tag, the arcs of the radio and the room for the rest of the line are pseudo-elements fed by `data-tag`, `data-range` and `data-rest`; `data-who` is there as long as the line stands. A line stands low (class `low`), clear of Bolt, and does not move while it is on the screen. On a phone the hint waits until the line has gone; a line of three rows is cut at a 「。」.
- **Elsewhere**: the rocket's mark on the compass glows and stays at the strip's end when the ship is out of view (in a scripted shot the strip follows the picture, not Bolt's camera); Bolt turns his head to the ship; far away the ship's halo is the brightest thing that moves, and his antenna tip answers faintly.
- Hooks: `__lw.mira()`, `sayNow(text, speed?, options?)`, `windows(list, level?, hold?)`, `hold()`, `shipShot()`, `fastText(on)`. Tests with reduced motion call `fastText(true)` after every page load: players are always given time to read, so chapter 1 would otherwise take much longer.

## Sound

Rules (the owner asked for silence as the ground, a calm piano, round sounds, something to play before sleep):

- Nothing sounds all the time; with no cue and no phrase the output is exact digital zero.
- Every pitched cue is in D major pentatonic at A4 = 440, so it blends with the piano whatever is playing. No raw square or saw, no attack under 4 ms, hardly anything above 2.5 kHz, nothing essential only below 200 Hz.
- Loudness at the default volume (short-term LUFS): music -32 to -26, Mira about -30, steps and small cues below -32, the crash and the test fire at most -20, true peak under -6 dBFS. `npm run audio:check <folder>` renders a walk through chapter 1, the opening, the near and the radio voice, the dark sand and the answering core, the two movies, and the test fire through the real code and prints these numbers.

**Signal path** (`mixer.ts`, drawn at its top): music, world, cue and voice inputs, one shared dark reverb (one impulse cut into four convolvers, so that handing it over never blocks for long), music / sfx / master volume, a limiter that normally does nothing. The world input closes while the game is paused; music and interface sounds go on, so the sliders can be judged. The context sleeps when muted or hidden and wakes on the next touch (iOS). Volume and mute are per device (`lw-volume`, `lw-muted`).

**Clear, not dry.** The owner asked for the ring to be reduced just a little, "less smearing". The room falls by 60 dB in 2.7 s (it was 3.4), answers after a clean 18 ms and has less low middle (`DECAY`, `PRE_DELAY`, `HAZE` in `mixer.ts`; its impulse is `ROOM_SECONDS`, 2.8 s); the sends are slightly lower, except the crash's (`ROOM` in `piano.ts`, `WET` and `FILL` in `sfx.ts`) and the dry levels slightly higher, so the loudness stayed. When the harmony changes, the old one is damped within about 0.8 s (`LEGATO` + `DAMP` in `score.ts`), and a syllable of Mira's has nearly gone when the next is sung (level factors in `voice.ts`). Last notes still ring to their natural end; do not shorten those.

**Cues** are entries of the `CUES` table in `sfx.ts`, rendered in idle time to 24 kHz buffers from `synth.ts`. **Voices**: one sung vowel per kana (`voice.ts`); `blip(ch, level, who, next)` needs the next character for the melody at the end of a sentence. `ship` is Mira's timbre on one note (`range` of one pitch, no melody at the end of a sentence), the alarm of the opening. A line spoken `far` or at the `edge` takes the `radio` lane (420-2400 Hz, hardly any room, made up to about the loudness of the near voice) after one soft `radioClick()`; `edge` adds the crackle. Mira's levels 0-3 go from broken to whole; `prepareVoice()` (called by `follow.ts`) makes the syllables of her present and next level in idle time; `yui` is ready for chapter 2.

**Music** (`music/`): `phrases.ts` is the composition as text (notation in `score.ts`), `scheduler.ts` decides when a phrase rises out of the silence (seeded, pure), `piano.ts` plays sixteen recorded notes, `where.ts` turns positions and the sun into place and time. `scene.ts` runs every frame, also in the pause menu. It ducks the music 5 dB while Mira's voice is heard (`voiceSounding()`, not during her silent dots), and no phrase starts while her line stands. In the opening, in cutscenes and while a reward is typed the music plays only composed cues, `cueMusic(name)`; a cue fades out whatever plays, so fire at most one per moment:

| Cue | Moment | Called from |
| --- | --- | --- |
| `earth`, then `title` | Bolt turns to the Earth; the title card. The title's chord grows out of the first | `story/opening.ts` |
| `match` | a clue fits; the piano answers the chime | `puzzles/common.ts` matchChime |
| `found` | a part is dug up; after the two notes of `cue('found')` | `game/interact.ts` |
| `installed` 1-4 | a part goes in | `game/flow.ts` finishInstall |
| `reward` 1-4 | Mira has said her lines: her motif, one note longer with every part | `game/flow.ts` reward |
| `fire` | from the countdown; opens with the flame, comes home with Bolt's hop | `story/test-fire.ts` |
| `reward` | Mira's lines are said and what came back is shown | `game/flow.ts` reward |
| `end` | the end card | `game/flow.ts` endCard |

`hushMusic()` and `hush()` stop everything on an opening skip and a restart.

**Repeating puzzle signals** (puzzle 1's ping, puzzle 2's beep) must inform without becoming a metronome (`repeat.ts`, pure). The same note from the same side is softer each time (`sayAgain`); a new note, direction or kind is heard in full. After 6 s in which Bolt, the view and the controls have rested, only a soft reminder sounds every 5-6 s (`signalDue()` in `follow.ts`); the next step, hop, turn or key brings the signal back. It does not step back during a puzzle's first 20 s (`SIGNAL_INSIST`) or while a hint about it is on screen. What answers a player (digging, the signal, the waiting tick) must stay audible above 450 Hz: a phone speaker has nothing below.

**Hidden page:** nothing starts while the page is hidden (`live()` in `sfx.ts`), or it would all sound at once on return; the test fire stands still meanwhile (`seenDelay` in `story/timing.ts`).

## Short movies

Between the puzzles of chapter 1 the past is told in short movies (`docs/design/story.md`, section 6). `story/movies/` is content: one file each, with its words, and `index.ts` with the list (`id`, `after` which puzzle, title for the menu, one line for whoever skips). There are A 「灯りの部屋」 (`a-lamps.ts`) and B 「あと3日」 (`b-three-days.ts`); C waits for the ship with the two names. `main.ts` calls `initMovies()`, which fills `flow.betweenHooks` and `menuHooks.memories / recall`; systems know no movie.

- **When.** 「続ける」 on a reward plays the movie of that puzzle unless it is in `seen`, then starts the next puzzle. A page closed in the middle comes back to the reward (`rw`), and 「続ける」 plays the movie from its start. Chapter 1's resume takes `seen` and `ext.seqStarted` from the save (`save.ts applyParts`). A save already past a movie never plays it by itself; the menu offers it.
- **Skipping**: hold 1 s, offered 3 s in, or at once for one that was begun or is watched again. The movie's one line then stands over the goal for `MOVIE.recap` seconds.
- **「思い出を見る」** (pause menu in play, and the end card; every movie seen or gone past) runs it with `again: true`. The game is saved just before and not during it (`ch1`'s and `tau`'s `save()` answer undefined), the puzzle stands still behind it (`flow.updatePuzzle`), a line that waits or was cut goes on after it (`mline.wait`), and Bolt, camera, voice, sun, hint, phase and the puzzle's clock (in `playNow()` time) are given back.
- **Never a blocked story**: `play()` in `index.ts` never rejects; whatever happens, it puts the Moon, Bolt, windows and sounds back.
- **Sets.** `stage.now` replaces the Moon by a set with its own scene, lights, camera and `Look` (exposure, bloom, amber); `drawNow()` draws one or the other, never both. `world/cabin.ts` is the set: twelve lamps are one mesh lit through a small data texture (`lightLamps`), one shadow-casting key light plus soft fill, the wall screen (`write`), stars turning behind the porthole (`spin`), and `showProps()` for what stands there now or then. There is one Bolt: `putBolt()` moves him into the set and `returnBolt()` back.
- **Reduced motion**: shots cut, the camera, the shake and the ring stand still, the stars turn in stills; no time is shortened (`q.hold`).
- A hidden page pauses a movie. Everything runs on the game's frames, so the pause menu holds it too. Phones have a faint pause button for it at the top left (`.mv-pause`).
- As built against the storyboard: A lasts about 17 s (13 in the storyboard) and B about 45 s (35), because every line keeps its full reading time; the lamps go out in one look from below that holds the ring of lamps, Bolt and the porthole; Bolt takes the grip by himself after about 1.5 s if nobody holds. The lower bar of a memory is about 17 % high and carries the words and the offer. The knock is also seen: a thin ring on the wall and one dip of the lamps.
- `world/dish.ts` cuts the dish off the mast of the present model; a model with the empties `Repair_2_Dish` (+Z is the dish's axis) and `Repair_2_Aim` is used as it is.
- Debug: `__lw.movie()`, `__lw.recall(id)`, `__lw.pack()`. `tests/e2e/movies.mjs` plays, presses, reloads in the middle, skips (also in the middle of a line), watches again, closes the page in one watched again, starts one from the end card, opens a save already past them, and goes without the cabin.

## Models and textures

- `assets/manifest.ts` lists the first pack, what the start needs; `boot.ts` loads all of it before `main.ts` is imported, so `getModel`, `getTexture` and `getNode` (`core/models.ts`) are synchronous everywhere else.
- **Later packs** are listed in `assets/packs.ts` (now: `cabin`) and handled by `core/packs.ts`. They are fetched `PACK.startAfter` seconds into play (at once on a reward screen), tried again after a failure or `PACK.stalled` seconds without an answer, and made ready in small steps while Bolt stands still: `onPack(name, () => steps)`. A movie calls `await needPack(name, PACK.late, …)` behind the dark; if the pack is not there in time the answer is false and the movie tells itself in words. A new pack needs a line in `packs.ts`, the same name in `packs-none.ts`, a name in `core/models.ts`, and an `onPack`.
- **The single file holds only the first pack**: `vite.single.config.ts` puts `packs-none.ts` in the place of `packs.ts`. Its movies keep their words, sounds and shots on the Moon; the shots in the cabin are words in the dark.
- The normal build may lie in any folder: the addresses of its own files are relative. The one thing from elsewhere is the web fonts in `index.html` (Google Fonts); a page policy that allows only the same origin refuses them, and the game goes on with the device's own fonts.
- The single-file build inlines every file as a data URL. Loading must therefore never use `fetch` on `data:` or `blob:` URLs, and there is no KTX2, Draco or meshopt.
- The models and textures of the first pack must stay under 10 MB, the sounds under 800 KB, and `dist-single/index.html` under 15,900,000 bytes. Everything in it is generated by `art/build.mjs`, `art/game_earth.py` and `art/audio/piano.py`; sources and licences are in `docs/art/CREDITS.md`.

## Deliberate changes from the prototype

- The page is a normal web app (`index.html` + modules), not an artifact fragment.
- Saving: progress autosaves to `localStorage` (`lw-save-v1`) after each repair, at each puzzle start, at the end card and on leaving the page (the prototype only kept state across hot reloads). With a save, the cold screen offers 「▶　つづきから」 and 「はじめから」 instead of the single 「▶　はじめる」. A save made between a repair and its 「続ける」 shows that reward again on continue.
- Look: chapter 1's visuals follow the approved pilot, not the prototype (models, ground, light, grading, bloom, Bolt's movement). Unchanged are the ground's height, places, colliders, the Earth and the sun's path, the rabbit rock's outline and what the wall rock hides, and all timings.
- Sound: made anew (see "Sound"); neither the prototype's nor the pilot's. The motor whine, the pad and the beeps are gone; what the sounds tell in puzzles is the same, except that the two repeating signals soften while they repeat themselves and step back to a soft reminder while the player rests.
- The rocket is seen to speak (see "Who is speaking"): lit windows, a name tag, a dark band behind the subtitle, a shot of the ship at the first word (the opening is about a second longer), the radio voice. Until she names herself the texts say ロケット instead of ミラ. After the title the ship is shown again for her two lines (it was Bolt from the front), and the reward of puzzle 1 shows her while she says her name.
- Mira's lines wait for each other instead of being dropped, stay longer and can be read again; prompts stand above Bolt's head without a box, hints are one line under the compass or, on a phone, under the goal; the lamp's hint no longer lights the answer (see "Words and circles in play").
- The title stands in the upper sky and the whole Earth hangs clear below it.
- Short movies follow the rewards of puzzles 1 and 2 (see "Short movies"); the prototype went straight on. From puzzle 3 on the mended antenna looks at the Earth.
- Reduced motion never shortens the time to read a line. The prototype showed chapter 1's lines for 60 ms under the system's setting.
- The light columns and twinkles over the answers of puzzles 1 and 3 are gone; the signs have reasons in the world (see "Reasons for the light"). After the match the pump lies in the nearest of three scars, within its dig radius of the usual place (it was put on the photo's line beside him; matched from the far ends of the line it is up to about 9 m away). Digging before the match, and every tolerance, is as before.
- Volume: a speaker button and a slider on the PC screen (M mutes), sliders for the whole, music and effects in the pause menu.
- Footprints: one print where each boot is planted (`boltHooks.onStep`), instead of a pair at fixed distances.
- Repairs show: each installed part stays visible on the rocket (`setRepaired` in `world/rocket.ts`, called by `game/flow.ts` on install, reset and restore).
- Puzzle 3: `S.waiting` is cleared once the shadow has matched or the core is found (and on puzzle 4's start). In the prototype, holding Q (or 「待つ」) through the match or the dig left it true for good, so Bolt could no longer move or jump (a soft lock); `tests/e2e/p3-wait-lock.mjs` covers it.
- On touch screens, 「オープニングを飛ばす」 (`#skip`) sits at the bottom centre (`#stage.touchui #skip` in `styles/main.css`) instead of the bottom right. In the prototype it covered the 「叩く」 button on a landscape phone, so following the opening's prompt 「「叩く」で、パネルを叩く」 skipped the rest of the opening. Awaiting the owner's confirmation; `tests/e2e/mobile.mjs` checks that a tap on 「叩く」 whacks the panel.
- The built CSS lists `-webkit-backdrop-filter` before `backdrop-filter` (the minifier keeps only the last of the pair, and Chromium ignores the prefixed one).

## Bolt's sight

The owner asked for the start to look like "the UI of a robot's sight". `ui/robot-view.ts` draws it on one light canvas over the picture (`#lids`' layer), once per frame from play time. It is the sight of a small, gentle, much-repaired robot: thin lines in his light blue, amber only for the rocket and Mira, few words, no red, no data. It has no words of its own; they are in `story/bolt-sight.ts`.

- `wake(check?)`: from black, his two eye shapes open and grow into the picture, the lens hunts (a CSS blur on the canvas, over after 3.3 s), and the self-check runs if given. A level line follows the real camera pitch by itself.
- `sleep(ms)`: the reverse, left eye first; black until `wake()` or `off()`. For M6 and M7 (not used yet; look at it with `__lw.robotSleep()`, `robotWake()`, `robotOff()`).
- `show()` brings the sight up without opening the eyes; `frame(target | null)` moves the one frame to something in the world; `after(ms, fn)` runs in play time and is dropped when the sight ends.
- `leave(ms)` with `pullOut(ms)`: the edge of the sight closes into two eyes that his head rises to meet. `fade(ms)` just fades, `off()` is at once.

## Words and circles in play

From step 1 of `docs/design/gathering.md`. Nothing Mira says may be lost, and nothing written may lie on Bolt or press on the picture.

- **Lines wait** (`ui/text.ts`, `ui/line-queue.ts`). `miraLine(text, speed, o)` and `miraSay(lines, speed, o)` put lines in one queue and resolve when they have gone. `o.now`: a reaction; the line on the screen gives way and is said again afterwards, unless it had stood whole for `TEXT.heard`. `o.brief`: an answer to what Bolt did just then; it is not said late and never again. A line belongs to its moment (`S.p`, `matched`, `found`, `heard`): when that has passed, it is given up. `dropLines()` empties the queue (a new scene, an installed part, a restart). `mayAnswer()` tells a puzzle whether a reply would cut off a line nobody has read. While a movie from the menu runs (`mline.wait`) the queue stands still. `goOn()`: pressing for her while a whole line stands goes on from it.
- **How long.** In play a line stands `TEXT.readBase + readChar` per character in all, at least `TEXT.linger` (3 s) after it is typed. `o.beat` (the test fire, and story lines of `ui/mira-voice.ts`): the old 1.9 s, longer only for a long line. With reduced motion a line shows whole at once and stands for the same whole time.
- **「ミラのことば」** (`ui/words.ts`, `ui/menu.ts`): the last `WORDS.keep` lines that stood whole, also from the opening and the reward screens, newest first, each once. Saved as the extension `words`, given back when a game goes on, empty in a new game. Until she has said her name the button reads 「ロケットのことば」. The ship's alarm and Yui are not in it.
- **The words above his head** (`ui/overhead.ts`): `#prompt` (and a `#cue` while Bolt is on the picture) is moved every frame to the upper middle, a little over his head. `overHead()` returns null when there is no room (he hops), and the words wait. On a low screen they stand inside the open arc of puzzle 2's signal. `#ring` is the thin line under them that fills while the button is held. `showHint` and `toast` are one line under the compass (on a low screen: under the goal, above the buttons), one at a time.
- **Circles** (`ui/sight.ts`): a system that knows no content. `story/sight-things.ts` lists what Bolt knows as `SightThing { id, name, at, r, near, far, stays?, through? }`, most important first; `at()` returns null while it is not there. **To add one (workbench, port, ball, first iron): add an entry.** Never list a part that has not been found; what a solved puzzle has shown him (`notice.at`: the pump's pipe, the answering core) gets its circle through the one entry `noticed`. `sightHooks.busy()` says when the puzzle answers. A circle comes after 0.35 s in full view, leaves after 4 s, comes back when the thing was out of view for 7 s; at most two; never on Bolt, the panels, the subtitle or the words above his head. It is SVG over the picture: no draw calls.
- **A direction** (`through`) never gives way to Bolt: `slideUp()` moves its circle over his head, over or beside the words there, and smaller if a panel leaves little room (`stays` lets it lie on the compass). `view.ts` keeps two boxes of Bolt, body and antenna; `__lw.boltOut()` measures them against the model.
- **The last hint** (`puzzles/last-hint.ts`, from `S.hintLv`, so it holds over a reload): `lampAt()` is what the work lamp's head is turned to, `lastHintAt()` the place whose direction Bolt marks, only at the very last hint. `aimLamp()` puts the lamp's own light out meanwhile (intensity 0; the number of lights stays the same).
- Debug: `__lw.sight()`, `sightState()` (why a thing has no circle), `headWords()`, `words()`, `lampAt()`, `lampLight()`, `lastHint()`. Checked by `tests/e2e/words-sight.mjs`, `tests/unit/line-queue.test.ts` and `sight.test.ts`.

## Chapter 2 systems

The binding design is `docs/design/chapter2.md`. Systems added for chapter 2 are described here, one block per work package, each written by the package that owns it. Debug hooks for tests are registered with `addHooks()` from `src/debug/hooks.ts` (merged into `window.__lw` at boot) rather than added to `main.ts`.

### World, terrain, comms and light data (WP-A)

#### WP-A1: world shape, light and comms data

Chapter 1's ground is untouched: `heightCh1` (the prototype's shapes, looked up through the 32 m hash) is bit-identical to `heightCh1Ref` (the prototype loop), and every chapter-2 feature has zero effect outside its bounds, the nearest one 74 m from the rocket (`tests/unit/ch2-terrain.test.ts`, `world-parity.test.ts`).

**Coordinates.** World x is east and z is minus north. `Wp(x, n)` (`world/macro.ts`) turns a map point (n north) into world `{x, z}`; the crater's local frame `F = frame(-25, -262)` gives `F.L(u, v)` (u east, v north of the crater centre) and `F.toLocal`. Azimuth 0 is north, clockwise (`azOfXZ`). The crater floor is y = -13 (`fy(a)` = floor + a).

**Ground.** `heightAt(x, z)` = `heightCh1(x, z)`, then every feature whose bounds touch the point's 32 m cell, in the order the area lists them: `h = f.apply(x, z, h)`. A feature is `{ id, bounds: Circle[], apply }` (`world/terrain/features.ts`) and must leave `h` exactly unchanged outside its bounds circles. To add terrain:

1. Add a spec to the area's `features` list in `areas/<area>.ts` (a `FeatureSpec`: `kind` plus that kind's spec; `compileFeature` in `world/macro.ts` builds it). New kinds go in `features.ts` with a case in `compileFeature`.
2. Run `npm run bake` after any feature change, anywhere: the baked horizons look 700 m out (`tests/unit/ch2-bake.test.ts` fails with "run `npm run bake`" otherwise).
3. Run `npx vitest run tests/unit/ch2-*.test.ts` (zero effect outside bounds, chapter-1 heights, the section-10 tests).

The valley is a Catmull-Rom centre line through stations (floor half-width, wall heights each side), carried on straight past both ends. Its arc length `s` is a weighted mean over the nearby segments (`smoothQuery`), so inside bends, past the bend radius, the ground does not jump where the nearest point switches branches. Caps (`relayView`, `eastNotch`, `earthView`) and the `sunSlot` only ever lower the ground, to a sloping ceiling along an authored sight line.

**Baked light** (`tools/bake.mjs` → `tools/bake-terrain.ts` → `bakeAll` in `world/terrain/bake-compute.ts`). For each bake box in the area (`BAKE_BOXES`) at chapter 2's fixed `CH2.tau`: the horizon (16 azimuth bins, 0.25 deg steps, 2 m grid), sun visibility and Earth visibility (1 m), the view factor `w` (1 m, 0.001 steps), and the thermal view factor `wT` on a polar grid round the pit (72 directions × 129 rings of 0.5 m; a running maximum outward, arc-smoothed, so the temperature never drops moving away from the pit). The result is the generated `world/terrain/bake-data.ts` (base64, about 160 kB), loaded with a dynamic `import()` by `loadBake()` (a separate chunk in the normal build, inlined in the single-file build; no fetches). `BAKE_META.heightHash` is an FNV-1a hash of every input of the bake: all areas' feature specs (`bakeInputs()`, so a change outside the boxes counts too), the bake version, tau, and `heightAt` every 1 m inside the boxes (`HASH_STEP`); `ch2-bake.test.ts` fails when the terrain no longer matches the bake and checks that the hash sees a 0.6 m cap change, a far feature and 1 cm of ground. Readers (`world/terrain/bake.ts`): `horizonAt`, `sunVisAt(x, z, tau?)` (from the horizon bins, so the 2-5 timelapse works at any tau), `earthVisible`, `viewFactor`, `thermalViewFactor`; outside every box they answer "sun visible, Earth visible, 0". The slow references in `light.ts` are the tests' ground truth.

**Temperature** (`world/temperature.ts`): `readTemp(x, z, tau?, out?)` → `{ c, kind }`. -231 in chapter 1's permanent shadows (as chapter 1's readout). In the crater's shade: `-250 + 520 wT + 0.12 d` (d = m from the pit's centre), pit -2, clamped to -248..-205 (`THERMAL_CH2`). In other baked shade (the valley): -150 (日かげ). Everywhere else the prototype's sun formula.

**Line of sight** (`game/los.ts`): `losTest(ax, ay, az, bx, by, bz, out?, h?, step?, tol?)` samples the ground every 2 m along the line (never the end points) and is blocked where the ground is 0.3 m or more above it (`RELAY`). `LosCellCache` answers per 1 m cell for the 2-1 relay meter.

**Comms shapes** are data: `COMMS_ROCKET(r)`, `relay1Wedge(x, z, r, halfDeg, aim?)`, `relay2Disc(x, z, r)` and `relay2Valid(x, z, ground, rimAt)` in `areas/south.ts`, sizes in `COMMS`. `CommsShape` (`world/macro.ts`) is `{ shape: 'disc' | 'wedge', x, z, r, axisDeg?, halfDeg? }`, the same field names as the save's `comms` records, so CommsNet stores one as `{ id, ...shape }` (`game/save.ts CommsShapeSave`; tested in ch2-world). `relayTargets(ground)` gives the 2-1 beacon and valley pin.

**Walkability and the review fixes** (tests in `ch2-terrain.test.ts` and `ch2-world.test.ts`; 9 #11: ground steeper than 40 deg cannot be walked up, judged by the gradient of each 0.25 m cell). Where the ground departs from 3.2's table:

- The groove (`GROOVE`) is cut on into both walls (x -58 .. +2) so nothing walks round its ends; its two 30 deg exit slopes (trench `exits`) run along its north side up to the north floor, one at each end. A flood fill checks that every point of its bottom leads out and that the north floor never reaches the south floor, even dropping into the groove.
- The relay hill is 20 deg everywhere except toward the chapter-1 ruin W(0, -92) 24.1 m away: a 20 deg hill needs 24.7 m, so a directional cone (`KnobSpec.keepOut`: ground exact within 6 m, then up to 32 deg toward the hill, 6 deg away from it) takes over there. The crown rocks are made taller by exactly what the cone takes off under them (`HILL_CROWN`, computed every 1 m), so test 1 is unchanged. A 1.3 m chapter-1 crater under the north-east skirt, W(27, -85), keeps its own 35 deg walls (45 deg with the hill's slope on its hill side).
- The valley walls measure 9.4-19.5 m west and 4.5-12 m east against 3.2's 12-25 m (logged per 5 m of the centre line, minimums tested per stretch): the mouth-to-fork west side is a 3-5 m face and a 14 deg back slope (`bW`, `VALLEY_BACK_DEG`), and the shadow path's west cliff is cut down where the fork's evening sun passes over it (`sunSlot`, test 5); the east wall by the groove is cut under relay 1's sight line from the rim band (`relayView`).
- The stray stone stands in a bay cut into the west wall (`STRAY_BAY`, feature kind `cut`: lowers only) on a levelled floor (`STRAY_FLOOR`, slopes under 10 deg round its loops); every track sample is 40 deg or less. The stone is in the west cliff's shade at tau 0.73 (13 of the back track's last 26 m are lit; the out track's mouth-to-fork stretch is 20/20 lit and the shadow path 0/18).
- The east range (`areas/east.ts`, crest y 40 along x 250, beyond chapter 1's 440 m mesh) hides the tower's light from all 12 853 2 m points of the rocket's 128 m disc; the east notch's ceiling is 0.6 m under the line from L(0, 25) so the whole rim band (1 m grid) sees it.
- Mirror A's centre is the band plus its 2.0 m post (+17.29; Appendix D rounds to +17). The front ridge runs on to x -32 (test 1 from the west plain) and is 4 m wide.

**Debug.** `src/debug/world-hooks.ts` adds `__lw.tpLocal(u, v)`, `__lw.map(opts?)` (a PNG data URL from `src/debug/map.ts`: hillshade, shade, permanent shadow, comms areas, relay places, ice, platforms, colliders, tracks, anchors, grid, legend), and the test helpers `__lw.local`, `__lw.temp`, `__lw.light`, `__lw.los`, `__lw.bake`.

### Framework, movement and lighting (WP-B)

#### WP-B1: chapter framework, hints, pause menu, save v2, UI slots, sequencer

Chapter 1 still runs exactly as before from `game/flow.ts` (`PUZZLES`, `S.p`); everything below is either inert in chapter 1 or keeps chapter 1's numbers at its defaults.

**Chapters and puzzles** (`game/chapters.ts`, `game/puzzle.ts`). Content registers `registerChapter({ id, title, order: 'linear' | 'free', puzzles, begin(), resume(save), recap?(save), aim?, goal?(), hint?(), update?() })`. Puzzles are `ChapterPuzzle`s: `key`, `start?()`, `update?(rdt, now)`, `goal()`, `save?()`/`load?(data)`/`recap?()`, plus the shared extras `title`, `requires`, `checklist {label, sub}`, `widget {icon, mount(el), update?(rdt)}`, `anchor()`, `hints` (ladder), `progress()` (0..1), `seeables`. States are locked / active / solved: linear = each needs the one before, free = active as soon as all of `requires` are solved; `activate(key)` forces one (story gates). Puzzles report `progress(key)` (resets that hint clock, saves soon) and `solve(key)` (unlocks dependents, saves soon). `CH` holds the running chapter, states, play times and flags; `abilities` holds `{eye, headlight, thruster, retrace, ask}` (saved). Chapter 1's four puzzles got `key` (`c1-photo` … `c1-words`) and `title` (the end card's labels) only.

**Hand-off**: when the test fire's reward is dismissed and a chapter 2 is registered, `flow.handOff()` replaces the end card: the reward screen fades out over 0.6 s (T-1; at once with reduced motion) while `enterChapter(2)` runs `begin()`; chapter 1 stays "done" (`S.done`, so its interactions and `updatePuzzle` are inert), its snapshot and its four puzzles (all solved) are kept in the save, which is written as chapter 2 with no checkpoint (resume at T-1). With no chapter 2 registered the end card shows as before. Register the chapter object at boot (small); load the area's heavy parts inside `begin()`/`resume()`.

**Goal panel**: from chapter 2 on, `seqState.goal` (a playable shot) → the widget owner's `goal()` → the chapter's `goal()` → the first active puzzle's.

**Hint director** (`game/hints.ts`, pure). `registerHints(key, ladder, progress?, step, clock)` is done by the registry for active puzzles; a ladder is `{ lines: [s1, s2, s3], alt3?, marker?(): Vec3 | null, profile: 'normal' | 'short' }`, each line a string or `() => string`, with `{向き}` (8 sectors from Bolt's facing, words from `chapters/common/lines.ts`) and `{距離}` (under 6 m 「すぐそこ」, then 5 m / 10 m steps). `ask(key?)` (button, H, a checklist row) climbs 1 → 2 → 3, never down, re-says `alt3` after 3, ignores a second ask within 1.5 s and shows the step-3 pin through `hintOut.showPin(pos, 20)` (no-op until the AR-lines package wires it). `tickHints(dt, playing)` runs the automatic ladder on the play-time clock of the current target (widget owner, else the first active puzzle with hints): it stands still outside play, in a cinematic's shots, in the menu, while Mira speaks, and while `progress()` improved by 0.05 within 15 s. "Play" is `inPlay(phase, hidden, seqId, seqPlaying)`: phase play with the tab visible, and a cinematic's playable shot (`q.play`) counts, so R-5's ask button and short ladder run inside the R cinematic; the same gate drives the chapter's `update`, the ask button and the widget slot (the 5 s safe spots and the 15 s position save stay outside cinematics). When no active puzzle has a ladder, `ask()` gives the chapter's `hint()` answer if it has one; otherwise the ask button hides (`canAsk()`). From chapter 2 on, within 6.5 m of the rocket the action button reads 「ミラの声」 and asks Mira (7.1) unless the chapter offers a verb there (`hud.action.dflt`, routed in `input.ts actPress`). The idle nudge comes after 40 s without input, at most every 3 min, also at なし, and makes the ask button glow once. `hintState.talks` counts asks and automatic lines; 「ミラと話した回数」 = chapter 1's `S.hints` + `hintState.talks`. Chapter 1: `hintEl(el)` / `hintAfter(el, t0, secs)` scale its HINTS ladders by the setting (ふつう: unchanged, すぐ: ×0.5, なし: no automatic glow/lamp/line); its instructions and every feedback stay on the raw clock.

**MiraVoice** (`ui/mira-voice.ts`, pure queue; `ui/text.ts speakLine()` types it). `sayLine({ text, prio: 'story' | 'wrong' | 'hint' | 'gaze' | 'ambient', kind?, who?: 'mira' | 'yui', speed? })` resolves when said or dropped; `sayStory(lines, who?)`. Story first and never throttled; the same wrong-reply `kind` once per 8 s; gaze/ambient wait 12 s after any line, gaze dropped after 10 s queued, ambient after 30 s; `voice.crackle` (0..1, set by CommsNet) mixes noise glyphs into the typing. Chapter 1 keeps calling `miraLine`/`miraSay`; the queue waits for them. Yui types at 75 ms in warm white with an amber underline (`.sub.ch2-yui`). With reduced motion a line shows whole and then stays as long as the typed line would have been there (`text.ts lingerMs()`), in every chapter; only `__lw.fastText(true)` brings back chapter 1's 60 ms, for the tests.

**Pause and settings** (`game/state.ts`, `ui/menu.ts`). `setPaused(reason, on)` / `isPaused()` / `playNow()`: the frame loop runs no game logic while paused, scripted waits (`opWait`, `pdelay`, sequencer waits) and typing hold, and on resume `S.t0`, `OP.tween`, `OP.pull` and `onResume()` listeners move on by the paused time (the rotate notice uses the same mechanism). The menu opens from the BOLT-7 status (not during the opening's taps) or Esc, in the opening, play, chapter 2's cinematics and rewards (not in chapter 1's test fire, whose waits are plain timers); items are exactly ヒントの早さ（すぐ／ふつう／なし）, 音 (`lw-muted`), 画面を回す速さ (`SETTINGS.camSpeed` 0.6 / 1 / 1.5: drag-look in `input.ts`, auto-follow and arrow turns via `camera/rig.ts applyTurnSpeed()`; 1 is a no-op), 動きを減らす (`SETTINGS.reducedMotion`; read `reduced()` instead of `RM` at use time; `#stage.ch2-rm`), きろく (per-puzzle times and 「ミラと話した回数」, ロケット before she has said her name). Without storage it says 「この端末では、続きを保存できません」.

**Save v2** (`game/save.ts`, pure; schema as chapter2.md 9). `readSave()` migrates `lw-save-v1` into `lw-save-v2` (v1 is kept; a v1 changed since — `v1sig` — is taken in again). Each part of the save has one owner: `registerSave(key, { save(), load?(value, save) })` for a top-level field (`chapter`, `tau`, `bolt`, `trail`, `puzzles`, `stats`, `abilities`, `ch1` by the framework; `seen`, `checkpoint` by the sequencer; `comms`, `placed`, `back`, `arms`, `fuel` are left to their systems), `registerSaveExt(key, …)` for anything else (`ext[key]`). `save()` returning `undefined` keeps the previous value. `requestSave()` writes within 0.5 s, `flushSave()` on `pagehide` / hidden. Before a game has started only the settings are written. Chapter 1 is saved as its exact v1 snapshot in `ch1` and resumed through `restoreGame()` with no greeting (a finished chapter 1 goes on to chapter 2 when one exists). A later chapter resumes through `flow.continueGame()`: world set up, `applySave()`, `dropArms()` (an arm-carried item is put at Bolt's feet), `restoreChapter()`, then the greeting (dark → bright 1 s, 「……ボルト？　よかった、つながった。」, the chapter's `aim` after 3+ days, `recap`; the goal panel glows once; `recap` returning null skips the greeting) and `chapter.resume(save)`. Safe spots: every 5 s on the ground while playing where `safe.isSafe(x, z)` (default: slope under 40° here and 2 m around, `makeSlopeSafe(heightAt)`; the world may replace it with `setSafePredicate`, e.g. to exclude ice); a save in the air, on an unsafe spot or mid-carry resumes at the nearest one, and a save during a cinematic (a flashback may stand Bolt elsewhere) at the newest one. The cold screen with a save: 「▶　つづきから」 big, 「はじめから」 small with the confirmation 「いまの続きは消えます。はじめから遊びますか？」.

**Trail** (`game/trail.ts`, pure): `recordTrail(x, z)` every 2 m while playing (chapter 1 too, so the whole game's path is kept), `encodeTrail()`/`decodeTrail()` (int16 decimetre deltas, base64, breaks kept), `buildTrailGraph(trail, 3)` and `trailPath(graph, from, to)` for たどる.

**Widget slot and checklist** (`ui/widget.ts`, `ui/checklist.ts`). The slot sits under the compass and shows the owner's `widget`; where that would cover the status box or the goal panel (narrow phones, e.g. 667 px wide, with the ask button in the goal panel) `layoutWidget()` drops it to just below them, still centred, and right of the left cards (run on ResizeObserver / resize / show / left-card layout, never per frame); the owner is the tapped checklist row for 60 s, else the nearest `anchor()` (switch when another is 8 m nearer and 5 s after the last switch); `isOwner(key)` gates per-puzzle feedback sounds. `flow.showChecklist(keys | null, title?)` shows the card (rows follow the puzzles' states; a solved row is a cyan dot, struck through; a tap asks Mira about that row and gives it the slot; on touch screens rows are 44 px tap targets, or as tall as fits above the joystick before folding; the default title is content's, `chapterText.checklistTitle`). On screens under 500 px high only one of the photo card (`leftCards.photoKey` = the puzzle that uses it) and the checklist shows, the other being a 44 px tab 「写真」 / 「やること」; a list that would reach the joystick folds to 「やること ●●○○」.

**Sequencer** (`story/sequencer.ts`): `runSequence({ id, skipFirst?, noSkip?, checkpoint?, onSkip? }, async (q) => { q.shot(pos, look, {cut}); await q.say(text, {who}); q.cue(html); await q.tween(to, ms); await q.wait(ms); await q.until(fn); await q.play(fn, goal); })` → 'done' | 'skipped'. For movies: options `movie` (HUD away, an error ends it as skipped) and `again` (leaves no trace in the save), `q.hold(ms)` (full time also with reduced motion) and `q.press({ label, secs, auto, stay? })` (an offer to hold E, Space or a finger; goes on by itself after `auto`, or with `stay` always lasts that long; `pressState` tells the movie whether it is held; nothing can fail). 「長押しで飛ばす」 (1 s hold, Enter on PC) shows once the sequence was seen, or after 3 s on a first viewing that allows it or on a second viewing of one started but never finished (7.3: ids are kept in `started`, saved as `ext.seqStarted`); it sits under the goal panel (and under the widget slot when that is in its column), placed again only when they change; a skip ends every pending step, clears the queued lines and runs `onSkip`. Reduced motion cuts shots and tweens and caps waits at 60 ms. At the end the id is added to `seen` and `seqHooks.onCheckpoint(id)` + `requestSave()` run; a sequence closed midway resumes from its start (the chapter's `resume()` decides which).

**Other UI**: `showAbility({ title, sub })` (3 s, cyan frame), `showChapterTitle(no, name)` (4 s; the 「第N章」 format is content's, `chapterText.chapterNo`), `showBanner(text)` (3 s), `fadeFromDark()` (`ui/ability.ts`); action labels `setAction({ verb, what?, holdP? } | null)` (`ui/hud.ts`: holds read 「長押しで　拾う」 etc. on the button and 「長押しで　受け取る」 in the centre prompt, taps the bare verb, nothing 「…」; `holdSecs(verb)` gives 0.45 / 0.8 s; set null when nothing of the chapter's applies so the rocket's 「ミラの声」 can show) with presses routed through `input/controls.ts actHooks.down()/up()` before chapter 1's own; `setJumpLabel(text | null, pips)`; `showAsk()`/`glowAsk()`/`glowGoal()`. Debug hooks (`debug/ui-hooks.ts`): `__lw.hintSpeed(s?)`, `__lw.devChapter(enter?)` (a stand-in chapter 99 with three English test puzzles and 200 px widgets; `false` only registers it), `devChapterHint(on)`, `menu(open?)`, `ask(key?)`, `hints()`, `saveDoc()`, `widgetOwner()`, `trail()`, `skip()`, `devSolve(key)`, `chapterState()`, `continueSave()` (save and resume in place), `devSeq()` / `devSeqReplay()` / `devSeqPlay()` + `devPlay({go, done})` / `devSeqState()` (stand-in cinematics: skippable first viewing, not, and with a playable shot), `setAction(l)`, `setJumpLabel(t, pips)`. `tests/e2e/ch2-ui.mjs` checks the UI on desktop and on 844×390 / 667×375 touch screens.

Deviations (recommendations in chapter2.md 8.5/9 changed, with reasons):
- The hint speed of chapter 1 (すぐ ×0.5 / なし) is applied to the chapter's own ladders by scaling their elapsed time (`hintEl`), not by moving chapter 1 onto the new director, so ふつう is bit-for-bit the old behaviour.
- A pause icon (II) is added to the BOLT-7 status from chapter 2 on only, so chapter 1 looks exactly as before; the status is tappable in chapter 1 too.
- On phones the 「写真」/「やること」 tab goes beside the shown card when there is no room for it above the joystick.
- `save.puzzles[key].data` holds each puzzle's own `save()` value (the schema sketch had no place for it); `ext` holds sections with no schema field; `checkpoint` and `v1sig` are added.
- The double-tap guard and the play-time clocks count play time (they stand still in the menu).
- Reduced-motion subtitle linger: 2.1's 60 ms cap is applied to cinematic waits, not to reading time (a line stays its typing time + linger), except chapter 1 under the OS setting alone (parity). To be confirmed by the owner.
- The widget slot leaves its top-centre place (moves just below the goal panel, still centred) only when the place would cover the status box or the goal panel; on 667 px wide phones that is always the case once the ask button shows.
- Touch checklist rows shrink below 44 px (to at least 26 px) when 44 px rows would not fit above the joystick (4 rows on a 375 px high phone get about 31 px); only then does the list fold.
- 「？ ミラに聞く」 hides when nothing can answer (no ladder active and no `Chapter.hint()`), instead of showing a button that does nothing.
