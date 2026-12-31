# くらやみの光, second version: the crater to build

> Status: **playable from the rim to the end as a trial** (`?try=dark`, 2026-12-28); not built: a real chapter around it. **Changed on 2026-12-30 after the owner had played it (section 0.1): the way to the first three thoughts is new, and he no longer shakes at a mirror by a wall.** Changed while building: blades 2 and 4 are 4.2 m, the crag of the ridge is 0.4 m higher, C rides at 1.75 m and G at 2.1 m; 置く goes 26 degrees to his right, so that he does not hide the thing, and slides within 2 m, also a step up or down the beam when he is in the way himself; his body does not stop the light of the glass his hand is on. Replaces `dark-floor.md`. The owner's page is `dark-crater-owner.md`.
> The places, angles and ways were worked out by `node tools/dark-solve.mjs` (35 s, no browser; `map` draws the ground as text). Whoever moves a thing here moves it there first and runs it again.
> Times for players are estimates on paper. Everything the player reads is Japanese; lines marked 案 are drafts, 既存 are in the trial already.

## 0. What the owner said, and what follows

He played the trial and liked it as a puzzle place, but: it felt like carrying out instructions; the growing beam looked unnatural; the crater should be deeper, darker, wider, with several needed puzzles in it, one about setting up a light; following arrows to see one thing after another felt like a tutorial; and mirrors should turn any way, any time, so that 「ああ、これをこのクリスタルまで光が届くようにすればいいのか！」 is the player's own thought.

Rules for every later decision:

1. **Light is instant.** The whole way of the light is worked out anew in the frame of the input and drawn whole. There is no number for "how far it has got". Only eyes, frost and sound may take time.
2. **Nothing names the next thing.** No arrow, no trail, no counter, no marker, no goal line with an object in it. Mira speaks after something was seen.
3. **Every mirror and every movable thing turns, any way, any time,** from the first second, and answers with light at once.
4. **The code knows no puzzles.** It follows light. The only thing it asks is whether all seven blades are lit.
5. Darkness is quiet, never a threat. No failure, no timer, nothing lost for good.

### 0.1 What he said after playing it, and what changed

He could not solve it and asked what counts as done (「どうなれば達成なんだっけ？」). His words, and the answer to each:

| He said | Why it was so | Now |
|---|---|---|
| From the rim he did not know what to point the mirror at. The far crystal should not be reachable at first; in the near part one should see 「あそこに当てればいいんだな」, and from there notice that it has to be carried on to the far crystal | From the rim the light already lay on B, and swept away from it the far ice burned: the first answer was the wrong one, and nothing led on from it | A meets **nothing** of the far half (a tall crag, the *horn*, stands before the far blade). The light starts on bare dust, 8.8 m beside **one glint**: B. A plain push to the side finds it in seconds; it flares like a small sun and its light runs on, against the ridge **beside the gap**. The far tip answers only from B, 18° on |
| He stuck at melting with the white ball. The mirror should be free from the start, or a little buried so that one sees that light would melt it | The mirror was in a pit no beam reached, and only the globe could free it: a second-order thought, before the first-order one | C stands in sight of B, its lower part in a **heap of snow**, glass and rim out of it. Any light on it shrinks the heap before his eyes. The globe is not needed for it, though it works too |
| By a wall his body trembled while he turned a mirror | His wish to stand behind the glass was a speed, the wall took it away again, 45 times a second; and he and the eye were drawn one frame behind the glass | Section 3.1 |

**What counts as done** is now on the card, in his own words' place: once the far tip has answered, 「あの氷を、根もとまで光らせたい」; once one blade has woken from inside, 「七枚の氷、ぜんぶに光を」 (both 案). What the ice wants, never how. (The second line of the card used to be hidden on a phone held sideways: he could not have read it. It now stands in `lead`, which a phone shows, and the card glows once when it changes.)

**In one paragraph.** From the rim he moves a spot of sun over a black hole, on to the one thing that glints there, and a great mirror flares. He leaps down. It turns: the black tip behind a ridge burns for a blink, too high to help; a heap of snow with a mirror in it glitters and shrinks; a line of light runs through the *inside* of the ice floor and under the ridge. So he has a mirror he can carry. He carries it through the beam behind the ridge, wakes one blade of a ring of seven, and only ever one. A light in the middle wakes them all.

**Tried once more, cold, from pictures alone (2026-12-30), and mended where it made one stumble:**

- *A way that is none.* With C taken away, B's light ran on through C's old place and stood as a bright bar over the top of the slide: "so the mirror belongs there". The camp rock now stands in it (−25.5, −7.2), and the solver holds that light ends on this side of the ridge.
- *The tip burned at the very edge of the picture*, half behind the strip of the sky. The view now lifts when light ends far off and high.
- *At B the button still said 砂を投げる* when he stood close to it: B can be taken from 3.6 m, the others from 2.9 m as before.
- *The print was never seen.* When she spoke, the mirror was already on his back. Now, the first time, he steps behind it and his hand lies in the print for 1.6 s, and she speaks then; or, if he turned it first, just as his hand leaves it.
- *Inside the ring the eye stood outside*, behind ice and snow, and he could not be seen where the lamp has to go. Ice and old snow now keep the eye on his side, as rocks do (`inIce`).

## 1. The place

### 1.1 Size

| | Trial | New |
|---|---|---|
| Floor | 44 × 30 m, one level | **88 × 80 m**, two levels |
| Below the north rim | 15 m | **36 m** to the upper floor, **48 m** to the bowl |
| South wall | 48 m | 69 m over the upper floor, **81 m over the bowl** |
| Seen from the rim | the whole floor | two small lights; no complete floor |

