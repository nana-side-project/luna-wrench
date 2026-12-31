# Build spec: the rocket is the one speaking (story.md, section 4)

Goal: at Mira's first word, a first-time phone player sees that the ROCKET spoke, and from then on always knows who is speaking and from where, with sound off too. No new models, no new assets, no puzzle changes. Checked against the code of commit 51ef2b4. The sizes in sections 1 to 11 are calculated; section 12 says what the pictures corrected and what was built.

Owner decision 5 (story.md, section 10) covers the chapter 1 changes. Parts marked [later] belong to later chapters: leave the hook, do not build them now.

## 1. One signal drives everything

New `src/story/speech.ts` (pure, no DOM, no three.js):

```ts
export type Speaker = 'mira' | 'ship' | 'yui';
export const speech = { who: null as Speaker | null, level: 0, far: false, edge: false, hesitate: false, t: 0 };
speechBegin(who, { hesitate? });  speechTick();  speechEnd();  updateSpeech(rdt, distToRocket, paused);
```

- `speechBegin` / `speechEnd` wrap a line in `typeInto()` and `say()` (`src/ui/text.ts`), including every early return (cleared line, skipped opening, reduced motion). `speechTick()` runs for each character where `isSilent(ch)` is false (`src/audio/voice.ts`).
- With reduced motion the line appears whole, so call `speechBegin` when it appears and `speechEnd` when it clears.
- `level` is 0..1. Speaking: target 1 for 180 ms after a tick, otherwise 0.35. Attack 0.12 s, release 0.35 s. **A new rise may start at most every 500 ms** (no more than 2 large swings a second). Not speaking: fall to 0 over 0.6 s.
- While paused, hold `level` and `t`.
- `far` = more than 25 m from the rocket (back to near under 23 m). `edge` = within 10 m of `MOVE.commsRadius` in chapter 1; in chapter 2 on, `voice.crackle > 0`.
- Only `mira` lights the ship. `ship` and `yui` never do.
- Reward screen lines go through `typeInto()`, so the windows light behind the overlay as well.

Add `who?: 'mira' | 'ship' | 'yui'` and `hesitate?: boolean` to `VoiceLine` (`src/ui/mira-voice.ts`), to `miraLine()` and to `say()`. Defaults: `mira`, `false`. `SeqCtx.say()` passes both through.

Numbers go in a new `MIRA_LIGHT` block in `src/config/tuning.ts`.

## 2. The twelve windows

New `src/world/mira-lights.ts`, children of `rocket.inner`, outside the LOD.

- Pane i: azimuth `15 + 30 * i` degrees, height 8.44, size 0.24 x 0.32 m. In the inner frame: `x = sin(az) * r`, `y = 8.44`, `z = cos(az) * r`, with `r = 1.258 + 0.056` (the baked glass ends about 0.049 m from the skin). Face outward and tilt up 14.2 degrees, the hull's slope there. If far views flicker, add `polygonOffset`.
- One `InstancedMesh` for the panes (`MeshBasicMaterial`, colour `#FFC27A`, brightness per instance colour).
- One `InstancedMesh` of glow quads, 0.95 x 1.05 m, 0.09 m off the skin, additive, `depthWrite: false`, with the texture used by `halo()` (export it from `src/world/halo.ts`).
- One band halo for distance: a `halo('#FFB35C', 4.5, 0)` sprite at the ring's centre, moved 1.5 m toward the camera each frame so the hull does not hide it. Opacity 0 under 30 m, full from 60 m, times `0.15 + 0.6 * level`, times lit count / 12.
- One additive ground sheet, radius 5 m, amber, built like `groundSheet()` in `rocket.ts` (export it). Opacity `0.10 * level`.
- Cost: 4 draw calls. No new light, no new shadow. Hide all four when the ship has no power.

Brightness of a lit pane (multiplier above 1 blooms, as in `pane()`):

| State | Pane | Glow quad opacity |
|---|---|---|
| Unlit | hidden, the baked dark glass shows | 0 |
| Lit, silent | 0.5 | 0.10 |
| Lit, speaking | 1.0 + 1.6 * level | 0.25 + 0.55 * level |

