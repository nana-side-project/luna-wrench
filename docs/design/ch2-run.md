# 1章の終わりから、くらやみの光まで

> 状態：作る順番を決めた文書（2026-12-31）。言葉は `story-script.md` のままです。時間は、距離と試作からの計算です。

**1章の試し点火のあと、「つづける」を押すと、そのまま2章へ進み、まっくらな底に光がともるまで続きます。**
慣れた人で約11分、ふだん遊ばない人で約26分の見込みです。

| 始まり（慣れた人） | 見えること、すること | |
|---|---|---|
| 0:00 | 船の胴の目盛りが、8つとも空っぽ。「3%」。ボルトは日なたに寝ころび、指を2回動かして「うん」。影がのびて、光が金色になり、古い足あとが浮かぶ | 見るだけ 22秒 |
| 0:25 | ムービー「ユイの工房」。ボルトの目から見た、いちばん古い記録 | 見るだけ 約95秒 |
| 2:05 | 画面をタップして、目を開ける。歩くと、靴が古い足あとに、すっとはまる。ふり返ると、足あとは山まで続いている | 遊ぶ 約40秒 |
| 2:45 | 船の日かげで、頭のライトがひとりでにともる。寒い所をさがして、トンテンカン | 約35秒 |
| 3:20 | **謎　声の届くところ**。中継器を背負って南へ。3つのランプが、どこなら全部ともるか | 約80秒 |
| 4:40 | **謎　古い足あと**。谷で3つに分かれる。何かを引いていたのは、どの足あと？ くらがりをぬけ、みぞを跳ぶ | 約60秒 |
| 5:40 | 穴のふち。行きと帰りの足あとがならぶ。遠くの船の窓が、少しおくれてともる | 約45秒 |
| 6:25 | **謎　くらやみの光**。「凍ったクレーター」。前に遊んでいただいた場所です。最後に手を上げるのは、遊ぶ人 | 約4分半 |
| 約11:00 | 明るくなった底で「つづく」。そのまま、いつまでも歩けます | |

**先に遊んでいただいた時から、クレーターで変わる所**
- 鏡にボルトの顔が映る所と、手が昔の手のあとにはまる所が、かならず見えます。
- 跳びおりたあと、次に見る物が画面のまん中に来ます。ふちの鏡は、惜しい時に、光が強くなって知らせます。
- 台本にない4つのひとことは、なくします。

**テストプレイの感想から、2章の全部の謎で守ること**
- 「立てる」「直す」「持つ」と出たら、かならずできます。出す時と、できる時を、同じ計算で決めます。
- 合った時は、何が合ったかが見えて、次に行く所へ目が向きます。
- 惜しい時は「3つのうち2つ」のように、どこまで合っているかが見えます。

**どこで閉じても、すぐ近くから続きます。** 1章を終えたセーブも、ここへつながります。
**今回は作りません**：氷の箱（`kit`）から先と、設定「ひとりでに進む」。

---

# For builders

Read this, then the paper of your part in `ch2-parts/` (`flow`, `movie`, `south`, `dark`). **This file and the signatures in the tree win over the papers**;
`story-script.md` wins over everything for words and order. All paths are in this repository.

## 1. Stations

The run is a list of stations (`src/chapters/ch2/state.ts`: `ORDER`), each a `Station` (`station.ts`), played one after the other by `index.ts`.
`south.md` and `flow.md` have the crack inside `south`; here it is a station of its own, so that two packages can build at once.

