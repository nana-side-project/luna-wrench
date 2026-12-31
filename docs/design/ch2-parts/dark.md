> One of the four papers behind `../ch2-run.md`. **Where they differ, `ch2-run.md` and the TypeScript signatures in the tree win.**

# DARK: the crater as the last part of the run (`dark`, script 2-5)

Paths are in wt18 (branch h-ch2, crater merged). Read `plan/place.md` and `plan/flow.md` first; where this file is silent, flow.md rules.
Frame D(u, v): m east, m north, h over the upper floor (`world/dark/plan.ts`). World x = u − 31, z = 285.2 − v, y = h − 34.
A, B, C = mirrors; G = lamp globe; M = clear ice in the floor. (A) = decided here, not by the owner.
What was done for this: the third trial (wt13/dist) played through by touch at 844 × 390, held clock, 21 pictures looked at; own probe of rim, landing and mirror C;
a small simulation of hands on the rim mirror. No real phone and no person who does not know the way.

## 0. Verdict

The puzzle stays as it is: places, light, order, the end picture. **Do not move A, B, C, G, rocks or blades.** What is built now is:
1. words and order as in the script (section 1), 2. one scene for his face and one for the hand (2), 3. five repairs of clarity (3), 4. chapter wiring (4), 5. the rim's join (5), 6. end (6), 7. cost (7).

**Upper mirror, fresh eyes: yes, solved in trial 3.** When he takes hold of it the picture holds one blue-white glint and, a hand's width beside it, the spot of his light. A push to
the side reached B after 0.7 s in the played run. In the simulation (40 hands each): aiming at the glint, median 0.7 s, worst 1.9 s; pushing left and right without aim, median 2 s,
80 % within 9 s; pushing in *all* directions without looking, more than half are not there after 90 s. So the only one who can still be lost is he who does not see the glint
and wanders off. Section 3.1 is for him. This is a machine's hand, not a person: watch it at the next test.

**What is not clear in trial 3**: after the leap he stands before bare dust. In my probe the camera still looked down on him and his lamp's patch 2.5 s after landing, with B
hidden behind the compass strip. The one thing he has just lit is not in the picture. Section 3.2. This is the most important repair.

## 1. Script 2-5 against trial 3

