// What the busiest views cost on a phone, after a long evening of digging: every hole and boot print the plain can keep, a
// full back, the hatch open, specks in the air, balls lying about, the ship in every stage of her repair, the movies and
// the real test fire. Fails over 300,000 triangles, and over the draw calls below (docs/ARCHITECTURE.md).
//   node tests/e2e/budget.mjs                  every part, one after another
//   node tests/e2e/budget.mjs ship work        only these; parts can run at the same time, each with a browser of its own
// The picture is drawn very small (a fifth of the size): that changes neither triangles nor calls, only the time it takes.
// LW_URL as in run-all.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const url = process.env.LW_URL || 'http://localhost:4173/';
/** Whoever adds something that is drawn on its own near the ship or in the fire says so here, with its name. Never over 120. */
const ADDED = 3; // Hull_Mend: the holes in the ship and the plates on them (world/ship-mend.ts); Name_Tail: the wiped name, from movie C on (world/ship-name.ts); OldTracks: the old prints and the groove (world/old-tracks.ts)
const MAX = { tris: 300000, calls: Math.min(120, 110 + ADDED), fire: Math.min(120, 112 + ADDED) };
let page, errors = [], worst;
const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 30 }).catch(() => { throw new Error('timed out: ' + what); });
/** At least n frames, and as much time as n slow frames take: the tray folds out, grains fly, the view follows. */
const frames = async (n) => { const f = await page.evaluate(() => window.__lw.frames); await Promise.all([until((x) => window.__lw.frames >= x, 'frames', f + n), page.waitForTimeout(n * 250)]); };
async function measure(what, max = MAX.calls) {
  const { tris, calls } = await page.evaluate(() => window.__lw.gfx()), before = worst;
  worst = { tris: Math.max(worst.tris, tris), calls: Math.max(worst.calls, calls), n: worst.n + 1 };
  if (worst.tris > before.tris || worst.calls > before.calls) console.log('  ' + what, tris, calls);
  if (tris > MAX.tris || calls > max) {
    console.log('FAIL over the budget:', what, tris, calls);
    process.exitCode = 1;
  }
}
/** An evening of digging behind him: every hole and print there can be. */
const dugUp = () => page.evaluate(() => {
  const L = window.__lw;
  for (let i = 0; i < 80; i++) L.fx('hole', 6 + (i % 10) * 0.7, 0, 6 + Math.floor(i / 10) * 0.7);
  for (let i = 0; i < 70; i++) L.fx('prints', -10 + (i % 20), 0, 6 + Math.floor(i / 20));
});
const evening = async (tools = {}) => {
  await page.evaluate((t) => { const L = window.__lw; L.toGather(3); if (Object.keys(t).length) L.setTools(t); }, tools);
  await dugUp();
  await frames(3);
};
const ALL = { width: 3, pull: 2, basket: 3, throw: 2 };