| station | file | package | picture when it starts | what `enter()` leaves behind |
|---|---|---|---|---|
| `rest` | `ship/rest.ts` | ship | a cut, when the reward card has faded (0.6 s after 「続ける」), hour 0.54, gold 0 | **dark** (veil 1, its own fade of 1.2 s), evening (1), prints (1), Bolt lying at (x -0.6, z 38), his new prints |
| `yui` | `index.ts` (flow) plays `story/movies/e-yui.ts` (yui) | flow / yui | dark; 0.8 s of silence, then the movie's own title | dark and silent |
| `prints` | `ship/wake.ts` | ship | dark; 2 s of silence, then 「画面をタップして 目を開ける」 (its own text, over the dark) | stick alive, picture open, near the ship |
| `crack` | `ship/crack.ts` | ship | goes on in the same picture | the crack closed, Bolt one step back from the hull at azimuth 74, `S.phase` 'cine' |
| `south` | `south/station.ts` | south | goes on in the same picture, with the walk to the mast at W(0.8, -2.6) | last frame of the look north from the rim, Bolt at (-20.5, 238.5), nothing in his hands, plain lamp off, music faded |
| `dark` | `dark/station.ts` | dark | a cut in that frame (no await between), first picture looks down | all lit, view at rest, 4 s after the last line. It `stays`: `leave()` comes only when `end` is left |
| `end` | `end.ts` | flow | the same picture | never ends: he walks |

Rules for every station (see the comments in `station.ts`)
- `enter(true)` begins at the beginning. If he is more than 3 m from where it begins, put him there (test addresses). `enter(false)`: from what the puzzle's `load()` was given; nothing there or nonsense → as `true`.
  A puzzle already solved: the station resolves at once with its end state (the crater: he stands in the light).
- `leave()` is safe at any moment and twice, also while `enter()` still waits. A run that was replaced must not touch anything afterwards: check your own number after every `await`.
- When it starts from a save the veil is at 1: call `openPicture()` once he stands. Only `prints` keeps the dark until the tap.
- Hour, gold, shadow reach and the strength of the old prints (1 in `rest`, `EVENING_TRACKS` after it) are set before `enter()`; only `rest` moves them, through `evening(k)`.
- Skipped = watched: the same end state. Every watched scene: `runSequence({ skipFirst: true, checkpoint: false })`.
- Every puzzle has `requires: [BY_STATION]`; its station calls `activate(key)` when it is his turn and `solve(key)` at the end. Its `goal()` counts through `Station.goal()`.
- Never write `place.now`, `stage.now` outside your own set, `light.gold`, `state.at`; never call `registerChapter`. Nothing is built, registered or listened to at import.
- Japanese only in `lines.ts` of your folder (`ship/lines.ts`, `south/lines.ts`, `dark/lines.ts`, `lines.ts` for flow) and in `e-yui.ts`. Words marked 案 in the papers are drafts: keep them few.

## 2. What the four papers disagreed on, decided

| question | decision |
|---|---|
| Who opens 「ボルトの記録」 (`setHand()`) | **dark**, when the hand fits at mirror C: the script puts the record after that line. Not South |
| Gauge | the movie paper's numbers: azimuth -20, y 4.15, 1.16 x 0.62, 0.24 m out, tilted 2 degrees. Built by **ship** (it owns the shot) |
| Black before the tap | text and tap: **ship** (`wake.ts`). The veil stays at 1 from the last frame of `rest` to the tap |
| Lamp on his forehead | lights **by itself** in the shade, no button, no sign how to switch it on. One look everywhere: `HEADLAMP.color`, soft edge .5. `headlamp.mode = 'auto'` from `crack` on, 'off' at the cut to the crater, which has its own |
| When the crater is built | not during `yui`. First step in the dark after `dropPack`; then in every `calm()` frame; then in the 9 watched seconds of the relay; what is left, during South's last shot (at most 8 ms a frame) |
| Clock of 「ミラに聞く」 | 45 s without a new result, everywhere. It stands still while he turns a mirror or walks along an old trail (`busy()` of a station). By flow, except in a station with `ownAsk` (`dark` counts the same way for itself) |
| Waiting before the end card | dark waits 4 s and returns; the card comes at once |
| Strip smoothed before he sleeps | x -4.5..3, z 24..46 (union of all wishes), once per save (`state.clean`), by flow before `rest`, and before `prints` if that is where the save begins |
| Mirror A | dark gives `mirrorAModel()`; **south** stands it at the rim, lights it, and has the glint seen from the hill. It is already mended and does not move there |
| The hole in the plain's world | **land**: an unlit black sheet, nothing of the old ramp or mirrors |
| Ground at the rim | dark's `plan.ts` owns the height (v 45.6 to 49.8 = floor y 2); land cuts the plain to it within 5 cm |
| Groove over the edge | ends at world (-25, 238.8) on both sides, 0.35 m wide, step 0.6 out and 0.42 back; dark draws it on in the crater, not on its floor |
| Two `evening.ts` | `world/evening.ts` = light (`evening(k)`); the walking rules are `world/valley-rules.ts` (land) |
| `evening`'s gold against a baked look | the sun's **direction** at 0.73 is never changed. Differences at the cut are tuned in the crater's colours |
| `showChapterTitle('' , …)` | first argument `null`. Called by flow in the first frame of `dark`, only when fresh |
| Length of the movie | 96 s, as laid out. No line hurried |
| Yui from the outside, or his eyes | his eyes (script); the outside cameras stay unused in the shot table |
| Record card, 「ユイの工房」 among the memories, one row 「ミラに聞く」 | flow |
| 1.6 s in which he puts the mast on his back | watched, by itself, as the first thing of `south` |
| Old crater tables in `areas/south.ts` | dark deletes its unused `raise.ts`, `raise-score.ts`, `fallen.ts` (and their tests); land deletes the tables except `MIRRORS`, which goes at the end of the joining |
| Chapter 1's start | the first three `OUT_PTS` stay as they are, so its pictures do not change |

