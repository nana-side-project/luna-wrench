# Mending: Bolt's blows heal the ship piece by piece

Engineer's specification. Replaces build.md 2.4 ("Healings") and the `fit` row of its holds table.
Stills: `pictures/`, made in the real game with `hack.patch` (on h-ship cee5b7b; tools in `tools/`). The hack proves poses, places, cameras and costs. It is not the implementation: it sets single moments and moves nothing in time. **Motion, rhythm and sound are not proven.**

Checked once more against the code of wt and wt2 and with 20 trial pictures; what that overturned is in section 11 and already worked into the text.

## 1. The design in short

- **One blow, one step.** Each blow moves one piece of Mira one step, starting in the frame the wrench lands. It stays there. New steel (cuff, lug, clamp) holds it, glows, cools and remains for the rest of the game.
- **Hold and scene are one thing.** Pressing 取付 starts it: go to the place, set the part, strike, wide picture, reward.
- **Holding = he works on in his rhythm. A tap = one blow. The stick = finished at once.**
- **His body reaches every place.** From the ground, in a Moon leap, or holding on to her hull with his magnet palm. No ladder, no winch, no knock that travels up.
- **Four different ways of working:** drive a leg home (heavy) / fly with the wings (light) / turn her head up with the wrench (tender) / close the wound and one great leap (triumph).

Taken from FEEL: the finger, the save at the seat, holding on to the hull, one place for tools and the cooling seam. Taken from PICTURE: one blow one notch, the new pieces that stay, the camera that only pulls back, the wing that rises beside him, the look before the blow. Dropped: the hauling rope, the hose, the travelling spark, the half-mended rest state in the save, the ship's thin line.

## 2. The finger

| Input | Effect |
|---|---|
| Hold (button or E) | Blow after blow: ton / ten 0.60 s, KAN 0.80, turn 0.75, last tap 0.55 |
| Tap anywhere but the stick, volume and pause | One blow. Contact 0.12 s after the touch. Shortest gap 0.36 s. One early tap is kept, never two. A tap during a walk or leap makes that leg 1.6 times as fast and is kept as the next blow |
| Let go | He waits 1.2 s, wrench raised, eyes on the piece, then goes on by himself, one blow every 0.95 s |
| Stick over 0.5 for 0.25 s (a brush of the thumb must not cost him a scene that comes once), WASD, arrows, jump | Everything left eases home together in 0.5 s, one soft KAN, no wide picture; then the reward. A stick already pushed when it began must come back under 0.2 first (the `free` idea of `moves()` in line.ts) |
| The wide picture | The stick ends it at once. A tap ends it only from 1.2 s after the last blow: whoever taps along taps once too often, and would throw away the very picture that shows what he has made |

- Pressing is the decision. Once he has started he finishes, also if the finger lifts at once. There is no "half fitted" state.
- Button: 「長押しで取付」 until the part sits, then the existing 「叩く」. No other text. In `updateInteract()` that word is shown only in phase `op`; in `cine` the button reads 「…」, so it needs a branch.
- **Thumbs.** On 844 x 390 the buttons take x 686 to 824 from y 188 down, the stick x 20 to 140 from y 256 down. While he mends only the stick and 「叩く」 (y 336 to 376) stay; 視点, 投げる, ジャンプ, photo, goal and compass step back. All stills are without the HUD.
- In chapter 1 the pause menu does not open in phase `cine` (`menuAllowed()`). That stays: the scene is short, and the hidden page stops it.
- Between blows the wrench stays RAISED. The present strike hits 0.43 s after it starts; that is too late for a tap.

**One blow (s):** 0 falls. 0.12 contact: sound, 8 to 12 sparks (KAN 16), `flash` at 0.5 of FLASH.strike, the piece starts. 0.12 to 0.45 the piece travels, 4 % too far, settles; dust. KAN only: wrench rests on the metal 0.05 s. 0.25 to 0.50 the wrench goes up. The camera never shakes.

Sound must meet the contact: on a tap call the cue at once with `at = max(0, 0.12 - outputLatency)`.

## 3. How he reaches

