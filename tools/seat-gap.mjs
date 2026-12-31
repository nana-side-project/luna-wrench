// Writes src/world/round/gap.ts: the hole at the foot of the pillar in 「いない席」, cut with BOLT-7's own outline. The game is opened, he is put
// where his shadow is as large as the hole shall be (plan.ts: FIT), lifts both arms, and his triangles are thrown on the wall from the lamp.
//   LW_URL=http://localhost:5173/ node tools/seat-gap.mjs      (after any change of his shape, his pose or FIT)
import fs from 'node:fs';
import { launch, seatPage } from '../tests/e2e/seat-page.mjs';
import { outline } from './gap-outline.mjs';

const b = await launch(), P = await seatPage(b, { query: '?tier=test&try=seat' });
await P.start();
await P.step(30);
await P.page.evaluate(() => { const f = window.__lw.seatFit(); window.__lw.seatBegun(true); window.__lw.seatAt(f.phi, f.d, 0); });
await P.step(20);
// the past not quite at its end: his arms go up, and nothing is answered yet
await P.down(2, await P.middle('#tAct'));
const s = await P.step(40), all = await P.page.evaluate(() => window.__lw.seatShadow());
await b.close();
if (s.arms < 1) throw new Error('his arms are not up');
// the hose at his side hangs outside of his outline: it moves, and is not him
const tris = [];
for (let i = 0; i < all.length; i += 6) { const t = all.slice(i, i + 6), u = (t[0] + t[2] + t[4]) / 3, v = (t[1] + t[3] + t[5]) / 3; if (!(u > 0.86 && v < 1.18 && v > 0.42)) tris.push(...t); }
const o = outline(tris), rows = [];
o.forEach((p, i) => { if (i % 8 === 0) rows.push([]); rows[rows.length - 1].push(`[${p[0]}, ${p[1]}]`); });
fs.writeFileSync(new URL('../src/world/round/gap.ts', import.meta.url), `// The outline of the hole at the foot of the pillar: BOLT-7 himself with both arms lifted, seen from the lamp, at the one distance of
// plan.ts (FIT), widened a little. Corners in m on the wall, u from the middle of the pillar. Written by tools/seat-gap.mjs: never by hand.
export const GAP: readonly (readonly [u: number, v: number])[] = [
${rows.map((r) => '  ' + r.join(', ') + ',').join('\n')}
];
`);
console.log(`${o.length} corners, u ${Math.min(...o.map((p) => p[0]))}..${Math.max(...o.map((p) => p[0]))}, v ..${Math.max(...o.map((p) => p[1]))}; off ${s.off.toFixed(3)}, turned ${(s.face - s.out).toFixed(3)}`);