### After the review (2026-12-31): what was found by trying it, and what holds now

Pictures of the real ground in this light: `?from=prints`, `__lw.tp`, `__lw.cam({ free })`. The colour of `GOLD.el` 9 stands well beside `link-sleep` and `link-prints`; what did not were the prints.

| found | now |
|---|---|
| In the evening the old prints and the groove were hardly to be seen in the built game; the drawings the owner approved show them plainly, and `rest`, `prints` and puzzle 2 live on them | `faintTracks(k)` goes to 2; the evening is `EVENING_TRACKS` 1.5 (in the tree). `rest` eases 0.22 → `EVENING_TRACKS`. Chapter 1 stays at 1. **land** tunes it: at 844 x 390 the nearest ten prints of each row and the groove must be told from the ground at a glance |
| `sunVisAt` knows only the land in the valley's box: in the ship's shadow it says "sunny", so the lamp would never have come on at the crack | `world/sunlight.ts` `inSun(x, z)` (in the tree). The lamp and everything else asks this, never `sunVisAt` |
| The big stone and its ring of prints (x -34 to -26, n -142 to -150) lie in deep shade; the south paper counts them among what he sees first at the fork, 18 m away, beyond his lamp | **land** and **south** look at one picture from the fork first: the three trails must be told apart without the lamp. If not: raise the prints' darkness in the shade, then move stone and ring 6 m east into the sun |
| The front ridge had no collider in the game: a jump from the saddle lands on its crest, where three lamps are lit too, and puzzle 1 is over by accident | in `valleyRules()` (in the tree), with the big stone. land keeps both |
| `valleyRules().keep` sent him to (0, 0) when he began outside its limits (`?from=valley`) | mended in the stub; land keeps the behaviour |
| `tickPacks` stands still while a scene runs: whoever continues an old finished save would have fetched the workshop only after `rest`, in the black, and lost the movie on a slow line | `wantPack(name)` (in the tree): called at the start of `rest`, 22 s before it is needed |
| He makes new prints on top of the old ones his feet fall into (they are set before `stepFit`) | `fitsNow()` asked in `main.ts` (in the tree) |
| The music of chapter 1 plays phrases of its own beside the ship at dusk, over the 3 s without sound | `prints` and `crack` run under `valleyRules()` too, set by the chapter: no music by itself |
| Mira's idle words come 40 s after the last touch once asking is on, among them 「……ボルト？　いるよね。」, which gives away the end of the story | off in this chapter (`hintCfg.nudges`, in the tree) |
| A station replaced while its scene ran got the last word: black picture | `play()` lets the scene end first (in the tree) |
| `rest` would have begun under the reward card | it begins when the card has gone (in the tree). `rest.enter()` does not wait 0.6 s itself |
| A skilled player can stand the mast before she has said why they go south; 「届いた。」 would come before 「行ってみましょうか。」 | The first line of the way begins while he puts the mast on his back; 0.8 s between lines. Lines still unsaid when he presses 「立てる」 are said over the picture of him setting it up, then the lamps light and 「届いた。」 comes. The order of the script never changes |
| Following the groove he meets the edge of her voice before he has understood the lamps | at the edge the lamp of the ship on the card blinks once, in the same moment as the words |
| Yui speaks in Y6 without the receiver in the picture; the script has it at the edge of every workshop picture while she speaks | Y6 (and Y3, Y10): the receiver itself, or its light falling on something at the edge, in time with 「ツ」. Not over the line or the 7 |
| In `rest` she speaks of the battery before he sways; the script has it the other way round | eyes sink from 8.0, he sways at 8.7, her line at 9.4. The length stays |
| `south.md` says the rim is the only place where both rows are seen side by side. On the plain and at the mouth they already run 1.1 to 2 m apart (chapter 1 shows it) | What is new at the rim is the length of the steps: 0.6 against 0.42. South makes *that* readable: both rows whole, from the side of the sun, for the 3 s after the line. Before the rim no camera is set on both rows |
| Waiting for a sign: 25 s without a glint in `prints`, 30 s without one at the crack | 12 s and 15 s: they are quiet, and he has just watched for two minutes |
| Continuing a save in the crater builds all of it at once: 4 to 6 s of a page that does not answer | `dark.enter(false)` runs `prepareCrater()` behind the veil in steps, one or two a frame, his small blue lamp breathing on the black (flow gives `breathe(on)`), never a page that stands still |
| The movie watched again from the menu in the crater: workshop, cabin, crater and plain together in memory | flow drops `workshop` and `cabin` in the same moment the recall ends, and never makes them ready ahead of time while in the crater. Save first (it does). To be watched on the owner's phone |