The north rim, the valley and mirror A stay where they are in the world. The crater grows downward and to the south. The south skyline keeps its world height; only between azimuth 100° and 150° it rises by up to 4 m, and by 1 m at 210°.

**The rim is the plain he has come over.** One groove and the old prints run over its sand to the lip and down the first metres of the dust (`old-groove.ts`), and its colour is that of the main world at the same hour: from an eye 3 m over it, sun at 0.73, the mean of the sunlit ground is 140, 111, 88 there and 140, 110, 87 here (`shade.ts`: `uRim`; `ground.ts`: `plain_`). Whoever changes the evening of the plain measures again and changes this one.

**Darker, not black.** Starlight on the ground at about 55 % of the trial, far less haze and fill light on the walls, lamp reaching 20 m instead of 26. Deepest colour stays a deep blue (`uDeep`), and from any open place one warm light is in sight: B, A's spot, or the gold edge high in the north-east. Three brightness steps go to the owner's phone before anything else is built (step 1 of section 12).

**True to the Moon.** With the noon sun at 40° in the south, no point south of v = 0 ever has sun, so the frost and black ice begin at a line across the floor just north of that (the solver tries each important place by itself). North of it the ground is grey dust. The old line 「床は、ぜんぶ永久影」 would no longer be true and goes.

### 1.2 Map

Frame **D(u, v)**: metres east and north; h = height over the upper floor.
`D(u, v) = L(u − 6, v − 23.2)` of `areas/south.ts`; world x = u − 31, world z = 285.2 − v, world y = h − 34.

```
 v
+46               chute  |  A (12,46) h38      rim h36, evening sun; start (10.5,46.7)
                    \    |        \
+29                  \  dust       \  way up and down on foot, NE wall (47 m)
+25                   (1,25)        \
 +8                                  foot (37,8)
 +6          B (-6,6)                                     ~ frost begins ~
 +1   [slab]          * light of A at the start (1.6,1.6)
             UPPER FLOOR h0  [hood]
 -2  G globe (-34,-2)     M clear ice (4,-4)
 -4.5    C in snow (-19.5,-4.5)   \ clear vein            cleft (33,-5)
 -7  slide  [camp rock]            \                        \
-10  ######## RIDGE h6 ###[dip h3.2]##[HORN h22]############(39,-15)#
-14  ####\####################################\##############/######
-22       \                     beam           T (25,-22.5) /
-24.5      \  [end rock] <============ zone for C =====    /
-28       (-21,-27.5)                 mouth               (31,-28)
-35                BOWL h-12        FLOWER (3,-35), ring r 5
-50  =================== south wall, 69 m over the upper floor ==========
```

| Thing | D(u, v), h of its middle | Form | Turning, carrying |
|---|---|---|---|
| **A** rim mirror | (12, 46), 38 | the present rim mirror, standing and mended | left/right **and** up/down, no end stops except its own frame (−72° to +12°) |
| **B** | (−6, 6), 1.6, starts looking to azimuth 186° | 1.8 m on a post, the largest thing down there | 360°; too heavy to carry (foot sunk in the ice: seen, not said) |
| **G** old lamp | (−34, −2), 1.3 | milk-glass cover of a ship's work light, 0.7 m, iron caps over and under it, a thread of gold in its middle that glints in his lamp; a light cage on three legs. (Without caps and thread it read as 「白い玉」) | carried; 360°: the bars of its cage throw long shadows that wheel round him |
| **C** old mirror | (−19.5, −4.5), 1.3, starts looking to azimuth 280° | 1.0 m, on a folding foot, in a heap of snow 1.0 m high and 2.3 m wide, leaning a little | 360° **at once**; carried only when the snow has gone |
| **M** | (4, −4), 0.7 | broken plates of clear ice, 1.3 m high, one broad face to B, faintly blue in themselves | the ground's own, not movable |
| **T** tooth | (25, −22.5), −10.7 | the other end of the vein: a clean broken face in the bowl wall, looks west | the ground's own |
| **Vein** | M to T, 28 m | clear ice; the first 12 m lie open in the upper floor, the rest under the ridge | |
| **Flower** | middle (3, −35), ground −12 | seven blades, each 3 m wide, on a ring of radius 5, at 40, 87, 133, 180, 227, 273, 320° from north; 4.5 to 5 m high, **the south one 24 m** (tip at h +12, the size of an eight-storey house). Outside a dull snow crust, **inside clear ice**. Between them grown-up old snow 2.5 m high. One mouth, to the north, 4 m wide | |
| **Ridge** | v −10 to −14, all across | 6 m, cannot be climbed (jump 2.25 m) or walked round; one dip, h 3.2, u −5 to 1. East of it the **horn**, one crag 22 m high at u 4 to 10: it stands between A and the far blade, and off every line from B through the gap | |
| Rocks (r, height) | hood (4.6, −0.2) 2, 4 m · slab (−16, 1.1) 1.15, 7 m · camp rock (−25.5, −7.2) 2.2, 5 m · end (−17, −24.5) 2.6, 5.5 m | hood keeps A's light off the clear ice; the slab keeps it off C, so that the first melting is done from B; the camp rock takes the light that is left when C is carried away; end stops the beam | |

### 1.3 Ways

