> One of the four papers behind `../ch2-run.md`. **Where they differ, `ch2-run.md` and the TypeScript signatures in the tree win.**

# FLOW: from the test fire to the light in the crater

Paths are in wt18 (branch h-ch2). `tau` = hour of the day of `world/sky.ts`; world z = −north. A = decided here, not by the owner.
Read `plan/place.md` first (what `goInto` / `comeOut` do and do not do).

## 0. The run in one table

| station | what | place it is drawn in | tau / gold | who plays | length |
|---|---|---|---|---|---|
| (chapter 1) | test fire, reward card, 「続ける」 | main world | 0.54 / 0 | – | as now |
| `rest` | fuel, he lies down | main world | 0.54 → 0.73 / 0 → 1 in the last 2 s | watched | 22 s |
| `yui` | movie, 記録 #0001 | movie sets | own light | watched | ~90 s |
| `prints` | eyes open, the old prints | main world | 0.73 / 1 | tap, then walks | 1–2 min |
| `south` | crack, relays, valley, rim | main world, then South's valley | 0.73 / 1 | plays | South's plan |
| `dark` | 凍ったクレーター | crater set | crater's own | plays | as built |
| `end` | end card, then free walking | crater set, lit | crater's own | – | – |

Black only around his sleep: before and after the movie. Everything else is a cut or goes on in the same picture.

## 1. The chapter

