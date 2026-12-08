// Debug hooks for the chapter-2 world data (window.__lw; chapter2.md Appendix C): __lw.tpLocal(u, v) puts Bolt at a
// crater-local point, __lw.map() renders the debug map (a PNG data URL, src/debug/map.ts). Helpers for tests:
// __lw.local(x, z), __lw.temp(x, z, tau?), __lw.light(x, z, tau?), __lw.los(ax, ay, az, bx, by, bz), __lw.bake().
import { B } from '../actors/bolt';
import { F } from '../areas/south';
import { losTest } from '../game/los';
import { readTemp } from '../world/temperature';
import { heightAt } from '../world/terrain';
import { bakeMeta, bakeReady, earthVisible, loadBake, sunVisAt, thermalViewFactor, viewFactor } from '../world/terrain/bake';
import { addHooks } from './hooks';
import { mapDataURL, type MapOpts } from './map';

addHooks({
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
  /** Baked light at (x, z): sun visibility (0..1), Earth visible from Bolt's eye, view factors. */
  light: (x: number, z: number, tau?: number) => ({ ready: bakeReady(), sunVis: sunVisAt(x, z, tau), earth: earthVisible(x, z), w: viewFactor(x, z), wT: thermalViewFactor(x, z) }),
  /** Terrain line of sight between two world points (game/los.ts). */
  los: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => ({ ...losTest(ax, ay, az, bx, by, bz) }),
  /** Load the baked light data; resolves to a summary of it. */
  bake: async () => {
    await loadBake();
    const m = bakeMeta();
    return m && { version: m.version, tau: m.tau, bytes: m.bytes, heightHash: m.heightHash, boxes: m.boxes.map((b) => b.id) };
  },
});