const PARTS = {
  /** The round room of chapter 4: from every side, near the lamp and near the wall, and while his shadow holds the pillar. */
  async seat() {
    await page.goto(url + '?tier=phone&try=seat');
    await until(() => window.__lw?.frames > 1, 'the page');
    await page.evaluate(() => document.querySelector('#start').click());
    await until(() => window.__lw.seat().in, 'the room');
    await page.evaluate(() => window.__lw.seatBegun(true));
    for (let phi = -180; phi < 180; phi += 30) for (const d of [1.15, 2.75, 3.6]) {
      await page.evaluate(([phi, d]) => window.__lw.seatAt(phi, d, Math.max(-100, Math.min(8, phi))), [phi, d]);
      await frames(1);
      await measure(`the round room, ${phi} degrees, ${d} m from the lamp`);
    }
    await page.evaluate(() => window.__lw.seatAt(19.5, 2.75, 8));
    await page.keyboard.down('e');
    for (let i = 0; i < 5; i++) { await frames(2); await measure('he holds the pillar'); }
    await page.keyboard.up('e');
  },
  /** The first of each tool is made at the bench, with all the others on him and in puzzle 3's long shadows. */
  async craft() {
    await evening();
    await page.evaluate((all) => { const L = window.__lw; L.setTools(all); L.giveIron(700); L.giveShip(9000); }, ALL);
    for (const id of ['basket', 'throw', 'pull', 'width']) {
      await page.evaluate(([id, all]) => { const L = window.__lw; L.maxStep = 0.2; L.setTools({ ...all, [id]: 0 }); L.toBench(); L.openBench(); }, [id, ALL]);
      await frames(3);
      await page.evaluate((id) => window.__lw.make(id), id);
      await until((id) => window.__lw.crafting()?.id === id, 'the scene of ' + id, id);
      while (await page.evaluate(() => !!window.__lw.crafting())) { await measure('making ' + id); await frames(1); }
    }
  },
  /** She stands (or lies) there in every stage, 0 to 4, seen from all round, near by and from afar. */
  async ship() {
    await dugUp();
    for (let k = 0; k <= 4; k++) {
      // 0: puzzle 1; 1: the first iron; 2: puzzle 3, whose long shadows need a wider shadow map; 3: all tools; 4: as she stands when all is fitted
      await page.evaluate(([k, all]) => { const L = window.__lw; L.maxStep = 0.25; if (k === 1 || k === 3) L.toGather(k); if (k === 2) L.startP3(); if (k === 3) L.setTools(all); L.shipStage(k); }, [k, ALL]);
      await frames(2);
      if (k === 1) { // the line begins with a view of its own
        await until(() => window.__lw.line().mode === 'view', 'the view on the tear');
        await frames(2);
        await measure('the view on the tear');
        await until(() => window.__lw.line().mode === 'work' && !window.__lw.op().cineCam && !window.__lw.op().release, 'the view behind him');
      }
      if (await page.evaluate(() => window.__lw.shipStage()) !== k) throw new Error('not in stage ' + k);
      for (const r of [5.5, 9, 14, 52]) for (let i = 0; i < 12; i += r > 10 ? 3 : 1) {
        const a = ((i + (r === 9 ? 0.5 : 0)) / 12) * Math.PI * 2;
        await page.evaluate(([a, r, k]) => { const L = window.__lw; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a, face: a + Math.PI }); if (k) L.giveIron(700); }, [a, r, k]);
        await frames(2);
        await measure(`stage ${k}, ${r} m, bearing ${Math.round((a * 180) / Math.PI)}`);
      }
    }
  },
  /** Bolt mends her: as many pictures of it as the machine draws, with its dust and sparks, on dug up ground. */
  async mend() {
    await evening(ALL);
    for (const n of [1, 2, 3, 4]) {
      await page.evaluate((n) => { const L = window.__lw; L.maxStep = 0.2; L.shipStage(n - 1); void L.mendPlay(n); }, n);
      await until(() => window.__lw.mending(), 'the mending');
      for (let m; (m = await page.evaluate(() => window.__lw.mending())); ) { await measure(`mending ${n}, ${m.t.toFixed(1)} s`, n === 4 ? MAX.fire : undefined); await until((f) => window.__lw.frames > f, 'a frame', await page.evaluate(() => window.__lw.frames)); }
    }
  },
  /** Bolt at his iron plates: every blow, and the view that opens after the last one, on the tear and at every other plate where he can hang. */
  async plates() {
    await evening(ALL);
    await page.evaluate(() => { window.__lw.maxStep = 0.02; window.__lw.giveIron(700); });
    const WORKS = { 1: [[0], [2, 1, 3], [4], [5], [8, 10], [9, 11], [16], [20, 22], [21, 23]], 2: [[5], [16], [20, 22], [21, 23]], 3: [[5, 7], [16, 18], [17, 19], [20, 22], [21, 23]] };
    for (const stage of [1, 2, 3]) {
      await page.evaluate((k) => { const L = window.__lw; L.S().p = k + 1; L.shipStage(k); }, stage);
      for (const list of WORKS[stage]) {
        const bits = list[0] === 0 ? 0 : list[0] === 2 ? 1 : 15, { blows, secs } = await page.evaluate(([l, b]) => window.__lw.plateSeek(l, 0, b), [list, bits]);
        for (const t of [...blows.map((x) => x + 0.03), secs + 1]) {
          await page.evaluate(([l, t, b]) => window.__lw.plateSeek(l, t, b), [list, t, bits]);
          await frames(1);
          await measure(`plates ${list} in stage ${stage}, ${t.toFixed(1)} s`);
        }
      }
    }
  },
  async work() {
    await evening();
    // digging near by; each dig moves him on to the next untouched sand, and the third is the dearest view known
    for (const [y, r] of [[2.8, 7], [Math.PI, 7], [3.5, 7], [2.8, 7.6], [Math.PI, 7.6], [3.5, 7.6], [4.2, 7.6], [4.71, 7.6]]) {
      await page.evaluate(([y, r]) => { const L = window.__lw; L.maxStep = 0.25; L.toIron(r); L.cam({ yaw: y }); }, [y, r]);
      await until(() => window.__lw.gather().dark, 'dark sand before him');
      await page.evaluate(() => { const L = window.__lw; L.maxStep = 0.1; });
      await page.keyboard.down('e');
      for (let i = 0; i < 4; i++) { await frames(2); await measure(`digging, looking ${y}`); }
      await page.keyboard.up('e');
    }
    await page.evaluate(() => { window.__lw.maxStep = 0.25; window.__lw.giveIron(40); });
    await page.evaluate((t) => window.__lw.setTools(t), ALL);
    // the widest rake of chapter 1 with its magnets, at work on fresh dark sand, and a throw with a dozen balls lying about
    for (const [y, r] of [[2.8, 10], [Math.PI, 14], [4.2, 10]]) {
      await page.evaluate(([y, r]) => { const L = window.__lw; L.maxStep = 0.1; L.setTools({ width: 3, pull: 2, basket: 3, throw: 2 }); L.toIron(r); L.cam({ yaw: y, face: y + Math.PI }); }, [y, r]);
      await page.keyboard.down('w');
      for (let i = 0; i < 5; i++) { await frames(2); await measure(`raking, looking ${y}`); }
      await page.keyboard.up('w');
    }
    // handing in
    for (const a of [0, Math.PI, 4.69, 5.2]) {
      await page.evaluate((a) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(a) * 5.2, Math.cos(a) * 5.2); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(40); }, a);
      await until(() => window.__lw.gather().inter === 'give', 'hand in');
      await page.evaluate(() => { window.__lw.maxStep = 0.08; });
      await page.keyboard.down('e');
      for (let i = 0; i < 6; i++) { await frames(2); await measure(`handing in, bearing ${a}`); }
      await page.keyboard.up('e');
    }
  },
  async throw() {
    await evening(ALL);
    for (let i = 0; i < 12; i++) {
      await page.evaluate((i) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(i / 3) * 52, Math.cos(i / 3) * 52); L.giveIron(20); L.throwNow(); }, i);
      await until((n) => window.__lw.balls().length > n, 'a ball', i);
    }
    for (const a of [0.6, 2.4, 4.69]) {
      await page.evaluate((a) => { const L = window.__lw; L.teleport(Math.sin(a) * 9, Math.cos(a) * 9); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(40); }, a);
      await frames(2);
      await page.keyboard.down('r');
      await until(() => window.__lw.lined()?.drawn, 'drawn back');
      await frames(2);
      await measure(`aiming, bearing ${a}`);
      await page.evaluate(() => { window.__lw.maxStep = 0.1; });
      await page.keyboard.up('r');
      for (let i = 0; i < 4; i++) { await frames(3); await measure(`a ball in the air, bearing ${a}`); }
      await page.evaluate(() => { window.__lw.maxStep = 0.25; });
      await until(() => !window.__lw.balls().some((b) => b.way === 'fly'), 'in');
    }
    // the ship with her new parts, past her at the rocks and the ruins: the most things at once
    for (const r of [9, 12]) for (const deg of [270, 281, 293]) {
      await page.evaluate(([a, r]) => { const L = window.__lw; L.maxStep = 0.25; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a, face: a + Math.PI }); L.giveIron(700); }, [(deg * Math.PI) / 180, r]);
      await frames(3);
      await measure(`all tools, ${r} m, bearing ${deg}`);
      await page.keyboard.down('r');
      await until(() => window.__lw.lined()?.drawn, 'drawn back');
      await frames(2);
      await measure(`... aiming`);
      await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // let go without a throw
      await page.keyboard.up('r');
    }
  },
  /** He waits in puzzle 3, near her and beside the great rocks, and the small rabbit rock stands beside him. */
  async ears() {
    await page.evaluate((t) => { const L = window.__lw; L.startP3(); L.setTools(t); L.maxStep = 0.25; }, ALL);
    await dugUp();
    await until(() => window.__lw.S().p === 3 && window.__lw.S().phase === 'play' && !window.__lw.op().cineCam, 'puzzle 3');
    for (const r of [9, 14]) for (let i = 0; i < 8; i++) {
      await page.evaluate(([a, r, sun]) => { const L = window.__lw; L.teleport(Math.sin(a) * r, Math.cos(a) * r); L.cam({ yaw: a, face: a + Math.PI }); L.iron(700); L.setSun(sun); }, [(i / 8) * Math.PI * 2, r, i % 2 ? 0.1 : 0.7]);
      await page.keyboard.down('q');
      await until(() => window.__lw.bonds().ears.up === 1, 'the small rock');
      await measure(`the small rabbit rock, ${r} m, bearing ${i * 45}`);
      await page.keyboard.up('q');
      await until(() => window.__lw.bonds().ears.up === 0, 'it is gone');
    }
  },
  /** What the movies draw, on the Moon and in their sets, about every second; first each shot in space and of the landing at some moments, and the view over the plain. */
  async movies() {
    for (const [name, ...at] of [['O1', 0.2, 2.6, 5], ['O2', 0, 3.5, 7], ['B0', 0, 2, 3.2], ['B2', 1, 2.2, 3.8], ['B5', 0.1, 1.2, 2.8, 3.5]]) for (const t of at) {
      if (!(await page.evaluate(([n, t]) => window.__lw.spaceAt(n, t), [name, t]))) throw new Error('no space set');
      await frames(2);
      await measure(`in space, ${name} at ${t} s`);
    }
    for (const [name, ...at] of [['L0', 0, 1.6, 3, 4.6], ['L1', 0, 2, 4], ['L2', 0, 2, 3.8], ['L3', 0.5, 1.7, 2.9], ['L4', 0.7, 1.8, 2.5], ['L5', 0.2, 1.5, 2.7, 3.2], ['L6', 0.2, 3.1]]) for (const t of at) {
      if (!(await page.evaluate(([n, t]) => window.__lw.landingAt(n, t), [name, t]))) throw new Error('no landing');
      await frames(2);
      await measure(`the landing, ${name} at ${t} s`);
    }
    await page.evaluate(() => window.__lw.landingAt());
    await page.evaluate(() => { const L = window.__lw; L.spaceAt(); L.teleport(11.6, -43.5); L.cam({ free: { pos: [10.4, 15, -61.5], look: [7.3, -3, -19.8] } }); }); // world/config: OPENING.overview, from where he wakes
    await frames(4);
    await measure('over the plain, in the opening');
    await page.evaluate(() => window.__lw.cam({ free: null }));
    await page.evaluate(() => { const L = window.__lw; L.toGather(3); L.maxStep = 0.12; });
    if (!(await page.evaluate(() => window.__lw.pack()))) throw new Error('no cabin');
    await dugUp();
    for (const id of await page.evaluate(() => window.__lw.movie().all)) {
      await page.evaluate((id) => window.__lw.recall(id), id);
      await until((id) => window.__lw.movie().id === id, 'movie ' + id, id);
      for (;;) {
        const m = await page.evaluate(() => window.__lw.movie());
        if (m.id !== id) break;
        await measure(`movie ${id}, ${m.t.toFixed(0)} s, ${m.cabin ? 'in the cabin' : m.space ? 'in space, ' + m.space : m.plain ? 'the landing, ' + m.plain : 'the Moon'}`);
        await frames(4);
      }
      await until(() => window.__lw.S().phase === 'play', 'back in play');
    }
  },
  /** The igniter carried to the ship, fitted, and the scene that follows, with everything he can own and all four parts on her; then the same scene as it looks when he fits it from other sides. */
  async fire() {
    await evening(ALL);
    await page.evaluate(() => { const L = window.__lw; L.maxStep = 0.25; L.startP4(); });
    await frames(2);
    await page.evaluate(() => { const L = window.__lw, p = L.p4().P4; L.teleport(p.x, p.z); L.giveIron(700); });
    await frames(3);
    await page.keyboard.down('e');
    await until(() => window.__lw.S().carry, 'the igniter in his arms');
    await page.keyboard.up('e');
    await page.evaluate(() => { window.__lw.teleport(0, 4.6); window.__lw.maxStep = 0.1; });
    await until(() => window.__lw.gather().inter === 'install', 'at the ship');
    await measure('the igniter in his arms, at the ship');
    await page.keyboard.down('e');
    await frames(3);
    await measure('fitting the igniter');
    const burn = async (from) => {
      await until(() => window.__lw.S().phase === 'cine', 'the scene');
      await page.keyboard.up('e');
      if (await page.evaluate(() => window.__lw.shipStage()) !== 4) throw new Error('not all four parts are on her');
      while (!(await page.evaluate(() => window.__lw.ignite().on))) { await measure(`before the fire, from ${from}`, MAX.fire); await frames(2); }
      for (const t of [0.4, 1.6, 3, 4.4]) { await until((t) => window.__lw.ignite().t > t || !window.__lw.ignite().on, 'the flame', t); await measure(`the test fire, ${t} s, from ${from}`, MAX.fire); }
      await until(() => !window.__lw.ignite().on, 'the fire out');
      for (let i = 0; i < 4; i++) { await measure(`after the fire, from ${from}`, MAX.fire); await frames(3); }
      await until(() => window.__lw.S().phase === 'reward', 'the reward');
      await measure('the reward', MAX.fire);
    };
    console.log(`  up to here: ${worst.tris} triangles, ${worst.calls} calls; now the scene of the fire alone`);
    worst = { tris: 0, calls: 0, n: worst.n };
    await burn(0);
    for (const deg of [60, 120, 188, 240, 285, 330]) {
      await page.evaluate((a) => { const L = window.__lw; L.teleport(Math.sin(a) * 4.6, Math.cos(a) * 4.6); L.testFire(); }, (deg * Math.PI) / 180);
      await burn(deg);
    }
  },
};