In daylight the step from unlit to lit must be larger than the breathing. If it is not, raise the glow, not the breathing.

**How many are lit**: `lit = override ?? 3 * (G.mlv + 1)`, giving 3, 6, 9, 12. `G.mlv` changes in `next.start()`, after the reward; that is right.

**Which are lit**
- 3: indices 0, 4, 8. 6: every second one. 9: all but 1, 5, 9. 12: all.
- In the opening only, the three adjacent panes nearest the camera, chosen when the shot starts. They cross-fade to 0, 4, 8 over 0.6 s when the title appears.
- A count change fades each new pane in over 0.5 s, 0.12 s apart.

**Hesitation**: with `hesitate: true`, the lit pane nearest the camera stays at its silent level for 0.4 s after `speechBegin`, then joins. The name tag's icon is late by the same 0.4 s, for players who cannot see the ship.

**Other lights on the ship** (`updateRocketGlow()` in `rocket.ts`): multiply the porthole colour by `1 + 0.6 * level` and add `0.4 * level` to the terminal glow's opacity. Keep their idle motion.

`flicker()`, the test fire and `applyPower()` keep working as they do. `updateMiraLights(rdt)` runs right after `updateRocketGlow(T)` in `src/main.ts`.

## 3. The opening

### 3.1 The alarm is not Mira
In `runOpening()`, the lines 「ケイコク……ケイコク……」 and 「ショウトツ マデ……ザザッ……3、2……」 become `who: 'ship'`. Words stay. (Since 2026-12-31 they come in blocks on one beat, `CONTROL` in `config/tuning.ts`.)

- Look: `#sub[data-who="ship"]`, colour `#AEB4C0`, Mira's font (monospaced until 2026-12-31), no amber glow, no tag.
- Sound: add `ship` to `VOICES` in `src/audio/voice.ts` with Mira's size, breath and length and a single pitch, `range: [E4]`. In `blip()` pass no ending for `ship` (bend 1, so nothing rises or falls) and let `ザ` and `ッ` play the crackle although its level is 3. Add `ship` to the `lines` record in `sfx.ts`.
- It must be recognisably Mira's timbre: chapters 3 and 4 depend on it.

### 3.2 The first word
Replaces the wait `O.afterPower` (1300 ms) after `applyPower(1)`. t = 0 is `applyPower(1)`.

| t (s) | What happens |
|---|---|
| 0.0 | Camera shot (below), eased over 0.9 s. Porthole and terminal are on, as now |
| 0.9 | All 12 windows swell to full in 0.4 s |
| 1.3 | They fall to dark in 0.6 s, then stay dark 0.4 s |
| 2.3 | `say('……ボ……ル……ト？', 150, 500)`, unchanged. The first window lights on 「ボ」, the second on 「ル」, the third on 「ト」. Tag: 「ロケット」 |
| about 3.9 | Typing ends. Bolt's tilt, blink and `cue('oh')` as now. The three windows swell once, 0.6 s up and 0.6 s down, inside `O.afterFirstWord` |
| then | `say('……ウシロ……ミテ……', 140, 600)` in the same shot. Then `OP.cineCam = null` before `cam.fp = true`. The rest is unchanged |

Added time: about 1 s here. With the return to the walk camera at most 2 s in total.

**The shot.** `u` = unit vector from the rocket's axis to Bolt on the ground. `right` = the viewer's right when looking at the rocket.

- Camera: `B.pos + u * 4.6 - right * 2.0`, 0.8 m above the ground there, never under `heightAt + 0.6`.
- Look at: `(0, groundAtRocket + 5.2, 0) + right * 0.3`. Field of view 55, unchanged.
- Calculated for 844 x 390 with Bolt about 6.4 m from the axis: the whole ship stands left of centre with its nose near the top edge; Bolt is right of centre, his feet cut by the bottom edge; 3 windows face the camera, each about 8 x 7 CSS px, so the glow quads (about 30 px) carry the effect.
- `OP.cineCam` follows with a fixed smoothing (`CAMERA.cineLerp`). Add an optional `dur` to it for a true 0.9 s ease; keep the old behaviour without it.
- Check Bolt at azimuths 330, 0, 15, 45 and 60. If the lamp or a leg hides the windows, mirror the shot (`+ right * 2.0`).

