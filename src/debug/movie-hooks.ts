// The short movies (window.__lw): __lw.movie(): what plays, whether the cabin is ready, its lamps and stars. __lw.recall(id): watch one again, as the pause menu does. __lw.pack(): fetch the cabin now.
// __lw.cabinView(from, at, fov): stand the camera of the cabin somewhere, to compose a shot.
import { PACK } from '../config/tuning';
import { V } from '../core/three-helpers';
import { needPack, packPhase } from '../core/packs';
import { camera as moonCamera } from '../render/renderer';
import { stage } from '../render/stage';
import { canSkip, seen, seqState, started } from '../story/sequencer';
import { MOVIES, recall } from '../story/movies';
import { memoryAloneNow } from '../world/memory-alone';
import { cabin, cabinShot, cabinState, memoryFails } from '../world/cabin';
import { landingNow } from '../world/landing';
import { spaceNow } from '../world/space';
import { B } from '../actors/bolt';
import { actor, reached } from '../actors/bolt-stage';
import { veilNow } from '../ui/movie-ui';
import { cleanShare, nameShown } from '../world/ship-name';
import { playNow } from '../game/state';
import { addHooks } from './hooks';

addHooks({
  memory: memoryFails,
  movie: () => ({
    id: seqState.id, t: seqState.id ? (playNow() - seqState.t0) / 1000 : 0, movie: seqState.movie, canSkip: canSkip(), pack: packPhase('cabin'), cabin: stage.now === cabin, space: spaceNow().shot, plain: landingNow().shot, alone: memoryAloneNow() ? 'alone' : null, veil: veilNow(), name: { on: nameShown(), clean: cleanShare() }, carries: !!B.carryMesh?.m.visible,
    hand: reached('L'), gone: actor.gone, ...cabinState(), camera: (stage.now?.camera ?? moonCamera).position.toArray(),
    seen: [...seen], started: [...started], all: MOVIES.map((m) => m.id),
  }),
  cabinView: (p: number[], at: number[], fov: number): void => cabinShot({ pos: V(p[0]!, p[1]!, p[2]!), at: V(at[0]!, at[1]!, at[2]!), fov }),
  recall: (id: string): void => recall(id),
  pack: (): Promise<boolean> => needPack('cabin', PACK.late * 15, () => new Promise((r) => setTimeout(r, 30))),
});
