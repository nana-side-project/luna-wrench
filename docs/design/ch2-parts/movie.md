> One of the four papers behind `../ch2-run.md`. **Where they differ, `ch2-run.md` and the TypeScript signatures in the tree win.**

> **As built after the player's test (2026-12-31), where the shots below say otherwise:** Y1: her arm lifts the lantern over the heap. Y4 and Y7: the round thing glows orange from within; his chest light is off for the whole memory.
> Y6: the held picture has the seventh line, the sign こどもべや and ユイ whole. Y7: the round window lies in the wall, which leans inwards. Y8: her hand goes up to the moon. Y9: she holds the mirror by its handle, its face to him.
> Y10: she holds the wrench from above, fingers and thumb round the shaft (`grip` in `actors/yui.ts`). Y11: the light comes 0.5 s sooner. The title is gone before the first picture. The fire in the stove flickers.

# MOVIE: what is watched (`rest` 22 s, `yui` 96 s)

S = a working folder outside this repository; `t1.mjs` and `t2.mjs` are in `tools/ch2-poses/`, S/workshop/view/batch.js in `art/pending/workshop/`. Paths of code are in this repository. Lines are copied from docs/design/story-script.md and must not change by a letter.
Agrees with plan/flow.md (stations, gold, packs, save). World of the Moon: x east, z = -north. Workshop: x bench side, -z window wall, floor y 0.
**Seen** = I drew this still for the plan in the workshop viewer at 844x390 (plan/movie/t1.jpg, t2.jpg). The numbers in S/ch2/plan/movie/t1.mjs and
t2.mjs are the poses; copy them. **Unseen** = no picture of it exists. No hand has been seen moving yet, and nothing of the workshop in the game's own renderer.

## 0. Decisions in short

1. `rest` is played in the main world with four camera shots. `yui` is one movie of 12 shots in two sets: the workshop (new) and the ship's cabin (exists).
2. The camera is his eyes. Outside are only: shot Y3 (his back, BOLT-7, as the script says). The three approved pictures seen from outside (spot w4, headlight w6,
   good night w7) are drawn through his eyes, because the script rules over the pictures. Told to the owner as a question; the outside cameras are kept in the shot table, unused.
3. Yui: her hand and sleeve (rigged model) in 9 shots, her whole body from behind in 2 (Y7 ship, Y8 moon). Never her face, not even in a window's glass. She never walks in a shot.
4. Hands move by code: poses (13 numbers) and eased ways between them. No baked animation. Each shot has at most **one** gesture.
5. The notch (open item 9): the round thing and the hole's ring are built in code by one function, used in both sets. The cabin and workshop files are not baked again.
6. Shots are joined by a blink of his eyes (lids shut 0.12 s, black 0.10 s, open 0.22 s), never by a white flash or a cross-fade.
7. The whole movie can be skipped, also the first time. The headlight shot is **not** forced on who skips: he meets the light by using it (contract with South).
8. No Old_Figure, no potatoes, no kit box talk, no umbrella: not in this movie's script. They stay in the file, hidden. `Out_Village` stays hidden too.

## 1. `rest`: four shots, main world, 22.0 s

