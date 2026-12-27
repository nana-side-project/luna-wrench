> Status: approved by the owner with all five recommendations (2026-12-26).

# BUILD PLAN: the ship that heals, the first iron, the movies

For the engineers. The owner's text is `plan.md`; both say the same. Base: `main` after step 3 (`wt-touches`, 8573e5f at the time of writing) is merged. Mock-up sources are under `/tmp/claude-0/s/228763410572/scratchpad/next/`: `ship/ship2.py` (all poses as numbers; `ship.py` is the older version), `work/space.js` + `work/shots.mjs` (space set and cameras; run `ROLL=-222 DSF=2 node shoot.mjs O1`), `movies/mock/ground-shots.mjs` (O5, C0), `geo.mjs`, `panels.mjs`.

## 0. Conventions and what the check changed

- **Ship azimuth (az)**: degrees in the ship's frame, 0 = porthole (+z). **World bearing (wb)** = atan2(x, z) = az + 20.05. World ground point = (sin wb, cos wb) * r. All az below are ship frame.
- **The opening walks up to her from az 145**, not 240: `OPENING_START` (11.6, -43.5) is wb 165. The earlier stills and the "unlit side" worry used the wrong side. From az 145 the sun (az 70, 7 deg up) lights her from the left. All poses were redone for that view and rendered again.

Settled contradictions:

| Question | Decision | Why |
|---|---|---|
| Nose hangs towards | **az 75** (was 128) | In profile from the opening (145) and from the porthole side (15) |
| Which fin hangs loose | **222** (was -42) | In profile from the opening; its repair is seen from az 150, where the igniter goes |
| Which fins are torn off | **110 and -42** | Both return in profile as seen from az 12, so repair 2 is now plain |
| Torn fins lie at | 110: standing at az 227, r 6.5, world (-5.99, -2.53). -42: flat at az 317, r 5.5, world (-2.14, 5.06) | Off the streaks, off the ways to bench, hatch and puzzles |
| The tear, first plates | One system: the tear **is hole 0** | One idea to learn |
| Tear place | **az 82–130, y 6.11–7.52** | Az 112–166 carries the painted name at 157; plates would cover Yui's letters for good. Fin 110 later hides only a narrow strip of it |
| Hatch 166 | **moves to az 148**, y 4.54 | Next to the bench side: nearest hatch from the start spot (6.58 m), and near the tear |
| Do windows sink with the tear | **No. Six stay lit.** Her voice line is torn, not her power | Iron is never electricity (gathering.md; needed for the ending) |
| First throw | Puzzle 2, not the line | "Only gather iron"; the first ball then meets the signal |
| Outside picture at the start of A | Yes, 1.8 s, with three windows | Says "inside the ship"; three is right because healing 1 lights none |
| Ask Mira for parts 3 and 4 | Removed | The old doubt would come back |
| `Repair_4` in the past | Split: igniter on, cover and new cables off | The cover is Bolt's later repair |

## 1. Step 0: before anything new (one tree, in this order)

1. Merge step 3.
2. Merge `art/pending/rocket` with its code: `PAINT`, caster limits, `Name_Tail*` hidden until C, one crew door at a time, `Repair_2_Dish`/`Repair_2_Aim`.
3. **Draw calls.** Measured on the step 3 build: 113 to 119 near the ship with three repairs, about 123 in the fire picture (hand-set camera). Limit 120.
   - Merge `Repair_1..4_Mesh`, `Repair_2_Dish_Mesh`, `Wires_Torn` into the one skinned mechanical mesh (section 2); a bone at scale 0 hides a missing part. Same for the small lamps. `Crew_Door_Mesh` with `Rocket_Hull`, own bone.
   - `igniteCine()` puts rake and basket away for the scene (gathering.md G already says so for movies).
   - **Gate: at most 112 in the fire, 110 elsewhere**, before new things are added.
   - If the dish must stay separate for its aim, use a bone and set it in `dish.ts`.
4. Honest budget test: `toGather(k)` calls `setRepaired(k)`; test every stage 0 to 4; the fire test plays the real `igniteCine()` with all four parts, rake and basket owned.
5. Agree empty functions (section 8) and add `config/ship.ts`, `config/line.ts`, `config/space.ts`, so that nobody shares `tuning.ts`.