/** The dark crater of chapter 2, a set of its own (src/world/dark/). It must also stay under what chapter 1 costs at its busiest view (the parts above). */
const DARK = { tris: 260000, calls: 95 };
PARTS.dark = async () => {
  await page.evaluate(() => window.__lw.setTools({ width: 3, pull: 2, basket: 4, throw: 2 })); // as he comes there
  await page.evaluate(() => { window.__lw.maxStep = 0.1; });
  // light: how the glasses stand, in degrees from north; u east, v north
  const at = async (what, light, set, places) => {
    await page.evaluate(([light, set]) => {
      const d = window.__lw.dark(set);
      for (const k in light) Object.assign(d.light[k], light[k]);
      window.__lw.dark({});
    }, [light, set]);
    if (what === 'all seven') {
      await page.evaluate(() => window.__lw.darkAt(6, -31, 230));
      await frames(2);
      if (!(await page.evaluate(() => window.__lw.visit().all))) (console.log('FAIL not all seven are lit'), (process.exitCode = 1));
    }
    for (const [u, v] of places) for (let i = 0; i < 6; i++) {
      await page.evaluate(([u, v, az]) => window.__lw.darkAt(u, v, az), [u, v, i * 60]);
      await frames(1);
      await measure(`${what}, at ${u}, ${v}, looking ${i * 60}`, DARK.calls);
    }
  };
  await at('as he finds it', {}, { lampWant: 1, burst: 100 }, [[10.5, 46.7], [0, 20], [-8, 8], [-30, 0], [-21.5, -6.5], [12, -4], [33, -5], [-14, -28], [3, -22]]);
  await at('all seven', { A: { az: 204.228, slope: -0.8298 }, B: { az: 135 }, C: { u: 2, v: -23.55, az: 174.3, free: true }, G: { u: 3, v: -35, h: -10.7 } }, { lampWant: 1, free: 1, burst: 100, great: 20 }, [[-8, 8], [10, -4], [-14, -28], [3, -21], [3.6, -30], [16, -34]]);
  if (worst.tris > DARK.tris) { console.log('FAIL heavier than it was made to be:', worst.tris); process.exitCode = 1; }
};