Today's cost, before anything new, phone tier: ship from the crack's side **268k triangles / 88 calls** (the paper hoped for 235k), last look back 220k / 77, `rest` 212k / 90, all others under 182k / 70.
At the ship only 32k triangles are left for gauge, crack, plate, mast and frost together: **ship** and **south** stay under 8k there.

## 3. Shared interfaces (all in the tree, all compile)

```ts
// chapters/ch2/station.ts                                              flow
interface Station { at; enter(fresh: boolean): Promise<void>; leave(): void; update?(rdt, now): void;
  goal?(): GoalText | null; hint?(): string | null; calm?(): boolean; ownAsk?: boolean; stays?: boolean }
const BY_STATION: string;  openPicture(secs?: number): void;  sayEdge(): void;  blankStation(at, over?): Station        // blank: goes with the last stub
// chapters/ch2/state.ts                                                flow
const ORDER, state: { at: At; clean: boolean; hand: boolean; missed: boolean };  setHand(): void
// chapters/ch2/index.ts                                                flow
registerCh2(): void;  play(at: At, fresh: boolean): Promise<void>;  run: { on; below; no };  askFrom(step: SouthStep | null): void
// chapters/ch2/ship/*                                                  ship
const restStation, printsStation, crackStation: Station;  const crackPuzzle: ChapterPuzzle           // 'c2-crack'
// chapters/ch2/south/station.ts                                        south
type SouthStep = 'way' | 'relay' | 'valley' | 'trench' | 'rim';  const southStation: Station
const southPuzzles: readonly ChapterPuzzle[]                                                         // 'c2-relay', 'c2-trail'
southAt(step: SouthStep): void
// chapters/ch2/dark/station.ts                                         dark
const darkPuzzle: ChapterPuzzle, darkStation: Station                                                // 'c2-light', as the trial's data
// world/dark                                                           dark
prepareCrater(): Generator<void>;  mirrorAModel(): THREE.Group;  floorPhoto(): string
// world/evening.ts, render/lighting.ts                                 flow     (works)
evening(k: number): void;  light.gold: number;  GOLD.el (config/tuning.ts)
// world/into-place.ts                                                  flow     (works)
setRules(here: Place | null): void;  suspendPlace(): () => void;  comeOut(): void
// core/packs.ts                                                        flow     (stub)
wantPack(name: PackName): void                                          // (works) fetch it now, whatever goes on
dropPack(name: PackName): void                                          // pack 'workshop' is listed; nobody fetches it before onPack('workshop', …)
// story/movies/index.ts                                                flow     (works)
Movie.chapter?: number;  Movie.recap?: string;  addMovie(m): void;  playMovie(m): Promise<void>       // ends dark
// story/movies/e-yui.ts                                                yui
const yui: Movie
// world/ship-gauge.ts, headlamp.ts, old-fit.ts                         ship
setGauge(g: Partial<Gauge>): void;  gaugeFrame(): { mid; right; up; out }
headlamp: { mode: 'off' | 'auto'; k };  stepHeadlamp(rdt): void;  resetHeadlamp(): void
oldFit: { on: boolean; now: Fit };  onFitStep: ((f: Fit, nth: number) => void)[];  fitAt(x, z, face): Fit;  stepFit(rdt): void;  fitsNow(): boolean
// world/terrain/region.ts, valley-rules.ts, valley-rows.ts, old-tracks.ts  land
openSouth(on: boolean): void;  southOpen(): boolean;  inWalk(x, z): boolean;  edgeDist(x, z): number
valleyRules({ open(): boolean; edge(): void; music }): Place;
rowPrints(row: OldRow): readonly OldPrint[];  rowWays(row): readonly (readonly WayPoint[])[]          // (work: the new rows, on the plain and in the valley)
faintTracks(k: number): void;  EVENING_TRACKS                            // (works) 0 nothing, 1 chapter 1, 2 darkest
// world/sunlight.ts                                                    ship     (works)
inSun(x, z): number;  shipShade(x, z): number                            // 0..1, 1: the evening sun reaches the ground
// audio                                                                        (works)
pianoNotes('0 A4.40 0.4 D5.38'): boolean                                // single notes over whatever plays; audio/music/score.ts has the notation
audio/cues/{yui,ship,south,dark}.ts                                     // your own sounds: they become names for cue()
// ui                                                                           (works)
lids(k: number | null): void                                            // ui/movie-ui.ts: his lids, 0 open .. 1 shut, moved by you; null gives them back
breathe(on: boolean): void                                              // his small lamp on the black, for a wait
zoomCam(fov | null, ms)                                                 // camera/rig.ts, was there: the lens for a shot in the world
showChapterTitle(no: number | null, name, ms);  verbs 'mend' 直す, 'tug' 引く, 'hail' 手を上げる; any other word: ActionLabel.say
```
A signature is changed only if it cannot be kept, and then said first in the final report of the package. Adding an optional field is free.