| Way | | |
|---|---|---|
| **Leap or slide** down the dust chute | (7.5, 45.4) to (1, 25), 12 m wide | about 6.5 s. Leap anywhere on the lip; where the wall is steep he goes down on both feet, dust gold, then blue. Forward speed is held at 6 m/s so that he always lands north of the frost with the black tip before him. No stumble |
| On foot, both ways | (13, 47.5) – (33, 26) – (37, 8) | from B up to A about 11 s. Its dust is paler than the crags beside it: who leaps down with the light elsewhere has to find the way up again |
| **Slide** (one way) | (−34, −7) to (−21, −27.5) | one tongue of smooth black ice, 3 s, from the camp into the bowl. From below his boots slip after a few steps and carry him back: seen and heard, no wall of air. It must never look like stairs |
| **Cleft**, both ways | (33, −5) – (39, −15) – (31, −28), 4 m wide | 26 m, one bend that stops all light. Hoar lies thick along its floor, so that both mouths show as a pale way in the dark |

Nothing is ever locked, so nothing has to be opened. Longest way between any two places of interest: 15.0 s at the game's 7.8 m/s; with a load (× 0.8) at most 9.4 s on the ways one makes loaded.

## 2. What light does

- `solveLight(state) → { legs, lit things, share of each blade }`, pure, at most 8 legs, called in every frame in which something moved, **after** the input and **before** the picture. No time goes in.
- A mirror throws light on. The knob takes it in and the tooth lets it out (and the other way round). The globe uses it up and shines to all sides, about 25 m; the light does not go on behind it. A blade shines through its own body, as strongly as the share of its clear side that is reached; it does not wake its neighbours. The outer crust only glows a hand deep. Rock, wall and Bolt stop light.
- **What one mostly sees is where light lands**: a hard bright patch and what it throws back. The beam itself is a breath of floating frost (15 %), clearer while a mirror is being turned (45 %). When that clearness changes, it changes over the *whole* beam at once, never along it. Thrown sand and running boots show it in gold, as now.
- **Bolt's body stops light below 1.7 m.** Everything behind him goes out and is back when he has passed. While he turns something he stands beside it, never in the way. The globe rides over his head (2.3 m), so it is lit even when he is in the beam. After the last scene he stops nothing any more: his first steps on would put out all seven, and whoever opened the page again would find them dark.
- **His lamp is light too**, weak and cool: it throws a pale spot off any mirror (14 m), makes the globe glow a little, falls into the clear ice, runs 8 m into the vein, wakes all seven blades faintly if the globe already stands between them. So every single thing answers, sun or no sun. There is no 「まだ光が来てない」.
- **Sun and the lit globe lift frost.** Where a spot has rested the floor stays dark and shining: he draws on the ground, and sees where he has been. (Speed of it: our freedom. That ice in sunlight goes straight to vapour there: true.)
- When the vein is lit, the fine cracks around it glimmer 20 m far, up to his feet at B.

### How a beam appears at once

Input → state → `solveLight` → all legs, patches, blades, vein and globe written to the shader in the same step → picture. `dark.front`, `send()`, `RUN`, the shaft's moving tip and `beamWay`'s single goals are deleted. Allowed to lag: exposure (0.4 s in play), an afterglow *in ice* of 0.25 s (so that a sweeping hand makes no flicker), frost, sound tails. A unit test compares the picture's numbers one frame after a turn with those one second after: legs must be identical.

## 3. Hands

One stick and the big button, one second button, jump.

| Where | Big button | Second (place of 視点) |
|---|---|---|
| At A or B | 回す | – |
| At C or G | 回す | 持つ |
| Turning | はなれる (the only way out: the stick must not mean two things) | – |
| Carrying | 置く | 回す, if he stands at a mirror or the globe that is standing |
| Elsewhere | すなを投げる | 視点 (not within 4.4 m of C or G: there it was pressed for 持つ) |

- **回す.** Stick left/right, up to 60°/s, soft near the middle (power 1.6), endless. At A also up/down, and the stick moves *the spot*: push left, the spot goes left in the picture. The rim is slower (24°/s and 18°/s) and begins at less than half of that, because there a degree is a metre; a push that leans only a little up is not meant to go up.
- **Help for thumbs, the same for everything that can answer** (B, C, G, M, T, each blade, the tip): within 3° the turning is four times slower; if the thumb rests within 1.5°, the mirror eases onto its middle. On the rim it is 6° and 4.6°: somebody who nudges the mirror and nudges it back has his light again. Nothing locks, nothing ends the turning, no sound means "right". Since the useless answers pull as strongly as the useful ones, the pull says nothing.
- **Height finds itself** on the floor: the mirror tips softly to whatever can answer in that direction (within 5°), else it lies level.
- **持つ.** One thing at a time, upright in the basket. Speed × 0.8, normal jump.
- **置く.** 1.2 m before him on any walkable ground, one 「トン」 with the wrench on the foot. Then he is *already turning it* if it is the mirror: putting down and trying are one gesture. A thing put down within 2 m of a beam slides its middle into the beam; if he stands in the light himself, it always does. The beam is as broad as it looks: light that lies half on a clear blade wakes it. If the spot is too steep or too close to another thing, it takes the nearest good place on his own level (on a steep way a steep one, and only from the dust of the chute down to its foot); never on the smooth ice or where one comes off it, for whoever slides down has no hand free. The button is never dead.
- While C stands in the snow, 持つ makes him pull: it rocks, powder slides down, it stays (1.2 s, as often as one likes). The glass turns all the while.

### 3.1 Where he stands while he turns (`stance.ts`)

When his hand goes to a glass, the ring round it is tried once: 72 directions, for each how far from the glass there is ground to stand on (not a wall, not the smooth ice, not the lip, not into another thing). What moves is an **angle on that ring**, critically damped, never faster than 2.2 m/s: towards the place behind the glass; if that is not free, to the nearest free one out of both ways of the light, round by the side that is open; if there is none, he **rests** and only the glass turns. The mirror itself always turns freely.

