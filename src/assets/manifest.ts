// Every model and texture the game loads at start (src/core/models.ts). One line per file; the files are generated
// by the scripts in art/ (docs/art/README.md). `?url` lets the single-file build inline them.

import earthUrl from './textures/earth.jpg?url';
import earthCloudsUrl from './textures/earth_clouds.jpg?url';
import boltUrl from './models/bolt.glb?url';
import partsUrl from './models/parts.glb?url';
import rocketUrl from './models/rocket.glb?url';
import rimUrl from './models/rim.glb?url';
import landmarksUrl from './models/landmarks.glb?url';
import baseUrl from './models/base.glb?url';
import propsUrl from './models/props.glb?url';
import rocksUrl from './models/rocks.glb?url';
import groundMacroUrl from './textures/ground_macro.jpg?url';
import groundMacroNrmUrl from './textures/ground_macro_nrm.jpg?url';
import regolithFineUrl from './textures/regolith_fine.jpg?url';
import regolithMidUrl from './textures/regolith_mid.jpg?url';
import rockBrokenUrl from './textures/rock_broken.jpg?url';

export const MODELS = {
  rim: rimUrl,
  rocks: rocksUrl,
  landmarks: landmarksUrl,
  base: baseUrl,
  props: propsUrl,
  bolt: boltUrl,
  rocket: rocketUrl,
  parts: partsUrl,
} as const satisfies Record<string, string>;

export const TEXTURES = {
  groundMacro: groundMacroUrl,
  groundMacroNrm: groundMacroNrmUrl,
  regolithFine: regolithFineUrl,
  regolithMid: regolithMidUrl,
  rockBroken: rockBrokenUrl,
  earth: earthUrl,
  earthClouds: earthCloudsUrl,
} as const satisfies Record<string, string>;