Who calls the steps of a frame: `stepHeadlamp`, `stepFit` by the station that is on (`crack`, `prints`, `south`), after `animateBolt` in the frame. `openSouth(true)`, `setRules(valleyRules(…))` by `south.enter()`, both taken back in its `leave()`. For `prints` and `crack` the chapter sets the same rules, closed.
A station that wants another camera in the open spreads them: `setRules({ ...valleyRules(o), view, gaze })`. The chapter's `update` comes after `animateBolt` and `updateCamera`, before the picture is drawn: a camera sinks one frame late, which nobody sees.

## 4. Six packages, at the same time

Nobody touches a file of another package. A file in no list: leave it, and write down what you needed. In everybody's frozen list: `config/tuning.ts`, `ui/hud.ts`, `audio/sfx.ts`, `package.json`,
`docs/ARCHITECTURE.md`, `CLAUDE.md`, `main.ts`, `debug/index.ts` (flow alone may change these). New numbers go into a file of your own under `config/`.
All paths under `src/` unless they begin with `docs/`, `tests/`, `tools/`, `art/`.

### flow: the frame round it all
- **Goal**: chapter 1's end runs into the stations, every second can be closed and continued, the menu knows the chapter, the end card stands, the test page has the ways in.
- **Files**: `chapters/ch2/{index,station,state,end,lines}.ts`; `main.ts`; `game/{flow,chapters,save,place,fuel}.ts`; `core/{packs,models}.ts`; `render/{lighting,renderer,stage,haze}.ts`; `world/{evening,into-place,sky}.ts`; new `world/clean-strip.ts` and what it needs in `world/{iron-dug,cell-map}.ts`, `world/terrain/{comb-map,track-map}.ts`, `fx/ground-marks.ts`;
  `story/movies/index.ts`; `story/sequencer.ts`; `audio/{sfx,music}.ts`; `ui/*`, `styles/*` (but new style files of others); `index.html`; `config/tuning.ts`; `debug/{from-hooks,index,movie-hooks}.ts`; `tools/pages/*`; `package.json`; `tests/unit/{ch2-run,packs}.test.ts`; `tests/e2e/ch2-flow.mjs`; `docs/ARCHITECTURE.md`, `CLAUDE.md`.