**Step 0 is done** (branch `h-base`); how it was built, the functions and who fills them: `docs/ARCHITECTURE.md`, "The ship that heals". Where the code proved this plan wrong:
- A part that is not on her leaves the index instead of having a bone at scale 0: it then costs no triangle either.
- `igniteCine()` already put rake and basket away (all gear is hidden in phase `cine`); the 123 calls of the hand-set picture still had them.
- `heal(n)` lives in `story/ship-heal.ts` (it is a scene, not world), `tearSpeak()` and `holeAt()` beside the plates.
- Quantized vertices keep the box of their own source mesh; the bones' inverse matrices undo it, one slot for each pair of bone and source. Nothing is quantized twice.
- `Repair_4` parts: 31 connected ones, so igniter, cables and cover can be told apart by `sort()`.

## 2. The ship

### 2.1 Taking her apart at load
New `world/ship-parts.ts`. Rules in `ship2.py`, functions `ch` and `cm`; reuse the connected-part search of `limitCasters` and run once.

- Bones: `body, nose, fin110, fin222, finL (-42), legLow, footLow, terminal, door, rep1..rep4 pieces, dish`.
- Near hull, near mechanics, far hull, far mechanics become `SkinnedMesh` with one skeleton per rig, one bone per vertex. Positions are quantized: test the bind matrix first.
- Lost panels leave the index (six panels, see 2.3).
- `buildRig('now')` and `buildRig('past')`: shared vertex attributes and maps; **own index, own skeleton, own cloned materials**.
- Split first, then `limitCasters`. Set frustum culling by hand.
- Beacon sprite under `nose`; terminal screen and glow under `terminal`.
- The far model is the first wreck anyone sees (45 m). Build it first, holes included. Its terminal is only two parts: move it with the body.
- Split `Repair_4` into **igniter + tip**, **new cables**, **cover** by connected parts. If the parts do not separate cleanly, export the three nodes again without a bake.

### 2.2 Poses
One function `shipPose(stage, k)`; numbers in `config/ship.ts`.

| | Stage 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Lean, `rocket.inner` | **10 deg more**, about the line through the feet at az -42 (r 2.47) and 222 (r 2.45) | present pose | same | same | same |
| Low leg (110) | turned out **67 deg** at shoulder (az 110, r 1.75, y 3.45); foot flat at world (3.85, -2.70) | home | | | |
| Terminal | **+0.28 m** along the hull | home | | | |
| Nose (parts with y > 9.9) | tipped **104 deg** about hinge (az 75, y 9.95), stump and 3 cables shown | same | same | home | |
| Fin 222 | 26 deg out, 30 deg askew at its top hinge (y 6.9) | same | same | same | home |
| Fin 110, fin -42 | on the ground | on the ground | home | | |
| Dust uniform | 0.72 | 0.62 | 0.50 | 0.38 | 0, falls in the fire over 2 s, top to bottom |
| Windows | 0; 3 after the whacks | 3, then 6 from movie A | 9 | 12 | 12 |
| Beacon | red; amber from the whacks, as now | amber | | | |

- `rocket.ts` runs `setRepaired(0)` at import: that call only shows and hides parts. `intake.ts`, `dish.ts`, the flame's landing point and the ground sheets must read the **standing** pose. Apply the wreck in `primeOpening()`, `resetGame()`, `restoreGame()`.
- `finishOpening(true)` (skip) stands Bolt at (-9, 2.5) with stage 0.
- Dust: hull material only, more on upward faces, thickest on the lower, struck-out letters of the names. HOMEWARD stays readable; OUT is not until C.
- Colliders. Stage 0: foot (3.85, -2.70) r 0.6 instead of that pad. Stages 0 and 1: standing fin r 0.5. Flat fin: low, hopped over, no wall.
- Contact shadow under the low leg: second set of values for stage 0.
- `markShadowsDirty()` while anything moves.
- Chapter 5 (not now): low leg 0.55 m longer, she stands almost upright.
- Bench heap: keep the text; comment only: "her spare leg, carried outside and torn off".

