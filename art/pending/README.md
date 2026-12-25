# Finished models that are not in the game yet

Kept here so that hours of baking are not lost. When the game loads a set, its `.glb` moves to `src/assets/models/`,
its scripts move to `art/blender/`, and its folder here goes.

- `rocket/`: second export of the ship: OUTWARD-7 re-lettered to HOMEWARD-7 by hand, a crew door that opens, a dish that turns.
  Needs the split asset loading and changes in `src/world/rocket.ts` (caster limits, `Name_Tail` hidden until movie C, one door shown at a time).
- `workshop/`: the workshop of Yui, with hands, figures and lights for the first memory, the ending and the end roll. `shots.json` has the cameras. The build recompresses its maps with `pip install mozjpeg-lossless-optimization`; without it the file is about 27 KB larger.
- `cabin/`: the inside of the ship for the short films.
- `gather/`: source of the third gathering prototype (workbench with eight tool lines, throwing, dark iron streaks, circles as the sight of Bolt, hand-in by hand).
  `loop/` was `src/loop/`; `shared-files.patch` is what it changed in the game's own files, against commit 36185b0; `design3.md` explains it.