| Script (quoted) | Trial 3 | Change |
|---|---|---|
| 画面「凍ったクレーター」 | only as title of the card | flow calls `showChapterTitle('', '凍ったクレーター', 4000)` on our first frame |
| ふちに、夕日を受けた古い鏡が1枚。動かすと、はるか下の闇の中を、日だまりが飛びまわる | there. Standing, nothing to mend | none. `raise.ts`, `raise-score.ts`, `fallen.ts` stay unused |
| 跳びおりて、約6秒。砂けむりの坂をすべり、ライトがともる | there (`dark.down`, lamp below h 34) | none |
| ミラ「……霜。何十億年も、ここで光を待ってたのかな。」 | there, in the fall under h 20, runs on after landing | none. The frost line itself lies at v 0, dust north of it: keep |
| 鏡に、ボルトの顔が映る（だれの目：ボルトの目から） | only if he happens to stand right before a glass. In the played run it **never came**; B lies almost flat towards A and shows him nothing | always, at C, first person: section 2.1 |
| ミラ「……あなた？」「ふふ。そんな顔、してたのね。」 | same, same words | moved into 2.1 |
| 足が霜で凍りついた鏡。ふちに、手のあと。霜がとけて、ボルトがつかむと、指がぴったりはまる | snow heap, melting and print are there, but his body hides the print in the usual view | own near picture: 2.2 |
| ミラ「……その手の、あと。」 | also said after a mere 回す | only in 2.2 |
| 鏡を、持ち上げる。3秒 | jumps on his back at once | 3 s, seen: 2.2 |
| ミラ「……ひとりで、ここまで。」 | **missing** | add `SAY.alone`, 2.2 |
| ここから先は、メニューの「ボルトの記録」 | missing | 2.2 sets `state.hand = true` (flow's row reads it). Not announced |
| 鏡から鏡へ光をつなぎ、すきとおった氷の中を通す。最後に、丸いランプを氷の輪のまんなかに立てる | there | none |
| すべての音が止まる | there (`hushMusic`, `craterTone(0)`; 0.6 s of nothing) | none |
| 闇だった所に、高さ81mの壁が現れる | there, in the same frame | none. The number is never shown |
| ボルトが手を上げると、壁の影も手を上げる | there, but he does it by himself | the player's press: 6 |
| ミラ「……ぜんぶ、ともった。」 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 | there | none |
| – | 「この景色……前にも、見た。」 at the end | **delete**: it is said in `kit` |
| – | 「わ……足もとを、光が。」「ふふ。あなたが、明かりみたい。」「……きれい。ひとつ、起きた。」 | **delete** (`SAY.vein`, `globe`, `inner` and their `say()` calls in `notice()`): not in the approved script, and they say what the picture shows. Keep the `sight()` calls |
| – | 「光って、まっすぐしか行けないのね。」 | keep as a hint only, for who is lost |

The order becomes frost → face → hand → alone → all lit → first time, as in the script, whatever way he plays: face and hand both hang on C, and without C nothing ends.
Card lines stay: 「あの氷を、根もとまで光らせたい」, 「七枚の氷、ぜんぶに光を」. They answer the owner's 「どうなれば達成なんだっけ？」. They and the hints are drafts (案).

## 2. Two scenes at mirror C (`chapters/ch2/dark/old-mirror.ts`, new; called from `visit.ts`)

Both run through `runSequence({ skipFirst: true })`, `dark.aside = true`, `run.busy = true` (stick dead, help clock still), and give the stick back with `back(700)`.
Reduced motion: same cuts, no travelling. Neither runs while he carries something or `run.hand` is set. C keeps its light and its azimuth.

### 2.1 His face (`c2-dark-face`, 6.5 s)
- **Starts** in `notice()`: not `seen['say:face']`, nothing on his back, on the ground, h < 2, `flat(him(), C) < 2.6` for 0.25 s. The snow need not be gone: glass and rim stand
  out of it. If he already has a hand on C, it waits until はなれる. If he has pressed 回す or 持つ on C before it came, the scene plays first and the press is carried out after it.
- **Where he stands**: along the glass's front normal n (from `things.C.plate`, +z), 1.55 m from its middle. With C as found n points to az ~346°: D(−19.9, −3.0), free ground. If `stand()` says no
  (he has turned it to the ridge), try n ± 10, 20, 30°; if none is free, do nothing and try again at the next approach. Put him there in the frame of the first cut (≤ 3 m, hidden by it), facing the glass.
- **Picture**: first person. Eye = B.pos + 1.52 up, 0.24 m before his face, 0.10 m to the right; look at the middle of the glass. The fading mirror picture `faceIn(things.C)` already draws
  him from behind the glass; set `dark.noFace = false`, and its `m.face.k` to 1 within 0.5 s. His own lamp lights the face from below the brow: take `lampWant` to 0.35 for the scene, so that his face is not a white spot.
- **0.0** cut, silence, his round eyes in the old glass, frost at its edge. **0.9** he tilts his head (`B.tilt = 1`), the image too. **1.4** 「……あなた？」 **after it + 0.6** 「ふふ。そんな顔、してたのね。」
  **+ 0.9** back behind him, over his shoulder, the glass and a corner of the print side in the picture.
- Delete the old way to these lines (the 0.8 s test with `dark.sees`). His face may still be seen in any glass he stands before, without words.
- Skipped: the lines count as said.

### 2.2 The hand (`c2-dark-hand`, about 11 s), at the first 持つ with the snow gone
Replaces the block in `take('C')` from "the first time he steps behind it" and the `print()` calls (also in `letGo()` and `update()`). Later times stay as now (0.35 s, no scene).
Print in the world: `p = things.C.plate.localToWorld(−C.half − 0.03, PRINT.y, −0.06)`, b = back normal of the plate (local −z), s = local +x.

| s | |
|---|---|
| 0 | `standBy('C')`; he is set on the place behind the glass in the cut. Camera at p + b·0.85 + s·0.40 + up·0.18, looking at p, 40° lens (`camera.fov`, put back at the end). **The empty print, three broad fingers in the frost.** Nobody in the picture |
| 1.1 | his hand comes in from the right and lies down: `B.palm.k` 0 → 1 over 0.7 s, slowing. A soft touch (`snapOn` at 0.25) at the end. The three fingers cover the three marks exactly |
| 2.6 | 「……その手の、あと。」 |
| line end + 0.8 | cut: 3.4 m from him, 40° off his front, eye 1.2 m high, C and he whole. **He lifts it, 3.0 s**: new `dark.lift` 0..1 (−1: not). `glasses()` puts `c.root` between its place on the ground and its place on his back with smoothstep; 0–0.5 s only a rock (`dark.pull` curve at half strength), powder(8), `iceTug`; at 3.0 `snapOn`, `dark.carried = 'c'`, `state.hand = true`, save |
| 3.0 + 0.3 | the stick is his |
| 3.0 + 0.8 | 「……ひとりで、ここまで。」 in the subtitle while he already walks. Prio `story`; dropped by nothing |

- If the light is on C, his body and hand must not cut it (`dark.aside`). If B's light is not there, his own lamp at 0.6 on the back of the glass: the print must read as dark on pale (pixel check: the marks < 55 % of the frost beside them).
- Skipped: C on his back, `state.hand = true`, no line afterwards.
- Page closed in it: `seen.fit` is only written at `snapOn`, so it comes again at the next 持つ.

## 3. Repairs of clarity

**3.1 The rim.** (`light.ts`, `set.ts: stars()`, `visit.ts`)
- *Nearly right is seen.* While B is dark and a hand is on A, B's glint grows with the nearness of the spot: brightness and size × (1 + 0.9·k), k = 1 − smooth(2, 14, m from the spot to B); its wink stops at k > 0.5. No sound.
- *B calls who wanders*: hand on A, B never lit, 7 s since the last call: the wink (1.2 s, `darkPing` 0.5). The first after 7 s.
- `HAND.rim.up` 12 → **−12**: the spot stays inside the crater and cannot be lost in the sky (A).
- He leaps with B dark: allowed, as now. After landing the bright rim mirror stands in the picture's top when he looks back; help row `dark` with the short times of 3.5.
- The first picture of `arrive()` and its 2 s stay.

**3.2 The landing.** `clearView()` finds the wall behind his back and falls into its last branch (0.32 of the distance): too near and looking down.
- New `dark.landed` (s since `dark.down` went from 'chute' to null, running to 4). While < 4, or while he stands within 9 m of the chute's foot and faces south within 60°, `clearView` uses: distance 4.6 m, eye 2.1 m over his feet, the wall
  behind ignored if `heightAt` there is under the eye − 0.3, else the nearest free distance ≥ 3; and `ahead()` looks at a point 12 m before him at h + 1.0.
- In the last 1.0 s of the slide the pitch already goes to 0.10. The present lift in `update()` stays for a hand that has touched the view.
- He is turned to B by the slide's end: face eased to `toward(B)` over 0.6 s if no stick is held, and the view with him.
- **Test**: 1.0 s after landing, B's plate projected lies between 18 % and 55 % of the picture's height and 25–75 % of its width, on 844 × 390 and 667 × 375, compass strip not over it.

**3.3 At a thing, he hides it.** Standing at C or G in the usual view his body covers it completely (seen in the pictures). When `atHand()` is C or G and he stands still, the view goes 0.9 m to the right and 0.35 m up over 0.5 s
(in `clearView`, sign to the side with more room), back when he goes. The words 「回す」「持つ」 stay as they are.

**3.4 What the button says works.** 持つ on C in the snow only rocks it. That is right and answered at once; but the label must say so before: while `dark.free < 1` the verb is 「引く」 (new verb `tug` in `VERBS`; (A)), and 持つ only when
the snow is gone. Same function decides label and act (`deed()`).

**3.5 Who is lost.** `LOST` 75 / 120 / 165 → **45 / 80 / 120** s without a new sight; while B is dark **20 / 45 / 75**. First sign: glint or the note of the tall blade; second: 「ミラに聞く」 comes up; third: 「光って、まっすぐしか行けないのね。」 once.
Setting すぐ halves, なし leaves only the menu. The five rows of `HINTS` stay word for word. In row `dark` the third answer's soft pin on B (6 s) stays.
Flow's 90 s rule for the ask button must not run in this station.

**3.6 Moment of being right.** Already good, keep: B becomes a small sun and its light runs on beside the gap; the tip; the cracks lit to his feet; a blade lit through its body; near-miss 1 of 7 and "outside the mouth up to 5 of 7". Nothing is added.

**Not changed though looked at**: the thought "globe in the middle" is the hardest. He has seen the lamp shine all round when C caught the light. If two of three testers fail there, let C's glass as found throw light on the globe while he stands beside C; do not add a sign now.

## 4. From trial to puzzle `c2-light`

- `visit.ts`: split `registerDark()` into `darkPuzzle` (`{ key: 'c2-light', title: 'くらやみの光', goal, save, load }`) and `darkStation = { enter(fresh), leave(), update(rdt), hint: answer, onEnd }`. Nothing at import, no `registerChapter`.
- **Save**: puzzle data as it is: `a, b, c, free, g, carried, seen, over`. New keys in `seen`: `fit`; `say:alone`. Goes into the game's own store. `try-dark3:` is neither read nor deleted. Unknown or broken values → `num()` as now.
  An old datum with `took:C` in `seen` counts as `fit` and `say:face` said.
- **Frame of the cut** (`enter(true)`): `goInto(set, here)`; lamp off, gaze null, B at D(10.5, 46.7), az 186; `arrive()`. `enter(false)` as now, from the saved place; if all are lit and not `over`, the last scene after 1 s.
- `actHooks.down/second`, `dark.work`, the menu row 暗さ: set in `enter`, taken back in `leave`. Row 「ミラに聞く」 goes to flow. `standStill` hook stays (it asks `inDark()`).
- `leave()`: `comeOut()`, `craterTone(0, 0.3)`, `B.palm.k = 0`, `B.hail = 0`, `gaze.at = null`, `setAction(null)`, `dark.lampWant = dark.lamp = 0`, `tray.out` as the game wants it, `shot.path = null`, `askNear(false)`, `camera.fov` back. Safe twice.
- **Abilities**: none asked. The crater has its own lamp, which goes on by height (< h 34) and off on the rim, whatever `abilities.headlight` says. South's lamp in the plain must be off at the cut. `abilities.ask` is written by our clock only.
- **What he brings.** The real save has a basket of any level (0–4) full of iron, a rake and magnets; the trial had an empty back. In the crater: heap of iron not drawn, rake folded, no digging, no iron counter; the numbers stay. C and G ride behind the basket:
  their z on his back = −(0.46 + max(0, basket depth − 0.30)), and for level ≥ 3 the root 0.10 m higher in the *drawing only*; `P.C.carried` and `P.G.carried` for the light do not change. Look at levels 0, 2, 4 with C and with G, from behind and side. Throwing sand needs no iron and takes none.
- **Hints** through `chapter.hint()` → flow asks the station's `hint`. No ladder in `game/hints.ts`.
- **Music**: rim and dark `well` (almost nothing, tone `craterTone(1)`), first note only from things that answer; end `light`, then `lit`. South's music must have ended before the cut (4 s fade under its last shot). No sound at the cut itself.
- **Going back up**: the north-east way (47 m, 11 s) and the cleft stay open, so A can be set again at any time. From the rim to the valley there is no way back in this run (A). At v 48.2 → 49.8 his speed goes softly to 0.25, he stops, and if he pushes on for 0.6 s he turns his head
  to the hole for 1.2 s and B glints once. No text. (Now he runs against nothing at v 49.8, in an open plain of sand.)

## 5. The rim: crater set and main world

- **They fit already**: rim ground y = 2.0 in both; A at D(12, 46) = L(6, 22.8) = world (−19, 239.2), glass at y 4.0; the sun in both from `sunAt(0.73)`: az 254, el 16. The ground is not continuous in shape further out: only the cut makes it one place. No walking across.
- **The join** (with flow): South's last picture looks *north* from the rim to the ship's late window. The next frame is our `arrive()` picture, looking *down* past A. Same feet in both: world (−20.5, 238.5).
- **What the main world may show of the hole**: only black. Its terrain there is still the old crater, 15 m deep with a lit ramp, ledges and floor. South covers everything of it below y 1.2 inside the rim line with an unlit black
  sheet (or cuts it out), and shows A as a standing, lit frame with its beam going down 12 m and ending in the black. No mirror B, C, reflectors or ramp of `areas/south.ts` is drawn.
- **Groove over the edge** (missing in the crater set, promised by 2-4 「溝は、ふちをこえて、下のくらやみへ続いている」). In the main world it comes from W(−25, −236) to L(0, 23.2) = **D(6, 46.4)**.
  New `world/dark/old-groove.ts`: one ribbon mesh and one instanced set of prints, points D(6, 49.8), (6, 46.4), (5.7, 45.4), then down the chute to (4.6, 41.5), fading out over the last 3 m: the dust slid over it.
  Width, depth look and foot spacing from `OLD_WAY` of `world/old-way.ts` (groove 0.35, haul 0.31, step 0.6); outward prints on both sides of the groove; the smaller homeward prints beside it, from the head of the NE way D(12.6, 47.5) to (8, 49.8).
  Drawn with the ground's sun and star terms, 3 cm over it, polygon offset. In the first picture the groove runs from below right to the lip where one leaps. **Nothing of it on the floor below**: its other end belongs to `kit`, and a line there would point.
- **Colour**: the sunlit rock of `ground.ts` (uGold) against South's rim at gold 1: take one picture of each from the same eye 3 m over the band, mean of the sunlit ground within 8 per channel. Move the crater's colour, not the main one.
- From below, the mirror A and a gold hem at the rim stay the only day in the picture: keep.

## 6. The end

From frame 0 (all seven lit) to the giving back of the stick about 38 s. `finale()` stays up to the view at his back with the shadow on the wall; then:

| s | |
|---|---|
| ~13 | view at rest: he, the lamp behind the eye, his shadow on the lit wall between the ice (as in picture `his.jpg`) |
| 13 | **the hand is the player's**: big button 「手を上げる」 (new verb `hail`, (A)), nothing else on the screen; `q.play` with the stick dead, `deed()` gives `{ do: 'hail' }` when `run.wish` is set. Pressed, or by itself after 9 s: `B.hail` 0 → 1 in 0.9 s, stays 5 s. The shadow lifts its hand in the same frame |
| + 1.8 | 「……ぜんぶ、ともった。」 |
| line end + 1.6 | the slow look up the tall ice, 24 m, grains against the stars (present 13 s path, cut to 9 s) |
| + 2.5 | 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 |
| line end + 1.0 | 4 s path back behind him; view at rest, flower, wall, grains |
| + 4.0 | `run.over = true`, `solve('c2-light')`, save, then `onEnd()` once: flow's card 「つづく」. No fade, no black |

- With the card up everything goes on: grains, the seven notes now and then, music `lit`. 「このまま歩く」: the stick is his; every mirror still turns, the light goes out and comes back when he likes; no second scene.
- `GOAL.done` = `{ t: '', p: '' }`; the trial's 「氷に、光がともった」/「試遊はここまで…」 go.
- Skipped at any moment: globe down, he beside it, lit, `over`, `onEnd()`.
- Closed after `solve` but before a button of the card: flow's rule (lit crater, no card).
- No white: brightness cap and `bloomThreshold` as now; the frame-0 picture has pale ice near his body when he carries the globe: exposure starts at 0.86 instead of 1 in the frame it lights (`eye.k = Math.min(eye.k, 0.86)`), then as now to 0.74.

## 7. Cost, loading, heat

- **Building.** `darkSet()` held the page 3.6 s in the probe here (software machine; flow measured 3.9 s + 2.1 s for its first picture). `prepareCrater(): Generator<void>` in `set.ts`, each step ≤ 8 ms: height table 16 rows a step (`warmGround(j0, j1)` in `plan.ts`), `groundGeometry` as a generator per
  8 rows incl. `sunOn`/`openTo`, then `darkThings` one thing a step, sky, air; then `compileAsync` of its materials, then one 64 × 36 picture. `darkSet()` finishes what is left at once.
- Also in it: `prepareDark()` (sounds), the 512 × 256 target of `faceIn`, his layers, and the two pictures of section 2 (else the first face hitches).
- No new files to load: everything is computed, or was loaded for chapter 1. New meshes: groove ribbon + prints ≤ 3k triangles, 2 calls.
- **Budget**: `tests/e2e/budget.mjs dark` measured before 217k triangles / 45 calls; limit stays 260k / 95. Run it with basket level 4, and add the two pictures of 2.1/2.2 and the first of section 6.
- **Heat** (not measurable here; the crater's shaders sum 5 beams and 6 pools per pixel, that is the risk): `solveLight` runs only if something moved (keep); the face target only within 4.2 m of a glass and at 30 Hz when he stands; `trace` ≤ 10 uploads a second (keep);
  the plain is not updated while in the crater: skip `updateSky`, filings, iron, ship and gathering steps in `main.ts` when `place.now?.ground` is set. After 20 s without touch (card up, pause menu): 30 pictures a second.
  `governFrame` may go to pixel ratio 1.0 here before it drops samples.
- Memory: set ≈ +36 MB script (flow). Movie set thrown away before; South's near props after the cut.

## 8. Files

| File | |
|---|---|
| `chapters/ch2/dark/visit.ts` | station, lines out, finale (6), rim edge (4), clock (3.5) |
| `chapters/ch2/dark/old-mirror.ts` | **new**: 2.1, 2.2 |
| `chapters/ch2/dark/lines.ts` | `SAY = { frost, face, hand, alone: ['……ひとりで、ここまで。'], end: [2 lines], lost }` |
| `world/dark/set.ts` | `prepareCrater`, `dark.lift`, `dark.landed`, view 3.2/3.3, glint 3.1, carrying offsets, exposure |
| `world/dark/light.ts` | `HAND.rim.up` |
| `world/dark/ground.ts`, `plan.ts` | in steps |
| `world/dark/old-groove.ts` | **new** |
| `ui/hud.ts` | verbs `tug` 「引く」, `hail` 「手を上げる」 (words through content if verbs may not live there) |
| `debug/dark-hooks.ts` | alias of `?from=dark` |
| `docs/design/dark-crater.md` 6–7 | follow |

Order: wiring (4) → landing and rim (3.1, 3.2) → lines and scenes (1, 2) → groove and colour (5) → end (6) → steps and cost (7). After any change in `plan.ts` or `light.ts`: `node tools/dark-solve.mjs`.

**Checks** (`tests/e2e/dark-floor.mjs` splits into rim, floor, bowl, end; ≤ 60 s each, touch, `?tier=phone&from=dark`):
1. All lines heard in one run, in order, equal the script's seven of 2-5 (from the saying log), none else unless help is asked.
2. Landing test of 3.2; B lit and B dark.
3. C from four sides, snowy and free, by 回す first and by 持つ first: face once, hand once, face before hand; print, then fingers on it, in the two pictures.
4. Closing the page: in the fall, in 2.1, in 2.2 before and after `snapOn`, with C and with G on his back, in frame 0, in the wait for the hand, under the card.
5. 「手を上げる」 pressed at once, late, never; skip at three moments; reduced motion once.
6. `leave()` from: turning A, carrying, falling, finale. Nothing left over (place, tone, buttons, fov, palm).
7. Real old chapter-1 save with basket 4 and 100 iron: numbers the same afterwards.
8. No page error, no white (mean of the brightest 8 % < 250).

## Contracts: what this needs from the other three

**Flow**
- Calls `prepareCrater()` steps during South's calm moments; at the rim nothing is left. Calls `darkStation.enter(true)` in the frame of the cut and the title 「凍ったクレーター」 on the first frame (upper third, not over B's glint: keep the picture's middle free).
- Row 「ボルトの記録」: `state.hand` is set by **dark** (2.2), not by South. Offer `setHand()`.
- Its 90 s ask-button rule off in this station; its chapter `hint` calls ours; row 「ミラに聞く」 is flow's.
- `onEnd()` comes 4 s after the last line, view at rest: the card may begin at once (do not wait another 4 s).
- When the movie is watched again from the menu in the crater: `suspendPlace` / `restorePlace`, incl. `camera.fov`, `OP.cineCam`, `dark.hand`.

**South**
- Ends at world (−20.5, 238.5), looking north; music faded; headlight off; nothing in his hands; `B.carryMesh` null.
- Groove and prints reach the edge exactly at world (−25, 238.8) = D(6, 46.4), width and spacing from `OLD_WAY`; homeward prints come up at its east side, near A.
- At the rim: the hole is black, A stands lit at (−19, 239.2), and no way down exists (no ramp, no ledges). He cannot go in before the last scene is over.
- No line and no picture of South says what is down there, or names a mirror. No mirror puzzle on the way.
- Its goal text ends with the cut.

**Movie**
- In `yui` the light spot from Yui's hand mirror on the floor is seen well for ≥ 2 s and moves with the mirror: it is the only preparation for the whole crater.
- Bolt's hand in the movie has the same three broad fingers as the print (`PRINT`: 4 cm wide, 12.5 cm long, 4.6 cm apart), and his head lamp the same warm colour as here.
- Its sets are gone before the crater is built; it leaves `setSun(0.73)`, `camera.fov` and `stage.now` as they were.