### 2.3 Holes and iron plates
One mesh `Hull_Mend`: ribs, plates, stump and underside of the nose, cables, hinge. One draw call, no cast shadow, about +2,000 triangles; six lost panels save about 860.

| Hole | az | y | Plates |
|---|---|---|---|
| **0, the tear** | 82 to 130 | 6.11–7.52 | 4 |
| 1 | 72 to 144 | 8.83–9.92 | 4 |
| 2 | -76 to -31 | 6.11–7.52 | 4 |
| 3 | -174 to -124 | 6.11–7.52 | 4 |
| 4 | 0 to 72 | 8.83–9.92 | 4 |
| 5 | -144 to -72 | 8.83–9.92 | 4 |

- 24 plates. Colour about linear (0.15, 0.10, 0.075) with small steps between plates, roughness 0.55, metalness 0.5: a warm rust brown, darker than the paint and clearly lighter than the hole. Paler iron vanished against the dusty paint in the stills.
- Plate flight 1.6 s: leaves the hatch, climbs the ribs, seats with a small "tin", cools from orange in 2 s. Never stops play.
- Count, after the line: `plates = 4 + max(thresholds passed by iron.given, min(4, good hand-ins since the line))`.
  - Thresholds: 60, 200, 500, 1000, 1700, 2600, 3800, 5200, 6800, 8600, 10500.
  - A good hand-in (poured or thrown) brings at least half of what his back holds.
  - Several at once queue, one every 0.5 s.
- Which hole: the open one best seen by camera and Bolt.
- Save: one 24-bit number and the count of good hand-ins (0 to 4). Old saves fill the table's order from `iron.given`.
- Keep free: porthole, 12 windows, crew door and its rails (keep the panel az 62–110, y 5.06), four names, three hatches, meteor hole (az 180), chapter 2's fuel crack (az 74).

### 2.4 Healings
**Overtaken:** Bolt mends her by hand, all four parts (`story/mending.ts`, see "The ship that heals" in `docs/ARCHITECTURE.md`). What follows was the first plan and is no longer in the game.

`heal(n)` in phase `cine`. **It replaces any free view after fitting.** Order in `finishInstall()`: `setRepaired`, `autosave()` with `rw` (a closed page opens healed), `await heal(n)`, `P.install`, reward, movie.

- One tap or stick push finishes it at once. Reduced motion: cut and three stills.
- Cut to the view, Bolt set beside it at r 7 as `igniteCine` already does. No healing lights a window.
- Common end: the same two-note home sound, one voice richer each time.

| n | Secs | Camera az / r / height, look y; Bolt az | Beats |
|---|---|---|---|
| 1 pump | 4.5 | 12 / 16 / 2.0, 4.9; 30 | 2 slow pump beats (not a "ton, ton"); foot pulled in, furrow; half up; breath 0.5 s; up; terminal slides down |
| 2 antenna | 4.0 | 12 / 16 / 2.0, 4.9; 30 | a line from the winch at the nose; Bolt leans on fin 110; it lifts, sheds dust, seats. Fin -42 seats while she speaks |
| 3 core | 4.0 | 12 / 16 / 2.0, 4.9; 30 | blue screen; head stirs towards the sound of his step; swings up, a little over, back; lock turns |
| 4 igniter | 4.0 | 150 / 16 / 2.2, 5.0; 168 | cover and cables; fin 222 lifts, trembles, folds in. Then the fire, dust falls |

- Fire camera after healing 4: Bolt's bearing is fixed at az 168. Try `camAngle` -42 (az 126, sunlit) first; keep +42 if bench or Bolt covers the flame. Built: -28 (az 140), where the bench stands beside the flame and Bolt nearer; at -42 the bench stood right before it.
- The winch line is one draw call while it shows. Fins waving is out.

## 3. The first iron, in line

Runs once, between movie A and puzzle 2. `S.gather` true, `S.p` 2, `S.lined` 0.

Start, set in the dark after A (0.6 s): Bolt (7.6, -3.9), 8.5 m from the ship, 3.0 m from the bench, 1.9 m from dark sand; the tear faces him within 28 deg. Lane: the streak at 5.45 rad (wb 138) behind the bench.

