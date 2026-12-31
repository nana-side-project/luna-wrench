# 「いない席」 (c4-seat): the round room, and why it is as it is

The scene and all its words are in `story-script.md` (c4-seat; the small creak before カチ is c4-two's). This is a trial that can be played alone: `?try=seat`, or `<html data-try="seat">`.

## The idea
1. The lamp stands in the exact middle of a round room. So the player has two ways to go that never disturb each other: **round the lamp is time, to it and from it is the size of the shadow**.
2. The shadow always falls on the wall straight behind him, at his own angle. "The right moment" and "the right place" are one and the same angle.
3. The pillar stands on the wall *after* the last thing that moves (+8 degrees; the fit begins at +12.5, with the wide setting at +9.5). While he lays the shadow, the past stands still.
4. The hole at the pillar opens at 「カチ」, in the same picture in which the seat becomes empty. Back: he sits there and the pillar is whole. On: the seat is empty and the pillar has a hole. Nobody says a word about it. That is the find, and it is the player's.
5. The hole is cut with BOLT-7's own outline from this very lamp (`tools/seat-gap.mjs`). It fits because it is true, his wrench and his aerial too.

## Numbers
All in `src/world/round/plan.ts` and `past.ts`, with the tests that hold them together. phi is the angle round the lamp, 0 the middle of the drawing, + to the right; d the metres from the lamp.

| phi | what the wall does |
| --- | --- |
| below -100 | all lamps lit, he sits in his seat |
| -98 to -27 | eleven lamps go out one by one, the farthest from his seat first; the one over his seat stays |
| -14 to -11 | the pillar creaks, a little |
| -8 | カチ: the drawn Bolt is gone within 2 degrees, the strap swings (by phi, not by a clock) |
| -6.5 to 0.5 | the hole opens from its middle |
| -3 to 7.5 | the pillar bends to 0.30 m and stops short of breaking |
| from 8 on | nothing moves any more |

The fit: phi 19.5, d 2.75 (the shadow 1.71 times his size). Near enough: an oval of +-7 degrees and +-17 % (0.67 m by 0.94 m on the floor); after the third answer, or four minutes with the hole open, +-10 degrees and +-26 %.

What is seen of the past follows him with an eighth of a second of softness and at most 60 degrees a second, which nobody can outrun (24 when he has come over the far side, so that the story runs through in its order and is not a flash). The plan said 24 always; near the lamp he can go 31, and then カチ came late and beside him.

## Rules it keeps
- **Nothing tells.** 「手をのばす」 stands on the button from the first カチ on, everywhere in the room; no line in the picture, no card, no arrow; being near changes nothing but the pillar's creaking, its trembling and the brightness of the broken ends. The hole's edge is drawn for six seconds only for whoever asks a fourth time.
- **Nobody is held.** He may walk while she speaks and while the lines are drawn. Only the first second (in the dark) and the 0.7 s of the taking hold are not his.
- **He is never moved while he only stands there.** Standing still near it he turns to the wall, as someone does who looks at something. With the press he takes the last step himself, at most about half a metre.
- **No wrong answer, no end of time.** Everything can be walked again. The button breathes softly after six seconds in the right place without a press.
- **Asking** (「ミラに聞く」): always in the pause menu; beside his thumb after 75 s with the hole open if he was never close to it, else after 150 s. Before カチ she tells of the lamps only; what she has said once she does not begin again with.
- **The view goes round the lamp, not round him**, always 4.1 m from it, 118 degrees aside of him: it can meet neither wall nor lamp, and he, the lamp and his shadow stay where they are in the picture while the wall goes by like a strip of film. The player can turn it all round; it stays where he left it while he stands, and comes back as he walks. A screen squarer than 2.1 : 1 sees more above and below, so that the lamp and he never lie outside the picture or under the stick. In a jump the view looks up after him.
- **The answer is shown whole.** Behind him half of the embrace would be hidden: when his arms are round the pillar the view goes 34 degrees round the lamp, over about four seconds, and the slats inside his shadow stay dark. A step of his, and it is as always; with less movement it does not go at all.
- **カチ is never over before it can be seen.** It waits until she has begun 「落ちる前の、わたしたち。」 (under a second, and only for whoever runs without a stop). Whoever goes the wrong way first and comes over the far side finds the memory at its beginning.
- **With keys** the word of the button stands in the lower right corner with its key, from カチ on, as it does under the thumb: without it nobody at a computer could know that there is anything to press.
- **The silence**: 0.7 s after the press all sound stops at once, the room's too (`setStill`), for seven seconds. Her words come into it without anything under them.
- **Less movement**: the view has no lag, nothing trembles, the strap hangs still, the pillar bends in three steps, the lines fade in.

## Light
One lamp for the picture (no shadow of its own) and one eye of strength 0 in the same place, for a single shadow map that is always filled by him. Wall and floor lose the lamp's light where that map says so, the lines on the wall a part of theirs (`shade.ts`). In here every triangle of him casts (`casting.all`), or the aerial, half of the likeness, would be missing; through his own eyes he is not drawn, but his shadow is.

The lines are one mesh, and what is missing is not cut out of it: a small picture of the distance to the hole's edge (`shade.ts: field`) says for every point whether it is there. So the hole opens from its middle, joins from its edge, and stays where it is while the pillar bends through it.

## For the real chapter 4
`world/round/` knows no puzzle: `set.ts` room, view and walking; `past.ts` a past moved by walking (puzzle 3 uses the same with another `PastWay`); `lines-mesh.ts` any drawing made of strokes (`drawing.ts` is the cabin). `chapters/ch4/seat/` has the puzzle and its words. The card at the end (「試遊はここまで。このまま歩けます」) belongs to the trial; there `c4-two` begins.

Left out on purpose: the six ships of the script's first picture. They are only to be watched, and a trial player has not seen chapter 3.

## Not known until a thumb has tried it
- Whether the wall's turning is too much for somebody (at most 31 degrees a second at the lamp). Then `PACE.near` 0.55 to 0.42 first.
- Whether the giant shadow of the beginning is read as his own at once. If not, begin at d 1.7.
- What a shadow map of 1536 drawn in every frame costs on an old phone. 1024 is still fine enough.