- **To do**: `ch2-parts/flow.md` 1 to 5, 6 (`dropPack`, loading table: pack `workshop` fetched from puzzle 4 on, before the cabin; at most 20 s in the dark while it is on its way, his lamp breathing, not at all once it has failed twice; then on without it with `state.missed`), 7 only `fuel`, 9, 10. In `index.ts`: `yuiStation` with `needPack`, drop, 0.8 s; the crater's steps; the 45 s clock; rows 「ミラに聞く」 and 「ボルトの記録」
  (they must be there before `initMenu()`, or the menu learns to draw them late); greeting for `crack`, `south`, `dark` ('' = first line only). `resume()` already darkens the picture, but the greeting's `fadeFromDark` runs before it: no frame of the plain may show.
  The surroundings that metal reflects are drawn anew every 4 degrees of `look`: once at the end of `evening`'s way, not on it. `GOLD.el` 9 looks right beside the approved drawings; leave it unless a later picture says otherwise. `breathe(on)` in `ui/movie-ui.ts`: his small lamp on the black, for every wait of more than 1 s.
- **Checks**: `ch2-flow.mjs` as in `flow.md` 11, with the blank stations: finished chapter-1 save, reward save, reload in every station, 「オープニングから遊ぶ」 from every station, recall of a movie inside a place. Chapter 1's pictures with gold 0 pixel for pixel as before.
- **Dev entry**: `?from=rest` … `?from=end`; `__lw.goCh2(at, fresh)`, `__lw.ch2()`.

### yui: the movie 「ユイの工房」
- **Goal**: 96 seconds, 12 shots, her hands alive; the notch, the two blinks of the window and the line on the post cannot be missed.
- **Files**: `story/movies/e-yui.ts`; `actors/{yui,bolt-stage,bolt-wipe}.ts`; `world/{workshop,notch,cabin}.ts`; `render/{batch,shrink}.ts`; `config/yui.ts`; `assets/{packs,packs-none}.ts`, `assets/models/workshop.glb`; `audio/cues/yui.ts`; `art/pending/workshop/*` → `art/blender/`; `tools/ch2-poses/*`; `tools/film-movie.mjs`; `debug/yui-hooks.ts`; `tests/unit/{yui,cabin}.test.ts`; `tests/e2e/ch2-movie.mjs`.
- **To do**: `ch2-parts/movie.md` 2 to 8. Makers for `onPack('workshop')` in an exported function `readyWorkshop(): PackStep[]` of `world/workshop.ts` that can run twice. **Film the wave of Y2 first**; if the hand looks bad, take every "simpler" form at once.
- **Checks**: `movie.md` 8 (words letter for letter, same place and size of the round thing and the hole within 6 px and 5 %, exactly two blinks, `armLeaves`, skip at three moments, twice in one session). Chapter 1's movies A to C before and after the new ring.
- **Dev entry**: `?from=yui`; `__lw.yuiAt(second)`; `npm run film:movie -- <folder> --id c2-yui`.