All of it (glass, light, body, eye) is worked out in one step before the picture (`Place.hand`, asked first by `moveBolt`). The eye follows with 0.16 s and never faster than 7 m/s.

Measured in the page on the drawn body, stick held over for 480 frames of 8 to 34 ms, more than once round:

| | Steps against the last one, before → now | His fastest step | The eye's fastest |
|---|---|---|---|
| C under the ridge (−22, −8.5) and (−12, −8.4) | 155 to 169 → 2 to 3 | 5.2 to 6.6 → 2.1 m/s | 25 to 78 → 6.7 m/s |
| C at the camp rock | 92 to 161 → 2 | 5.2 to 6.4 → 2.1 | 36 to 42 → 6.6 |
| C at the bowl's wall | 1 to 110 → 2 | 5.2 to 5.5 → 2.1 | 23 to 27 → 6.6 |
| C at the slide, by a blade | 0 to 2 → 0 to 3 | 5.3 to 6.4 → 1.1 to 2.1 | 17 to 24 → 4.9 to 5.5 |
| C in the open, B, A | 0 to 1 → 0 to 3 | 3.4 to 5.2 → 1.1 to 2.1 | 6 to 17 → 1.7 to 4.9 |

What is left are real changes of side, once or twice in a whole turn. At G he stood still before and does now.

### Camera

| | |
|---|---|
| A | beside, behind and above the mirror, never at its back, looking down where the spot is; the spot stays in the middle half of the picture. The first picture is still, control after 2 s |
| B | 4.3 m behind and 3.2 m up, as now but higher, so that dip, tip and the open part of the vein are in the picture. Light that ends more than 25 m off stands well below the upper edge. It follows with 4/s and looks at the patch or 14 m ahead, whichever is nearer |
| C in the bowl | the same; before the mouth it stands so that the whole ring and the lower 10 m of the south blade are seen |
| Turning with reduced motion | it is there at once, without a way to it; then it follows his hand as always. (A view that stood still looked at the back of the light: nobody could see where it went) |
| Carrying | the usual view, 1 m farther back and higher, so that the globe does not cover him |

Nothing ever takes the view to a new object. Only the last scene moves it. **One exception:** whoever has leapt before he has turned the mirror on the rim stands below at a glass that turns and does nothing, and no turn of his own view shows him both glasses at once. So when he lets go of the dark great mirror for the first time, the eye goes low behind him for 2 s and looks up past him to the mirror on the rim, which glints; then it comes back. Once in a game, and not in the right order, where B has light when he comes to it; his stick ends it after 0.6 s. After that the view goes to a thing only with an answer he has asked for, and once from the small mirror, let go in the dark, to the great one.

Where the eye comes into a beam or close to a lit glass, both thin out before it gets there: light is never a veil over the whole picture.

## 4. The puzzles

### 4.0 On the rim: あそこに当てればいい (10 to 40 s)

**Sees first:** one mirror in the evening sun; under it a hole without a bottom; in the hole one glint, that winks now and then, and beside it, on bare dust, the spot of his light. **Can try:** 回す.

| The spot on | Shows |
|---|---|
| B | the glint becomes a small sun; its light runs on, clearly seen from above, and stands against the ridge right beside a gap |
| the floor | frost sparkles, and a dark shining trace is left |
| the old lamp | it shines there without B too (a toy) |
| walls, ridge | how big it all is |
| the far ice, the clear ice, C | **never**: 74,905 settings tried by the solver. From up here (eye over h 20 to 34) the ice and the pale way are also drawn almost dark, and only B glints |

**What he says to himself:** 「あそこか。……お、先へ行った」 He leaps when he likes. If he leaves B dark, he sees the mirror on the rim once when he lets go of it (3, Camera). The way up is 15 s at a run; its soft dust is clearly paler than the crags beside it, and dark stones line it.

### 4.1 Over the ridge, or … (needed: gives the bowl its light)

**Sees first:** B, its light on the rock beside the gap, and in the gap a black tip against the stars. **Can try:** B, all the way round.

| Direction (solver) | Shows | Use |
|---|---|---|
| 186° as found | the rock beside the gap | so near that he pushes it over |
| **about 168°, 15° to the left** | **the tip burns, 5.6 m of it, with a straight shadow edge under it**, one clear note | the wish, and honestly why it fails: too high. The card: 「あの氷を、根もとまで光らせたい」 |
| **135°, 47° to the left, window 8.5°** | **a line of light stands inside the floor and goes under the ridge; the cracks light up to his feet** | the way |
| **232°, 44° to the right, window 5°** | the heap of snow glitters and shrinks; the glass in it throws the light on to the old lamp, which shines **to all sides** | 4.2, and the lamp is seen to be a lamp before he needs one |
| 258°, 67° to the right | the old lamp by itself | the same |

**The thought:** 「中を、通った！」 He sees it in passing and has to go back to it.
**Reward:** the bowl, seen for the first time with a line of light across it and the whole flower black beside it.

### 4.2 A mirror in the snow (needed: a mirror he can carry)

**Sees first:** from B a white heap with something square in it that catches a star; near by: a mirror, leaning, in old snow. **Can try:** 回す (it turns), 持つ (it rocks, powder slides down, 4 % of the snow is gone; so whoever only pulls gets it out as well).

Light melts the snow **while he looks**: it sinks, glitters, throws up grains, the floor round it turns dark and wet; at the end the mirror comes upright with a click. It adds up and never grows back.

| Light | Until it is free |
|---|---|
| straight on it from B | 2.4 s |
| from the lit lamp within 12 m | 3 s |
| his own head lamp, within 5.5 m | 27 s (it shows, and it is no dead end) |

