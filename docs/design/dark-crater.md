# くらやみの光, second version: the crater to build

> Status: **playable from the rim to the end as a trial** (`?try=dark`, 2026-12-28); not built: the hand print (question open), a real chapter around it. Changed while building: blades 2 and 4 are 4.2 m, the crag of the ridge is 0.4 m higher, C rides at 1.75 m and G at 2.1 m; 置く goes 26 degrees to his right, so that he does not hide the thing, and slides within 2 m, also a step up or down the beam when he is in the way himself; his body does not stop the light of the glass his hand is on. Replaces `dark-floor.md`. The owner's page is `dark-crater-owner.md`.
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

**In one paragraph.** From the rim he sweeps a spot of sun over a black hole, and one tall blade of ice answers from its far end. He leaps down. A mirror there sends its light to a small white globe far off; turn it and the globe goes out. The black tip behind a ridge burns for a blink, too high to help; then a line of light runs through the *inside* of the ice floor and under the ridge. With the globe he makes light where no light gets in, and gets a mirror he can carry. He carries it through the beam behind the ridge, wakes one blade of a ring of seven, and only ever one. A light in the middle wakes them all.

## 1. The place

### 1.1 Size

| | Trial | New |
|---|---|---|
| Floor | 44 × 30 m, one level | **88 × 80 m**, two levels |
| Below the north rim | 15 m | **36 m** to the upper floor, **48 m** to the bowl |
| South wall | 48 m | 69 m over the upper floor, **81 m over the bowl** |
| Seen from the rim | the whole floor | two small lights; no complete floor |

The north rim, the valley and mirror A stay where they are in the world. The crater grows downward and to the south. The south skyline keeps its world height; only between azimuth 100° and 150° it rises by up to 4 m, and by 1 m at 210°.

**Darker, not black.** Starlight on the ground at about 55 % of the trial, far less haze and fill light on the walls, lamp reaching 20 m instead of 26. Deepest colour stays a deep blue (`uDeep`), and from any open place one warm light is in sight: B, A's spot, or the gold edge high in the north-east. Three brightness steps go to the owner's phone before anything else is built (step 1 of section 12).

**True to the Moon.** With the noon sun at 40° in the south, no point south of v = 0 ever has sun, so the frost and black ice begin at a line across the floor just north of that (the solver tries each important place by itself). North of it the ground is grey dust. The old line 「床は、ぜんぶ永久影」 would no longer be true and goes.

### 1.2 Map

Frame **D(u, v)**: metres east and north; h = height over the upper floor.
`D(u, v) = L(u − 6, v − 23.2)` of `areas/south.ts`; world x = u − 31, world z = 285.2 − v, world y = h − 34.

