// Hooks for 2-4 (docs/design/ch2-run.md, package south). __lw.south(): how it stands. __lw.southSees(x, z, up?): what a relay sees there.
// __lw.southFit(on): a made-up feel under his boots, straight from the rows, for as long as world/old-fit.ts has none. __lw.southWay(row): that trail, a point every 2 m.
// __lw.southMast(o): how the mast hangs on his back.
import { B } from '../actors/bolt';
import { south } from '../chapters/ch2/south/station';
import { HANG, onBack } from '../chapters/ch2/south/relay';
import { rim } from '../chapters/ch2/south/rim';
import { trail, trailHelp, trailPlace } from '../chapters/ch2/south/trail';
import { haul } from '../audio/cues/south';
import { newSees, relaySees } from '../game/relay-sees';
import { oldFit, onFitStep, type Fit } from '../world/old-fit';
import { rowPrints, rowWays, type OldRow } from '../world/valley-rows';
import { heightAt } from '../world/terrain';
import { addHooks } from './hooks';

const made: Fit = { row: null, along: false, fits: 0, groove: 99 };
const cells = new Map<string, [number, number, OldRow, number][]>();
const key = (x: number, z: number): string => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
/** The nearest print within 0.6 m, and the groove. */
function look(): Fit {
  if (!cells.size) for (const row of ['out', 'back', 'rover3'] as const) for (const p of rowPrints(row)) {
    const k = key(p.x, p.z);
    (cells.get(k) ?? cells.set(k, []).get(k)!).push([p.x, p.z, row, p.yaw]);
  }
  const { x, z } = B.pos;
  let d = 0.6;
  Object.assign(made, { row: null, along: false, groove: 99 });
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [px, pz, row, yaw] of cells.get(key(x + i * 2, z + j * 2)) ?? []) {
    const e = Math.hypot(px - x, pz - z);
    if (e < d) ((d = e), (made.row = row), (made.along = Math.cos(yaw - B.face) > 0));
  }
  for (const w of rowWays('out')) for (let i = 0; i < w.length; i += 4) made.groove = Math.min(made.groove, Math.hypot(w[i]!.x - x, w[i]!.z - z));
  return made;
}
let nth = 0, ran = 0, was = { x: 0, z: 0 };
const step = (): Fit => {
  const f = look(), go = Math.hypot(B.pos.x - was.x, B.pos.z - was.z);
  was = { x: B.pos.x, z: B.pos.z };
  if (go < 2) ran += go;
  if (ran > 1.1) {
    ran = 0;
    const falls = f.row === 'out' || (f.row === 'back' && Math.random() < 0.4);
    f.fits = falls ? 1 : 0;
    if (falls) for (const g of onFitStep) g(f, f.row === 'out' ? ++nth : 1);
    else nth = 0;
  }
  return f;
};
addHooks({
  south: () => ({
    on: south.run.on, no: south.run.no, step: south.run.scene ? 'scene' : south.kept.relay ? south.kept.spot : 'way', kept: JSON.parse(JSON.stringify(south.kept)) as unknown,
    mast: south.relay.is, sees: { ...south.relay.sees, hit: south.relay.sees.hit.map((h) => h.clear) }, offer: south.relay.offer?.n ?? null, may: south.mayStand(), t: south.relay.t,
    bolt: [B.pos.x, heightAt(B.pos.x, B.pos.z), B.pos.z, B.face], ground: B.ground, fit: { ...south.feel.now() }, haul: haul.level, trail: { ...trail, place: trailPlace(B.pos.x, B.pos.z, B.pos.y), help: ([0, 1, 2] as const).map(trailHelp) }, rim: { ...rim }, along: south.along(B.pos.x, B.pos.z),
  }),
  southSees: (x: number, z: number, up = 0) => {
    const s = relaySees(x, z, up, newSees());
    return { n: s.n, clear: s.hit.map((h) => h.clear) };
  },
  southFit: (on: boolean) => void (south.feel.now = on ? step : () => oldFit.now),
  southWay: (row: OldRow) => rowWays(row).map((w) => w.filter((_, i) => i % 20 === 0).map((p) => [p.x, p.z])),
  southMast: (o: Partial<typeof HANG>) => {
    Object.assign(HANG, o);
    onBack();
  },
});
