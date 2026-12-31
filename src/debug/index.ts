// Debug entry imported once by main.ts. Each package adds one side-effect import line here for its hook module
// (a module that calls addHooks()), so main.ts does not need to change when hooks are added.
export {};
import './ui-hooks'; // WP-B1: hintSpeed, devChapter, menu, ask, hints, saveDoc
import './world-hooks'; // WP-A1: tpLocal, map, local, temp, light, los, bake
import './movie-hooks'; // the short movies: movie, recall, pack
import './robot-view-hooks';
import './gfx-hooks'; // gfx: triangles, draw calls, textures and the quality settings in use
import './sight-hooks'; // sight, headWords, words, lampAt, lastHint
import './old-way-hooks'; // what he left before the beginning: oldWay, sweepOld, oldPrints, oldStones
import './ground-hooks'; // the dark sand and the signs of puzzles 1 to 3: iron, filings, scars, pipe, reply, noticed
import './gather-hooks'; // the gathering time: gather, toGather, askMira, giveIron, scoop, dug
import './tool-hooks'; // the workbench, throwing and raking: tools, giveShip, raiseBench, openBench, make, remindIn, rakeTo
import './ship-hooks'; // the ship that heals: shipStage, shipParts, plates, testFire
import './line-hooks'; // the first iron and the holds: needOf
import './space-hooks'; // the space set of the movies: space
import './feel-hooks'; // what is seen of the load and the hand-in: feel, intake
import './bond-hooks'; // iron in the puzzles: bonds, dropBall
import './mend-hooks'; // Bolt mends the ship: mending, mendSeek, sounds
import './lost-hooks'; // the clock of who is lost: lost
import './seat-hooks'; // 「いない席」 of chapter 4: ?try=seat, seat, seatAt, seatBegun
import './from-hooks'; // chapter 2 as one run: ?from=rest|yui|prints|crack|south|relay|valley|trench|rim|dark|end, ch2, goCh2
import './yui-hooks';
import './ch2-ship-hooks';
import './ch2-south-hooks';
import './dark-hooks'; // chapter 2's dark floor: ?try=dark, dark, darkAt