```
 v
+46               chute  |  A (12,46) h38      rim h36, evening sun; start (10.5,46.5)
                    \    |        \
+29                  \  dust       \  way up and down on foot, NE wall (47 m)
+25                   (1,25)        \
 +8                                  foot (37,8)
 +6          B (-6,6)                                     ~ frost begins ~
 +1                             [hood]
             UPPER FLOOR h0     M knob (15,1)
 -2  G globe (-34,-2)                \
 -5           [shade]                 \ clear vein        cleft (33,-5)
 -7  slide  [camp rock]                \                    \
 -8.5 (-34,-7)  C pocket (-22,-8.5)     \                    \
-10  ######## RIDGE h6 ###[dip h3.2]#####\##################(39,-15)#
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
| **B** | (−6, 6), 1.6 | 1.4 m on a post, the present near mirror | 360°; too heavy to carry (foot sunk in the ice: seen, not said) |
| **G** white globe | (−34, −2), 1.3 | milk-glass cover of a ship's work light, 0.7 m, in a light cage on three legs | carried; 360°: the bars of its cage throw long shadows that wheel round him |
| **C** | (−22, −8.5), 1.3, starts looking to azimuth 20° | 1.0 m, on a folding foot | 360° **at once**; carried only after the frost has left its foot |
| **M** knob | (15, 1), 0.7 | clear ice, 1.6 m wide, the one smooth thing on a frosted floor | the ground's own, not movable |
| **T** tooth | (25, −22.5), −10.7 | the other end of the vein: a clean broken face in the bowl wall, looks west | the ground's own |
| **Vein** | M to T, 25.5 m | clear ice; the first 12 m lie open in the upper floor, the rest under the ridge | |
| **Flower** | middle (3, −35), ground −12 | seven blades, each 3 m wide, on a ring of radius 5, at 40, 87, 133, 180, 227, 273, 320° from north; 4.5 to 5 m high, **the south one 24 m** (tip at h +12, the size of an eight-storey house). Outside a dull snow crust, **inside clear ice**. Between them grown-up old snow 2.5 m high. One mouth, to the north, 4 m wide | |
| **Ridge** | v −10 to −14, all across | 6 m, cannot be climbed (jump 2.25 m) or walked round; one dip, h 3.2, u −5 to 1 | |
| Rocks (r, height) | hood (14.6, 4.6) 2, 4 m · shade (−18.2, −4.8) 2.4, 5.5 m · camp rock (−26, −6.5) 2.2, 5 m · end (−17, −24.5) 2.6, 5.5 m | hood keeps A's light off the knob; shade and camp rock make the pocket; end stops the beam | |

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
- **Bolt's body stops light below 1.7 m.** Everything behind him goes out and is back when he has passed. While he turns something he stands beside it, never in the way. The globe rides over his head (2.3 m), so it is lit even when he is in the beam.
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
- While C's foot is frozen, 持つ makes him pull: it rocks, frost trickles, it stays (1.2 s, as often as one likes). The glass turns all the while.

### Camera

| | |
|---|---|
| A | beside, behind and above the mirror, never at its back, looking down where the spot is; the spot stays in the middle half of the picture. The first picture is still, control after 2 s |
| B | 4.3 m behind and 3.2 m up, as now but higher, so that dip, tip and the open part of the vein are in the picture. It follows with 4/s and looks at the patch or 14 m ahead, whichever is nearer |
| C in the bowl | the same; before the mouth it stands so that the whole ring and the lower 10 m of the south blade are seen |
| Turning with reduced motion | it is there at once, without a way to it; then it follows his hand as always. (A view that stood still looked at the back of the light: nobody could see where it went) |
| Carrying | the usual view, 1 m farther back and higher, so that the globe does not cover him |

Nothing ever takes the view to a new object. Only the last scene moves it.

## 4. The puzzles

### 4.0 On the rim: the spot of sun (a toy, 20 to 60 s)

**Sees first:** one mirror in the evening sun; under it a hole without a bottom; in it a bright mirror and, far off, a small white light. **Can try:** 回す. The spot jumps wherever he wants, at once, 40 to 90 m away.

| The spot on | Shows |
|---|---|
| B, turned away | the bright mirror goes out, *and the small white light with it* |
| the far end | **one tall blade of ice burns through its whole body**, six others stand black against it. (85 % of its height can be reached, and no other blade: solver 2) |
| the floor | frost sparkles, and a dark shining trace is left |
| the globe | it is a lamp there too, without B |
| walls, ridge | how big it all is; glimpses, never the whole |

**What he says to himself:** 「あの氷、光る！」 The wish is his, in the first half minute. The first time the blade has answered, the card gets its second line 「あの氷が、光るところ」(案). Nothing else happens. He leaps when he likes.

*Left turned away?* Then B is dark below, and the reason stands in sight: A's spot. If he lets go of a dark B, Bolt looks up at the rim once. The way up is 11 s. No automatic return.

### 4.1 Over the ridge, or … (needed: gives the bowl its light)

**Sees first:** B, with his own face in it; behind it the ridge, and over the ridge the black tip against the stars. **Can try:** B, all the way round.

| Direction (solver 3) | Shows | Use |
|---|---|---|
| 254° as found | the white globe | a lamp far away; the camp |
| 200 to 250° | rocks blaze and throw shadows 60 m long over the west wall | shows the pocket's black hole between two lit rocks |
| 168° | through the dip: the ridge blazes, **the tip burns, with a straight shadow edge under it**, one clear note | the wish again, and honestly why it fails: too high |
| **103°, window 5.5°** | **a line of light stands inside the floor, 12 m, and goes under the ridge; behind the ridge something shines** | the way |
| the rest | patch on 36 m of wall | size |

Turning from the globe southward he meets the tip first, the knob second. With the stick held over, the knob is lit for 0.4 s as he passes: long enough to see, too short to have it. **He has to go back to it. That is the thought:** 「中を、通った！」

**Chance:** a hand that stops anywhere hits the knob in 1.5 % of cases, and then has only made light, nothing is finished.
**Reward:** the bowl, seen for the first time with a line of light across it and the whole flower black beside it.

### 4.2 A light to be stood up (needed: frees the mirror that can be carried)

**Sees first:** the globe, a lamp without a flame, beside a place in the frost where somebody has rested. And between two boulders a pocket so dark that his lamp only makes something square glint in it: a mirror. It turns. Its foot does not come out of the frost.

**Can try:** pull; lamp (glitter, too weak); B (hits the rocks to the left and right; the pocket stays black, no mirror can shine in: solver 4); lift the globe and walk. The globe, lit by the beam he walks along, looks into the pocket by itself for 9.7 m: shadows swing, frost smokes for a moment.

**What he says:** 「あ、これ、明かりになるんだ。……ここに立てればいい」 Light goes straight; a lamp looks round the corner.
**Solutions:** about 80 m² of ground where the globe sees both B and the pocket (window for B's hand 1.8 to 5.4° there); about the same with light straight from A; or walk to and fro in the beam, since the warmth adds up. 17 m² look into the pocket but get no light: honest wrong places.
**Changes:** 3 s of light, the frost goes from the foot, C can be carried. In the frost of its frame is a hand print. When Bolt lifts it, his fingers go exactly into it. 2 s of nothing.
**Gives for later:** the globe is now *his* tool, a minute old when he needs it again.

*If B has been turned to the knob before*, the globe is dark when he comes. Then he has to want both: a place for the lamp, and light for it. Harder and better; nothing is lost.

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
**What he says:** 「まんなかに、立てるんだ」
**Solutions:** 86 m² of places for the globe, everywhere inside the ring and up to 1.5 m before the mouth; window for the last turn 2.8 to 6.0°. Or: point C through the mouth first and **walk in with the globe on his back**: 6.5 m before the middle, in the middle of a step, everything is light.

### 4.5 Building on one another

Straight, and at once (rim) → it needs a clear way, *also through ice* (4.1) → a lamp looks where a beam cannot (4.2) → a mirror can go to the light (4.3) → a lamp *where the beams failed* (4.4). No key opens a later door; each thought is used again.

## 5. Order, freedom, no dead ends

| | Needs first |
|---|---|
| Rim toy, B, knob, taking the globe, turning C where it stands, slide, cleft, bowl, looking at the flower | nothing |
| Carrying C | light from the globe on its foot (**the only fixed "first this" in the crater**) |
| The end | light in the bowl + C + globe, in **any of the six orders** (all six run through the solver) |

- There is no way round a thought: no place for C with light from A or B sees into the flower (4,205 m² tried); neither A nor B sees a globe that would wake all seven; the bowl's beam passes every such place by at least 5 m.
- One turn of one mirror from the start solves nothing. Of 20,000 random settings with both things already standing somewhere in the bowl, none is solved.
- Clever ways stay in and are welcome: A lights the globe directly; A → C → knob without B; the lamp carried to and fro.
- Things can only be put down where he can walk, and he can walk from everywhere to everywhere. Put-down things glint when his lamp passes. B and the globe, unlit, hold a star that is seen from afar (from 16 to 30 m on): a mirror turned away must be found again in the dark.

**Time (estimate).** Moving alone is 52 s for the usual way. Skilled about 4.5 min with the last scene, somebody who does not usually play 10 to 12. That is the upper limit: **add nothing.** If tests are longer, let C stand free from the start (4.2 becomes a side find) before touching anything else.

## 6. Words

### Mira: seven occasions, none while he is turning something, none about what to do

| When, after it has been seen | Line |
|---|---|
| In the fall, below h 20 | 「……霜。何十億年も、ここで光を待ってたのかな。」 既存 |
| His face stands in any mirror for 0.8 s; he can walk away | 「……あなた？」「ふふ。そんな顔、してたのね。」 既存 |
| The vein stands lit for 1 s | 「わ……足もとを、光が。」 案 |
| The globe on his back is lit for the first time | 「ふふ。あなたが、明かりみたい。」 案 |
| C lifted, his fingers in the print, 2 s later | 「……その手の、あと。」 案 |
| First blade lit from inside, in the bowl | 「……きれい。ひとつ、起きた。」 案 |
| The end | 「……ぜんぶ、ともった。」 案 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 既存 「この景色……前にも、見た。」 既存 |

A line whose moment has passed is dropped. First Bolt is 「あなた」, never 「だれか」: the new opening of chapter 2 has told it by then. The camp, the scratches and the pocket get no line. **When the first blade answers she says nothing**: a line there (「いま……奥で、何か光った。」) told him where to look before he had looked.

### Card

| | Title | Second line |
|---|---|---|
| From the start | 「凍ったクレーター」 | none |
| After a blade or the tip has answered | 〃 | 「あの氷が、光るところ」 案 |
| After the end (trial only) | 「氷に、光がともった」 案 | 「試遊はここまで。このまま歩けます」 |

First 回す: 「スティックで、光が動く」 案 (keys: 「<kbd>A</kbd><kbd>D</kbd>で、光が動く」), gone after the first movement. The strip under the sky shows directions only, no marks.

### Somebody who is really lost

The clock counts seconds without a **new** sight (a thing lit for the first time, a new place, something carried to a new part of the crater). It stands still in scenes and runs at half speed while he turns something. Each new sight sets it to zero and takes the button away.

| After | |
|---|---|
| 75 s | The world: the south blade gives one soft note and a grain of starlight runs down it; or, if he carries nothing, the nearest unused thing within 25 m glints once. No words |
| 120 s | 「ミラに聞く」 appears faintly, as it is. She stays silent |
| 165 s | One line about light, never about a thing: 「光って、まっすぐしか行けないのね。」 案 (once in the whole crater) |

When he asks (also from the pause menu, always), by the first of these that is still unseen:

| Unseen | 1st: what she sees | 2nd: what light does | 3rd: plainly |
|---|---|---|---|
| B dark, A elsewhere | 「下の鏡、まっくらね。」 | 「上から来てた光、いまはどこかな。」 | 「縁の鏡で、下の鏡をもう一度照らしてみて。」 |
| the vein | 「上からだと、届くのは先っぽだけ。」 | 「この床の氷、ずっと奥まで続いてる。」 | 「明るい鏡から、すべすべの氷のこぶへ。光は、氷の中も通るの。」 |
| C freed | 「あのくぼみ、どこからも光が入らないのね。」 | 「白い玉は、まわりじゅうを照らしてた。」 | 「白い玉を、くぼみの見える所に立てて、そこへ鏡の光を。」 |
| C in the beam | 「光が、氷の前を通りすぎてる。」 | 「鏡を持って光をくぐると、ほら、とんでいく。」 | 「持てる鏡を、下の光の中に置いて、氷の輪の口へ。」 |
| the ring | 「ひとつ起きると、ひとつ眠っちゃう。」 | 「みんな、内がわを向いてるのね。」 | 「白い玉を、輪のまんなかに。そこへ光を。」 |

All 案. The third is a full answer on purpose: whoever asks three times wants to go to sleep. It also shows the present soft pin for 6 s. Hint setting 早め halves the times; なし leaves only the pause menu.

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
| | He stands where all of his shadow, hand and all, falls on the wall between the ice, and the view where it can be seen past him |
| 6 | He notices the shadow. He lifts a hand. High on the wall a hand is lifted |
| 8 | 「……ぜんぶ、ともった。」 |
| 14 | 「ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。」 |
| 23 | From the floor of the ring straight up, 24 m of ice, grains against the stars |
| 27 | 「この景色……前にも、見た。」 (in the chapter the grains become the steam of 「出発の朝」) |
| 38 | Behind him again. The stick is his. Everything still turns, blades sing, the walls stay readable |

Hold to skip, as now. Reduced motion: the camera stays, exposure opens over 0.6 s; the path of light is complete at once all the same, and blades change at most three times a second.

## 8. Story in the place: two marks, no more

- **The camp** beside the globe: a hollow in the frost the shape of somebody who sat there, and five long scratches and one short on the boulder: five and a half days (`second-waking.md`). No line.
- **The hand print** on C. The print asks the same question as the footprints at the chapter's start, once more, with a hand.

First Bolt set up a light that needs no battery, because every minute of lamp cost him the way home. The globe is the cover of a work light from the ship. He left it lit for whoever would come next. The mirror he meant to carry down stayed in its pocket; the frost of the light's own warmth has grown round its foot. The ice box stays out of the trial; its place in the chapter would be the mouth of the flower.

## 9. Saves

One puzzle, key **`c2-light`**, instead of `c2-reflectors` and `c2-mirrors`. The trial saves under a new prefix `try-dark2:` so that half-played old ones do no harm.

```
{ a: [az, el], b: az,
  c: [u, v, az], free: 0..1 (warmth so far; 1 = can be carried),
  g: [u, v, az],
  carried: 'c' | 'g' | null,      // on loading it is put down where he stands
  seen: string[],                 // new sights and lines said; only for words and help
  over: boolean }