**What he says:** 「お、とけてる」 No thought of the second order is asked here any more.
**Then the print.** On the back of its right upright, in the frost: three broad finger marks. When he takes hold, his own three fingers lie in them exactly. The first time he steps behind it for that and his hand rests there 1.6 s; then, or as he lets go of it after turning, she says 「……その手の、あと。」 and nobody says whose.

### 4.3 The mirror into the light (needed)

**Sees first:** the beam crosses the bowl, passes 11 m in front of the flower's mouth and dies on a boulder. The tooth cannot be turned; there is no button. **Can try:** walk through it (everything behind goes dark); walk through it *with the mirror on his back*: a gold patch leaps over the walls with every turn of his body. The strongest hint of the crater, and he makes it himself.
**What he says:** 「曲げればいい。持ってきたんだから」
**Solutions:** 10 m of the beam (u −1.5 to 8) see the middle of the flower.
**Wrong places:** the crust outside only glows; the walls answer.
**Reward:** a blade shines through its whole body, near enough to touch.

### 4.4 The flower (needed): 明かりを立てる

**Sees:** one blade lit, six black. He turns: the next one wakes, the last goes out, each with its own note. From one place 2 to 4 of them can be found, from all places all seven, **never two at once** (solver 5).
**Belief that is overturned:** "I have to find the right one."
**Can try:** the globe in the beam *before* the mouth: up to five blades wake, two stay black. So near, and a clear picture of why: the light has to come from inside. The globe between the blades before any sun is there: his lamp alone makes all seven glow silver.
**What he has seen by then:** the lamp shining to all sides, by itself, when C first caught the light (4.1).
**What he says:** 「まんなかに、立てるんだ」
**Solutions:** 86 m² of places for the globe, everywhere inside the ring and up to 1.5 m before the mouth; window for the last turn 2.8 to 6.0°. Or: point C through the mouth first and **walk in with the globe on his back**: 6.5 m before the middle, in the middle of a step, everything is light.

### 4.5 Building on one another

Light goes on from what it meets (rim) → it needs a clear way, *also through ice* (4.1) → light melts snow (4.2) → a mirror can go to the light (4.3) → a lamp shines to all sides, *where one beam failed* (4.4). No key opens a later door; each thought is used again.

## 5. Order, freedom, no dead ends

| | Needs first |
|---|---|
| Rim toy, B, knob, taking the globe, turning C where it stands, slide, cleft, bowl, looking at the flower | nothing |
| Carrying C | the snow gone from it: any light, or a little patience (**the only fixed "first this" in the crater**) |
| The end | light in the bowl + C + globe, in **any of the six orders** (all six run through the solver) |

- There is no way round a thought: no place for C with light from A or B sees into the flower (4,205 m² tried); neither A nor B sees a globe that would wake all seven; the bowl's beam passes every such place by at least 5 m.
- One turn of one mirror from the start solves nothing. Of 20,000 random settings with both things already standing somewhere in the bowl, none is solved.
- Clever ways stay in and are welcome: A lights the old lamp directly; A → C (once carried) → clear ice without B; the lamp carried to and fro.
- Things can only be put down where he can walk, and he can walk from everywhere to everywhere. Put-down things glint when his lamp passes. B and the globe, unlit, hold a star that is seen from afar (from 16 to 30 m on): a mirror turned away must be found again in the dark.

**Out of order.** He may leap first, carry the globe first, turn A away late. What she says, what the hand line says and what glints is therefore asked of the light as it is now, not of what he has done (`ask.ts`; the light is worked out as if nobody stood in it, so that a step into a beam changes no word). `tests/unit/dark-ask.test.ts` goes through some thousands of such states: every answer is so where he stands.

**Time (estimate).** Moving alone is 52 s for the usual way. Skilled about 4.5 min with the last scene, somebody who does not usually play 10 to 12. That is the upper limit: **add nothing.** If tests are longer, let C stand free from the start before touching anything else.

## 6. Words

### Mira: the seven lines of the script (2-5), in this order whatever way he plays

| When, after it has been seen | Line |
|---|---|
| In the fall, below h 20 | 「……霜。何十億年も、ここで光を待ってたのかな。」 |
| The first time he stands at the old mirror with free hands (2.6 m), or before his first 回す, 持つ or 引く there: a scene of its own, seen by his eyes, his round face in the glass (`old-mirror.ts`: `faceScene`) | 「……あなた？」「ふふ。そんな顔、してたのね。」 |
| His fingers lie in the print: the scene of the first 持つ of the freed mirror (`handScene`); then he lifts it on his back, three seconds, and is seen doing it | 「……その手の、あと。」 |
| 0.5 s after, while he walks on | 「……ひとりで、ここまで。」 |
| The end | 「……ぜんぶ、ともった。」 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 |

Both scenes happen once in a game and can be left; what they change is done all the same. Without the old mirror nothing ends, so nobody comes to the end without having heard all of it.
The lines of the trial about the vein, the globe and the first blade are gone: they said what the picture shows. The camp, the scratches, the snow and the first answering blade get no line.
While he has carried the old mirror once, `state.hand` of the chapter is set: 「ボルトの記録」 may be looked at.

### Card

| | Title | Second line |
|---|---|---|
| From the start | 「凍ったクレーター」 | none |
| After the tip or a blade has answered | 〃 | 「あの氷を、根もとまで光らせたい」 案 |
| After a blade has woken from inside, in the bowl | 〃 | 「七枚の氷、ぜんぶに光を」 案 |
| After the end | none | none |