/** Chapter 2 beside the ship: he looks for the crack with all tools and a full back, on dug up ground, the relay's mast against her leg, the evening's long shadows; (3, 4) is where a save opened there puts him. */
PARTS.crack = async () => {
  await page.goto(url + '?tier=phone&from=crack');
  await until(() => window.__lw?.frames > 1, 'the page');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => window.__lw.ch2().on === 'crack' && window.__lw.S().phase === 'play' && window.__lw.ch2().veil < 0.01, 'the crack');
  await page.evaluate((all) => { window.__lw.maxStep = 0.25; window.__lw.setTools({ ...all, basket: 4 }); window.__lw.giveIron(700); }, ALL);
  await dugUp();
  for (const [x, z] of [[3, 4], [4, -0.2], [-6, 8]]) for (let i = 0; i < 8; i++) {
    await page.evaluate(([x, z, yaw]) => { window.__lw.teleport(x, z); window.__lw.cam({ yaw }); }, [x, z, (i * Math.PI) / 4]);
    await frames(3);
    await measure(`the crack, at ${x}, ${z}, looking ${i * 45}`);
  }
};

/** The station after it, the relay's mast on his back: the views beside her that were the dearest of all. */
PARTS.south = async () => {
  await page.goto(url + '?tier=phone&from=south');
  await until(() => window.__lw?.frames > 1, 'the page');
  await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
  await until(() => window.__lw.ch2().on === 'south' && window.__lw.S().phase === 'play' && window.__lw.ch2().veil < 0.01 && window.__lw.ch2().goal?.t, 'the mast on his back');
  await page.evaluate((all) => { window.__lw.maxStep = 0.25; window.__lw.setTools({ ...all, basket: 4 }); window.__lw.giveIron(700); }, ALL);
  await dugUp();
  for (const [x, z] of [[3.5, 2.5], [2.5, 2.5], [6, 4]]) for (const yaw of [3.9, 4.1, 4.3, 0.8, 2.4, 5.5]) {
    await page.evaluate(([x, z, yaw]) => { window.__lw.teleport(x, z); window.__lw.cam({ yaw, pitch: 0.13 }); }, [x, z, yaw]);
    await frames(3);
    await measure(`the mast on his back, at ${x}, ${z}, looking ${yaw}`);
  }
};

const want = process.argv.slice(2), names = want.length ? want : Object.keys(PARTS);
for (const n of names) if (!PARTS[n]) throw new Error(`no part ${n}: ${Object.keys(PARTS).join(', ')}`);
for (const name of names) {
  const t0 = Date.now(), b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  worst = { tris: 0, calls: 0, n: 0 };
  errors = [];
  try {
    page = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 0.2, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url + '?tier=phone', { timeout: 120000 });
    await until(() => window.__lw?.frames > 1, 'boot');
    await page.evaluate(() => { window.__lw.fastText(true); document.querySelector('#start').click(); });
    await until(() => !document.querySelector('#skip').hidden, 'skip');
    await page.evaluate(() => document.querySelector('#skip').click());
    await until(() => window.__lw.S().phase === 'play', 'play');
    console.log(name);
    await PARTS[name]();
    if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
    console.log(`${name}: worst ${worst.tris} triangles, ${worst.calls} calls (${worst.n} views, ${Math.round((Date.now() - t0) / 1000)} s)`, process.exitCode ? 'NOT OK' : 'ok');
  } catch (e) {
    console.log('FAIL', name, e.message, errors.join(' | '));
    process.exitCode = 1;
  }
  await b.close();
}
