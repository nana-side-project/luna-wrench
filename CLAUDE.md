# LUNA WRENCH — notes for Claude

A 3D lunar repair adventure. The robot BOLT-7 crash-landed on the Moon and repairs the rocket HOMEWARD-7, whose ship AI Mira regains her voice and memories with each repair. The owner is a Japanese-speaking, non-technical game designer: in-game text is Japanese, and reports to the owner are plain Japanese without jargon.

## Stack and commands

- TypeScript (strict) + three.js 0.187 + Vite. No game engine.
- `npm run dev` — local dev server. `npm run build` — typecheck + production build to `dist/`.
- `npm run build:single` — one self-contained HTML file in `dist-single/` (used for private playable previews).
- `npm run typecheck`, `npm test` (vitest, pure logic in `tests/unit`), `npm run e2e` (Playwright scripts in `tests/e2e`: run-all, run-all again with `LW_GATHER=1`, p3-wait-lock, dig-here (「ここを掘る」 stands just where a dig finds the part), match-moment (what is seen as the photo of puzzle 1 matches), mobile, ch2-ui, volume, words-sight, hints (what Mira says to a player who is lost, minute after minute, on a clock moved by hand), movies, watch (every scene that is only watched, `src/ui/watch.ts`: nothing of the interface in any picture, and only 「とばす」 leaves; `LW_ONLY=bench,plates`: only those parts, `LW_PC=1`: with keys, `LW_SIZE=667x375`, `LW_REDUCED=1`), gather, gather-reload, bench, craft (the bench put together and the first of each tool made as a scene: left by the word at any moment, by nothing else; no hint in it), throw-rake, bonds (iron in the puzzles: the ball in 2, the part on the basket, the small rabbit rock in 3, the frost in 4), tools-flow (every tool, every reload, no tool at all), old-saves, heal (the four repairs on the real clock: left to their end, left by the word, cut off by closing the page), mending (Bolt mends the ship by hand, all four parts (`LW_PART=3`: only that one): only watched, left by the word or closed after every beat; the page's clock is moved by hand with `tests/e2e/clock.mjs`, as in `npm run film:mend -- <folder>`, which films it with its sound), plates (he drives his iron plates home: the first one, the tear in every portion, later ones; left by the word or closed after every beat), dark-floor (chapter 2's crater, `?try=dark`, played with keys and with two thumbs; `LW_BY=keys` or `touch`), seat (the round room, `?try=seat`), budget (triangles and draw calls on a phone, in every stage of the ship; its parts `craft ship mend plates work throw ears movies fire seat dark crack south` can be named and run side by side), opening-skip, second-waking, then the real-speed opening; `e2e:core`, `e2e:p3-wait-lock`, `e2e:mobile`, `e2e:volume`, `e2e:words`, `e2e:opening` run one; each needs a server at `LW_URL`, default http://localhost:4173/, and when agents run in parallel each should use its own port and `--outDir`).
- Playwright: use the global install (`/opt/node22/lib/node_modules/playwright`) with Chromium from `/opt/pw-browsers` and the flags `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. Software GL runs at about 1 frame per second, so drive tests through the `window.__lw` debug hooks (teleport, look, startP2…) and `reducedMotion: 'reduce'` instead of real input where possible.

- `npm run pace` lets a quick and a slow player walk through the first iron, in line, and on from there by a script, on a clock of its own, and prints when puzzle 2 begins and when each tool is made (it judges nothing).
- `npm run gallery` with `LW_URL` and `LW_SHOTS=<folder>` photographs every important view of chapter 1 on a PC and a phone. Look at them after changing anything visual. `npm run art` rebuilds models and ground textures (Blender 4.2; see `docs/art/README.md`).
- `npm run film:movie -- <folder> --after 3` photographs a short movie moment by moment (the one after that puzzle; `--reduced`, `--from`, `--to`, `--fps`, `--opening`, `--mp4`, `--sound`); `npm run film:mend -- <folder> --bench width` films a tool being made.
- `npm run e2e:ch2-flow` checks the frame round chapter 2's stations (a finished chapter 1 going on into it, closing the page in each, the last card, files that come late); `?from=<station>` in the address starts the run at any of them with a save of its own. `npm run e2e:ch2-run -- whole` plays all of chapter 2's run by touch, from a finished chapter 1 to 「つづく」 (parts and films: the head of `tests/e2e/ch2-run.mjs`); `npm run e2e:ch2` runs every check of chapter 2.
- `npm run audio:check <folder>` renders scripted scenes through the real audio code to WAV and MP3 and prints loudness, peaks and silence. Run it after changing any sound; the rules are in `docs/ARCHITECTURE.md`, "Sound".

## Where things are

- `reference/prototype-v13.html` — the single-file prototype the owner played and approved. It is the source of truth for feel, timings, layout and story beats of the opening and chapter 1, but no longer for the look, which follows the approved pilot (`pilot.html`, `src/pilot/`; do not change it, do not import from it), nor for the sound (`docs/ARCHITECTURE.md`, "Sound"): silence as the ground, a sparse soft piano, small round sounds, nothing loud or sharp.
- `docs/ARCHITECTURE.md` — module map and conventions. `docs/design/` — the game design (story, chapters, the 20 puzzle patterns, cinematics plan).

## Rules the owner has set (do not change without being asked)

- Third-person camera by default; first person is optional (F / 視点). The camera eases round behind the direction of travel so the stick alone is enough.
- Fast, comfortable movement and short holds ("ドパガキも楽しめる"), but Mira's text tempo and the opening's pacing stay slow and atmospheric. The tuned numbers live in `src/config/tuning.ts`; treat them as approved.
- Smartphones in landscape are the main target; portrait shows a rotate notice and pauses. Every new UI element needs a touch layout that keeps clear of the joystick (bottom left) and buttons (bottom right).
- No combat, no companions following Bolt, no AI-generated content in the game. One ending: Bolt gives his own core; in Yui's workshop Mira says 「おかえり」.
- Puzzles must always give feedback for an attempt (digging anywhere answers 「何もなかった」) and a warmer/colder signal toward the answer.

## Gotchas learned the hard way

- CSS class names collide easily (`.cold` is the cold-open overlay, `.card` the end card): give new elements specific class names and check for existing ones.
- `[hidden]` must win over author `display` rules (the base stylesheet forces it).
- Holds and timed reveals use real elapsed time (`rdt`, capped at 0.25 s), not the 0.05 s physics step, so they last the same on slow devices.
- Memory photos are captured at a fixed 4:3 frame (`grab43`) so phones in any orientation see the same composition.
