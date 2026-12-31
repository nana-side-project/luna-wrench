> One of the four papers behind `../ch2-run.md`. **Where they differ, `ch2-run.md` and the TypeScript signatures in the tree win.**

# SOUTH: from the tap that opens his eyes to the rim of the crater

Paths are in wt18 (h-ch2). `W(x, n)` = world x, n = −z (n negative = south). s = metres along the old way from the ship. "案" = words that are not in the
script; the owner sees them on the test page. Everything measured here comes from the real height data: `plan/south/geo*.ts`, `run.mjs`, `geo*.out`.
No picture was rendered for this plan; the only render of this area is flow's `plan/flow/mouth.png` (the ground beyond 130 m is torn slabs today).

## 0. The part in one table

Running 7.8 m/s. Jump 3.0 s in the air, 2.25 m high, reach about 23 m.

| step (saved) | where | what | skilled | unskilled |
|---|---|---|---|---|
| `wake` | W(−0.6,−38) | tap, 3 screens of text, one line | 15 s | 20 s |
| `prints` | n −38 → −26 | his feet fall into the old prints, the look back | 20 s | 45 s |
| `crack` | ship, az 74, 1.5 m up | iron plate, ton-ten-kan | 35 s | 80 s |
| `way` | n −3 → −114, 113 m | photo and 5 lines while he runs | 20 s | 40 s |
| `relay` | hill W(18,−108) | puzzle 1 | 60–90 s | 4–5 min |
| `valley` | n −132 → −192 | puzzle 2 | 40–60 s | 3–4 min |
| `trench` | n −192 → −201 | the prints stop: jump | 8 s | 30 s |
| `rim` | n −222 → −238.5 | the two rows, last lines, the ship far away | 45 s | 50 s |

Total about 4.5 min skilled, about 12 min unskilled. All times are worked out from distances, none was played.

**Longest run with nothing new** (limit 20 s): ship → saddle is 14.5 s, but the groove, the ruin (10.8 s) and Mira's lines lie in it. Hill top → mouth 4.5 s.
Mouth → fork 2.4 s. Fork → trench 6.7 s in the shade by lamp. Trench → rim 4.6 s. Nothing exceeds 11 s.

## 1. What of the old design still holds

| keep | change | drop |
|---|---|---|
| valley shape, front ridge, relay hill, trench `GROOVE`, stray stone, `PLAIN_OUT`, tau 0.73 | `OUT_PTS`, `BACK_PTS` (section 6), `rover3` moved to the fork, `RELAY.headH` 1.2 → **1.5**, third relay target | relay 2, thruster pack, burn mark, reflectors, ramp, cradle rock, mirrors B/C, `floor1–3`, fast-forward of records, any count of wakings |
| `old-way.ts`, `old-tracks.ts` (one mesh, one call), `game/los.ts`, `play()` of `story/mending.ts` | drawn ground beyond 130 m (section 7) | the crater features of `areas/south.ts` below the rim: the crater set replaces them |

Deleting the old crater entries (tables, features, `SEEABLES`, unit tests that flood the ramp) is step 1 of the build, so that nobody builds on them.

## 2. `wake` and `prints`

State at the tap: he lies at W(−0.6,−38), exactly on the old back row (its x there is −0.69; the groove is at x 1.10). tau 0.73, gold 1.

1. Black: 「画面をタップして 目を開ける」. Tap → 「BOLT-7」, then 「再起動 眠りから3日」. No other number, no count.
2. Eyes open (first person, facing south along the groove, 3 s). Cut to third person behind him, facing the ship. Mira:
   「おはよう、ボルト。……あ。あなたの見てるもの、わたしにも見える。」 The stick lives from the first word on. Speed: walk (2.6 m/s) for 5 s, then eased to normal.