New folder `src/chapters/ch2/`: `index.ts` (the chapter and its stations), `lines.ts` (this file's few words), `end.ts` (end card).
`registerCh2()` is called in `main.ts` where the framework is set up, before `initFlow()`'s save is read. `hasChapter(2)` is then always true.

```ts
type At = 'rest' | 'yui' | 'prints' | 'south' | 'dark' | 'end';
interface Station { at: At; enter(fresh: boolean): Promise<void>; leave(): void }   // fresh: false = from a save
registerChapter({ id: 2, title: '凍ったクレーター', order: 'free',
  puzzles: [...southPuzzles, darkPuzzle],          // each with `title`: they are the rows of きろく
  begin: async () => { void run('rest', true); },  // returns at once: enterChapter() awaits it, and handOff awaits that
  resume: async () => run(state.at, false),
  goal, hint, recap, update, leave });
```

- `run(at, fresh)`: `go(at)`, `await station.enter(fresh)`; when it resolves, `station.leave()`, then the next one with `fresh = true`.
  One running number (`runNo++`): a run that was replaced (reset, recall of a save) stops at its next `await` and does nothing more.
- `go(at)`: `state.at = at; writeNow()` (`game/save.ts`). Saved **on entering** a station, not on leaving.
- Kept in `registerSaveExt('ch2', { save: () => ({ at }), load })`. Unknown or missing value → `rest`. Do **not** use the save's `checkpoint`:
  the sequencer writes the id of every small sequence that ends into it.
- New optional `Chapter.leave?()` in `game/chapters.ts`, called by `resetChapters()`: current station's `leave()`, `comeOut()` if a place is on,
  `light.gold = 0`, veil to 0, action button null, tones to 0. Without it 「オープニングから遊ぶ」 from the crater would start the
  opening inside the crater.
- Buttons: `actHooks.down / up / second` have one slot. Each station sets them in `enter`, and clears them in `leave`. `registerDark()`'s
  "once and for ever" lines move into its enter.

### From the reward to `rest` (`game/flow.ts`)
1. The reward card and its words stay as they are: 「エンジンに火が入った」「4つの部品がそろった」, button 「続ける」. **It is the results
   screen, and its place does not change.** (A) No new "end of chapter 1" card. Times and hints of chapter 1 stand in the menu's きろく.
2. 「続ける」 → `handOff()` → the card fades in 0.6 s over the fire's last picture; `rest` begins with a cut to its first shot at the end of
   those 0.6 s. No black, no banner, no chapter title.
3. `#end` with 「試作版はここまで」 is never shown while `hasChapter(2)`: guard **both** places that call `endCard()`:
   `onContinue()` (already behind the test) and `restoreGame()` (`if (S.done && !hasChapter(2)) endCard()`). Without the second guard the end card
   and its music flash for a moment when an old save is continued.
4. `S.done` is true in chapter 2. The list in `movies/index.ts` (`menuHooks.memories`: seen, or `S.done`, or `S.p > after`) would show the new movie before it was
   seen. Give MOVIES entries `chapter?: 2`; those are listed by `seen.has(id)` only.

### Old saves
| save | 「つづきから」 does |
|---|---|
| chapter 1, not finished | as today |
| reward card open (`rw`) | the card, then 「続ける」 → `rest` |
| chapter 1 finished (`done`, ship lit) | veil black → `handOff()` → `rest` from its first shot. No greeting: the picture explains itself |
| chapter 2, any station | table in 2 |
| the crater trial's own store (`try-dark3:`) | not read, not deleted |
A finished save has raked, dug and trodden ground. `rest` and `prints` need the strip x −4..3, z 24..42 clean: `prints.enter` and `rest.enter`
call one new function `cleanStrip(box)` (world/tracks, iron-comb, iron-dug: clear the cells in the box), before the first frame, once per save (`ext.ch2.clean`).
Then only the way he came to lie down is drawn (second-waking.md).

「オープニングから遊ぶ」 and 「1問目から遊ぶ」: unchanged, with `Chapter.leave` above. `resetGame()` also resets `ch2` state (via `resetLater()`),
`fuel`, gold and the gauge.

## 2. Closing the page at any second

`continueGame()` for chapter 2: put the veil to 1 **synchronously** before `applySave()` (`veil(1, 0)`), let the station open it. No plain is seen for one frame.

| closed in | comes back to | greeting |
|---|---|---|
| rest | first shot of `rest`; skippable | none |
| yui | first shot of the movie; skippable | none |
| prints, before the tap | the black with 「画面をタップして 目を開ける」 | none |
| prints, after it | standing at the lying-down place, eyes open, walking; the discovery not yet made | none |
| south | South's last step and the nearest safe spot | first line only |
| dark | the visit's own saved state (as in the trial) | first line only |
| dark, during the last scene | the last scene again (`run.over` false, all lit): it starts by itself after 1 s | none |
| end | the lit crater, walking; the card is **not** shown again | none |

- Greeting = `chapterText.resumeFirst` 「……ボルト？　よかった、つながった。」 `recap()` returns `''` for south and dark and `null` elsewhere
  (`null` = say nothing, `''` = first line alone). No `aim`. **No new sentence of Mira is written for coming back.** What to do is in the goal panel.
- `rest` and `yui` run with `skipFirst: true`, like the movies of chapter 1: they may be skipped the first time too.
- Skipping by long press / とばす always ends in the same state as watching: each station's `enter` finishes by setting the end state itself.
- `bolt.x/z` in the save is meaningless without the station: `enter(false)` puts him down, never `applySave` alone.
- `localStorage` that throws: nothing new to do, all goes through `save.ts`.

## 3. Pause menu, goal, hints, records

- **Goal panel**: hidden in rest, yui, prints (`goal()` returns `{ t: '', p: '' }`; check that an empty goal draws no empty box). South and dark give theirs.
- **Asking Mira**: one row 「ミラに聞く」 「聞く」 for the whole chapter: move `dark-ask` out of the crater's `menuHooks.extra` into `ch2/index.ts`;
  it calls `hintTarget()`'s ladder, else `chapter.hint()`. On the play screen the button comes only for who is lost: `askNear(true)` after 90 s, near the ship 45 s,
  without a `progress()` (A), gone at the next progress. The key `h` works always. In `prints` there is no ladder and no row.
- **Memories (思い出を見る)**: + 「ユイの工房」 (A: title), only after seen. Recall inside chapter 2 must bring the world back as it was: `play()` in
  `movies/index.ts` restores `tau` but sets `stage.now = null` and `setSun(0)`. Before: remember `stage.now`, `light.gold`, `B.pos`, `B.face`,
  camera, and the place's rules; after: put the same objects back (not `enter()` again). Place and stage are changed only by `into-place.ts`:
  add `suspendPlace()` / `restorePlace()` there.
- **「ボルトの記録」** row, 「見る」: exists from the moment the hand has fitted (the crater calls `setHand()`, saved in `ext.ch2`). A plain card, no
  notice that it is new: 「1回目　記録なし」「2回目　停止から14日」「3回目　眠りから3日」.
- **暗さ** (the crater's brightness): its row is shown only while in the crater, as now.
- **きろく**: `chapterRecords()` lists the puzzles by `title`; stations are not rows.

## 4. Chapter title

(A) Nothing at `rest`: the story goes on, and a title would cut it. 「凍ったクレーター」 is shown **once**, where the script has it: at the start
of `dark`, over the still picture down from the rim: `showChapterTitle('', '凍ったクレーター', 4000)`; make the number line vanish when `no` is empty.
Not on resume. No 「第2章」.

## 5. Hour and light

Sun direction: 0.54 during the fire → **0.73** from the end of `rest` to the end of the run (az 254, el 16). The crater's mirror solutions and the
baked sun maps are made for 0.73: **the direction must not be changed for looks.**

Pictures of the built game at 0.73 (made for this plan, `plan/flow/rest-eve.png`, `south-eve.png`): shadows of small stones and craters come out well, but the
colour stays greyish beside the approved drawings (`story/site/i/link-sleep.jpg`, `link-prints.jpg`, `south-prints.jpg`), and shadows are soft brown. The cause is in the code: at el 16
`warm` is ~0.70 and the bounce into shadows is full. So one new number, in `render/lighting.ts`:

```ts
light.gold = 0;                                    // 0 chapter 1, 1 the evening of chapter 2
const look = lerp(el, GOLD.el, light.gold);        // GOLD.el = 9 (tuning.ts)
```
`look` replaces `el` for: `warm`, `sun.color`, `sun.intensity`, shadow bounce, hemisphere, exposure, `light.high`, `setHaze`, sky `uWarm`, reflected surroundings.
`el` stays for: direction, day/night, shadow box, lunar clock. Chapter 1 is unchanged by a bit (gold 0): prove it with the existing look tests.

| scene | gold | shadow box | notes |
|---|---|---|---|
| rest, shots 1–4 | 0 | normal | sun fixed at the saved tau (an old save may hold any hour: ease it to 0.54 under the card's fade) |
| rest, last shot (low, still) | 0 → 1 with tau 0.54 → 0.73, 2.0 s, smoothstep | wide (`setShadowReach(true)`) | shadows turn; this IS the picture, no text |
| prints | 1 | wide | 26–40 m of prints must lie in the box |
| south | 1 | South's choice | moon dust: `light.warm` drives it, nothing extra |
| dark | crater's own shaders | none | its rock in the sun must match gold 1 at the rim: compare the two pictures, tune the crater's sun colour, not the main one |
| yui | the movie's own | – | on leaving: tau 0.73, gold 1, not `setSun(0)` |

With reduced motion the last shot of `rest` cuts from the noon picture to the evening one through a 0.6 s fade.
The reflected surroundings are redrawn every 4° of `look`: in the 2 s this would be ~7 redraws, a stutter on a phone. During the tween redraw **once**, at its end.
Tune `GOLD.el` between 8 and 12 against the drawings. **This number is untested**; nothing else in the plan depends on it.
The lunar clock of the HUD (`D.clock`) stays hidden from `rest` on.

## 6. Places, loading, throwing away

Measured in the old trial build (wt13, phone tier, software drawing, so times are only an order of size): plain 226k triangles / 87 calls / 75 textures /
98 geometries; crater on top of it 88 textures / 143 geometries, +36 MB of script memory (47 → 83). The **first** `enterDark()` held the page 3.9 s, and its first picture
2.1 s more. So building at the rim is out. Memory of a real phone was not measured.

| when | load | build | throw away |
|---|---|---|---|
| puzzle 4 begins (or a finished save is continued) | pack `workshop` (needed), pack `cabin` (as today) | step by step in calm moments, `core/packs.ts` | – |
| `rest` | (still waiting for them) | – | space and landing sets of the opening |
| `yui` | – | – | – |
| end of `yui`, in the black | – | crater step 1 | `dropPack('workshop')`, `dropPack('cabin')` |
| `south`, up to the valley mouth | South's assets are here already (from `prints` on) | crater, the rest: one step (≤ 12 ms) per calm frame | – |
| rim → crater | – | nothing | South's near props (after the cut) |
| end | – | – | – |

- **`dropPack(name)`** (new, `core/packs.ts`): dispose geometries, textures, materials; phase back to idle; `onPack` makers may run a second time. A recall of the movie
  fetches again behind the veil (`needPack`, 8 s limit, then the menu row gives back the menu with nothing lost).
- **`prepareCrater(): Generator`** (dark part): the building of `darkSet()` cut into steps, plus a last step that compiles its programs with
  `renderer.compileAsync` and draws it once at 64×36 into an unused target. `darkSet()` finishes all remaining steps at once if someone comes early (`?from=dark`).
- The plain is kept in memory while he is in the crater (coming back is part of the later `kit`), it is only not drawn. If a 4 GB phone fails,
  the first thing to drop is the plain's clip-map textures behind the `end`; not built now.
- **No visible wait**: `rest` is 22 s of loading time by itself. If `workshop` is still missing at its end: stay in the black with his breathing blue lamp (20 % – 35 %, 4 s), at most
  8 s; then go to `prints` without the movie and leave the movie unseen, so that it plays from the memories later (then listed as an exception by `state.missed`).
- iOS kills a page that holds too much: the three sets (movie, valley, crater) are never all built at the same moment. Order above guarantees it.

### The joints
1. **rest → yui**: his eye lamps go out, picture goes dark over 1.2 s, 0.8 s black, the screen 「BOLT-7 記録 #0001」.
2. **yui → prints**: last line 「次に目がさめたときも、ちゃんと、だれかいるからね。」, dark; the black stays; short silence (`WAKE.dark`; from the last picture to the words about 2.5 s); 「画面をタップして 目を開ける」.
3. **prints → south**: no cut. South begins by itself after 「……あの山へは、まだ行ってないわよね。」 and 3 s of silence (A).
4. **plain → valley**: he walks through. The main world cannot draw the ground there: a camera at the valley mouth shows torn slabs and holes
   (`plan/flow/mouth.png`), and the 128 m limit stops him. South owns this joint.
5. **rim → crater**: one cut hides the exchange. South's last shot stands at the rim and looks **north** to the small ship, whose window lights a little late. The crater's
   first shot stands at the same place and looks **down**. World (−20.5, 238.5) = crater (u 10.5, v 46.7). Same feet, same face direction, same hour. `goInto` in the frame of the cut.
6. **dark → end**: he stands in the light. No black.

## 7. Item 10: fuel gauge and flame marks — built, in `rest`

- New `src/world/ship-gauge.ts`: one dark plate on her hull with a canvas texture (512×256), 1 mesh, 1 draw call; child of the rocket's group so it leans with her.
  Look: `story/site/i/rest-fuel.jpg`: 8 empty windows in a row, over them the small flame (lit), the big flame (outline only), 「3%」. 0.9 × 0.45 m, on the engine skirt, height of his
  eyes when he stands on the step (about 2.4 m), on the side the first shot of `rest` looks at (movie part gives the azimuth).
- `setGauge({ percent, small, big })`. Marks lit = floor(percent / 12.5) → 0 at 3 %. Emissive 1.2, no bloom, no blinking.
- It hangs there from ship stage 4 on, dark; the small flame lights when the engine starts in the test fire (`story/test-fire.ts`, one call at the fire). None of the fire's shots
  is changed for it. `rest` is the first time it is **shown**.
- Fuel belongs to the save: `registerSave('fuel', { save: () => fuel.percent, load })`, 3 from `S.done` on. Nobody else writes it in this run.
- Not in the HUD, never said twice.

## 8. Item 11: 「ひとりでに進む」 — not built now

Its table (story-facts 12) begins at `c3-tower`; nothing in this run waits for a small act that could hold a player for ever, except the tap that opens the eyes: that
text stands from the start and its light breathes after 10 s. Leave a line in 「まだ作っていないこと」: item 10 done, item 11 due with `c3-tower`.

## 9. End card

After the crater's last line 「……もしかしたら、はじめてかも。」 stands 4 s of silence, camera at rest on the lit crater; then the card fades in over 1.2 s, music `light` goes on underneath.
Reuse `#end` (new filling from `ch2/end.ts` through a small `showCard({ title, text, buttons })` in `ui/overlays.ts`; chapter 1's statistics are not on it):

- title 「つづく」
- one line 「まっくらな底に、光がともった。」
- 「このまま歩く」 (large, has the focus) → card away, `S.phase = 'play'`, he walks in the lit crater as long as he likes; station `end`.
- 「オープニングから遊ぶ」 (ghost) → asks once more, as the pause menu does, before it deletes the save.
- 「思い出を見る」 with the buttons as today.

(A) words; the owner sees them on the next test page. The sentence 「この景色……前にも、見た。」 is **not** said here: it opens `kit`. Remove it from the crater's `SAY.end`.
`GOAL.done` 「試遊はここまで。このまま歩けます」 → `{ t: '', p: '' }`. From the pause menu the card does not come back.

## 10. Ways in for tests: `src/debug/from-hooks.ts`

`?from=rest|yui|prints|south|rim|dark` (also in the published build; only read at start, like `?try=`):
- `useStorage(prefix 'from-<station>:')`, so the player's own save is never touched, and each address has its own: the test page's 「くらやみの光」 does not go on where 「2章から遊ぶ」 was left.
- Start button: `continueGame({ ...emptySave(), chapter: 2, tau: 0.73 (rest: 0.54), fuel: 3, ext: { ch2: { at, clean: true } }, bolt })`, chapter 1's puzzles solved, ship stage 4, old prints up to 26 m.
  「つづきから」 goes on in that store.
- `rim` = `south` at South's last step (`southAt('rim')`): 10 m before the end, to try joint 5. `dark` = first entry, with the title.
- `__lw.ch2()` → `{ at, tau, gold, place, stage, packs }`; `__lw.goCh2(at)` jumps in a running game (calls `leave` first).
- `?try=dark` and `?try=seat` stay for tests; `debug/dark-hooks.ts` becomes a thin alias of `from=dark`.

Test-play page (`tools/pages/index.html`, `build.mjs`): four cards, 2 × 2 on a phone lying down.
| card | link | text under it |
|---|---|---|
| 最初から遊ぶ | `game/` | 1章から、くらやみの光まで。 |
| 2章から遊ぶ (new) | `game/?from=rest` | 1章の終わりの、すぐあとから。進み具合は、別に残ります。 |
| くらやみの光 | `game/?from=dark` | 凍ったクレーターだけ。 |
| いない席 | `game/?try=seat` | as now |
The separate `--dark` build is dropped. The game must then be built with split packs (not `packs-none`). The old address `dark/` gets a page that leads on to `game/?from=dark`.

## 11. Order of building, and checks

1. Chapter with empty stations (each: black, its name in small letters, tap = on) + save + `from` + guards of section 1. **Everything else can then be fitted in part by part.**
2. gold, gauge, cleanStrip. 3. crater split and stepwise. 4. movie, prints, south as they arrive. 5. end card, page.

Checks (`tests/e2e/ch2-flow.mjs`, held clock, ≤ 60 s each, one browser):
- a finished chapter 1 save → つづきから → no frame with `#end` visible, no end music, `at === 'rest'`; the same for an `rw` save after 「続ける」.
- at every station: reload at 3 moments (just entered, middle, 0.1 s before the end) → same station, right place, tau, gold; no plain visible before the veil opens.
- `leave` from every station by 「オープニングから遊ぶ」: `stage.now`, `place.now` null, gold 0, tau 0, veil 0, no button text, no tone; the opening starts.
- recall 「ユイの工房」 in the crater and in the valley: position, camera, light, buttons as before.
- skip `rest` and `yui` at 0.5 s and at the last second: same state as watched.
- `workshop` pack blocked (route abort) and slow (20 s): the run goes on, never longer than 8 s in the black.
- crater building during `south`: no step longer than 12 ms on the build machine's main thread at 4× (log the longest five), at the rim nothing left to do.
- chapter 1's pictures with gold 0: same as before, pixel for pixel. Unit tests: `ch2` ext load with broken values, station order, `dropPack` twice.
- a whole run on a real phone, once, looking at memory: cannot be done here.

## 12. Contracts: what this needs from the other three

**All**: export `enter(fresh): Promise<void>` that resolves when the part is over and leaves the end state set; `leave()` that is safe to call at any moment, twice too.
Never write `place.now` (only `into-place.ts`), never call `registerChapter`, never write the station, never `setSun` to anything but 0.73 without putting it back. Lines word for word from
story-script.md. No own title cards. Everything built lazily, nothing at import.

**Movie** (`rest`, `yui`, and the black up to the tap):
- `playRest()`: main world, starts by a cut 0.6 s after 「続ける」 from the ship at stage 4 with ember glow; 22 s; ends with him lying at W(−0.6, −38) = (x −0.6, z 38), came from the west.
  It says 「……あら。燃料が、3%しかないわ。」「あなたの電池も、もう空っぽね。少し、休んで。」「眠ってるあいだに、あなたの記録、見せてもらってもいい？」; two moves of his fingers are the answer.
  In its last shot it calls `evening(k)` (mine: tau + gold, k 0..1) and nothing else of the sun. Tell me the azimuth of the gauge.
- `playYui()`: ends fully black, silent, with its sets left; must not call `setSun(0)` when `CH.current === 2`.
- pack name `workshop`, one file, ≤ 6 MB; makers that can run twice; nothing kept in module variables after `dropPack`.
- Both with `skipFirst: true`; `playYui` also callable from the memories.

**South** (`prints` from the tap on, `south`):
- `southStation`, with steps of its own saved in its puzzles' data; `southAt(step)` for `?from=`, with `'rim'` among them.
- Drawn ground beyond ~130 m and rules instead of the 128 m limit; through `goInto` if it is a set of its own, with the same world coordinates, so that no position is converted.
- Ends standing at (−20.5, 238.5), camera at the rim looking north, after 「……帰りだけ、歩幅が、こんなに小さい。」, 「わたしは、暗いの平気よ。」 and the late window. Resolves **on** the last frame of that shot; I cut.
- `calm(): boolean`: true while walking without a scene or an act, so that the crater may be built. At least 60 s of it in total before the rim.
- Goal text, hints and `title` for each puzzle.
- a way to throw away its near props after the cut.

**Dark**:
- split `registerDark()` into `darkPuzzle` (a Puzzle, key `c2-light` kept) and `darkStation` (enter, leave, update). Its trial's save data stays readable.
- `prepareCrater()` in steps as in section 6. `enter(true)` begins with its shot down from the rim, at once, with nothing to build; the chapter title is called by me on that first frame.
- `leave()`: everything of place.md "to do" 3 (tone, palm, gaze, button, lamp).
- `onEnd` after 「……もしかしたら、はじめてかも。」, then he can stand and walk in the light while the card is up; no fade, no text of its own.
- `suspend` / `restore` for the movie recall: its scene, camera and light untouched by a movie in between.
- its sunlit rock next to the rim matches the main world's evening (section 5).