**What is seen.** Six windows swell as if to speak, sparks jump between two cable ends in the tear, the three nearest windows stutter (two dips, never over 2 swings a second), one soft crackle, no word, no caption. Again about every 8 s, softly. The strained line gave way when she stood up.

| Step | Second line (goal title: 船の穴を、鉄でふさぐ) | Until |
|---|---|---|
| 0 | none | view on the tear 3.0 s, or first movement; then round to the dark sand |
| 1 dig | 黒い砂を掘る | 12 grains on his back |
| 2 bring | ロケットへ、砂をわたす | 12 given (`BENCH.raiseAt`): plate 1 |
| 3 raise | 作業台をつくる | bench stands |
| 4 open | 作業台で、道具をつくる (existing) | はば 1 made. One card only; the page opens and closes by itself; view left along the streak |
| 5 comb | 黒い砂の上を歩く | 36 on his back (about 18 m of streak) |
| 6 seal | ロケットへ、砂をわたす | 24 given since the tool: plates 2, 3, 4 at 8, 16, 24 |
| 7 | none | view of the tear 3.0 s, or first movement; six windows swell; puzzle 2 |

- The pour in step 6 stops by itself at 24; the rest (12 or more) stays on his back for the first throw. With less he may pour in parts: once some is given, step 6 is due as soon as his back holds what is missing.
- End: set `S.lined = 1`, save, view, `startPuzzle(2, { fromLine: true })`, which skips `callFirst()`'s own window call and camera, and says the existing 「……アンテナ……ヨンデル……」.
- Hidden until the end: ask button and goal, 「投げる」, every other card, 「作業台で強化する」. `callHim()` is silent; after 40 s without progress the goal glows once and the tear's light rises.
- Expected: quick about 35 s, slow about 90 s, a first player 1 to 3 min. Not measured.

**Resume.** The step follows from amounts, never from a number: given < 12 → 1 or 2; bench ready → 3; up without rake → 4; since tool < 24 → 5 or 6. New in the save: `iron.toolAt` (given when the first tool was made), `S.lined`.

| Save | Result |
|---|---|
| new save, `lined` 1, still `gather`, `p` 2 | puzzle 2 at once |
| old save in gathering 1, no tool | enters the line at its step |
| old save in gathering 1 with a tool | `lined` 2, tear closed, puzzle 2 at once |
| old save in puzzle 2 or later | `lined` 2, tear closed |
| old save in gathering 2 or 3 | puzzle 3 or 4 at once |

Decide `lined` in `restoreGame()` after `applyParts` (`mendCh1()` knows neither tools nor iron).

**After the line there is no gathering time in chapter 1.** Movies B and C end in the start of puzzles 3 and 4; keep those puzzles' present starts. Remove `askNext`, the ask interaction, its texts and `CALLS`. Bench, digging, throwing, hand-in stay open in all puzzles.
- `GATHER.hintHold` 120 → 240 s per puzzle.
- The faint 「作業台で強化する」 counted only between puzzles. New: it counts in play within 25 m of the ship when something can be made; 90 s, then 180 s; not in movies, pause or while waiting in puzzle 3.
- Later tools keep their order: after the antenna, after the core.

Texts: `gatherText.goal.t` 船の穴を、鉄でふさぐ, `lead.bring` ロケットへ、砂をわたす, new `lead.comb` 黒い砂の上を歩く, `lead.seal` = bring. p1 reward `up`: `ミラの言葉　1語 → 3語　／　船に電気がもどった`.

## 4. Iron and the puzzles

Rules: no words, no answer told, nothing asked for; without iron each puzzle is as today.