| Place | Height above her soil | How |
|---|---|---|
| Pump, foot, core, igniter, cover | 0.6 to 2.8 | standing |
| Antenna, low end of a wing | 3.8 to 4.6 | one Moon leap (feet 1.5 to 2.15 m; his own jump is 2.25), blow while he floats |
| Tear | 5 to 6 | 2 bounds, then hangs on |
| Neck | about 8.5 | 3 bounds, then hangs on |

- Hanging: right palm (the magnet) flat on the skin, soles against it, wrench in the **left** hand (it always is, `Bolt_HandL`). He tilts with her hull.
- A bound, 0.6 s: push off, float, palm on her with a soft "tok" (`snapOn`, level 0.5, each a note higher). `3-2-bound.png`.
- He floats at the top of a leap until the blows there are done. If the player waits, his right palm lies on the wing's edge.

- **Honest about the leap:** 2.15 m under the game's gravity takes 1.6 s to the top; the tables give 1.0 to 1.2, a bound even less. He must leave the ground faster than he does when the player jumps (up to about 5 m/s) and float out at the top. Ease out, never in. If it looks hurried, give it time before changing anything else. And with a part in his arms the player's own jump is only 0.5 m: in the antenna's leap the part must sit in his right hand, not in both arms.
- **He starts near the place.** The player may press from any side, up to 6.5 m from her middle. No 0.5 s hop covers that, and the straight way leads through her. So the scene opens with a cut to the first camera, in which he already comes in over the last 1.2 m.

## 4. The four repairs

**Frames.** az in degrees in the ship's `outer` frame, 0 = porthole side, world bearing = az + 20.05. r, h in m from her axis and from `heightAt(0,0)`. Hull points `[az, r, y]` in the ship's own frame, moved by the named joint. Camera `[az, r, h] -> look [az, r, h]`, fov 55. The exact values of every still are in `tools/final.mjs`; start from them.

"Out d" = he stands d metres outside the struck point, seen from her axis.

### 1 Pump: she stands up. 5 blows, 7.1 s held
Camera A `[72, 5.6, 1.8] -> [46, 1.9, 1.8]`; B `[47, 7.2, 1.9] -> [88, 2.7, 1.7]`, drawing back with each blow to r 7.9 (look h 2.0) and r 9.4 (look h 2.8).

| s | Bolt | Changes | Still |
|---|---|---|---|
| 0 | (cut) the last hop to [34, 3.0] with the part | | |
| 0.5 | sets it | rep1 shown at its place, save | |
| 0.8 TON | strikes it, aim [36, 1.6, 2.75] | pump sits (last 6 cm) | 1-1 |
| 1.4 TEN | again | pump beats twice (`shipBeat`), her windows dip once | |
| 2.0 | one long Moon stride to the thrown-out foot; camera A to B | | 1-2 |
| 2.9 TON | out 0.98 of the leg, aim [104, 2.55, 1.62] on joint `leg` | lean 1 to 0.67, foot ploughs in, cuff 1 | 1-3 |
| 3.5 TEN | steps after it | lean 0.67 to 0.33, cuff 2 | 1-4 |
| 4.1 KAN | | lean 0.33 to -0.035 to 0, terminal home, cuff 3, ring of dust | 1-5 |
| 4.9 to 7.1 | looks up | wide `[12, 14.8, 2] -> [0, 0, 5.1]` | 1-6 |

He keeps the same distance from the foot, so he follows it. `lean` already moves hull, leg and foot.