First 回す: 「スティックで、光が動く」 案 (keys: 「<kbd>A</kbd><kbd>D</kbd>で、光が動く」), gone after the first movement. While the glass under his hand has no light: 「スティックで、鏡が回る」 案; that light moves is said the first time it does. The strip under the sky shows directions only, no marks.

### Sand

「砂を投げる」 is the great orange button only while a beam is within throwing reach before him; else it is a small quiet one like the others. Every throw is seen: a fan of dust before him, bright in his own lamp.

### Somebody who is really lost

The clock counts seconds without a **new** sight (a thing lit for the first time, a new place, something carried to a new part of the crater). It stands still in scenes and runs at half speed while he turns something. Each new sight sets it to zero and takes the button away.

| After | |
|---|---|
| 45 s (20 s while no light has come down yet) | The world: the south blade gives one soft note and a grain of starlight runs down it; or, if he carries nothing, the nearest unused thing within 25 m glints once. While B is dark: from the rim B glints, from below A does. No words. A sign glints only where he can see it: if the place is out of his picture it waits up to 8 s for him to look there, and is else only heard |
| 80 s (45 s) | 「ミラに聞く」 comes up softly **right over his thumb's buttons** (he never found it in the card). She stays silent |
| 120 s (75 s) | One line about light, never about a thing: 「光って、まっすぐしか行けないのね。」 案 (once in the whole crater) |

When he asks (also from the pause menu, always), by the first link of the light's way that is missing now:

| Missing | 1st: what she sees | 2nd: what light does | 3rd: plainly |
|---|---|---|---|
| B dark, asked on the rim | 「まっくらな底で、何か光ったね。」 | 「鏡って、光が来ると、きらっとするの。」 | 「縁の鏡の光を、底で光っている所へ。」 |
| B dark, asked from below | 「お日さまの光、ここまで来てないね。」, at a dark glass 「……この鏡、お日さまの光が来てないね。」 | 「鏡って、光が来ると、きらっとするの。」 | 「縁の鏡の光を、下の大きな鏡へ。」, and a 4th: 「上まで、歩いて登れる坂がある。」 |
| B lit, he is still on the rim | 「あの光、下ではどう見えるのかな。」 | | |
| the vein | 「届くのは、先っぽだけ。」 | 「この床の氷、ずっと奥まで続いてる。」, in the bowl 「上の床の氷、こっちまで続いてる。」 | 「下の鏡から、すきとおった氷へ。光は、氷の中も通るの。」 |
| C freed | 「雪の中に、鏡が埋まってる。」 | 「光が当たった霜は、すぐに消えてた。」 | 「下の鏡の光を、雪に埋もれた鏡へ。」 |
| C in the beam | 「光が、氷の前を通りすぎてる。」 | 「鏡を持って光をくぐると、ほら、とんでいく。」 | 「持てる鏡を、下の光の中に置いて、氷の輪の口へ。」 |
| the globe stands in the ring without light | 「丸いランプ、まだ眠ってるね。」 | as above | as above |
| the ring | 「ひとつ起きると、ひとつ眠っちゃう。」 | 「あの丸いランプは、まわりじゅうを照らすのね。」 | 「丸いランプを、輪のまんなかに。そこへ光を。」 |

All 案. The third is a full answer on purpose: whoever asks three times wants to go to sleep. With the 1st and the 3rd from below he is shown the mirror on the rim, with the 4th the way up and a grain of light that runs up it. A line that is not so where he stands is left out. It also shows the present soft pin for 6 s. Hint setting 早め halves the times; なし leaves only the pause menu.

## 7. The end, second by second

Condition: all seven blades have light (each at least 15 % of its clear side) for 0.35 s. A hand sweeping past sees the wonder blink and turns back by itself. The picture never waits for the 0.35 s; only the script does.

**Frame n is black, frame n + 1 is everything.** No cut, no second journey of the light, no swell. It is seen from where the player is:

| Last act | First picture |
|---|---|
| walks in with the globe, or puts it down | inside the ring: light out of his own hands |
| turns C | behind C: the flower fills the picture |
| turns B | on the upper floor: bars of light stand up behind the ridge, the tip burns; after 2.5 s the view goes over the ridge |

| s | |
|---|---|
| 0 | Seven blades lit through their bodies, gold at the heart, blue at the edges. Bars of light between them lie over the bowl and stand up the walls to the rim. **What was black above him all the time is a wall 81 m high.** Every sound stops, the hum of the crater too |
| 0 to 0.6 | Complete silence. Too fast even for music |
| 0.6 | The seven notes he has heard one by one, low to high, and now they stay: a chord. Music 「light」 begins under it |
| 0.3 to 4 | The eye adapts: the ice from almost white to its inside, the walls from dark gold forward, layer by layer. Average brightness capped, no pure white on more than 8 % of the picture |
| 2 | The stick is taken gently. If the globe is on his back he puts it down, トン |
| 3 | A click: Bolt puts out his lamp. He does not need it |
| 3.5 to 13 | The view goes slowly back and up between two bars and turns with the light: his shadow runs from his feet over the bowl and up the wall |
| 4 to 12 | Frost lets go of all blades and rises straight up, gold in the bars, blue between them |
| | He stands where all of his shadow, hand and all, falls on the wall between the ice. The view stands between the globe and him (`shadowView`): the globe's glow is behind it, he is seen from behind low in the picture, his shadow over him about 0.4 of its height, the small mirror beside it. The lens closes to between 37 and 46 degrees, and the glass of the small mirror is calm (0.3 of its shine) until the view goes up |
| 6 | He notices the shadow |
| 13 | The view rests. Everything is off the screen but one button: **「手を上げる」**. Pressed, or by itself after 9 s, his hand goes up, and in the same picture a hand is lifted high on the wall; it stays up 5 s |
| 15 | 「……ぜんぶ、ともった。」 |
| 17 | From the floor of the ring straight up, 24 m of ice, grains against the stars |
| 20 | 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 |
| 32 | Behind him again. The stick is his. Everything still turns, blades sing, the walls stay readable. After 4 s of rest `enter()` resolves: the chapter's card may come |