**Acceptance**: in the phone screenshot at 「ト」, the glowing patch is at least 70 x 28 CSS px and brighter than anything else on the ship. If not, cut to a close shot of the window ring for 1.0 s on 「ボ」 and back.

**Skip**: `finishOpening()` clears `OP.cineCam`, the lit override and `speech`, then sets the normal count.

**Reduced motion**: the camera cuts. No swell: the 12 windows come on for 0.8 s and go off, then 3 stay on. `opWait` caps at 400 ms, so add `opHold(ms)` without the cap and use it for this beat and for reading time.

### 3.3 Players who skipped the opening
The first time the player asks the rocket to speak in puzzle 1 (`talkMira()` in `src/game/interact.ts`), show the same shot for 3.5 s, with the line starting at 0.6 s. Once only.

- Condition: the opening was skipped and `S.metRocket` is false. Add `metRocket: false` to `fresh()` in `src/game/state.ts` so chapter 1's snapshot keeps it. Set it to true at the end of a watched opening.
- **Do not set `S.phase = 'cine'`.** `ch1Snapshot()` would store `rw: true`, and a page closed in those seconds would come back to a reward that was not earned. Stay in `'play'`; any stick, key or drag input ends the shot at once.

## 4. Name tag and subtitle box

Tests and `clearSub()` read `#sub.textContent`, so the tag must not be text inside `#sub`. Use `#sub:not(:empty)::before` with `content: attr(data-tag)`, `display: block`. `::after` is taken by `data-rest`. Always select by `#sub`: the compass also uses the class `.sub`.

`#sub` data attributes, set when a line starts and removed when it clears:

| Attribute | Values |
|---|---|
| `data-who` | `mira`, `ship`, `yui` |
| `data-tag` | see below; absent for `ship` |
| `data-range` | `near`, `far`, `edge` |

Tag text for Mira, from one function `miraTag()`:

| When | Tag |
|---|---|
| Opening and puzzle 1, until she has named herself | `ロケット` |
| From then to the end of puzzle 2 | `ミラ　ロケットのAI` |
| From puzzle 3 on | `ミラ` |
| First line after 「つづきから」 | `ミラ　ロケットのAI` (still `ロケット` in puzzle 1) |
| Yui over the radio [later] | `ユイ　地球から` |
| Yui in memories | none; keep `ch2-yui` |

- Style: 12 px on phones, 13 px on PC, letter-spacing 0.08em, `var(--f-body)`, opacity 0.85, 2 px above the text. Icon left of it: a 10 px ring with a dot (the porthole) as an inline SVG background.
- `far`: three small arcs after the name. `edge`: one arc. `near` and inside the ship: none. Shape changes, not colour alone.
- Band behind tag and text: `rgba(6,7,11,.42)`, radius 6 px, padding 6 px 14 px, soft edges.
- PC: centred, `max-width: 640px`.
- Phone: keep the current left and right limits, two rows at most. If a line needs three rows, split it at 「。」 and show the halves one after the other; the linger applies to the last half, 700 ms to the first.
- Position: today the text can cover Bolt. When a line starts and both `#hint` and `#prompt` are hidden, use `bottom: calc(max(12px, env(safe-area-inset-bottom)) + 44px)` (class `low`); otherwise the current values. Never move a line while it is on screen. The skip button and the 「待つ」 buttons stay clear.

**Reward screen** (`src/ui/overlays.ts`, `index.html` `.reward .tag`): add `tag?: string` and `tagAfter?: number` to `Reward`. Puzzle 1 uses `tag: 'ROCKET'`, `tagAfter: 2`: the tag changes to `MIRA` when the second line, 「ワタシ……ミラ。」, is fully typed or skipped. The others stay `MIRA`.

## 5. Compass and Bolt