### 2 Antenna: the wings fly home. 6 blows, 9.8 s held, two cuts, each before a blow
| s | Bolt | Changes | Camera | Still |
|---|---|---|---|---|
| 0 to 1.0 | (cut) leaps with the part from [14, 3.0], feet at 2.15 | rep2 sits at the top, save | `[48, 7.5, 2.6] -> [14, 2.0, 3.8]` | |
| 1.0 TON | aim [9, 2.1, 5.1] | dish opens, lamp on | same | 2-1 |
| 1.6 TON | cut; hits the wing that stands in the sand, out 0.75, side 0.85, aim [110, 2.45, 5.3] on `fin110` | wing jumps free, sand | `[188, 11.6, 2.3] -> [221, 4.6, 2.3]`; then it turns left with the flight to `[186, 13, 2.6] -> [190, 1.6, 2.9]` | 2-2 |
| 2.2 to 3.7 | **flies with it**, right palm on its low end | round the ship in an arc, right to left | eases to `[170, 7.6, 2.6] -> [124, 2.2, 3.7]` | 2-3, 2-4 |
| 3.7 TEN | floats, feet 1.7, out 0.95, aim [110, 2.42, 4.3] | ajar 20 to 9 deg, lowest lug | same | |
| 4.25 KAN | | ajar 0, lugs 2 and 3 snap upwards 0.08 s apart | same | 2-5 |
| 5.05 TON | cut; flat wing, aim [-42, 1.95, 5.4] on `finL` | jumps free | `[16, 8.5, 2.6] -> [-40, 2.4, 3.1]` | |
| 5.65 to 6.75 | rises beside it | | same | 2-6 |
| 6.75 KAN | out 0.95, aim [-42, 2.42, 4.3] | ajar 20 to 0, three lugs | same | 2-7 |
| 7.55 to 9.8 | sinks to the ground | wide, no cut (az 16 to 12) | wide | 2-8 |

The first camera looks past the ship on purpose: from the old one he stood with his back to us, the wrench unseen, under the right thumb. In 2-4 and 2-6 he is seen from his right, so the wrench is raised high over his head (`high: 1`), else his head hides it.

Far wing first, near wing second: only so does the last picture open into the wide one without a cut.

### 3 Core: she raises her head. 1 blow, 3 turns, 1 tap, 9.0 s held
| s | Bolt | Changes | Camera | Still |
|---|---|---|---|---|
| 0 to 0.8 | [14, 3.05], sets it | rep3, save | `[48, 5.6, 1.8] -> [10, 1.9, 1.7]` | |
| 0.8 TON | aim [4, 1.95, 2.0] | screen lights; far above her head stirs once (nose 1 to 0.95 to 1) | same | 3-1 |
| 1.4 to 3.2 | 3 bounds up at az 62 | | `[30, 9, 5.4] -> [50, 1.4, 6.6]`, rising, then to the next | 3-2 |
| 3.2, 3.95, 4.7 TURN | hangs at [58, 8.95], jaws on the **hinge's nut** [40, 1.0, 9.95]; handle from 50 deg below level up to level, then back with ratchet clicks | nose 1 to .66 to .32 to .04, sinks back 0.02 after each | `[-6, 5.4, 8.8] -> [50, 0.8, 9.2]` | 3-3 to 3-5 |
| 5.45 | breath 0.4 | | | |
| 5.85 TAP | one small tap | nose to 0; three clamps round the neck, 0.1 s apart. The softest sound of the chapter | | 3-6 |
| 6.4 to 9.0 | stays beside her light | wide, slowly | wide | 3-7 |

From here the wrench and the nose turn about nearly the same axis, in the plane of the picture. That is why it reads. The nut (`nut`) sits on the end of the hinge's axle and must be there from stage 0.

### 4 Igniter: the wound closes, then the last wing. 3 blows, 5.8 s held, then the fire
| s | Bolt | Changes | Camera | Still |
|---|---|---|---|---|
| 0 to 0.8 | [150, 3], sets it | rep4 and the three new cables, save | `[156, 7.4, 1.7] -> [192, 1.6, 2.2]` | |
| 0.8 TON | aim: the igniter | tip lights blue | same | |
| 1.4 | steps to [190, 3.6], hooks the cover's edge | cover, lying open on its lower edge, trembles | same | 4-1 |
| 2.0 TON | aim [182, 2.3, 1.75] | cover swings up and shut, torn wires gone | same | 4-2 |
| 2.6 to 3.8 | crouches deep, great leap | | to `[152, 7.8, 2] -> [203, 2.3, 3.5]` | 4-3 |
| 3.8 KAN | feet 1.8, out 0.95, aim [222, 2.42, 4.2] on `fin222` | loose 1 to 0, three lugs, all voices, dust runs off her | same | 4-4 |
| 4.05 to 5.8 | sinks | the three lugs glow once more | draws back without a cut to `[156, 14.8, 2] -> [0, 0, 5.1]`, 1.1 s, then rests 0.6 | 4-5 |

