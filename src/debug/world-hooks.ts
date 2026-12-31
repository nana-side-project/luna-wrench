// Debug hooks for the chapter-2 world data (window.__lw; chapter2.md Appendix C): __lw.tpLocal(u, v) puts Bolt at a
// crater-local point, __lw.map() renders the debug map (a PNG data URL, src/debug/map.ts). Helpers for tests:
// __lw.land(true) opens the south in the evening. __lw.local(x, z), __lw.temp(x, z, tau?), __lw.light(x, z, tau?), __lw.los(ax, ay, az, bx, by, bz), __lw.bake().
import { B } from '../actors/bolt';
import { F } from '../areas/south';
import { losTest } from '../game/los';
import { readTemp } from '../world/temperature';
import { heightAt } from '../world/terrain';
import { bakeMeta, bakeReady, loadBake, sunVisAt } from '../world/terrain/bake';
import { MOVE, OLD_TRACKS } from '../config/tuning';
import { setShadowReach } from '../render/renderer';
import { evening } from '../world/evening';
import { setRules } from '../world/into-place';
import { EVENING_TRACKS, faintTracks, sweepTracks } from '../world/old-tracks';
import { openSouth } from '../world/terrain/region';
import { valleyRules } from '../world/valley-rules';
import { toast } from '../ui/hud';
import { addHooks } from './hooks';
import { mapDataURL, type MapOpts } from './map';

addHooks({
  /** The evening of chapter 2 with the south open, as far as the crater's rim, without any of its stations. false: back to the plain by day. */
  land: (on = true, relay = true): void => {
    openSouth(on);
    evening(on ? 1 : 0);
    setShadowReach(on);
    faintTracks(on ? EVENING_TRACKS : 1);
    sweepTracks(on ? OLD_TRACKS.swept : 0);
    setRules(on ? valleyRules({ open: () => relay, edge: () => toast('edge', '', MOVE.commsToastMs), music: () => null }) : null);
  },
  /** Teleport Bolt to crater-local L(u, v) (u east, v north of the crater's centre W(-25, -262)). */
  tpLocal: (u: number, v: number) => {
    const p = F.L(u, v);
    B.pos.set(p.x, heightAt(p.x, p.z), p.z);
    B.vel.set(0, 0, 0);
    return { x: p.x, y: B.pos.y, z: p.z };
  },
  /** The debug world map as a PNG data URL (resolves once the baked light data is in). */
  map: (o?: MapOpts) => mapDataURL(o),
  /** World (x, z) -> crater-local (u, v). */
  local: (x: number, z: number) => F.toLocal({ x, z }),
  /** Ground temperature reading at (x, z). */
  temp: (x: number, z: number, tau?: number) => ({ ...readTemp(x, z, tau) }),
  /** Baked light at (x, z): sun visibility (0..1). */
  light: (x: number, z: number, tau?: number) => ({ ready: bakeReady(), sunVis: sunVisAt(x, z, tau) }),
  /** Terrain line of sight between two world points (game/los.ts). */
  los: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => ({ ...losTest(ax, ay, az, bx, by, bz) }),
  /** Load the baked light data; resolves to a summary of it. */
  bake: async () => {
    await loadBake();
    const m = bakeMeta();
    return m && { version: m.version, tau: m.tau, bytes: m.bytes, heightHash: m.heightHash, boxes: m.boxes.map((b) => b.id) };
  },
});