- `updateCompass()` (`src/ui/hud.ts`): while Mira speaks, `▲ロケット` brightens to `#FFC27A` with a soft glow. If it is outside the 150-degree span, clamp it to the nearer edge, 26 px in, and show 「◀」 or 「▶」 beside it. It still hides within 4 m. For 0.6 s after the line it fades back.
- [later] Yui: the 「● 地球」 mark brightens instead.
- Antenna tip (`animateBolt()` in `src/actors/bolt.ts`): when `far` and Mira speaks, amber at `0.3 + 0.7 * level`. Not in puzzle 2 while the tip shows the signal. This is decoration; nothing may depend on it.
- Bolt listens: standing still, on the ground, not digging, carrying or waiting, more than 3 m from the ship: after 0.4 s of speech his head turns toward the rocket. Use the existing `I.look` with the rocket as target (yaw limit 1.1, pitch limit 0.5). His body does not turn.

## 6. Sound

In `src/audio/sfx.ts`, pick the voice lane by `speech.far`:

- Near: the existing lane.
- Far: a second lane, high-pass 420 Hz, low-pass 2400 Hz, less room send, about the same loudness by ear. At `speechBegin` one soft click, 「プッ」, 40 ms, at a quarter of the voice's level.
- Edge: the crackle that exists.
- The place is chosen when a line starts and does not change within the line.
- Inside the ship [later]: near lane, more low end.

## 7. Texts of chapter 1

「not yet named」 means `S.p === 1` and Mira's reward line has not been said. Use one helper, `rocketName()`, returning `ロケット` or `ミラ`.

| File | Old | New |
|---|---|---|
| `src/puzzles/p1-photo.ts`, `goal`, and `#goalT` in `index.html` | ミラの記憶の場所へ | ロケットの記憶の場所へ |
| `src/puzzles/p1-photo.ts`, `reset()` and the initial text in `index.html` | ミラの記憶 #1 | ロケットの記憶 #1 |
| `src/puzzles/p1-photo.ts`, hint | ミラの記憶が、景色に重なって見える。… | ロケットの記憶が、景色に重なって見える。… |
| `index.html`, `#photo` aria-label | ミラの記憶の写真。… | ロケットの記憶の写真。… (puzzle 3 sets it back to ミラ) |
| `src/ui/hud.ts` (prompt) and `src/game/interact.ts` (button), while not yet named | ミラの声を聞く / ミラの声 | ロケットの声を聞く / ロケットの声 |
| `src/actors/controller.ts`, while not yet named | …ミラとの通信が届かない | …ロケットとの通信が届かない |
| `src/puzzles/p3-shadow.ts`, first line | 最後の部品は、ナビコア。 | 次の部品は、ナビコア。 (since 2026-12-30 her first words here are others: `story.md` 8) |

The hint in `p1-photo.ts` is removed by a text match on 「重なって」, which still matches. Check that 「ロケットの声」 fits the phone's action button.

## 8. Knock rings (muted players)

On each whack in the opening (`O.strikeHit`), draw one thin amber ring at the wrench tip's screen position: 12 to 64 px in 0.5 s, opacity 0.7 to 0. A DOM or SVG element in screen space, no post effect. Export `knockRing(worldPos)` for later scenes. With reduced motion: a still ring for 0.4 s.

## 9. Reduced motion and accessibility

- Windows hold a steady brightness (level 0.8) while she speaks. No breathing, no swell.
- **Reading time is never shortened.** `lingerMs()` uses a 60 ms cap in chapter 1 when only the system setting is on (`TEXT_CH2.ch1ReducedCap`). Remove it for players. The browser tests run with `reducedMotion: 'reduce'` and rely on that speed, so first give them an explicit switch, for example `window.__lw.fastText(true)`, set by the test scripts, that restores the cap.
- `#sub` stays `aria-live="polite"`. The tag is a pseudo-element, which some screen readers announce and some do not; that is acceptable.

## 10. Files