### ship: everything beside the ship
- **Goal**: `rest` (22 s), the tap, boots that fall into the old prints, the look back, the crack.
- **Files**: `chapters/ch2/ship/*`; `world/{ship-gauge,headlamp,old-fit,sunlight,ship-plates,ship-mend,rocket}.ts`; `story/{mending,test-fire}.ts`; `actors/{bolt,bolt-anim,bolt-mend,controller}.ts`; `config/{ship,mend}.ts`, new `config/ch2-ship.ts`; `audio/cues/ship.ts`; `debug/{ch2-ship-hooks,ship-hooks,mend-hooks}.ts`; `tests/unit/{ch2-ship,mending}.test.ts`; `tests/e2e/ch2-ship.mjs`.
- **To do**: `ch2-parts/movie.md` 1 and the gauge; `ch2-parts/south.md` 2 and 3. `rest` sets `evening(1)`, `faintTracks(EVENING_TRACKS)`, Bolt's place and his new prints when skipped too. In the last shot he must lie in the sun (script): the ground at (-0.6, 38) slopes away from the evening sun, so look at that picture early. The small flame of the gauge lights with the engine in the test fire; nobody is shown it before `rest`.
  The crack never asks for iron. `prints` ends 3 s of silence after 「……あの山へは、まだ行ってないわよね。」; `crack` begins with 「船の下のほうが、なんだか寒いの。……見てくれる？」.
- **Checks**: the word 「直す」 stands exactly where the press mends (2000 places); the scene of the look back comes between n -38 and -26 however he walks; skip of `rest` = watched; pictures beside the approved ones (`rest-fuel`, `link-sleep`, `link-prints`, `south-crack`).
- **Dev entry**: `?from=rest`, `prints`, `crack`.

### land: the ground from the mouth of the valley to the rim
- **Goal**: he can walk from the ship to the rim, and nothing on the way looks torn. No play, no words.
- **Files**: `areas/*`; `world/terrain.ts`; `world/terrain/*` except comb-map and track-map (flow); `world/{valley-rules,valley-rows,old-way,old-tracks,clutter,props,banks,broad,casters,macro,layout,temperature}.ts`, new `world/valley-rocks.ts`; `assets/manifest.ts`, `assets/models/{rim,rocks}.glb`, `assets/textures/ground_south*`; `art/blender/game_ground.py`; `tools/bake*`; `debug/{map,world-hooks,old-way-hooks}.ts`; `tests/unit/{ch2-world,ch2-light,ch2-temperature,ch2-terrain,ch2-bake,ch2-land,old-way,landscape,world-parity}.test.ts`; `tests/e2e/ch2-land.mjs`.
- **To do**: `ch2-parts/south.md` 6 (rows, wheel track, gully, trench marks: the data and the stones), 7.4 (the notch), 8, 9 (rocks), and the black hole. The new rows are in `valley-rows.ts` already: draw them. **First commit, in good time**: `valleyRules` with real edges and the 42 degree rule, which holds for a landing after a jump too (he comes down 2 m higher than he left). One re-bake with both new features. Count the samplers before adding any.
  With the south closed every picture of chapter 1 is unchanged. Loaded with the game: at most 0.8 MB more.
- **Checks**: the unit tests of `south.md` 11 that speak of ground, rows, flood fill, window seen from the closing eye; pictures at mouth, fork, slit, trench, rim at 844 x 390; triangles and calls in the five views.
- **Dev entry**: `?from=valley`, `trench`, `rim` with `__lw.tp`; new hook `__lw.land(true)` opens the south and sets the rules without a station.