3. **Fit**: while he is within 0.6 m of the back row and heads along it (±35°), `oldFit(dt)` moves the *drawn* feet, not the stick: each step's landing goes to the nearest
   old print (≤ 0.22 m) and the boot's yaw eases to it (weight 0.8). No new print is added on top. Sound: one soft low "to" (existing `step` cue, 0.6 of the volume), and on every
   second step one piano note, a phrase of four that repeats. Off the row: normal steps, normal prints. This rule stays on for the whole part; the footprints puzzle lives on it.
4. After 8 fitted steps (about 5 m), or when he has gone 8 m without touching the row, a scene (`runSequence`, 7 s, skip by long press):
   he stops on the row; low camera beside the boot: boot up, the sole pattern below is the same, boot down. It fits. He turns round. **3 s without any sound**, camera over his shoulder to the south:
   his own new prints lead off slantwise to the west, the old ones run beside the groove to the mountains.
   Mira 「……あの山へは、まだ行ってないわよね。」 He tilts his head. Nothing more is said. (The record in the menu is the crater's: ch2-run.md 2.)
5. The scene must fire between n −38 and n −26: inside 26 m the test fire has swept the ground. If he walks away from the ship instead, it fires after the same 8 m; he is set on the row by the cut.
6. If he stands still for 12 s: a low glint of light runs once along the old prints toward the ship. Again every 20 s. No text.

`cleanStrip` (flow) must also cover x −4..3, n −24..−42 before the first frame.

## 3. `crack`: under the ship

- 3 s after the scene: 「船の下のほうが、なんだか寒いの。……見てくれる？」 Goal panel: 案「船の下のほうが、寒い」.
- The crack: azimuth 74, 1.5 m up, hull radius there 2.00 m, 0.55 m long, dark, with a rim of white frost and four slow frost grains falling. az 74 is opposite the evening sun, so it lies in the ship's shade.
- Finding it: her words say "low". From n −26 he sees the lit side. Three things lead round: the frost grains catch the edge of the light beside the hull; frost lies on the ground there (1.2 m patch);
  his headlamp comes on by itself in the shade within 4 m (**first time outdoors; from now on the lamp follows the shade**: on at `inSun() < 0.35`, off above 0.55, eased 0.4 s).
  Lost (15 s): Mira's window on that side breathes. No arrow.
- The act: button 「直す」 (chapter 1's word and its same distance test for the prompt and the act). Chapter 1's mending: he takes one plate from the ship's own store under the
  hatch. **It never asks for iron**: a player with none must not have to go and gather. `play(work, …)` with a new work `crack`: one small plate, 4 rivets, score = 3 blows (ton, ten, KAN) twice. About 14 s of play.
- After the last KAN the frost grains stop. That is the proof that it was the right place. 「……ふさがった。これで、また、ためられるね。」

## 4. `way`: the photo, the groove, the relay on his back

1. The mending ends with his step back. Camera shows the south leg W(0.8,−2.6), where a folded mast leans (new prop; it is part of the ship's gear and has been there all evening).
   He takes it on his back himself (watched, 1.6 s). Reason: without it the player would run 113 m, find nothing to plant, and run back 113 m.
2. Control returns, facing south. Her lines run **while he moves**, 0.8 s between them, and wait if he stands at something:
   「あなたの記録、どこも、こわれてなかったわ。」「……でも、場所の分からない写真が、1枚だけ。」
   → photo card slides in at the side (chapter 1's card, bluish white, no words on it): pitch dark, one rock lit by a lamp, far behind it a golden edge. 4 s large, then small in its corner; tap = large again.
   「『となりの船』って、わたしのことね。……わたし、何をあげたのかしら。」「水があれば、燃料は作れるの。……氷があるのは、南。」「行ってみましょうか。……何を引きずったあとなのか、わたしも知りたい。」
   All five take about 28 s. A runner is at the saddle after 14.5 s: the last two are said at s ≥ 40 m or when he stops, and the relay's lamps (section 5) never wait for them. What is unsaid when he presses 「立てる」 is said over the picture of him setting the mast up, before 「届いた。」.
3. Goal panel after the last line: 案「ミラの声を、谷のおくまで」. The photo is made offline by a camera inside the crater set (contract with dark), 512×384 jpg, ≤ 60 KB.
4. What there is to see on the way: groove and prints come out of the swept ground at 26 m (2 s after he starts), the ruin on the right at 10.8 s, the ridge with a gap, the lone hill beside it, lit gold.

## 5. Puzzle 1: the relay

**Rule of the world**: her voice goes in straight lines. The mast must see the ship, the valley and the way behind the valley, all three.
On the plain he can hear her; past the edge of her voice chapter 1's toast 「これ以上離れると、ミラとの通信が届かない」 comes and he is eased back (`keep`).

Three conditions, one function `relaySees(x, z, up)` → 3 booleans: `losTest` (step 2 m, tolerance 0.3 m) from head height `heightAt + 1.5 + up` to
- ship: top of the mast, 12 m over W(0,0);
- valley: 2 m over the mouth W(−8,−132);
- far end: 1.4 m over the rim W(−25,−236).

Measured on the walkable ground (1 m grid, everything inside 127.5 m):

| place | ship | valley | far end |
|---|---|---|---|
| whole plain, ruin | yes | – | – |
| hill, north side | yes | – | yes |
| hill, south side | – | yes | yes |
| hill top, x 12..22, n −104..−113: **about 70 m²** | yes | yes | yes |
| past the saddle, mouth | – | yes | – |

100 m² have two of three. **There is no second place with all three** farther than 9 m from the top. (The crest of the front ridge shows ship + valley, but its collider keeps him off.)

**What he sees first.** From the back of his pack three small ear dishes stand up; each turns by itself to its target and has one lamp. On the plain one lamp is lit: the ear that looks back to the ship.
HUD card (no words at first, three round lamps with small pictures: ship, valley, crater edge). On the old way over the saddle: ship goes out at s 113; 3.5 m later valley comes on. One out, one on.

**What he tries, and what it shows.** Button: 案「立ててみる」 when fewer than 3 are lit, 案「立てる」 with 3. Same function, same place, same frame as the lamps. It is always allowed.

| try | what happens (2.3 s, he may cancel by walking) | what he learns |
|---|---|---|
| on the plain, at the ship | mast stands, one line of light runs to the ship: ting. The two others shoot south, stop at the ridge in a small spark | the ridge is in the way |
| in the saddle (the "natural" way) | valley line runs out; ship line ends in a spark **on the shoulder of the hill beside him** | the hill blocks her: look at the hill |
| north or south flank | **two** lines run out, the third ends in a spark on the hill's top just above him | nearly; a few steps up |
| jumping in the saddle | for the top of the jump the missing lamps come on: at s 112–117 two, at s 117–120 **all three** flash | higher is better |

After a wrong try the mast folds and goes back on his back by itself. No line of Mira, no "wrong" sound: the lines that arrive ring (one note each, a chord of three is missing one).

**The aha**: "it isn't about near, it is about high, and there is a hill right here." The top is 14–17 m from the saddle, slope at most 21°.

**The right moment** (watched, 9 s, skip by long press): three notes become a chord. Shot A (3 s): line of light back over the plain, the ship's windows blink once.
Shot B (4 s): from behind the mast to the south, line down to the mouth, on along the valley, and at its far end **a glint: a mirror stands there in the sun**
(mirror A at (−19, 4, z 239.2); the sight line from 2.8 m over the top is clear by 1.39 m). 「届いた。」 Control returns facing the mouth. The glint stays, 1 blink per 4 s, seen from the hill only. That is the next goal.

**Thumbs only**: stick, jump, one button. No aiming, no turning of dishes.

**Help, for the lost only** (chapter 1's ladder; button after 90 s without progress; progress = a new count of lamps or a new kind of try):
1. 案「声は、まっすぐしか届かないみたい。」 2. 案「跳んだとき、ランプがついたね。」 (only if it did; else 「高いところだと、どうかしら。」 案) 3. 案「となりの丘の上、よく見えそう。」

Seconds. Skilled: sees the lamps change in the saddle, looks at the hill, 60–90 s with the run. Unskilled: 1–2 tries on the plain, one in the saddle, one on a flank: 4–5 min.

Afterwards the voice's edge is: the plain (disc 128 m) and the valley corridor. He cannot carry the mast on; it stays, lamps lit, a landmark.

## 6. Puzzle 2: the old footprints

At the mouth one row of prints and the groove go in. The groove of the *way out* is the thing they want to follow (「何を引きずったあとなのか、わたしも知りたい」). Goal panel: 案「何を引きずったあとか、たしかめる」.
At the fork, W(−12,−146), three things lead on. The eye sees from there: the stray stone (18 m), the gully (19 m), the black slit (16 m). The rim is hidden.

| trail | boots | groove | toes point | leads to |
|---|---|---|---|---|
| **the way out** | yes | yes | away from the ship | west-south into the **black slit** W(−20,−160): looks like the worst way |
| the way back | yes, staggering | – | **toward the ship** | W(−30,−146), twice round the big stone, then into the slit too |
| three wheels, very old | – | two thin lines + one, no groove | east | a wide bright opening: looks like the best way |

**New ground**: `south.brightGully` = `cut({ id, x: 15, z: 153, yaw: 0.12, hx: 12, hz: 4.5, round: 4, y: 0.75, wallDeg: 60, topY: 16 })`, opening east from the fork; its floor lies in shade up to x 12 and in the sun from x 16 on.
Unclosed it breaks through to low ground at x 24, so it ends at **x 21** in a fallen heap of rocks (9 stones of `rocks.glb`, 1.5–4 m, instanced; one collider line, `keep` stops at x 19).

**Wheel track** `rover3` moves from n −184 to: W(−29,−155), W(−18,−153.5), W(−6,−153), W(6,−152.5), W(20,−151.5): out of the west wall's rubble, across the fork, eastward under the heap. Two of its wheels' marks go under the stones. It is a true sign for a later chapter; Mira says nothing.

**New rows** (checked: steepest place outside the trench 14°, rows never closer than 0.9 m, mostly 2.4–9 m; now 0.2–1.4 m, which reads as one mess):
```
OUT  (-8,-132)(-11,-141)(-14,-150)(-20,-160)(-27,-165)(-34,-170)(-36,-176)(-34,-184)(-31,-192) | gap | (-30.5,-201)(-28,-210)(-25,-222)(-24,-232)(-23.5,-239.6)
BACK (-22.4,-239)(-22.8,-232)(-20,-222)(-19,-212)(-20.5,-201) | gap | (-22,-192)(-25,-184)(-30.5,-176.5)(-29.5,-171.5)(-22.5,-166.5)(-18,-162)(-16.5,-156)(-19,-150.5)(-24,-147)
     loop(strayStone, r 4, 2 turns) (-16,-143)(-11,-137)(-9,-131)
```
The way out 119 m. Back row from the stone on as today. Step length: out 0.6 m, back 0.42 m from the rim to the trench, 0.42–0.55 with wobble after it.
At the rim the rows come within 1.2 m of each other, and for the first time the length of the steps can be compared (they run side by side on the plain too, but there the way back has almost the same step). In the slit the back row runs on the other side of a line of low rocks (12 stones, 0.4–0.8 m, W(−24,−163)…(−32,−173)), so it is not compared there.

**What he sees first**: a wide golden floor; the bright opening to the left with wheel lines running straight into it; on the right a big stone with a ring of prints; ahead a black slit.
**What the game answers with** is only what he feels, on the trail itself, from the first step:

| he is on | under his boots | sound |
|---|---|---|
| boots + groove (right) | his feet fall into the prints | piano note per 2 steps **and** a low held string while within 1.2 m of the groove |
| back row | feet fit only every 2nd or 3rd step (wobble) and the toes stand against him: turned the other way | notes uneven, no string |
| wheels | nothing fits | silence, only his own steps |

| wrong try | cost | what it shows him |
|---|---|---|
| bright gully | 33 m, 5 s in, 5 s back | the wheel marks go **under** the stones: whoever that was came long before. Turning round, he sees his own fresh prints beside wheels: no boots here (0 of 2: neither boots nor groove) |
| round the stone | 18 m + one loop 25 m = 6 s | prints fit (yes), but round and round, and no groove (1 of 2). The ring's two turns lie apart by 0.5 m: someone who could not find his way |
| back row on into the slit | – | he comes out right all the same. Never punished |
| straight into the slit without looking | – | also right. The lamp shows the groove; the string comes in |

**The aha**: "I was *pulling* something. Where the groove is, I went." Its proof is immediate: 6 m into the dark the headlamp comes on by itself, the groove shines at its edges in the grazing light, notes and string both run, and
the camera sinks 0.4 m and looks along it (1.5 s, the stick stays alive). So the moment of being right shows what was right.
No corridor is ever closed, and nothing counts mistakes.

**Help** (lost = 90 s without a new s on the way out): 1. 案「何かを引いた あとは、どれかしら。」 2. 案「石のまわりのは……足あとだけ、ね。」 3. 案「溝、暗いほうへ続いてる。」 The first hint may not come while he walks in the gully or on the ring.

Seconds. Skilled 40–60 s (one look, perhaps one wrong way), unskilled 3–4 min (gully, ring, back at the fork, slit).

**The trench** (n −192 to −201, 9 m wide, 1.8 m deep, wall to wall): the prints stop at the edge. The far edge is in shade; the lamp's cone (14 m) shows, on the other side, one **deep landing print**, a square dent beside it, and the groove going on.
He jumps: 9 m of a reach of 23 m, no run-up needed. Falls in: soft landing, and one ordinary jump (2.25 m) gets him out on either side, anywhere along it. On foot nobody gets out or round it. (It was 3 m deep with two ramps far off to the sides: a trap for whoever fell in.)
Landing on the far side with both feet in the deep print is not asked for. Hint only after 40 s before it: 案「ここで、跳んだのね。」 Never while he is down in it: there, after 8 s, 案「……跳べば、出られそう。」 「ミラに聞く」 answers for the place where he stands: the ladder above at the fork, 3. in the slit, the two of the trench there, behind it 案「溝、もっと先まで続いてる。」

## 7. `rim`, and over into the crater

1. n −222: he runs out of 9 s of shade into the full evening sun. Speed eases to a walk (3 m/s) from n −228 on. Rows side by side, 1.2 m apart, out 0.6 m, back 0.42 m.
   When both are on screen within 8 m for 1 s, or at n −234 at the latest: 「……帰りだけ、歩幅が、こんなに小さい。」 3 s of nothing.
2. The groove goes over the edge into black. The old mirror A stands at (−19, 4, z 239.2), in the sun. He may walk along the rim band; `keep` holds him at the edge (n −239.5).
3. When he comes within 2 m of W(−20.5,−238.5), his hand is not needed; a scene begins (skip by long press): he looks down, the lamp's light finds no ground.
   「わたしは、暗いの平気よ。」 He turns round. Last shot, eye out over the crater at (−21, 7.2, z 246), looking **north** past him: valley, plain, the small ship. 1.5 s nothing, then one window lights, a little late. Hold 2.5 s. End.
4. **That sight line is blocked today** by the valley's east wall at W(−15,−173) (2.4 m too high), and by 1–2 m more from any eye near Bolt's height. Decision: cut a notch into that wall:
   `cap({ id: 'south.notch', ax: -19.8, az: 232.1, bx: -8.2, bz: 96.5, ya: 6.2, yb: 6.7, halfA: 3, halfB: 3, edge: 4 })`. With it a window ring at 8.4 m is clear by about 1 m. It lowers the crest along one line, 6 m wide with 4 m of soft edge;
   at the line itself by 2–3 m, at its west edge W(−19,−178) by up to 7.7 m, so look at a picture of that wall. The relay table stays the same (tested with it: 80 m², none elsewhere). The crest is still about 5 m over the valley floor; the 42° rule and the flood test keep him off it. The builder must let the unit test compute a and b from eye and window: 14 m and 150 m from the eye, 0.6 m under the line.
   The ring is 1.3 m of light at 247 m: 3–4 pixels. `mira-lights.ts` halo ×2.5 for this shot, field of view 30°.
5. Resolve on the last frame. Flow cuts; the crater's first picture looks down from the same feet and the same facing.

## 8. The ground beyond 130 m: what is built

**Decision: one world.** The evening is the same scene, same coordinates, same soil shader, so the relay's lines, the far ship and the prints are true. No set of its own. No cut at the mouth.

- `world/terrain/region.ts` (new, pure): `inWalk(x, z)`: disc r 130 or corridor polygon (x −75..45, n −118..−252, rounded 6 m); `edgeDist(x, z)`. It replaces the radius tests `WALK_EDGE`, `PLAIN_EDGE`, `BLIND`
  in `mesh-clip.ts` (lines 39–40, 82–83, 123, 192) and in `clutter.ts`, `old-tracks.ts`, `props.ts`, `mesh-material.ts:113`. In GLSL: one `edgeDist` with the same box + disc. **Behind a flag `south.open`**: closed in chapter 1, so its pictures do not change by a pixel.
- Inside the corridor the heights are drawn exactly. The finest level (6 cm) follows Bolt as always; coarse levels meet the 60–70° walls: cells ≤ 0.5 m within 32 m of him are enough, farther walls may look stepped, so far wall cells take the smoothed height (today's rule) **only on cells steeper than 45°**.
- `rim.glb`: a second index range without the triangles in the corridor (mark by vertex attribute in `art/blender/game_ground.py`), chosen by the flag. +0 calls.
- Colour: `ground_south.jpg`, `ground_south_nrm.jpg`, 1024², for the square x −130..110, n −70..−310; made by `game_ground.py`; about 0.6 MB together. Blend with the old maps over 8 m at n −120..−128.
- Sun and shade of the walls: the baked `sunVisAt` box `valley` (x −58..2, z 122..242, 1 m) as one R8 texture 64×128 in the ground shader, softened with bilinear reads. The bake is redone after the two new features. `Bolt`, stones and the mirror in the shade:
  one invisible caster mesh of the west and corner cliffs, 2k triangles, shadow pass only. Shadow box as flow's "wide".
- Fragment samplers of the soil shader rise from about 12 to 15 of 16 (3 new). **Count them first** (`gl.getProgramParameter`), on the phone tier. If over 16: put the sun map into the blue channel of `ground_south_nrm`.
- After every change of a feature: `npm run bake`, `rim.glb`, the maps, then the ch2 unit tests. Do the two new features (gully, notch) in **one** go.
- Rules: `evening.ts` gives a `Place` without a stage. `keep(x,z)`: before the relay stands the disc 128 m, after it disc ∪ valley floor (polygon from `VALLEY_STATIONS` half widths + stray bay + gully to x 19 + rim band x −28..−17.5 to n −239.5).
  Steepness (controller has none today): a step whose ground rises more than 42° is refused along the slope's direction; on ground steeper than 42° `carry` lets him slide down. Route: at most 14°, hill 21°: all free. Out of the trench he jumps; with his toes at the foot of a wall he stands, he does not slide.
- Order of work: this section **first**, as a two-day trial of only the ground, with pictures at mouth, fork, slit, trench, rim (phone view, 844×390). If the clip grid shows cracks at the walls, the fallback is a fixed mesh for walls only
  (from `heightAt`, 1 m, ≤ 40k triangles, 2 calls), floor still by the clip grid. The rest of this plan does not change.

## 9. What has to be made

| thing | file | size |
|---|---|---|
| station, steps, saves | `chapters/ch2/south/station.ts` | `southStation`, `southAt(step)`, `calm()` |
| words | `chapters/ch2/south/lines.ts` | all Japanese of this file |
| waking, prints, look back | `chapters/ch2/south/wake.ts` + `world/old-fit.ts` (pure: nearest print, yaw, on-row test; no words) | – |
| crack | `chapters/ch2/south/crack.ts`, plate in `world/ship-plates.ts` | 600 tris, 2 calls |
| relay puzzle | `chapters/ch2/south/relay.ts`; pure rule `game/relay-sees.ts`; model `world/relay-mast.ts` | mast 1.9 m: tripod, mast, three ears, lamps: 1.5k tris, 2 calls; lines of light 3 quads, 1 call |
| prints puzzle | `chapters/ch2/south/trail.ts` (feel and hints), rows in `areas/south.ts` | old tracks 1 call, about 900 prints; groove 0.35 m wide, 6 cm deep |
| trail pictures | `world/old-tracks.ts`: spec `rover3`, step length per part, dent and deep print | same mesh |
| rocks | heap (9), slit row (12), stray stone, rubble at the walls (40): `rocks.glb` instanced | 25k tris, 3 calls |
| mirror A | the crater's own model, shown by a small loader | 1.5k tris, 2 calls |
| rules of the place | `chapters/ch2/south/evening.ts` | – |
| rim scene | `chapters/ch2/south/rim.ts` | – |
| sounds | `audio/`: low string (held, 3 pitches), line-arrives tone ×3, spark, mast folds | from the existing synthesis, made ahead |

Systems (`game/`, `world/`) take positions and callbacks; no Japanese, no import from `chapters/`.

Budget per view, phone tier (limit 300k triangles, 120 calls; the plain today is 226k / 87):

| view | expected | why it fits |
|---|---|---|
| ship, crack | 235k / 95 | +8 calls |
| hill top, looking south | 250k / 98 | far rocks and valley row stones only within 60 m |
| fork | 215k / 85 | ship, ruin and chapter 1's props are behind him or hidden by the ridge: switch off south of n −125 (`props.visible`), keep only the ship and its lights |
| slit, trench | 190k / 70 | same |
| rim, last shot | 230k / 88 | the ship is one far model; props off |

These are estimates; measure in the first trial. Files: about 0.75 MB more (maps, photo, sounds none). Loaded during `rest` and `yui`; `prints` needs none of it.
`dropSouth()` after the cut: mast, crack, rocks, mirror, second maps.

## 10. Saves

`savePuzzles` of three puzzles, with `title` for きろく (案): `c2-crack` 「船の割れ目」, `c2-relay` 「声の届くところ」, `c2-trail` 「古い足あと」. Own data: `step`, relay position `{x,z,yaw}`, tries, hints given.

| closed in | comes back |
|---|---|
| before the look back | W(−0.6,−38), standing, the scene not yet made |
| crack open | beside the ship, W(3,−4) |
| crack closed, relay not placed | where he was on the way (more than 6 m from the ship, inside the reach of her voice), else beside the ship; mast on his back; the unspoken lines go on from the first unspoken one |
| relay placed | on the hill beside the mast, facing south; solved scenes are not repeated |
| valley | last safe spot of: mouth W(−8,−130), slit W(−22,−161), before the trench W(−32,−188), after it W(−30,−204) |
| rim | W(−24.5,−226) |

The last spoken line is saved by index in the step. Closed in a scene = that scene again. Any unknown value → the start of `prints`.
Two saves can disagree about iron or tools: nothing here depends on them.

## 11. Tests

- Unit: `relaySees` at the 5 places of the table; all-three cells 50–90 and all within 10 m of the top; the saddle at s 113–116.5 sees neither ship nor valley; a jump there shows all three at s 117–120.
- Unit: prompt ⇔ act: for 2000 random spots the button's word 「立てる」 ⇔ the act solves (the lesson of chapter 1's 「ここを掘る」).
- Unit: glint seen from the hill; window seen from the closing eye with the notch, not without it; rows ≥ 0.9 m apart; no route point over 21° outside the trench; flood fill with the 42° rule: plain and valley joined only by the saddle, the trench keeps its two sides apart on foot and lets him out with one jump, no way over the walls, none out of the gully.
- Unit: `inWalk` closed = today's radius rules, value for value; `rover3` ends under the heap.
- `tests/e2e/ch2-south.mjs` (`?tier=phone`, held clock, touch only): a skilled run to the rim; an unskilled run with every wrong try once; reload in each row of the table of section 10; skip each scene at 0.5 s.
- Pictures for the eye: boot in the print, look back, crack, saddle, hill top with the glint, fork, slit with lamp, trench, two rows, last shot. Put beside `link-prints`, `south-crack`, `south-relay`, `south-valley`.
- Calls, triangles and sampler count logged in all five views.

## 12. Contracts: what this part needs from the other three

**Flow**
- `into-place.ts` gets `setRules(here: Place | null)`: the rules of a place **without** a stage (the plain stays drawn). `comeOut()` ends them; `goInto()` replaces them. I never write `place.now`.
- `enter(fresh)`: calls my station with tau 0.73, gold 1, wide shadow box. `south.open` is set by me in `enter`, cleared in `leave`.
- One station `prints` and one `south` as in your table: `prints` = my steps `wake`, `prints`; `south` = the rest. The 3 s of silence between them are mine.
- `state.hand`, 「ミラに聞く」 after 90 s, `cleanStrip` incl. n −24..−42, goal panel hidden in `prints`: as you wrote.
- `calm()`: true on the way to the hill, on the hill without a try, in the valley: about 70 s for a skilled player. A very fast one may give only 45 s, so the crater's steps must also run in the watched 9 s of the relay and the loading time of `yui`.
- The chapter's `keep` toast is chapter 1's text, unchanged.

**Movie**
- `rest` ends with him lying at W(−0.6,−38), head to the ship; he came from the **west** side of the old row, his new prints meet it slantwise and never cover the row between n −38 and n −26.
- The evening picture of `rest` shows the groove and the old row on the ground **as `old-tracks.ts` draws them**, no second version.
- `yui` ends black and silent; the text 「画面をタップして 目を開ける」 is in my lines, drawn by whoever holds the black (say who: I take it, you leave the veil at 1).
- The voice and look of the headlamp must not contradict: it lights by itself in the dark, warm white.

**Dark**
- Rim band as in `world/dark/plan.ts` stays: floor y 2, start world (−20.5, z 238.5), mirror A at world (−19, z 239.2), top y 4, **already standing and mended**, its glass turned so that the evening sun flashes north to the hill W(18,−108) (only a sprite of mine; do not turn the mirror for it).
- Export the model of mirror A alone, so that I can stand it at the rim without building the set. Chute lip at x −23.5, n −239.8: my groove and way out end there; the crater's groove begins there with the same width 0.35 m. The way back ends at x −22.4.
- Your ground at the rim band and mine must agree within 5 cm for v 45.6..49.8; you own the height, I cut the plain's features to it.
- One picture of the crater's floor for the photo without a place: one rock in a lamp's light, golden edge far behind; camera of your choice, 512×384. The same rock must be findable later.
- First shot looks down from the same feet and facing; begins at once; title by flow.
- Both rows of prints and the 0.42 m step go on in the crater only if you draw them there; no other step length.