Then `igniteCine()` as now, Bolt put at az 168. **The fire alone cannot be the wide picture**, as was planned: `igniteCine()` cuts to az 126, r 17, from where the new cover is out of sight and the new wing only an edge. So the view draws back first (4-5: cover, wing, lugs and Bolt in one picture), and the cut to the fire comes after. The way he gets from the igniter to az 190 must not lead through the leg at 222.

### Times (sums, s)
| | Held | Brisk taps | Hands off | Today (hold + healing) |
|---|---|---|---|---|
| 1 | 7.1 | 3.7 | 9.2 | 6.9 |
| 2 | 9.8 | 5.7 | 12.1 | 6.4 |
| 3 | 9.0 | 5.0 | 11.0 | 6.4 |
| 4 | 5.8 + fire | 3.8 | 7.2 | 6.4 + fire |
| Chapter | **31.7** | 18.2 | 39.5 | 26.1 |

Brisk = every way at 1.6 times the speed, 0.4 s from blow to blow, and the wide picture ended at 1.2 s. The stick: 1.2 s in all (0.25 until it is no brush, 0.5 until all is home, 0.45 of rest); measured at 60 and 30 pictures a second in all four.

If the owner finds 2 too long, drop the TEN on the far wing first.

### The wide picture
- For repairs 1 to 3; repair 4 has its own shorter one.
- Starts 0.25 s after the last blow, `cineShot`, 1.6 s of movement and 0.6 s of rest. **No cut**: from the struck piece backwards, so that the eye is led.
- The new pieces of this repair glow once more, 0.15 s apart, in the order he made them (heat 0.33 to 0 over 2.5 s).
- `home(n)`: the two home notes and n voices. `cueMusic('installed', n)` moves here, away from the press.
- At the end he is put down at az 72: only under the cut to the reward, never in the picture (after repair 3 he still hangs 7 m up).
- Honest limit: in 1-6 the cuffs are only a few pixels. There the memory of the three blows does the work, not the glow.

## 5. The iron plates

Rule: her sand becomes a plate, it climbs up and hangs **loose** (0.16 m out, 17 deg askew, hot, the hole open round it). He drives it flat.

He hangs 20 to 24 deg to the plate's right (higher az), about 0.35 m below its middle, and strikes its right edge.

- Left column (even n): Bolt [122, 6.2], aim [100, 1.75, 6.5], camera `[66, 6.2, 5.9] -> [104, 1.7, 5.7]`. `5-1`, `5-2`.
- Right column (odd n): Bolt [146, 6.7], aim [122, 1.6, 7.1], camera `[88, 6, 6.2] -> [122, 1.6, 5.9]`. `5-3`, `5-4`. From the left column's camera the right plates vanish round the edge (tried, bad).
- **The order in the tear becomes 0, 2, 1, 3** (`closePlate()`, hole 0 only). With 1, 2, 3 he would swing right, left, right, with a camera change each time, and at the left place he hangs just where plate 1 waits. With 2, 1, 3 he and the camera move once. Plate 2: Bolt [122, 6.6], aim [100, 1.68, 7.1], left camera (`5-5`). Plate 1: Bolt [146, 6.3], aim [122, 1.75, 6.5], right camera (`5-6`).
- General, for the later holes: from the plate's middle (az p, y): Bolt [p + 23, y - 0.4], aim [p + 3, r + 0.1, y], camera p - 31, r 6.1, height y - 0.4. **Tried on all of them:**

| Holes | The rule |
|---|---|
| 0, 4 (0 to 72, top), 5 (-144 to -72, top) | holds |
| 1 (72 to 144, top) | holds, but its two upper plates only once her head is up (stage 3): before, it hangs in front of them |
| 2 (-76 to -31) | only while that wing lies on the ground (stage 0, 1). From stage 2 on the wing stands where he would hang |
| 3 (-174 to -124) | never: the wing at 222 goes right through him |

  Built (`story/plate-score.ts`), after pictures of all of them in stages 1 to 3, with less room than this table in three places. Hole 1, left column: only in stage 1, from stage 2 on the wing at 110 stands under his feet, across his way up and down. Hole 4: until stage 3 only its lower left plate, beside the others he hangs in her hanging head. Hole 0: only while the tear is open (stage 0, 1); it is never mended later.
  Where the rule does not hold, the plates seat themselves as today. Write it as a table, `canHang(plate, stage)`, with a unit test.