| File | Change |
|---|---|
| `src/story/speech.ts` | new |
| `src/world/mira-lights.ts` | new |
| `src/world/rocket.ts`, `src/world/halo.ts` | exports; porthole and terminal follow `level` |
| `src/story/opening.ts`, `src/story/timing.ts` | alarm speaker, first-word shot, `opHold`, skip clean-up |
| `src/camera/rig.ts`, `src/game/state.ts` | `cineCam.dur`; `metRocket` |
| `src/ui/text.ts`, `src/ui/mira-voice.ts`, `src/story/sequencer.ts` | speaker, hesitation, tags, long-line split, low position |
| `src/ui/hud.ts`, `src/ui/overlays.ts`, `src/styles/main.css`, `index.html` | compass, reward tag, tag and band styles |
| `src/game/interact.ts`, `src/actors/controller.ts`, `src/actors/bolt.ts` | names, first listen, antenna tip, listening head |
| `src/audio/voice.ts`, `src/audio/sfx.ts` | `ship` voice, far lane |
| `src/puzzles/p1-photo.ts`, `src/puzzles/p3-shadow.ts` | texts |
| `src/config/tuning.ts` | `MIRA_LIGHT`; `OPENING` waits for 3.2 |
| `src/main.ts`, `src/debug/ui-hooks.ts` | per-frame calls; test hook |

Build order: 1 speech signal and windows; 2 tags, alarm style and texts; 3 the first-word shot; 4 compass, head, sound; 5 reduced motion and tests. After step 2 the game is already clearly better.

## 11. Tests

Test hook: `__lw.mira()` returns `{ who, level, far, edge, lit, litIdx, tag, override }`.

**Unit (`tests/unit/speech.test.ts`, `mira-lights.test.ts`)**
1. A 60 ms/character line never makes `level` rise more than twice in any one second.
2. `level` reaches 0 within 0.7 s after a line; it holds while paused.
3. `far` switches at 25 m and back at 23 m without flapping.
4. Lit sets: 3, 6, 9, 12 give 3, 6, 9, 12 different panes. With 3 lit, no gap between neighbours exceeds 120 degrees.
5. `ship` and `yui` leave `level` for the windows at 0.
6. `hesitate` delays exactly one pane by 0.4 s, the lit one nearest the camera.
7. `miraTag()` for every row of the table in section 4.
8. `nextDegree` with a range of one pitch always returns 0, and a `ship` syllable has bend 1.

**Browser**
9. `opening.mjs`: the first subtitle has `data-who="ship"` and no tag; at 「ト」 the tag is 「ロケット」 and `lit` is 3; `#sub.textContent` is unchanged for every line.
10. `opening.mjs`: from power-on to the first character at most 2.6 s; the whole opening at most 2 s longer than before.
11. Skip the opening at 0.5 s steps through section 3.2: afterwards `cineCam` is null, `override` is null, `lit` is 3.
12. `run-all.mjs`: after a skipped opening the first talk shows the shot once; reload during it: puzzle 1 continues, no reward screen.
13. `run-all.mjs`: no visible text contains 「ミラ」 or 「MIRA」 in puzzle 1 before the reward's second line; the reward tag goes from `ROCKET` to `MIRA`, also when tapped through.
14. `run-all.mjs`: stand with the rocket behind the camera, make Mira speak: `▲ロケット` is visible at the edge.
15. `mobile.mjs` at 844 x 390 and 667 x 375: tag, text and band overlap neither the stick nor any button nor the skip button, for the longest line of chapter 1.
16. With the player's reduced-motion setting, a finished line stays at least 1.9 s.

**Pictures** (`npm run gallery`, add `first-word`, `talk-near`, `talk-far`, on PC and phone): look for the acceptance rule in 3.2, windows readable in full sun, and text not covering Bolt.

**With people**: show the opening with sound off to two or three people who do not know the game, then ask 「いま、だれが話した？」. Expected answer: the rocket.

## 12. As built: what the pictures corrected

Everything above that is not marked [later] is built. Where this section differs from the sections above, this section is right. The numbers are `MIRA_LIGHT`, `FIRST_WORD` and `KNOCK` in `src/config/tuning.ts`.

**Windows (section 2).** With the calculated colours and brightness the windows could not be seen: the hull behind them is white, sunlit, and the grading pulls bright warm colours together until they are about twice as bright as the hull.