1. **Puzzle 2, the ball.** `canThrow()` also needs `S.lined`. The button appears when her call begins and he has iron, rim lit until the first throw. While a ball flies (`fly`, `home`) and Bolt is over 12 m from the antenna: `clear = true`, arrow still, beep every 0.45 s, the ball flashes with each. Direction from Bolt as now; sets `S.heard`. The existing hint text on hearing shows for a jump only. Flight 3.0 to 3.6 s, a jump 2.3 s. Files `p2-signal.ts`, `throwing.ts` (`ballUp()`), `fx/throw-feel.ts`.
2. **Basket carries the part** (かご 1 on). `carriesInArms()` decides speed, jump, pose and rake; throwing and handing in stay off meanwhile. Part strapped flat on the rim, heap capped at half. Stills of all four parts; if one covers Bolt's head, tilt it. Replaces gathering.md F "speed with a part unchanged" for basket owners.
3. **Puzzle 3, small rabbit rock.** While he waits with 12 grains or more, a copy of the rock rises 1.6 m before him, a little left, **turned the same way** as the big one; 0.9 m high, 1.4 m from 40 grains, 1.8 m from 260. No grain is used; it flows back when he lets go. Export a 300-triangle version by decimate, no bake. Its shadow is a second, flattened copy along `SUN_DIR` on the slope: the shadow map has only about 0.1 m a dot there. Two calls. Check the direction at five places. New `fx/sand-ears.ts`.
4. **Puzzle 4, cold and iron.** A ball that comes down `inShadow` throws 24 pale sparks with a thin quiet note, in all six cold places alike.

## 5. Holds

`needOf(kind)` replaces all four direct uses of `HOLD` in `interact.ts`, the half-scoop rule in `actUp()` included.

| | Now | New |
|---|---|---|
| Fit a part | 0.8 | **2.4 s**: 0–0.5 set in place, fastenings at 0.9 / 1.4 / 1.9 (each a higher note), last turn until 2.4. Letting go keeps the last fastening in a `fit` record outside `G.holdT`; cleared on install, reset, load. The wreck answers: trembling leg, tight line, stirring head, twitching fin |
| Dig pale soil | 0.45 | **0.85 s**, two unequal strokes; a small metal tap at 60 % if a part is within reach |
| Dig dark sand | 0.45 | **0.70 / 0.70 / 0.60 / then 0.55** in one press; starts again with each press |
| 歯 1 / 2 / 3 | – | × 0.8 / 0.65 / 0.5 on both, live with that tool |
| Hand in | 1.0 | **1.0 (little) to 1.6 s (full)**; both pours of the line 1.6 |
| Put bench together | 1.75 + 0.45 | **2.6 + 0.5 s** |
| Make a tool | 1.3 | **1.8 new, 1.4 further level, 0.9 queued**; + 0.5 + 0.7 as now; tap still finishes at once |
| Throw | at once | unchanged |
| Chapter 2 pick up / place | 0.45 / 0.8 | 0.7 / 1.8 when built |

Whole chapter 1, holds and healings: about +35 s quick, +45 s slow. If the fourth fitting feels like waiting: 2.0 s.

## 6. Movies