`src/chapters/ch2/rest.ts`, `export async function playRest(): Promise<void>`, through `runSequence({ id: 'c2-rest', skipFirst: true, movie: true, checkpoint: false }, body)`.
No bars (this is the game's present, not a memory). HUD hidden. Mira's lines at 95 ms a character, `beat: true`, her usual voice. No piano until 14 s.

| shot | s | camera | what moves | sound |
|---|---|---|---|---|
| R1 bell | 0-3 | from (4.6, 1.3, 5.2) to look (0.2, 2.1, 0), fov 38, still | the bell's glow `ignite.heat` runs 0.16 -> 0.03; 24 dust grains fall straight down (no curl: no air) | three soft iron ticks as it cools (`tick`, 0.5, 1.4, 2.5 s, each quieter) |
| R2 gauge | 3-8 | gauge axes: 0.55 right, 0.30 down, 2.05 out; look 0.16 left, 0.10 up; fov 36; slides 0.12 closer in 5 s | nothing but the small flame, breathing 6 %, 3 s a breath | `lampClick` very low at 3.4 s |
| R3 eyes | 8-12 | in front of him at 1.9 m, 0.95 m high, a little from his left, fov 34, still | eye lights 100 % -> 35 % in 1.6 s with one catch upwards at 0.9 s; at 8.7 s he sways 7 degrees to his left and steps once to catch himself | `peep` two notes going down (existing cue, hz 0.8 of it); one step |
| R4 sleep | 12-22 | **(-0.9, 1.45 over the ground, 44.4)** -> look (-0.35, 1.75, 34), fov 36, does not move at all | see below | low held D2+A2 (`stillTone`, -30 LUFS) from 14 s; one low piano D2 at 20.4 s |

R1: small text at the top, 14 px, centre, fades in 0.6 s: none. (`second-waking.md` wants 「第1章　ミラの声　おわり」; the script does not have it and flow.md decided no title.)

Lines: R2 at 3.6 s ミラ「……あら。燃料が、3%しかないわ。」 / R3 at 9.4 s, after he has swayed: 「あなたの電池も、もう空っぽね。少し、休んで。」 (runs on 1 s into R4 as sound over the cut)
/ R4 at 14.2 s 「眠ってるあいだに、あなたの記録、見せてもらってもいい？」 (to 19.2 s).

R4 in seconds: 12.0 he is already in the picture, 3 m left of the place, walking in from the west, tired walk (speed 0.8). 13.3 he sits, 14.6 he lies (`B.lie` 0 -> 1 in 1.6 s, exists).
He lies on his back at (-0.6, 38), body yaw so that **the soles point to the ship** (-z) and his head to us; arms at his sides, wrench beside the right hand; the **left** hand lies on the camera's side.
17.2 the light of his eyes goes to 12 %, slow (blink closed). 19.0 and 19.45: index and middle finger of the left hand lift 14 degrees and sink, 0.28 s each. Rings of knocking are **not** drawn. That is his "yes".
20.0-22.0 `evening(k)` (flow's: tau 0.54 -> 0.73, gold 0 -> 1, smoothstep). The shadows turn and grow; the old prints and the groove come out. 22.0-23.2 his eyes go out and the picture goes dark (this is flow's joint, not in the 22 s).

- Old prints: the returning row runs through x -0.9..0.3 at z 30-45 (measured with `__lw.oldPrints()`), so it passes under him and towards us. The groove is on the right. Both are inside the picture. **Seen** in the built game.
- **They are already plain to see at 0.54** (seen: at noon they are even clearer than at 0.73). "The light brings them out" does not happen by itself. New uniform `uFaint` in `world/old-tracks.ts`
  (multiplies alpha; export `faintTracks(k)`): from R4's first frame 0.22, with `evening(k)` to `EVENING_TRACKS`. Set to that whenever `rest` ends or is skipped, and in `leave()`.
- The shadow map must be redrawn in **every** frame of these 2 s: `markShadowsDirty()` each frame. My stills behind the end card kept a stale map, so the evening shadows of this very picture are **unseen**.
- New prints: `freshPrint`/`addPrint` along (-4.2, 39.6) -> (-0.6, 38), step 0.62, slanting in from the left, ending at him. They stay for `prints`: contract with South. Not a word about any of it.
- A 10-year-old must see: R2 eight empty boxes and "3%". R3 he is tired. R4 he answers with two fingers; then a row of feet and a line that were not there before.
- Reduced motion: no slide in R2; R4 cuts from noon to evening through 0.6 s of dark. Same length.

### The gauge (built by flow.md section 7: `world/ship-gauge.ts`)
Azimuth **-20 degrees** (a little left of the side facing him when he stands south), **y 4.15**, 0.24 m out from the hull, tilted 2 degrees down, size 1.16 x 0.62 x 0.05, case dark gun metal.
This is the approved picture (S/c35/art/set2_c.py `meter()`, line 84, and line 120). flow.md writes 0.9 x 0.45 at 2.4 m on the skirt: **take the numbers here**, else the approved picture cannot be made.
Eight boxes, one row: each 0.74 of an eighth wide, 27 % of the height, at 30 % under the middle; unlit = near black with a thin pale edge. Small flame at 20 % of the width, big at 50 %; lit colour (1, .50, .14).
In 844x390 the boxes are ~38 px wide and "3%" ~30 px high.

## 2. `yui` 「ユイの工房」: the shots

`src/story/movies/e-yui.ts`: `export const yui: Movie = { id: 'c2-yui', chapter: 2, after: 0, title: 'ユイの工房', body }`. `recap` becomes optional in `Movie`; this one has none (no such line in the script).
Bars `MOVIE.bars` 0.09, amber 0.22, his eyes' drift: 4 mm up and down, 5 s a breath, and nothing else; no drift with reduced motion. All light is warm lamp light; no blue sky.
Yui's lines `{ who: 'yui' }` (75 ms a character, 1.9 s after). Written out, her 12 lines need 48.6 s; each start below already leaves room for that. If a line lasts longer (large text), the next thing waits for it: every shot ends with `until line over`, then `hold`.

| # | s | set | in one sentence |
|---|---|---|---|
| Y0 | 0-3 | black | the title of the record |
| Y1 | 3-8.5 | heap, night | light of a lantern, a hand knocks twice |
| Y2 | 8.5-16 | workshop | eyes open: a hand waves |
| Y3 | 16-21.6 | workshop, outside | a rag strokes the name free |
| Y4 | 21.6-28.4 | workshop | his open chest, the round thing with the notch; the lid closes |
| Y5 | 28.4-34 | workshop | window: the other ship, one window lit; ザザッ |
| Y6 | 34-42.6 | workshop | the seventh line on the post |
| Y7 | 42.6-58 | ship | the round window; the hole; his chest; blinks twice |
| Y8 | 58-65 | workshop | half moon and the receiver |
| Y9 | 65-70.5 | workshop | the spot of light runs over the floor |
| Y10 | 70.5-77.4 | workshop | the charm |
| Y11 | 77.4-87 | workshop, dark | the headlight for the first time |
| Y12 | 87-96 | workshop, dark | good night |

"About 90 s" becomes 96. If it must be shorter: Y9 to 4 s and Y7's last hold by 1.5 s. No line may be hurried.

**Y0.** Black (veil 1). 「BOLT-7 記録 #0001」 with `darkWord`, in 0.5 s, stays 2.0 s, out 0.5 s. No sound but the room tone of the coming shot, rising from 1.8 s.

**Y1 heap.** Low on the ground, looking up: cam (-6, .5, -12) -> (-6.4, 3.2, -19), fov 58, light `dark`, exposure 1.8. Stars, the edge of the heap, the lantern's glow from the left. Lids half shut (`#lids.peek`), so it is a slit of night.
3.0-4.0 the lantern's light comes up behind the heap (point light 0 -> 3). 4.0 a navy sleeve comes from the right, close (0.45 m), blurred by darkness, goes down out of the bottom edge and moves twice: 4.5 and 4.95.
Sound `tapIron` twice, and two rings (`soundRing`) at the lower middle. 5.8 ユイ「……いた。」 8.2 lids shut.
Seen: sky, heap, lantern, ship are good; the hand hung in the air far too small. *Risk of ugliness: high.* **Simpler, if the sleeve does not look right after half a day: no hand, only light, rings, sound.** The shot still tells it.
Out_Ship stands in this view with its window lit: hide its window glow here (first light in that ship belongs to Y5).

**Y2 wave (seen, three phases of it, good).** cam (1.80, 1.63, 0) -> (.6, 1.50, .02), fov 58, light `night`. Hand p(1.30, 1.47, .04) dir(-.12, 1, -.16) back(-1, -.1, .1) curl [.10,.12,.10,.16,.22] spread 1, elbow [18,0,0];
fill light (1.75, 1.85, .45) 0xffd0a0 .75. Lids open in 1.1 s from 8.5; the picture is soft for the first 1.2 s (`wakeBlur`).
9.7 ユイ「……あ。目、あいた。」, the hand rests open, fingers alive (each curl +-.03, own phase). 13.1 「見える？ わたしの手。」, from 13.4 three swings: elbow y 0 -> 14 -> -14 degrees, wrist z +-8, 0.9 s a swing, the first and last smaller; the fingers trail by 0.08 s.
The receiver with its lamp stands at the right on the bench: its flash can be seen from the first shot on.

**Y3 the name (seen, good), the only shot from outside.** cam (3.62, 1.52, .42) -> (2.90, 1.13, -.10), fov 48. Bolt seated on the bench with his back to us, `sit: { shin: 4 }`, at (2.27, .074, 0) yaw -90; `Soot` on `Bolt_Body` at (0, -.76, 0).
Her hand with the `Rag`: three strokes left to right, 0.75 s each, 0.35 s between, at 16.5, 17.6, 18.7. Each stroke frees two letters (`wipe()` path, radius .07): BO, LT, -7. The strokes fall on 「ボ、」「ル、」「ト。」 as nearly as the text speed allows:
the line ユイ「ボ、ル、ト。……はじめまして。わたしは、ユイ。」 starts at 16.4. After the third stroke the hand leaves to the right and the name stands free 1.6 s. Sound: `palmRub` at each stroke, soft.
*Risk: middle* (rag slides over a curved back; the hand may sink in). Way of the rag = 5 points measured on the body with a ray, 1 cm above it. **Simpler: one single slow stroke with the hand at the picture's edge, and the soot fades behind it.**

**Y4 his chest (seen, very good).** He lies on the table; cam (.95, 1.78, -.05) -> (.95, 1.24, -.72), fov 56. Bolt on his back, head and antenna scaled away, `chest(-124)`; `Core_Live` hidden, the new round thing (section 4) at (0, 0, .058) in the chest, notch turned by 180 degrees, so that **on the screen it stands at the upper right, 52 degrees from the top**.
Light: ceiling lamp at .12 of `night` (else the white plates burn out: seen), up light .45, hemisphere .9, point 0xff9a3a .35 on the round thing. `Chest_Bars` glow 0.
22.0-24.9 nothing moves; camera goes in by 0.25 m (the round thing grows from ~80 to ~115 px, the notch to ~28 px). The glow breathes once. One piano note A4 at 23.0.
25.0 her hand from the right on the lid's edge, lid -124 -> 0 degrees in 1.7 s (slow, gentle end), hand follows the edge, flat palm rests on the closed lid 0.4 s, `tapIron` very soft. 27.4 the eyes lift: camera turns in 1.0 s to Y5's view. No line in this shot.
*Risk: low; hand on the moving edge is the hard part.* The hand is placed each frame from a point fixed to the lid (`handOn('Chest_Lid', ...)`), not by an own way. **Simpler: hand lies on the edge at the start and leaves the picture after a third of the way; the lid closes on.**

**Y5 the neighbour's window (seen, good).** cam (.95, 1.78, -.05) -> (-.25, 1.75, -3), fov 48 -> 34 in 2.0 s from 28.6 (his eye finds its focus: soft for 0.4 s, then sharp). Night, stars, the other ship; at first dark.
29.6 one window lights (glow 0 -> 9 in 0.35 s). 29.9 ユイ「これはね、となりの船が——ザザ……」 At its last syllables, 32.4, `renderCrackle` 0.5 s and the receiver's lamp flares twice: the view turns to the receiver in 0.5 s (fov back to 48) and stays to 34.0.
Her turning round is not shown; the turning of his eyes and the breaking off of the line say it. The bright spot outside right of that ship in my still is a second glow: find it and switch it off. **Only one light may be in that window.**
In 844x390 the lit window must be at least 14 px; at fov 34 it is about 13: scale its glow plate by 1.3.

**Y6 the post (line and hand seen, good; the camera must be changed).** cam (.62, 1.02, 1.72) -> (.10, 1.0, 2.66), fov 46: names of six children, one under the other; rises in 1.6 s with an easy stop to (.62, 1.72, 1.72) -> (.10, 1.80, 2.66).
There the line at 1.95 m, over ユイ and well apart from it. 36.0-37.3 pencil draws the line from left to right (mask of `Mark_7` by its own x; the hand carries the pencil's tip, S: `pencil()` pose in t2.mjs); 37.6-38.6 the figure 7. Sound: a soft scratching (`ratchet` no: new short cue `pencil`, noise band 900-2200 Hz, -34 LUFS).
36.6 ユイ「この村で生まれた子は、6人。……だから、あなたは、7番目の子。」 39 the hand goes; the line and the 7 stay alone to 42.6.
Seen fault: the round end of the arm shows at the lower right. The sleeve must leave the picture: put her elbow lower and to the right (elbow [20,0,0] -> [55,0,-20]) and test it (section 3). The hand must not cover the 7 after 38.6.
*Risk: low.* **Simpler: the hand holds the pencil still at the end of a finished line, then leaves.**

**Y7 the other ship, another night (still of the kit: S/c35/art/final/yui-ship.png; in the game's cabin unseen).** Set: `cabin.ts` with `lightLamps(0)`, `exposeCabin(1.75)`; the same stage as in the movies of chapter 1, so it is known to be a ship. Longer blink before it (black 0.6 s) and other sound (small iron room) = another night.
cam (.62, 1.50, 1.14) -> (-.22, 1.30, 0), fov 62. His right hand holds `Lantern` in the lower left (light 0xffa050, the only light). Yui from behind on a box, both sleeves up, at a round window of r .235 in a wall frame at direction (-1, 0, .22), y 1.62.
43.2 she presses the pane in: both arms 4 cm forward, turns the ring 20 degrees, `tonk` 44.6. 45.0 she lets one arm sink. 45.6-47.4 his eyes go right to the column: camera to 0.55 m before the hole (Socket (.1, 1.12, .214), cover open), fov 40: **ring ~150 px, notch ~36 px**, at the upper right. Lantern light comes from the left, so the notch has a bright edge. 47.4-49.4 still.
49.4 **hard cut without a blink**: looking down, his own chest with the lid standing open 55 degrees (its lock is not fitted yet), the round thing at **the same place of the screen, the same size, the notch at the same angle**. 2.4 s still. Piano A3 at the hole, A4 at the chest: the same note, an octave apart. No word, no hand pointing, no outline drawn.
51.8 the eyes go back up to the window in 0.9 s; 53.0 and 53.45 her hand on the frame トン、トン (`tapWood` + rings). 54.4 the new window lights **hesitantly, twice**: 0 -> .5 in .12 s, sinks to .15, -> 1 in .25 s, holds .45 s, out in .3 s; .55 s dark; the second time at once to 1, holds .7 s, out in .4 s. Its light falls on her sleeves. Hold to 58.
*Risk: high (new set-up, two hands, bodies).* **Simpler: she has finished; stands still with one hand on the frame, only head +-3 degrees and breath. The hole, the chest and the blinking are untouched by that and carry the shot.**

**Y8 the moon (seen, very good).** cam (.95, 1.42, -.62) -> (-1.35, 1.62, -3), fov 60, key .55. Yui from behind at (.62, 0, -2.30) yaw 180, ArmL [-104,0,34], head [-10,-24,0], points at the half moon in the gap (cloth scale.x .40, pos.x .36); moon at (-10.4, 9, -22) r .95.
Receiver at the left, its lamp once every 2.000 s, each time a faint 「ツ」. 58.2-60.0 nobody speaks: one flash is **alone** in the silence. 60.0 ユイ「この音ね、月から届くの。……だれか、いるのかな。」 At 「だれか」 her arm sinks 20 degrees, her head stays up. Hold to 65.
*Risk: low.*

**Y9 the spot (seen, good).** cam (1.85, 1.60, 0) -> (-.80, .25, -.60), fov 62, key .32. Her hand with `Hand_Mirror` at the right edge (P(.36,-.14,.62) in the camera's axes, t2.mjs). The mirror tilts +-9 degrees; the spot (SpotLight from the lamp (-2.3, 1.6, -1.6), angle .085, soft .25, 0xffe0b0, 420) runs the other way:
three runs of 1.1 s from (-1.6, 0, .4) to (.6, 0, -.8), stops short, hops twice, runs up the box of the kit and stops on it at 69.4. His eyes follow it a little late (camera look 25 % of its way, 0.25 s behind). A short laugh of hers (`huh`), no line. Sound: nothing else.
Child sees: hand turns the mirror, the light jumps. *Risk: low; the spot must be larger than 45 px.* Same colour and edge as the light in the crater (contract with Dark).

**Y10 the charm (seen; the fingers around the shaft are so-so).** cam (1.85, 1.50, 0) -> (1.0, 1.16, .03), fov 50. Wrench at (1.36, 1.13, -.06), her hand from above around the shaft (t1.mjs `wrench`). It comes 25 cm nearer in 1.4 s from the lower right, tilts by 6 degrees, and rests.
71.0 ユイ「これは、わたしのお守り。困ったら、たたいてごらん。……だいたい、直るから。」 At 「たたいてごらん」 (~73.3) she knocks it on the bench twice, `tonk` x2 with rings. That is the two knocks of the game; no text says so.
*Risk: middle, the grip.* Light from behind the hand, so that the inner fingers are in shadow. **Simpler: the wrench lies across her open palm (curl .15), nothing grips; the knocks come as two rings when she sets it down.**

**Y11 the headlight (floor pool seen; hand in the beam burned out: seen, wrong).** cam (1.85, 1.60, 0) -> (-.60, .45, -.15), fov 64. 77.4 `lampClick`: ceiling lamp out in 0.25 s, light `dark`, exposure 1.5. Left are only the stove, the receiver's lamp, night in the window. 78.0 ユイ「暗いところは、こわい？」 Hold 0.8 s in the dark.
81.8 the light: `lightOn`; .3 for 0.08 s, dark 0.22 s, then to 1 in 0.5 s. A round pool on the floor from (1.8, 1.95, 0) to (-.35, 0, -.1), 0xfff0d8, 60, angle .36, soft .5, a few grains in it. **No hand within 1 m of the lamp.** The pool moves with his eyes: 82.8 slowly to the door, 1.6 s, and back.
83.0 ユイ「これで、暗くても、ちゃんと帰ってこられる。」 Piano D3 A3 at 83.2, first two notes of the lullaby. Hold to 87.
*Risk: low.* No reaction shot from outside; the approved picture w6 can replace it by one line in the shot table if the owner wants it: cam (-2.35, 1.62, 2.25) -> (-.10, .50, .02), fov 62.

**Y12 good night (hand seen, good).** Same view as Y11, `dark`, exposure 1.6, headlight sinks to 0 in 1.2 s from 87. Her open hand comes from below (p P(.13,-.16,.36), curl .12, fill 0xffb070 .12), goes up over the lens, slowly, 2 s: a hand on his forehead; the picture grows dark by it and by the lids together.
88.0 ユイ「……おやすみ、ボルト。」 The receiver's lamp and 「ツ」 at the right all the time. 91.4 ユイ「次に目がさめたときも、ちゃんと、だれかいるからね。」 in a slit that narrows (`peek` -> shut in 3.6 s; new variable `--lid` so that the way can be slow). 95.8 all black, then 「ツ」 **once more** in the black, and silence.
Ends: veil 1, no sound, sets still built. The text 「画面をタップして 目を開ける」 and all after it belong to `prints` (South/flow).
*Risk: low.* **Simpler: no hand, only the lids.**

## 3. How it moves (honest)

The movies of chapter 1 have hands of robots and light only; a human hand in motion is new here. What it can carry: slow ways of 0.7-2 s, one gesture a shot, half the hand in warm shadow, the sleeve cut by the picture's edge.
What it cannot: gripping something thin close up, two hands working together near us, walking, cloth that swings. No shot needs any of these except Y10 (grip) and Y7 (two hands, 1.4 m off, from behind), and both have a simpler form.

`src/actors/yui.ts`
```ts
interface HandPose { p: V3; dir: V3; back: V3; curl: number | [n,n,n,n,n]; spread: number; elbow: V3; wrist: V3 }   // as hand() in S/workshop/view/entry.js
handAt(pose): void; handWay(from, to, secs, ease): Promise<void>;     // positions on an arc (6 % of the way), directions by quaternion, fingers 0.08 s late
holdIn('Rag' | 'Pencil' | 'Wrench' | 'Hand_Mirror' | null, offset, turn); handOn(node, point, pose);       // follows a moving part
bodyAt(p, yaw, { ArmL, ArmR, ForearmL, ForearmR, Head, Spine }); bodyWay(...);   // breath: Spine x +-0.8 degrees, 4.2 s
```
Everything runs on play time (`playNow`), so pause and the held clock of the tests hold it. Always alive: +-2 mm and +-0.6 degrees of slow noise, fingers +-.03. Reduced motion: poses are cut, not moved, except the lid, the pencil line and the two blinkings, which are the story.
Test `armLeaves`: in every shot, at 844x390, 1024x768 and 390x844, the shoulder and the upper sleeve's end project **outside** the picture. (Two of my nine stills failed here.)

His own body for a view from his eyes, in `actors/bolt-stage.ts`: `poseBolt(set, { at, yaw, back?, sit?, arms })` from `placeBolt()` in entry.js, and `headless(on)` = head and antenna scale 1e-4 (put back in `finally`; the shadow then has no head: his key light is weak in Y4, so it does not show).

`src/world/workshop.ts` (as world/cabin.ts): `buildWorkshop(gltf)`, `workshopStage: Stage`, `workshopShot({ pos, at, fov, toPos?, toAt?, toFov?, secs })`, `workshopLight('night' | 'dark', over?)`, `showParts(names)`, `glow(name, k)`, `radioClock(on)`, `resetWorkshop()`.
Port S/workshop/view/batch.js to `src/render/batch.ts`: all solid parts one draw call, glows one. One shadow light at a time, 1024 map, redrawn each frame only while a hand or Bolt moves. On narrow screens `shotFov` keeps the width; the notch, the post line and the blinking window lie inside the middle 60 % of the width.
Receiver: `phase = playNow() % 2000`; lamp up in 60 ms, down in 340 ms; 「ツ」 (cue `tick`, 740 Hz, -36 LUFS) in the same frame. One clock through the whole movie, also over blinks and the ship. In Y4 and Y7 (nobody speaks there) the receiver is not in the picture: only the 「ツ」, a little quieter. In Y6 she speaks, and the script has it at the edge of the picture: itself, or its light on something there.

## 4. The notch: `src/world/notch.ts` (item 9)

```ts
export const NOTCH = { at: 52, half: 15, size: 1.2 };              // degrees clockwise from the top, seen from in front
export function roundThing(): Group;  export function holeRing(): Group;
```
Both are turned shapes (60 steps round, more at the notch's two edges; profile [radius, z]) in which the radius inside at +-half degrees is replaced:
- round thing: dark back [.046,-.10] [.058,-.098] [.058,-.03], bite to .040. Orange ring 0xd8590f, rough .55: [.058,-.032] [.063,-.026] [.063,.008] [.059,.015] [.049,.016] [.046,.008], bite to **.036**. Glow disc [.0465,.008] [.0005,.0105], colour (2.4, 1.15, .28), bite to .034.
- hole: outer .120, inner .080, depth .13, brass in the ground; the ring has a **tooth's room outwards** to .103 at the same angle; dark steel, edge lighter. All x 1.2 and flat shaded.

Both ~1,500 triangles, 3 materials, no texture, no file. My test build of the round thing is in t2.mjs (`NOTCH`); it is easy to read at 844x390 (**seen**).
In the cabin: hide `Core_Body_Mesh`, `Core_Glow_Mesh`; when the cabin is built, drop from `Cabin_Static`'s index the triangles whose middle lies within .100 m of Socket's axis and -.15 < z < .02 (as `nsocket` in S/c35/art/set2_c.py does), then set the ring in. In the workshop: hide the meshes of `Core_Live`.
The movies of chapter 1 show the old ring small and far away: they get the new one too, so that the ship is one ship. Compare their pictures before and after.
Later (`c4`, `c5`): seen from in front, the round thing in his chest has its notch at 232 degrees (it is turned half round in there); fitting it into the hole turns it by 180. Nothing explains this; it is written here so nobody "repairs" it.

## 5. Sound and piano

Silence is the base. Room: stove and wind in the planks (`roomTone`, workshop colour, -42 LUFS), in the ship a darker one. Every movement of a hand has at most one soft sound.
One new cue in `audio/music/phrases.ts`, `yui`: the lullaby in single notes, never more than two at once, D major pentatonic, <= -22 LUFS, ducked under voices. A4 (23.0) / F#5 (29.6, the window lights) / A3 (47.6, hole), A4 (49.6, chest) / E5 B4 (54.4 and 55.8, the two blinks) / D3 A3 (83.2) / D3 A3 A4 F#5 (92, slow, left open).
Nothing plays during 「ザザ」, Y9 and the last 「ツ」. Each note hangs on its event, not on the second.
`rest`: only the low note at 20.4. No sound above 2.5 kHz, attack >= 4 ms, no alarm, no impact.

## 6. In, out, skip

- In: `rest` ends dark -> flow's 0.8 s black -> Y0. Out: black. `playYui()` does not touch tau, gold, place or stage beyond `stage.now` set and given back.
- Skip: 「とばす」 as in every movie (`ui/watch.ts`), first time too. In `finally`: head back on, lids open classes cleared, `resetWorkshop()`, `resetCabin()`, receiver off, cues faded 0.3 s, veil stays 1. `rest`: `evening(1)`, `faintTracks(1)`, gauge shown, Bolt lying at (-0.6, 38), new prints drawn, veil 1.
- Page hidden: all on play time, so it stops and goes on. Closed: from the movie's first shot again (flow).
- Pack missing: flow waits <= 8 s in the black, then goes on without it. No substitute in words. If only the cabin is missing: Y7 is left out and Y6 blinks to Y8.

## 7. Assets

| what | have | to do | triangles | bytes | draw calls |
|---|---|---|---|---|---|
| `workshop.glb` | S/wt18/art/pending/workshop, finished: 236 nodes, 6 skins, 4 textures (colour 2048, ORM and normal 1024, reflection 256) | move to `src/assets/models/`, pack `workshop`; scripts to `art/blender/` | 62,060 in file, 23-62 k in a shot with Bolt | 2.39 MB | 3-10, with shadow 4-19 (**measured** in the viewer) |
| cabin | in the game | new hole ring | ~45 k with Yui and Bolt (reckoned) | 0 | ~20 (reckoned) |
| Yui in the cabin | in workshop.glb | move her node, `Lantern`, box, arm into the cabin's scene for Y7 and back | in the above | 0 | +4 |
| round window for Y7 | shape in S/c35/art (yui-ship) | build in code: torus + disc | 900 | 0 | 2 |
| notch, gauge | - | code | 3,000 / 60 | 0 | 5 / 1 |
| textures on phones | - | `shrinkTextures(model, 1024, 512)` -> ~9 MB on the GPU instead of ~32 (reckoned) | | | |

New download 2.4 MB of the 12 MB. No Blender work is needed. Not used here, for later chapters, hidden: Old_*, Out_Village, Umbrella, Ship_Windows, Batteries_11, Core_Burnt, potatoes. They cost ~0.4 MB of the file; the file is not cut, one file for all its chapters.

## 8. Order of work, and what may turn out ugly

1. `workshop.ts` + `batch.ts` + a debug hook `__lw.yuiAt(second)` (like `__lw.night(s)`). Draw Y2, Y4, Y8 in the **game's** renderer beside my stills. If they fall off, colours first, all else later.
2. `notch.ts` in both sets; pictures of Y4, Y7 hole, Y7 chest at 844x390.
3. `yui.ts` with Y2's wave as a film (`tools/film-movie.mjs` with a new `--id c2-yui`). **This is the real test of the whole plan:** if the moving hand looks bad here, take every "simpler" form at once, and the movie still stands.
4. `rest`. 5. The other shots in the order Y4, Y7, Y6, Y8, Y11, Y12, Y9, Y10, Y3, Y1. 6. Sound last, on the finished film.

| shot | what could be ugly | simpler form |
|---|---|---|
| Y7 | two arms at the window, coarse hair and coat edge | still pose, one hand on the frame |
| Y1 | sleeve in the dark | rings and light only |
| Y10 | fingers around the shaft | wrench on the open palm |
| Y3 | rag slides through the back | one stroke at the edge of the picture |
| Y6 | end of the arm, pencil tip off the line | hand still, line already there |
| R4 | he lies half in the ground; prints not clear against the new shadows | lie on a flat patch (`cleanStrip`), `faintTracks` higher |
| all | plank texture soft closer than 0.7 m | no camera nearer than that to a wall (Y6 is 0.95 m) |

Checks (`tests/e2e/ch2-movie.mjs`, phone tier, held clock): the 12 lines and 3 lines in order, letter for letter from the content file; a still of each shot; skip at 0.5 s, 49.5 s (his head is off then) and the last second; 300 k triangles and 120 calls never passed;
round thing and hole: middles on the screen within 6 px and widths within 5 % of each other, notch >= 28 px in both; the receiver's flashes 2.000 s apart over the whole length; the blinks counted by brightness: exactly two; `armLeaves`; the movie twice in one session, also after `dropPack`; no sound left over at the end.
Feedback of the test player taken in: what is important is large, alone and still for at least 2 s (the notch, the two blinks, the line on the post), and light says what was meant, since no words do.

Lines live in `src/chapters/ch2/movie-lines.ts`, numbers of the shots in `src/config/yui.ts`. The engine files above hold no Japanese and import no chapter.

## 9. Contracts: what I need from the other three

**Flow**
- `evening(k)` sets tau 0.54 -> 0.73 and gold together; the reflected surroundings redrawn once at the end. `rest` starts at exactly 0.54, `cleanStrip` done before its first frame (x -4..3, z 24..42; I need z up to **46**, the camera stands at 44.4).
- The gauge at azimuth -20, **y 4.15, 1.16 x 0.62**, not 2.4 m and 0.9 x 0.45; `setGauge({ percent: 3, small: true, big: false })`; exported `gaugeFrame()` (middle, right, up, out) for my camera.
- `needPack('workshop')` and `'cabin'` before `playYui()`; `dropPack` only after it has returned. My builders can run twice.
- The 0.8 s black before Y0 are yours; Y0's title is mine. After my last frame: 2 s silence, yours.
- `Movie.chapter` and optional `Movie.recap`; recall puts back stage, place, gold, camera.
- A long life of the veil: it stays 1 from my end until `prints` opens the eyes; nobody lifts it in between.

**South** (with `prints`)
- He wakes where I laid him: (-0.6, 38), on his back, soles to the ship, wrench at his right hand. My new prints come from (-4.2, 39.6); you may add none before he stands up, and must not clear them.
- `faintTracks(1)` is the state you find; the old row passes under him, the groove is 1.6 m east of him. First view south, then the cut behind him: nothing of the gauge is needed in it.
- The first need for his headlight comes with one plain sign how to switch it on, also for who skipped the movie; its light looks as in Y11: round pool, soft edge .5, 0xfff0d8.
- A blinking window means yes: when the ship's window answers in your part, use Y7's curve (`YUI.blinkTwice` in config/yui.ts), never one or three blinks.
- `B.lie` 1 -> 0 (standing up) is yours; I only need 0 -> 1.

**Dark**
- The patch of light from your glasses has the colour and soft edge of Y9's spot (0xffe0b0, soft .25), so that "a mirror sends light" is remembered. If yours is fixed already, tell me its numbers and I take them.
- His headlight in the crater: the same colour as Y11, however narrow yours is.
- Nothing of the crater is built while `yui` runs (memory on 4 GB phones); your first step may start in the black after it.
- Keep `lids` free: I use `--lid` on `#lids`; it is 0 (open) when I return control.

**All three**: nobody shows the round thing, the hole or a notch before c4 outside these two shots, and nobody speaks of it. Mira says nothing about the movie's pictures.