| | Calculated | Built |
|---|---|---|
| Colour of pane / glow | `#FFC27A` for both | `#FFA64D` / `#FF8A2E` |
| Lit, silent: pane / glow | 0.5 / 0.10 | 1.4 / 0.5 |
| Speaking: pane | 1.0 + 1.6 * level | 2.6 + 6.4 * level |
| Speaking: glow | 0.25 + 0.55 * level | 1 + 3.4 * level |
| Glow quad | 0.95 x 1.05 m, texture of `halo()` | 1.3 x 1.5 m, its own flatter texture, so that the light lies on the hull |
| Halo for distance | `#FFB35C`, 4.5 m, times lit count / 12 | `#FF9A40`, 6 m with a bright heart, six times as strong, from 18 m and full at 35 m (it keeps its size on the screen beyond that); three windows give 0.93 of it, not 0.25 |

`halo.ts` exports nothing new. The arithmetic is in `src/world/mira-panes.ts`, so that the tests run without three.js.

**The first word (3.2).**
- Even so the sunlit hull outshone the windows. The picture is therefore held back to 0.45 of its brightness while the ship speaks (the panes are not), and comes back in 1 s. This was chosen over the cut to a close shot: the whole ship stays in view, and nothing jumps.
- Camera 3 m to the left instead of 2, look-at 1.9 m to the left instead of 0.3 to the right: the subtitle then stands between the stick and Bolt and covers neither.
- The three windows never sink under level 0.5 between her words in this shot.
- When Bolt comes from the far side of the ship the camera goes round it, in up to 1.2 s. The first character still comes at most 2.6 s after the power.
- Acceptance, on 844 x 390 at 「ト」: the glowing patch is about 80 x 40 px, 105 x 70 with its faint edge, and has the brightest pixels of the ship (253 of 255; the rest of her at most 195). Azimuths 330, 0, 15, 45 and 60: nothing hides the windows, so no mirrored shot.

**The ship again.** After the title the first look was Bolt from the front, and her two lines seemed to be his. They now stand under the shot of the first word, and the view then eases to the rabbit rock. The reward of puzzle 1 shows the same shot behind her lines (the screen darkened by a third, the HUD away) and darkens for the title. The shot for those who skipped the opening (3.3) ends when the line has gone, at most after 7 s, and eases back.

**Tag.** While she is unnamed it is `#FFE3BC` at full strength, 14 px in the shots of the ship, and the band there is darker (0.62). On the reward screen it has the porthole too.

**Antenna (5).** Its glow is about a third of the calculated one: it was the brightest thing in the picture and made Bolt the speaker.

**Subtitle (4).**
- On a phone the hint and the prompt are out of sight while a line stands and come back afterwards, so every line stands low. A line of two rows does not fit beside them without covering them or Bolt, and the action button says the same as the prompt. While a button is held, its ring stays, above the line. The time of a hint that goes away by itself does not run out meanwhile.
- On a phone in play a low line stands 8 px above the margin, not 44 (that room is for the skip button of the opening), so that two rows and the tag stay under Bolt's feet.
- 「…の声を聞く」 also gives way to the line it calls up, so that this line can stand low.
- On a PC, a prompt that appears while a low line stands is drawn above the line.
- Since step 1 of `gathering.md` hints and prompts have left the bottom of the screen: every line stands low, and only the hint waits for it on a phone. The linger of 1.9 s holds for scenes only. See "Words and circles in play" in `docs/ARCHITECTURE.md`.
- `data-rest` (the room for the part not yet typed) is now used on every screen, so the band has its full width from the start.

**Compass (5).** The strip fades out at its ends and on phones lies partly under the panels, so the mark stops 62 px from the end, or beside the panel. Small labels under it give way. It is lit as long as the subtitle stands, not only while characters sound.

**Sound (6).** The far lane is made up by 1.15 after the filter; `npm run audio:check` measures it within about 2 dB (short-term) of the near voice.

**Texts (7).** Also 「ロケットと話した回数」 in the pause menu until she has said her name. Who starts again with 「1問目から遊ぶ」 does not get the shot of 3.3.

**Reduced motion (9).** `say()` keeps a line for its typing time plus its hold.

**Tests (11).** Test 10 is a unit test of the numbers (`mira-lights.test.ts`), because software rendering stretches every wait; `opening.mjs` logs the time and allows for its slow frames. Test 11 is `tests/e2e/opening-skip.mjs`.