### 6.1 Space set
New `world/space.ts`, a `Stage` like the cabin. Ship from `pastShip()`: all home, original panels, no dust, no iron, igniter on, no cover, `Wires_Torn` and `Hole_Ember` off, an original skin panel over the later hole (about az 162–198, y 0.96–1.96; cut the shape to the hole's edge, the mock-up's plain sheet is only a stand-in and needs the hull's paint).
- Earth: `sky.ts` shader on a quad. Stars all round. Stone from `rocks.glb`. 150 chips and the gas puffs instanced. Exhaust 2 calls.
- Moon: cap of 10,000 triangles, 1024 px map by code, detail from `regolith_mid.jpg` (`rock_broken.jpg` showed cracks). The map took 0.7 to 1.1 s here: compute in slices of at most 8 ms from the start screen on; after the tap wait on black at most 1.5 s, at full speed. Plain black only on real failure.
- `buildShaders` + `uploadScene` as for the cabin. `finishOpening()` and `primeOpening()` set `stage.now = null`.
- Measured in the mock-up: 148,000 to 157,000 triangles, 40 to 78 calls (78 with loose sprites).

### 6.2 Shots
Space: ship's middle at (0,0,0), nose along (.93, .20, -.30); camera `pos → look, fov, roll`. Roll about her own axis in `shots.mjs`.

**Opening, +6.8 s**

| # | s | Shot |
|---|---|---|
| O1 | 5.2 | Lit ship over the Moon, last soft burn fades. (4,17,35) → (5.5..6.5,-1.8,0), 40, -7. In 1.2, out 0.25. Lamp chord very low. No words |
| O2 | 7.0, replaces the 7 s of black | Dark ship turns 6 deg/s and sinks. (-8,30,42) → (4,-4.5,0), 40, 9. Both existing alarm lines. Black over the last 0.8 on 「3、2……」 |
| O3, O4 | as now | crash, eyes. `#lids` open for O1/O2, closed again before O3 |
| Tilt beat | inside the present 2.2 s | his eyes zoom to fov 30 on the wreck for 1.5 s |
| O5 | 6.2 (was 4.6) | 2.6 up, 1.0 hold, 2.6 down. Top: 17 m behind Bolt, 6 m left, 15 m up, look 24 m ahead and 3 m below his ground, fov 55. Use `cineShot`, first person off before `releaseCine`. The rabbit rock must stay out of the picture |

First tap about 15.5 s (now 10.3). Not shown in the opening: Earth, stone, hole, tower light, a readable name.

**A, about 14 s:** A0 1.8 s the present last shot with three windows, slow push, dark. A1, A2 as now. A3 2.0 s same frame, six windows. Then the line's dark.

**Since 2026-12-27 `../landing.md` replaced O2, O3 and B5 to B7 below; it is built.**

**B, about 45 s** (amber 0.3 outside, 0.72 in the cabin)

| # | s | Shot |
|---|---|---|
| B0 | 4.0 | Flight, the Earth ahead. (-2,8,33) → (9.5,1.6,0), 40, -5 |
| B1 | 6.5 | as now |
| B2 | 4.2 | Stone drifts in 2.0 s, touches at the present knock with its ring; panel leaves, hole and wires appear, chips spread. (-3.6,2.0,11.2) → (-2.6,-.35,0), 40, -4. **Ship's own roll -222 deg** (was -196), so the great name is turned away and the hole shows against the dark. No flash, fire or shake |
| B3 | 1.2 | Bolt, lamps dip once; no second knock |
| B4 | 3.5 | as now |
| B5 | 9.6 | as now, with 2.2 s outside in the middle: a puff for each dark window, turning slows. (-5,4,21) → (1.5,1.6,0), 40, 6. The space set must call `cabin.update()` meanwhile; hold offer stays |
| B6 | 3.5 | as now, カチ |
| B7 | 2.0 | O2 again, silent; ends at the wreck's place and angle on the screen |
| B8 | 10 | dark dip 0.35 s (no dissolve: two sets cannot be drawn at once), then as now |

**C, about 32 s:** C0 5.0 s: world (-13, 11 above ground, 27) → (2.5, 8.2, -10), fov 55, Bolt (-3, 9), sun of puzzle 3; cyan line from nose to Earth in 2 s. Then story.md's C with its approved lines.

- Reduced motion: stills of the same length; O5 cuts to the overview for 1.6 s; use `opHold`, not `opWait`.
- Skip rules unchanged. Single file: outside shots play when the space set is ready, inside shots only with the cabin; split the check in `memory()`.
- M4 later repeats B2 and B5 from inside; nothing in B shows who unbuckles.
- Nothing to do before play: at most 30 s after the pump, 63 s after the antenna.

## 7. Budgets

| | Limit | Expected |
|---|---|---|
| Triangles, phone | 300,000 | highest seen after step 3: 263,649 (test stopped early; aiming, throwing, handing in not measured). +2,000 −860 |
| Draw calls, phone | 120 | gate 112 / 110, then + Hull_Mend 1, winch 1, rabbit rock 2 (only puzzle 3). Pending rocket's extra 2 to 4 are inside the gate |
| Single file | 15,900,000 | 15,214,504 + rocket about 356,900 + code about 60,000 + small rock about 10,000 = **about 15.64 million** |
| Bake | none | |

## 8. Order, trees, interfaces

Interfaces (step 0, empty): `shipPose(stage, k)`, `heal(n)`, `setPlates(bits)`, `closePlate()`, `tearSpeak()`, `pastShip()`, `playSpace(shot)`, `needOf(kind)`, `ballUp()`, `carriesInArms()`.

**Step 1, three trees in parallel; only one runs a browser at a time**

| Tree | Work, in order | Only it touches |
|---|---|---|
| Ship | far wreck, near wreck, poses, plates, dust; then healing 1 | `world/rocket.ts`, `world/ship-*.ts`, `intake.ts`, `dish.ts`, `mira-lights.ts`, `bench.ts` comment, `config/ship.ts` |
| Line | holds; then the line against empty plates; then no ask step | `flow.ts`, `gather.ts`, `interact.ts`, `throwing.ts`, `tools.ts`, `game/bench.ts`, `state.ts`, `iron.ts`, `ch1-save.ts`, `gather-text.ts`, p1 reward text, `config/line.ts`, gathering tests |
| Movies | space set with the mock ship; O1, O2, O5, A, B | `world/space.ts`, `opening.ts`, `movies/*`, `render/stage.ts`, `config/space.ts`, `opening*`, `movies` tests |

**Show the owner early:** as soon as the Ship tree has six standing stages in the game (chapter 5's as a debug pose), before healing 1 is polished.

**Step 2, join:** Ship, Line, Movies. Play from pump to puzzle 2, budget, old saves. **Show the owner:** opening, healing 1, line, B.

**Step 3, two trees:** Ship: healings 2, 3, 4, then C. Puzzles: ball, basket, rabbit rock, cold (`p2-signal.ts`, `p3-shadow.ts`, `throw-feel.ts`, `raking.ts`, `controller.ts`, `bolt*.ts`, `fx/sand-ears.ts`).

**Step 4:** plates over the whole chapter, docs (story.md sections 5 and 6, gathering.md flow, D, F and G, ARCHITECTURE, decisions after the owner's answers), full test run, single file.

If the owner says no: 1 → a far-off touch of 1.5 s between O1 and O2, reward title of p2 must change; 2 → step 6 ends by a throw, button shown there; 3 → keep `askNext` after puzzles 2 and 3 only; 4 → plates take the hull's paint in chapter 5.

Cut first: cold and iron, winch line, basket, small rabbit rock. **Never cut:** the far wreck, standing up, the line, O1, O2, B2.

## 9. Tests

- Unit: `shipPose` end pose of stage 1 equals the present matrices; plate count rule and 24-bit save; `leadStep` for every row of the resume tables; `needOf`; the `fit` record.
- E2E changed: `gather-helper`, `gather`, `gather-reload`, `bench`, `tools-flow`, `throw-rake` (hatch 148), `old-saves`, `run-all` (the run "without a grain" now plays the line and nothing more), `opening`, `opening-skip` (skip in O1, O2, O5), `movies`, `budget`. `pace` prints the end of the line.
- New checks: closing the page in each step and each healing; a stick push ends a healing; no path from pump to puzzle 2 without the line; all four puzzles solved with no iron beyond the line; from any place on the way no torn fin blocks Bolt or hides him.
- By eye, gallery at 844 x 390: first-word shot and tilt zoom at stage 0, terminal at stage 0 (lower edge clear of the soil), names under dust, stage 1 against 2 from az 12, B2 without a readable great name, B7 to B8.
- People, stop and rework if: fewer than 3 of 3 say "broken" after one second of the wreck; a non-gamer needs over 4 minutes for the line or asks "what now?"; fewer than half of those who throw in puzzle 2 notice the ball (then drop its flash and let the basket carry the bond).

## 10. Out

New Mira lines; a meteorite in the opening; windows that depend on iron; iron as fuel or price of a hint; a second leak mesh; full bakes; waving fins; the antenna cable under the rake; plates in white; story.md's M4 and later; standing straight (chapter 5).

## 11. Open risks

1. The saving of draw calls is counted from the mesh list, not built. It decides everything else.
2. Skinning a quantized model and its shadow material is untested here.
3. Splitting `Repair_4` at load is untested.
4. Stills only: no motion, sound, real phone or person yet. The ship stills are Blender with a similar, not equal, light; O5 shows the present ship.
5. From the west (az 240 to 285, the way back from the rabbit rock) she is against the sun: the hanging nose hides behind her, and the wing's repair hardly shows. Windows carry that side.
6. Hatch 148 moves the target of throws; retest arcs from every side with fin 110 home.
