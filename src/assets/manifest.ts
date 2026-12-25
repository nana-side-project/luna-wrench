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
import p33Url from './audio/piano/p33.mp3?url';
import p37Url from './audio/piano/p37.mp3?url';
import p41Url from './audio/piano/p41.mp3?url';
import p45Url from './audio/piano/p45.mp3?url';
import p49Url from './audio/piano/p49.mp3?url';
import p53Url from './audio/piano/p53.mp3?url';
import p57Url from './audio/piano/p57.mp3?url';
import p61Url from './audio/piano/p61.mp3?url';
import p65Url from './audio/piano/p65.mp3?url';
import p69Url from './audio/piano/p69.mp3?url';
import p73Url from './audio/piano/p73.mp3?url';
import p77Url from './audio/piano/p77.mp3?url';
import p81Url from './audio/piano/p81.mp3?url';
import p85Url from './audio/piano/p85.mp3?url';
import p89Url from './audio/piano/p89.mp3?url';
import p93Url from './audio/piano/p93.mp3?url';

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

/** Notes of the piano by MIDI number (art/audio/piano.py). Loaded by src/audio/music/piano.ts after the first tap, not at start. */
export const AUDIO = {
  p33: p33Url,
  p37: p37Url,
  p41: p41Url,
  p45: p45Url,
  p49: p49Url,
  p53: p53Url,
  p57: p57Url,
  p61: p61Url,
  p65: p65Url,
  p69: p69Url,
  p73: p73Url,
  p77: p77Url,
  p81: p81Url,
  p85: p85Url,
  p89: p89Url,
  p93: p93Url,
} as const satisfies Record<string, string>;