- ton: 0.16 to 0.08 m and straight, 2 bolts. ten: to 0.03, 2 more. KAN: flat, all 6; cools in 2 s as now. With two blows ton = first two steps.
  Built: ton to 0.11, ten to 0.06, and it turns straight bit by bit; with the numbers above the last 3 cm of the KAN could not be seen.
- Built, times after he sets off (0.2 s after the pour): the last three have their blows at 1.8, 2.4, 3.5, 4.2, 4.8 and 5.5 s, the view has opened at 7.3, her windows rise then, and she speaks 0.3 s later. A second less was a hurry: the way up needs two bounds and the swing its time.
- Built: the view after the last blow goes straight back from where it stood. The line's end view from behind him went through the workbench.

| When | What | s after the pour |
|---|---|---|
| First plate (the bench's iron) | 2 bounds, ton ten KAN. Only then does the bench call him | 3.4 |
| Last three of the tear | Plate 2 rises during the pour and waits loose; 1 and 3 climb while he strikes it. ton KAN (1.3, 1.9), one swing to the right (0.6), KAN (2.7), ton ten KAN (3.4, 4.0, 4.6). At the last KAN the sparks stop, the torn line is gone, the view opens to the line's end view, her windows rise, puzzle 2 begins | about 6.2; `LINE.end` then starts at `swell`, so the net gain is about 4 |
| ... brought in portions | `sealLack` lets him bring the rest in two or three goes, so one or two plates may come alone: one plate ton ten KAN, two ton KAN / ton ten KAN. The end view only when the tear is closed | 3.4, 4.5 |
| Later, sand poured at the ship | **Only if his finger stays down** after the last grain, and only where he can hang: one plate, ton ten KAN; a second gets one KAN, the rest seat themselves. Whoever lets go keeps the game in his hand, and the plates seat themselves as today. (Standing still is no wish: he may be reading the bench. This can happen a dozen times.) | 3.4 to 4 |
| Later, thrown from afar | Flies and seats itself as today. **Option, last step, cut first:** it stays loose (at most three) and he drives it home the next time he pours at the ship | |

`updateInteract()` clears `IN.eHeld` when a pour ends; remember before that whether the finger is still down. In the line he strikes on in his own rhythm whether it is held or not, without the 1.2 s wait: the pour was the decision.

Plates always count and are saved from `closePlate()` on, as now. A loaded game shows them flat.

## 6. Interruption, saves, reduced motion

- **Trap 1.** `ch1Snapshot()` writes `rw: true` whenever `S.phase` is `cine`. For the repairs that is right (the press is final). **The plates must stay in phase `play`** (their own flag, `standStill`, `findInteract() -> null`), else a page closed meanwhile skips puzzle 2.
- **Trap 2.** `B.pos` goes into the save while he hangs at 7 m. `restoreGame()` puts his height right, but x and z would lie inside her. Save his last place on the ground instead.
- **Between the press and the seat** (0.5 to 1.0 s) phase `cine` already writes `rw: true`, and `fitted()` counts the part: a page closed there opens with her mended. Good, but `finishInstall()` must set `S.phase = 'reward'` only after the mending, not at its beginning.
- Seat = `setRepaired(n)` then `autosave()`, as today in finishInstall. The mending afterwards overrides only what is seen (`pose()`, `ship.show()`), never the save.
- Page closed after the press: opens with her mended and the reward. Hidden page, pause: all time is `playNow()`, also the 1.2 s wait.
- Another game or save meanwhile: the present `mine()` guard; clear `B.mend`, `B.hang`, the cover bone and the ajar values. An error: `shipPose(n)`.
- End, always: `shipPose(n)`, all new pieces of stages up to n on, heat 0, Bolt on the ground at az 72, r 7.5 (part 4: 168).
- Reduced motion: one still camera per place, cuts between; no leaps, no flying wings, no overshoot; he is simply there. The blows stay, pieces move in 0.2 s. Wide picture still, 1.5 s.

## 7. Code

Join the ship and line trees first; this touches both.

**The ship tree has moved on since the stills** (uncommitted in wt while this was written): foot clearance 0.27 to 0.16, the flat wing 0.17 m deeper in the sand, soil clouds `billow()`, her head and loose wing that `swing()` on after a stop, a camera that lifts by `rise`. Check the aims on the foot and the flat wing again. **Keep `billow` and `swing`:** after every blow on the foot her head and the loose wing must swing on; that carries his small blow through her whole body.

**New**
- `story/mending.ts` (about 260 lines): one runner over a list of beats, one clock. `play(list, input)`; `seek(list, t)` for tests and stills.
- `config/mend.ts` (about 120): the tables above. A beat = `{ go?, hang | stand | leap, aim, joint, dir, kind, from, to, show, note, cam, dust }`.

**Changed**
- `actors/bolt-anim.ts` (+90): `Mending` input as in the patch: wrench tip put exactly on a point by IK (missed by 0 to 0.13 m, 0.24 at 4-4), raised pose, palm, hanging feet. New: blend in and out (weight 0.15 s), crouch, legs in a bound. The raised hand must be out to the left and high (`ARM_X + 0.2, SHOULDER_Y + 0.68, 0.12`, wrench turned back 1.35 rad), else the wrench hides behind his head.
  One place does not do for all: seen from his right (2-4, 2-6) it must go up over his head instead (`high`, hand 0.3 higher, 0.42 further forward).
- `actors/bolt.ts`, `actors/controller.ts`: `B.mend`, `B.hang` (a quaternion for boltRoot); `moveBolt()` rests while set.
- `world/ship-stance.ts`: ajar angle for the two wings (about their top, y 6.9, across(az), minus sign). **`between()` must be replaced**: it swings the ship's origin, not the wing, and carries the wing behind the hull. The patch moves the wing's middle in polar steps round the ship; keep that.
- `world/ship-mend.ts`: pieces `cuff0..2` (follow joint `leg`), `lug_<wing>_0..2`, `clamp0..2`, `nut`. Bounding sphere to (0, 6, 0) r 9. Steel [0.40, 0.375, 0.33]; brighter looked like paper. While hot darken the base colour, else the glow turns pink; done in the patch for bright steel only (`1 - 0.8 min(1, 2.6 heat)`), the approved plates keep their look. Do not hold the glow above 0.35: the lugs then hide the steel they are.
- `world/ship-parts.ts`: the three cables (`p.y1 > 2.1`) belong to rep4, the cover keeps its own bone, hinged at [180, 2.12, 0.92].
- `world/ship-plates.ts`: state `loose` between flying and seated, bolts in three pairs.
- `game/flow.ts` finishInstall: starts at the press, seat callback, then `await mend(n)`. `game/interact.ts`: `install` no longer a timed hold. `game/line.ts`, `game/patching.ts`: plates wait for the mending.
- `audio/sfx.ts`: one new cue, a wooden ratchet. ton = `tonk` at 0.6; ten = `tapIron`; KAN = `tapIron` + `shipSeat`; last tap of 3 = `tapWood` at 0.5. Notes: 1 D5 E5 | F#5 A5 D5; 2 A5 | D5 F#5 A5 | F#5 D5; 3 A4 | D5 E5 F#5 | A5; 4 D5 | F#5 | D5 with all voices. Nothing louder than the opening's tonk.

**Reused:** `pose()`, `shipPose()`, `showPieces`, `movePiece`, `heatPiece`, `puffAt`, `shed`, `home`, `mine()`, `cineShot`, the plates' flight and cooling, `closePlate()`.

**Thrown away:** `HEALINGS`, `HEAL`, `listen()`, Bolt as spectator, the cut from fitting to healing, `HOLDS.fit` with `fit`, `fitTo`, `fitFeel` and their unit tests, the welding torch while fitting parts.

**Cost, measured per still (phone tier, shadow pass included):** highest 266,046 triangles (4-3) and 94 draw calls (2-2, 2-5) before the last retakes, 269,798 (2-5) and 93 after them. No new draw call, light or texture; pieces about 900 triangles. The fire (112 calls) gets no new mesh, but was not measured with the patch. Script about +8 to 10 KB (estimate).

## 8. What the stills showed

| Claim | Result |
|---|---|
| The foot comes in blow by blow, hand and foot in one picture | **Proven.** First tries were too far off and the wrench was lost; closer camera and a bent body solved it |
| He can hang on her hull and look believable | **Proven** (3-3 to 3-6, 5-1 to 5-4). Best pictures of all |
| Head rises with the wrench | **Proven**, better than a rope: hand, tool and head side by side |
| One picture holds the far wing's place in the sand and on her | **Proven only at 13 m**; the seat itself needs 7.6 m, so the camera must follow the flight |
| The wing's flight as coded | **Refuted**, see `between()` |
| Antenna reached by a leap | **Proven** at 2.15 m, close to the limit of his jump |
| Climb seen from the porthole side | **Refuted**, he vanishes behind her; from az 30 it works |
| Cover: before and after | **Proven** only when it hangs open below the hole; open to the side one saw nothing |
| All plates from one camera | **Refuted**, two cameras |
| The fire is the wide picture of repair 4 | **Refuted** (cover unseen, wing an edge); 4-5 does it |
| One rule for hanging beside any plate | **Refuted** for hole 3, for hole 2 from stage 2, for hole 1's upper plates under the hanging head |
| Traces lead the eye in the wide picture | **Partly**: lugs and clamps yes, cuffs hardly |

Not shown: igniter blow, TEN on the far wing, first blow on the flat wing, everything in motion. All stills now have the same steel and glow.

## 9. Order of work

1. Runner, `Mending` pose, repair 1 with sound. **Give it to the owner's thumb.** Decide the rhythm there, on a real phone (sound delay 50 to 150 ms).
2. Hanging and the first plate; then the last three with the line's end.
3. Repair 3. 4. Repair 4. 5. Repair 2 (two cuts, two flights: most risk).
6. Later plates; reduced motion; old saves. Loose thrown plates last, if at all.

## 10. Tests

- Unit: every list ends exactly in `hurtAt(n)`; each `from` equals the `to` before it; held time within 0.3 s of the table; `seek` is the same forwards and in one jump; tip within 0.15 m of the aim at every contact; a leap never above 2.25 m.
- Unit: the wing's middle never nearer than 2.6 m to her axis before the last 15 % of the flight.
- e2e, each repair: hold / taps only / one short press then hands off / stick after each beat / page closed at each beat / hidden page / reduced motion. Also from four sides of her, and with six taps too many: the wide picture must still be seen. Always the same end: `shipPose(n)`, reward, Bolt on the ground, no `B.mend`.
- e2e: page closed while he strikes a plate of the line opens in the line or in puzzle 2, **never** at a reward.
- `budget.mjs`: every contact and every wide picture; the fire with all pieces on.
- Pictures: before and after every blow at 1688 x 780. At 844 x 390 no needed piece under the stick, or right of x 620 where the button lies (1-3: foot at x 565, Bolt to 680; 2-2 retaken for this: blow at x 600, Bolt to 705, above 「叩く」).
- Three people who do not know the game point at the mended place. If one cannot, change camera or size, never add text.
- Update: `line.test.ts` (HOLDS.fit), `run-all.mjs`, `gallery.mjs`, `tools-flow.mjs`, `gather-reload.mjs`, `opening.mjs` where they hold E for the fitting.

## 11. What the second look overturned

1. A tap too many threw the wide picture away. Taps now count there only after 1.2 s.
2. "Hop to the place in 0.5 s" was impossible from the far side. The scene opens with a cut.
3. The fire does not show what was mended last. The view draws back first; 0.6 s more.
4. The last three plates needed three camera changes, and he hung where the next plate waited. New order 0, 2, 1, 3.
5. The general rule for later plates puts him inside a wing at two holes. Table of places instead; elsewhere they seat themselves.
6. Later plates must not take the game out of the hand of someone who merely stands still.
7. Still 2-2 did not show the tool and lay under the thumb; in 2-4 and 2-6 his head hid the wrench; in 4-2 his arm went through the leg. Retaken with new places.
8. Bounds of 0.5 s for 2.3 m were hasty for a calm game: 0.6 s.

Still open: whether five blows and a bend in each of four scenes feel rich or long (only the thumb can tell); whether a leap faster than his own jump looks like him; the fire measured with the patch (it adds triangles, no call).