It can be left at any moment, with the same light behind it. Reduced motion: no travel, one cut to where his shadow is seen and one back; exposure opens over 0.6 s; the path of light is complete at once all the same, and blades change at most three times a second.

## 8. Story in the place: two marks, no more

- **The camp** beside the globe: a hollow in the frost the shape of somebody who sat there, and five long scratches and one short on the boulder: five and a half days (`second-waking.md`). No line.
- **The hand print** on C (built; 4.2). It is the print of a hand like his: three broad fingers. The print asks the same question as the footprints at the chapter's start, once more, with a hand.

First Bolt set up a light that needs no battery, because every minute of lamp cost him the way home. The globe is the cover of a work light from the ship. He left it lit for whoever would come next. The mirror he meant to carry down stayed where he set it; the snow of all that time has grown up round it. The ice box stays out of the trial; its place in the chapter would be the mouth of the flower.

## 9. Saves

One puzzle, key **`c2-light`**, instead of `c2-reflectors` and `c2-mirrors`. The trial saves under a prefix of its own, `try-dark3:` since the places changed, so that half-played old ones (`try-dark:`, `try-dark2:`) do no harm and stay as they are.

```
{ a: [az, el], b: az,
  c: [u, v, az], free: 0..1 (warmth so far; 1 = can be carried),
  g: [u, v, az],
  carried: 'c' | 'g' | null,      // on loading it is put down where he stands
  seen: string[],                 // new sights and lines said; only for words and help
  over: boolean }
```