### south: two puzzles and the look back
- **Goal**: the relay (three things to see at once, the hill beside him), the prints (what was pulled, went that way), the rim.
- **Files**: `chapters/ch2/south/*`; `game/{relay-sees,los}.ts`; `world/{relay-mast,mira-lights,mira-panes,halo}.ts`; `config/relay.ts`; `styles/ch2-south.css` (imported by `south/`); `audio/cues/south.ts`; `debug/ch2-south-hooks.ts`; `tests/unit/{ch2-south,mira-lights}.test.ts`; `tests/e2e/ch2-south.mjs`.
- **To do**: `ch2-parts/south.md` 4 to 7, 10. Height of the mast 1.5 m lives in `config/relay.ts`. The photo card shows nothing while `floorPhoto()` is ''. The feel under his boots comes from `oldFit` (ship) and is empty until joined: write the puzzle against `Fit`, test it with a made-up one; the rows are real already.
  Begin with one picture from the fork at 844 x 390 (what can be told apart there decides puzzle 2), before any code of `trail.ts`.
  No teaching line, no "wrong" sound; the button's word and the act ask the same `relaySees()`.
- **Checks**: `south.md` 11 (five places, 50 to 90 cells all within 10 m of the top, 「立てる」 ⇔ solved in 2000 places); a skilled and an unskilled run by touch; reload in every row of `south.md` 10.
- **Dev entry**: `?from=south`, `relay`, `valley`, `trench`, `rim`. Until land has joined, the ground beyond 130 m looks torn, but it can be walked.

### dark: the crater as a station
- **Goal**: the trial becomes the last part: face, hand, 「……ひとりで、ここまで。」, a clear landing, no stall when it is built.
- **Files**: `chapters/ch2/dark/*`; `world/dark/*`; `debug/dark-hooks.ts`; `audio/cues/dark.ts`; `tools/{dark-solve,film-dark}.mjs`; `assets/textures/floor-photo.jpg`; `config/ch2-dark.ts`; `tests/unit/dark-floor.test.ts`; `tests/e2e/dark-floor.mjs`; `docs/design/dark-crater.md`.
- **To do**: `ch2-parts/dark.md` 1 to 7. **First commit, in good time**: `mirrorAModel()` and `floorPhoto()`. `?try=dark` keeps working until the whole has joined; then it is an alias of `?from=dark`. What is not drawn while a place has a ground of its own (sky, filings, ship steps) is `main.ts`: tell flow which steps.
- **Checks**: `dark.md` 8, the landing test on 844 x 390 and 667 x 375, `node tools/dark-solve.mjs`, `budget.mjs dark` with a basket of level 4, `leave()` from everywhere.
- **Dev entry**: `?from=dark`, `?try=dark`.

## 5. Joining

Order: **land → dark → ship → south → yui → flow**. The files do not meet, so each join is a merge without conflicts; a conflict means a rule was broken. After each: typecheck, unit tests, build, that package's own e2e, and the seam to its neighbour:
1. land: `?from=rim` stands on ground; chapter 1's gallery unchanged. 2. dark: main world and crater from the same eye 3 m over the rim, sunlit ground within 8 of 255 in each channel; ground within 5 cm.
3. ship: `rest` → dark → `prints` without a frame of light. 4. south: feet fit in the valley, string beside the groove; the cut at the rim keeps feet and facing. 5. yui: pack fetched and dropped, no more than 20 s of dark, and that only while it is still on its way.
6. flow, last: `main.ts` calls `registerCh2()` before `initMenu()`; the test 「the finished game does not know chapter 2」 and `blankStation` go; `package.json`, `ARCHITECTURE.md`, `CLAUDE.md`, the test page.

**Then the whole run** (`tests/e2e/ch2-run.mjs`, in parts of about a minute, touch, `?tier=phone`, held clock)
- a real finished chapter-1 save (basket 4, 100 iron) from 「続ける」 to 「つづく」: stations in order, no page error, the script's lines of 2-1 to 2-5 letter for letter in the log and no other line of Mira unless help was asked;
- reload just after the beginning, in the middle and just before the end of each station; skip of everything that can be skipped; reduced motion once;
- 「オープニングから遊ぶ」 from every station: opening as in a new game, chapter 1 playable;
- triangles ≤ 300k, calls ≤ 120 in 12 named views; longest frame of work while the crater is built ≤ 12 ms; mean brightness never white;
- iron, tools and plates the same before and after; `?try=seat` still works;
- a film of the whole run at 2 pictures a second, looked at from beginning to end by somebody who did not build it. Then the owner's phone: memory, heat, and how the pieces feel after one another.