```

Saved on every 置く, on letting go of a mirror, when C comes free, at the end; and as usual when the page is left. The frost he has drawn on is not saved (it starts fresh; only C's foot matters). If all seven were lit but the scene had not run through, it begins on return at its frame 0. No step number exists anywhere.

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

1. **The globe at the flower** is still the hardest thought for somebody who took it nowhere near. The pocket should cure it; only step 2 can show it. The way back for it is the longest fetch in the crater: 13 s there, 9 s back.
2. **The vein is found by sweeping,** understood by returning. 0.4 s may be too short on a phone. First remedy: slower near the knob *and everything else*.
3. **A left turned away** costs a climb of 11 s. If two of three fall into it, let the leap start only from the chute's lip, where B's dark is seen, not a return by magic.
4. **Four thoughts in one evening** may be too much for a sleepy player. Everything is saved at every moment; the first thing to cut is the frozen foot.
5. **Dark on a phone by day** is unknown. Hence step 1.
6. **The solver's ground is simple shapes**, its beams are thin lines with a margin, and it knows neither relief nor camera. Its angles are before any help for thumbs. The numbers must be taken again from `plan.ts` once it exists.
7. **The last picture is new work** (table of directions, seven blades, exposure) and may cost more on a phone than planned.
8. **Liberties of physics:** light led round by a natural vein of ice and leaving it as one clean beam; frost gone in 3 s. That a white globe is a lamp without a battery is true, and so is the instant light: about half a millionth of a second from the rim to the flower.
9. **Likeness.** Turning mirrors is common property. I know of no room arranged like this one, but have not searched.