Saved on every 置く, on letting go of a mirror, when C comes free, at the end; and as usual when the page is left. The frost he has drawn on is not saved (it starts fresh; only C's foot matters). If all seven were lit but the scene had not run through, it begins on return at its frame 0. A save of a trial in which he had carried the mirror counts as one that has seen both scenes at it. No step number exists anywhere.

## 10. Cost

Limit 300k triangles and 120 calls in the worst view, on the phone tier. Worst view: the end seen from C.

| | Triangles | Calls |
|---|---|---|
| Ground, walls, ridge, cleft, slide (one ring mesh, fine only below h 8) | 105k | 6 |
| Flower with crust and snow, vein, knob, tooth | 22k | 5 |
| Rocks and small stones, instanced | 40k | 6 |
| Bolt with basket | 45k | 36 |
| A, B, C, globe, camp | 12k | 14 |
| Beams, patches, grains, sky, stars, lamp cone | 14k | 16 |
| **Together (plan, not measured)** | **238k** | **83** |

`tests/e2e/budget.mjs`, part `dark`: limits from 200k / 60 to **260k / 95**, so there is room below the hard limit.

- **Beams in the ground shader: 5** (longest useful chain is A–B, B–M, T–C, C–G), pools 6. Only legs that have length are looped over.
- **Shadows of the globe without shadow maps:** a table of 128 directions round it (from what height on light passes: blades, snow, cage bars), worked out on the CPU when the globe moves or turns. Rocks stay the soft spheres they are, 4 of them, the nearest.
- **Frost trace:** one 128 × 128 byte texture over the crater, written where the spot rests, sent at most 10 times a second.
- **The rays** are marched against the plain numbers of `plan.ts` (heights from a quarter-metre table), not against the drawn mesh. Two legs a frame while turning, none when nothing moves.
- **Face in the mirror** only for the one mirror he stands within 4 m of, and never in the last scene.

## 11. What stays, changes, goes

| File | |
|---|---|
| `world/dark/plan.ts` | **new numbers**: section 1 in frame D, its own heights (`groundAt`, the function of `dark-solve.mjs` plus small relief), rocks, `keepIn` for the ways of 1.3. No longer from `areas/south.ts` |
| `game/place.ts`, `world/terrain.ts` | a place may bring its own ground: `Place.ground?(x, z)`, asked first by `heightAt`. So the terrain, its baked light and their tests stay untouched until the owner likes the crater |
| `world/dark/beams.ts` | **replaced by `light.ts`**: `solveLight` as in the solver, general help for thumbs. Gone: `GOAL`, `ANSWER`, `AIM.catch`, `trace` to a target. Kept: `normalOf`, `toward`, `apart`, `way` |
| `world/dark/set.ts` | state per section 9; out: `front`, `on`, `up`, `linked`; five legs, seven blades, globe, vein. Bolt's lights, lamp, face in the mirror, coming and going stay |
| `world/dark/shade.ts` | 3 → 5 beams, globe with its table, vein, frost trace; look 3 (black ice) stays; darker by section 1.1 |
| `world/dark/ground.ts` | same way of making it, new plan, two levels, frost line |
| `world/dark/things.ts` | mirrors stay; new: globe, flower, knob, tooth, camp. Out: plates with tips, old ice |
| `world/dark/air.ts` | shafts without a moving tip; motes, lamp cone and steam stay |
| `world/dark/sky.ts`, `sand.ts` | stay (sand: the new legs) |
| `world/dark/fallen.ts`, `chapters/ch2/dark/raise.ts`, `raise-score.ts` | leave the trial. Kept in the tree for the rim mirror of puzzle 2 of the chapter |
| `chapters/ch2/dark/find.ts` | **goes** (finding plates by pings) |
| `chapters/ch2/dark/lines.ts` | rewritten from section 6 |
| `chapters/ch2/dark/visit.ts` | rewritten: turning, carrying, sights, help, the end. Kept from it: the view spline, sand throwing, stirring dust, the pin, entering |
| new `chapters/ch2/dark/carry.ts` | 持つ / 置く for C and globe in the basket |
| `actors/controller.ts` | leaving an edge, going down steep dust and ice on both feet, soft landing after a long fall, load factor for the basket; all only where `place.now` asks for it |
| `audio/sfx.ts` | `lightOn` in seven notes (blades), one touch for everything that answers, 置く; `plateShine` leaves; places 「well」/「lit」 and music 「light」 stay |
| `debug/dark-hooks.ts`, `tests/unit/dark-floor.test.ts`, `tests/e2e/dark-floor.mjs`, `budget.mjs`, `tools/film-dark.mjs` | follow. New unit tests take their promises from `dark-solve.mjs`, and one test holds that its numbers and `plan.ts` are the same |

**For the chapter, after the trial is liked:** this crater takes the place of puzzles 3, 5 and 6. The photo (4) can live at the camp, taken by the globe's light. The jump to the rim (7) needs new ledges for 36 m, and the walkway in the north-east comes close to the shoulder of the rim exit. Then `areas/south.ts`, the bake and `chapter2.md` get these numbers.

## 12. Order of building, each step to be tried

| # | Build | Try, and go on only if |
|---|---|---|
| **1** | Dark and searchlight: the ground in grey with the new depth, A with two axes, instant spot, frost trace, the tall blade answering. Three brightness steps | On the **owner's phone in a lit room**: is sweeping fun for a minute, is it dark and yet kind? If not, stop and rethink |
| **2** | The whole puzzle in grey boxes: `light.ts`, B, knob and vein, globe, pocket, C, flower; 回す, 持つ, 置く. No words, no help, no end scene (the light alone) | Three people without a word. Do they turn B within 30 s? Go *back* to the line in the floor? Think of the globe at the flower without giving up? Under 12 min? |
| **3** | Ways: leap, dust, slide, cleft, camera | Nobody lands behind the ridge, nobody asks 「どこ？」; run from any place to any other under 15 s |
| **4** | Looks: black ice, frost line, globe with its shadows, blades, vein in the cracks, camp, print | Still readable at the chosen brightness; budget of section 10 on the phone |
| **5** | The end | Watched ten times in the dark at night: no pain in the eyes, no flicker when the hand sweeps |
| **6** | Sound, Mira, card, help, saves (closing the page at every moment) | A quick player hears no line that comes too late; no player text says 次, a compass word or a distance |
| **7** | Tests, films, one file for the owner | He plays it |

If step 2 fails: at the knob, widen it, then thicken the vein; at the flower, let the slide end pass the globe's camp in view, or stand the globe nearer to the slide; never add signs.

## 13. Against the critic

Base (aha), the rim toy and the bold way down (place), "the code knows no puzzles", body and frost traces, shadow and print (optics), and every cut are taken as judged. Different, with reasons:

| He said | Here | Why |
|---|---|---|
| Mirror C lies frozen in a pocket | only its **foot** is frozen, the glass turns from the first second | a mirror that cannot be turned is the same breach he blames on the fixed rim mirror |
| Ridge at least 5.5 m, a single narrow notch at most | 6 m with a dip 6 m wide and 3.2 m high | the tip must be seen where he lands and be reached from B. The dip lies off every line from A into the ring: tried from all 4,205 m² |
| (not mentioned) | old snow 2.5 m high between the blades, so that only the mouth is open | light through the slits between the blades would have been a way round |
| Crust outside is enough: no place before the mouth wakes all seven | true only after the two northern blades were turned further in (40° and 320° instead of 55° and 305°) and the beam moved off to 11 m | with the old places the globe in the beam woke six of seven, close enough to end the evening by accident. Now it wakes at most five |
| Any beam for the pocket, any beam for the vein | the hood keeps A off the knob | from the rim the line in the floor would be seen before there is a question for it, and whoever left A there would find a dark B and a dark globe below |

## 14. Doubts

1. **The globe at the flower** is still the hardest thought for somebody who took it nowhere near. Since 2026-12-30 he only *sees* it shine to all sides when C is lit, he does not use it before: easier up to there, but this one step may have become harder. Only a player can show it. The way back for it is the longest fetch in the crater: 13 s there, 9 s back.
2. **The vein is found by sweeping,** understood by returning. 0.4 s may be too short on a phone. First remedy: slower near the knob *and everything else*.
3. **A left turned away** costs a climb of 11 s. If two of three fall into it, let the leap start only from the chute's lip, where B's dark is seen, not a return by magic.
4. **Four thoughts in one evening** may be too much for a sleepy player. Everything is saved at every moment; the first thing to cut is the snow.
5. **Dark on a phone by day** is unknown. Hence step 1.
6. **The solver's ground is simple shapes**, its beams are thin lines with a margin, and it knows neither relief nor camera. Its angles are before any help for thumbs. The numbers must be taken again from `plan.ts` once it exists.
7. **The last picture is new work** (table of directions, seven blades, exposure) and may cost more on a phone than planned.
8. **Liberties of physics:** light led round by a natural vein of ice and leaving it as one clean beam; frost gone in 3 s. That a white globe is a lamp without a battery is true, and so is the instant light: about half a millionth of a second from the rim to the flower.
9. **Likeness.** Turning mirrors is common property. I know of no room arranged like this one, but have not searched.
