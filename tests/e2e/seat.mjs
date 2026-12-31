// The trial 「いない席」 of chapter 4 (docs/design/seat.md), played with two thumbs on the glass.
//   find     from the start button to the end card, as somebody who finds it: with the stick and one button, nothing else
//   wrong    he goes the wrong way first, walks the past to and fro, jumps, reaches out in wrong places, turns the view, looks through his eyes,
//            asks and asks again, stands about, goes away; nothing of it locks him or gives it away; then he finds it and walks off at once
//   calm     with less movement: nothing moves while he stands, and the answer comes all the same
//   keys     on a computer: the same with keys, and the key for his arms stands where the button would; the wrong way round first
//   plain    without being asked for, nothing of it is in the game
// LW_URL=http://localhost:4173/ node tests/e2e/seat.mjs [part ...]; LW_SHOTS=folder: pictures on the way.
import fs from 'node:fs';
import { launch, seatPage } from './seat-page.mjs';
const shots = process.env.LW_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const SAY = ['灯りがもどったら、少し、思い出せたの。……映してみるね。', '落ちる前の、わたしたち。', 'あなたの席の灯りだけは、残したのに。', '柱、折れなかったの。……どうしてか、分からなかった。', '…………あなた、だったの。'];
const ANSWERS = ['あのとき、灯りを消したの。だから、わたしには見えてない所があるの。', '柱の、いちばん下。……そこだけ、記憶が抜けてる。', '丸くて、うでが2本。……大きさは、灯りとの近さで変わるのね。'];
const REACH = '手をのばす', END = '試遊はここまで。このまま歩けます';
const near = (a, b, by) => Math.abs(a - b) <= by;

const PARTS = {
  async find(b) {
    const P = await seatPage(b), { ok, pic } = tools(P, 'find'), said = listen(P);
    const saved = await P.page.evaluate(() => JSON.stringify(localStorage));
    await P.page.evaluate(() => window.__lw.sounds(true));
    let s = await P.start();
    ok(s.in && s.round.lamp < 0.05, 'it begins in the dark, in the round room');
    const dark = await P.light();
    ok(dark.mean < 12, `and the picture is dark too, with no flash in it (${dark.mean.toFixed(1)})`);
    ok(s.act === null && s.card === null && s.prompt === null && !s.ask, 'no button for it, no card, no line, no hint');
    await pic('dark');
    // the first thing his thumb does: ahead, to the wall
    const d0 = s.d;
    await P.stick(0, 1);
    s = await P.until((s) => s.d > d0 * 1.35, 'a step from the lamp', 6);
    ok(P.secs < 5 && near(s.phi, -105, 0.6), 'a second after the start he can walk, straight to the wall; his shadow has shrunk by a third');
    await P.stick(0, 0);
    s = await P.until((s) => s.u.drawn > 3, 'the lines', 12);
    ok(s.at === -100 && s.sub !== '', 'the memory is being drawn while she speaks');
    // he is not made to wait for the end of a line: along the wall, one thumb held over
    await pic('drawn');
    await P.go(-85, 2.4);
    await P.stick(1, 0);
    const d1 = (await P.step()).d;
    let fast = 0, lampsOut = 0, last = await P.step(), rings = 0;
    for (let i = 0; i < 400; i++) {
      s = await P.step(1);
      fast = Math.max(fast, Math.abs(s.eye.x - last.eye.x) + Math.abs(s.eye.z - last.eye.z));
      if (s.ring && !last.ring) { rings++; ok(s.ring === 'カチ' && s.at < 2 && s.seen.seat.on && s.seen.hole.on, 'カチ: the seat that becomes empty and the place where the hole opens are both in the picture'); await pic('click'); }
      last = s;
      if (s.phi > 19) break;
    }
    ok(near(s.d, d1, 0.03), `held over he walks a true circle (${d1.toFixed(2)} -> ${s.d.toFixed(2)} m)`);
    ok(fast < 0.2, 'the view goes with him, evenly');
    ok(rings === 1 && s.act === REACH && s.prompt === null, 'the button is there now, and no line says what for');
    await P.stick(0, 0);
    s = await P.until((s) => s.at === 8, 'the past at its end', 4);
    lampsOut = (await P.page.evaluate(() => window.__lw.sounds())).filter((x) => x[1] === 'lampTick').length;
    ok(lampsOut >= 9, `the lamps went out one by one (${lampsOut})`);
    ok(s.u.hole === 1 && s.u.bend > 0.29 && s.answer < 0, 'the pillar is bent and its foot is missing; standing there does nothing by itself');
    await pic('hole');
    await P.until((s) => s.sub === SAY[3], 'what she has to say of it', 40);
    await P.until((s) => s.sub === '', 'and she is silent', 20);
    // he sees that it is a little too large yet, goes to the wall, and reaches out
    await P.go(15, 2.9);
    const before = await P.light(), at0 = await P.step(4);
    ok(at0.off < 1 && at0.answer < 0, `near enough (${at0.off.toFixed(2)}), and he is not moved`);
    await pic('near');
    await P.down(2, await P.middle('#tAct'));
    let most = 0, top = 0;
    s = await P.step(1);
    ok(s.answer >= 0, 'his arms go up, and the shadow takes hold');
    await P.page.evaluate(() => window.__lw.sounds(true));
    for (const upTo of [0.72, 1.2, 1.7, 2.2, 2.75, 3.6]) {
      while (s.answer < upTo) s = await P.step(1);
      const l = await P.light();
      most = Math.max(most, l.mean / before.mean); top = Math.max(top, l.top / before.top);
      if (upTo === 0.72) { ok(s.still && s.solved && near(s.phi, 19.5, 0.3) && near(s.d, 2.75, 0.03) && s.arms === 1 && s.u.shake === 0, 'after 0.7 s he stands right, his arms are round it, and there is no sound at all'); await P.up(2); }
      if (upTo === 1.7) await pic('joining');
    }
    ok(s.u.join === 1, 'the lines have grown together');
    ok(most < 1.15 && top < 1.15, `and nothing flashed (x${most.toFixed(2)}, brightest tenth x${top.toFixed(2)})`);
    ok(s.sub === '' && s.arms === 1, 'then nothing at all');
    await pic('joined');
    s = await P.until((s) => s.sub !== '', 'her words', 4, 1);
    ok(near(s.answer, 4.3, 0.4), 'her words');
    s = await P.until((s) => s.sub === SAY[4], 'all of them', 4);
    ok(s.still, 'and still no other sound');
    await pic('you');
    s = await P.until((s) => s.card, 'the card', 8);
    ok(s.card.includes(END) && !s.still, 'the card of the end');
    const heard = (await P.page.evaluate(() => window.__lw.sounds())).filter((x) => ['creak', 'lampTick', 'buckle'].includes(x[1]));
    ok(heard.length === 0, 'nothing creaked any more');
    await pic('end');
    await P.go(-60, 2.6);
    s = await P.go(0, 2.6);
    ok(s.u.join === 1 && s.solved, 'he can walk the past again, and the pillar stays whole');
    ok(JSON.stringify(said()) === JSON.stringify(SAY), 'she said the five lines of the script, once each, in their order');
    ok((await P.page.evaluate(() => JSON.stringify(localStorage))) === saved, 'nothing was written into his save');
    return P;
  },

  async wrong(b) {
    const P = await seatPage(b, { query: '?tier=phone', html: true }), { ok, pic } = tools(P, 'wrong'), said = listen(P);
    await P.page.evaluate(() => window.__lw.sounds(true));
    let s = await P.start();
    ok(s.in, 'the page itself can ask for it');
    // he does nothing at all: it begins all the same
    s = await P.until((s) => s.begun >= 0, 'the memory without a touch', 16);
    ok(near(P.secs, 14, 1), 'whoever only looks gets the memory after 14 seconds');
    await P.step(80);
    // the wrong way first, over the far side
    s = await P.go(-170, 2.2);
    ok(s.at === -100 && !s.clicked, 'to the left there is a bare wall, and the past holds');
    s = await P.go(-105, 2.2, { most: 20 });
    s = await P.go(-60, 2.2);
    const lit = (await P.step(20)).at;
    await P.step(60);
    ok((await P.step()).at === lit, 'he stands still, and so does the past');
    await P.go(-90, 2.2);
    ok((await P.until((s) => s.at < -89, 'back', 4)).u.hole === 0, 'he goes back, and it goes back');
    // his own shadow over him who sits there
    s = await P.go(-48.8, 2.75);
    await P.step(16);
    ok((await P.page.evaluate(() => window.__lw.sounds())).some((x) => x[1] === 'music:seated'), 'his shadow lies over the one in the seat: one low note');
    await pic('seat');
    // before anything is missing: asked in the menu, she says only what she knows
    ok((await ask(P)) === ANSWERS[0], 'asked before the click she tells of the lamps');
    // to and fro over the click
    let rings = 0, was = null;
    for (const to of [5, -30, 5, -30, 5]) { await P.stick(to > 0 ? 1 : -1, 0); for (let i = 0; i < 160; i++) { s = await P.step(1); if (s.ring && !was) rings++; was = s.ring; if (to > 0 ? s.phi > to : s.phi < to) break; } if (to < 0) { await P.stick(0, 0); s = await P.until((s) => s.at < -25, 'back', 4); ok(s.u.hole === 0, 'before the click the pillar is whole again'); } }
    await P.stick(0, 0);
    ok(rings === 1, 'the word カチ is seen once');
    ok((await P.page.evaluate(() => window.__lw.sounds())).filter((x) => x[1] === 'buckle').length === 5, 'the sound is heard every time');
    // he reaches out where it does not fit
    for (const [phi, d, why] of [[5, 2.75, 'beside it'], [19.5, 1.5, 'much too large'], [19.5, 3.58, 'too small'], [60, 2.6, 'over the box'], [-48.8, 2.75, 'over the empty seat']]) {
      s = await P.go(phi, d);
      await P.tap('#tAct', 14);
      s = await P.step(10);
      ok(s.answer < 0 && s.sub !== 'x', `${why}: only the shadow stretches its arms (${s.off.toFixed(1)})`);
      if (why === 'much too large') { await P.down(2, await P.middle('#tAct')); await P.step(16); await pic('large'); await P.up(2); }
    }
    // a jump, a pause, his own eyes
    await P.tap('#tJump');
    s = await P.until((s) => s.arms === 0, 'arms down', 4);
    await P.step(40);
    await P.go(12, 2.4);
    await P.tap('#tEye');
    s = await P.step(20);
    ok(s.fp, 'through his own eyes');
    await pic('eyes');
    await P.stick(0.5, 1); s = await P.step(20); await P.stick(0, 0);
    ok(s.moveAmt > 0.1, 'he can walk with them');
    await P.tap('#tEye');
    s = await P.step(20);
    ok(!s.fp && near(s.eye.r, 4.1, 0.05), 'and back again');
    // he turns the view as far as it goes, and up and down; it never leaves the room nor enters him, and the stick goes on working
    await P.go(-20, 2.75);
    let r = 0, close = 9, low = 9;
    for (const [dx, dy] of [[260, 0], [260, 40], [260, -120], [-300, 160], [-300, 0]]) {
      const p = { x: 420, y: 150 };
      await P.down(3, p);
      for (let i = 1; i <= 10; i++) { await P.move(3, { x: p.x + (dx * i) / 10, y: p.y + (dy * i) / 10 }); s = await P.step(1); r = Math.max(r, s.eye.r); close = Math.min(close, s.eye.bolt); low = Math.min(low, s.eye.y); }
      await P.up(3);
      s = await P.step(2);
    }
    ok(r < 4.2 && close > 0.9 && low > 1.2, `the view turned all round: never in the wall, in him or in the floor (${close.toFixed(2)} m)`);
    await pic('turned');
    const stood = s.round.off;
    await P.step(60);
    ok(near((await P.step()).round.off, stood, 0.01), 'and it stays where he left it while he stands');
    await P.go(19.5, 1.7);
    ok(Math.abs((await P.step(20)).round.off) < 12, 'as he walks on it comes back');
    // he asks and asks
    for (const [i, a] of [1, 2, 2].entries()) ok((await ask(P)) === ANSWERS[a], `asked again (${i + 1})`);
    s = await P.step(2);
    ok(s.wide && s.edge > 0, 'after that near enough is wider, and the edge of the hole is seen for a while');
    await pic('edge');
    // he stands right and does nothing
    await P.go(19.5, 2.75);
    s = await P.step(200);
    ok(s.answer < 0 && near(s.phi, 19.5, 1.3) && near(s.d, 2.75, 0.06), 'ten seconds in the right place: nobody moves him, nobody answers for him');
    ok(near(Math.atan2(Math.sin(s.face - s.out), Math.cos(s.face - s.out)), 0, 0.03), 'he has turned to the wall by himself');
    ok(await P.page.evaluate(() => document.querySelector('#tAct').classList.contains('round-breath')), 'the button breathes');
    const fit = s;
    await P.step(1); const q = await P.step(1);
    ok(near(q.seen.head.x, fit.seen.head.x, 1e-3), 'he does not tremble');
    // he goes away altogether, round the far side, and comes back
    await P.go(120, 3.2); s = await P.go(178, 3.2);
    ok(s.at === 8, 'on the far side everything waits');
    await P.stick(1, 0); await P.until((s) => s.phi < -120 && s.phi > -178, 'over the seam', 20); await P.stick(0, 0);
    s = await P.until((s) => s.at === -100, 'the past from its beginning', 12);
    ok(s.clicked && s.u.hole === 0, 'once round, and it begins again');
    // now right, near the edge of near enough, pressed as he walks; and he walks off at once
    await P.go(9, 2.9); await P.until((s) => s.at > 7.9, 'its end', 20);
    await P.stick(0.7, -0.1);
    await P.until((s) => s.off < 0.98, 'near enough', 6, 1);
    await P.down(2, await P.middle('#tAct'));
    s = await P.step(1);
    ok(s.answer >= 0, 'pressed while he walks it counts as well');
    await P.up(2); await P.stick(0, 0);
    s = await P.until((s) => s.answer > 1, 'a second', 3, 1);
    await P.stick(-1, 0);
    s = await P.step(16);
    ok(s.phi < 17 && s.answer < 2, `from the first second on he may walk off (${s.phi.toFixed(1)})`);
    s = await P.until((s) => s.sub === SAY[4], 'the words', 8);
    ok(s.u.join === 1, 'it joins without him, and her words come all the same');
    await P.stick(0, 0);
    s = await P.until((s) => s.card, 'the card', 8);
    ok(!s.ask, 'and there is nothing left to ask');
    ok(SAY.every((t) => said().filter((x) => x === t).length === 1), 'every line of hers was said once');
    return P;
  },

  async calm(b) {
    const P = await seatPage(b, { reduced: true }), { ok, pic } = tools(P, 'calm');
    let s = await P.start();
    await P.step(12);
    await P.stick(0, 1); await P.step(24); await P.stick(0, 0);
    await P.until((s) => s.u.all === 1, 'the lines', 16);
    await P.go(-12, 2.6); await P.go(24, 2.2);
    await P.step(60);
    // the dust, the pillar, the wall: at rest two pictures are the same, but for himself and his shadow's edge: he breathes, and his aerial blinks
    const a = await P.light(); s = await P.step(10); const c = await P.light(); let worst = 0, n = 0;
    a.px.forEach((x, i) => { const col = (((i / 3) | 0) % 211) / 211; if (Math.abs(col - s.seen.head.x) < 0.1) return; const d = Math.abs(x - c.px[i]); worst = Math.max(worst, d); if (d > 12) n++; });
    ok(n < a.px.length * 0.0015 && s.u.shake === 0, `at rest the picture stands still (${n} of ${a.px.length} values, most ${worst})`);
    await P.go(19.5, 2.75);
    await P.tap('#tAct', 6);
    s = await P.until((s) => s.answer > 1.7, 'half joined', 3, 1);
    ok(s.u.join === 0 && s.u.mend > 0.3 && s.u.mend < 0.7, 'the lines fade in instead of growing');
    await pic('fading');
    s = await P.until((s) => s.sub === SAY[4], 'her words', 6);
    s = await P.until((s) => s.card, 'the card', 8);
    return P;
  },

  async keys(b) {
    const P = await seatPage(b, { query: '?try=seat', touch: false, view: [1280, 720] }), { ok, pic } = tools(P, 'keys'), said = listen(P);
    const key = async (k, f, what, most = 30) => { await P.page.keyboard.down(k); const s = await P.until(f, what, most, 1); await P.page.keyboard.up(k); return s; };
    let s = await P.start();
    await P.step(24);
    ok(s.prompt === null && (await P.step()).seen.lamp.on, 'the lamp is in the picture on a squarer screen too, and no word stands in it');
    // the wrong way, right round the far side: the memory waits for him and is not over before he has seen it
    await key('a', (s) => s.phi > 0 && s.phi < 100, 'round the far side');
    await P.until((s) => s.u.drawn > 20, 'the lines', 16);
    s = await P.step(20);
    ok(!s.clicked && s.at === -100, 'over the far side: nothing has happened behind his back');
    await key('a', (s) => s.phi < -20, 'on past the pillar');
    ok(!(await P.step()).clicked, 'and going on that way the seat is not empty yet');
    s = await key('d', (s) => s.clicked, 'the click');
    ok(s.us && said().includes(SAY[1]), 'the click comes when she has said whose memory it is');
    s = await P.step(4);
    ok(s.prompt === `E ${REACH}` && s.act === null, 'the key stands in the corner');
    await pic('corner');
    s = await key('d', (s) => s.phi > 10, 'the hole');
    await P.until((s) => s.at === 8, 'the past at its end', 6);
    // a jump: he stays in the picture
    await P.page.keyboard.press('Space');
    let high = 1, y = 0;
    for (let i = 0; i < 60; i++) { s = await P.step(1); high = Math.min(high, s.seen.crown.y); y = Math.max(y, s.high); }
    ok(y > 1 && high > 0, `he jumps ${y.toFixed(1)} m high and his head stays in the picture (${high.toFixed(2)})`);
    for (let i = 0; i < 40 && s.off > 0.8; i++) {
      const a = (19.5 - s.phi) / 7, b = Math.log(2.75 / s.d) / 0.17, k = Math.abs(a) > Math.abs(b) ? (a > 0 ? 'd' : 'a') : b > 0 ? 'w' : 's';
      await P.page.keyboard.down(k); await P.step(2); await P.page.keyboard.up(k); s = await P.step(4);
    }
    ok(s.off < 1 && s.answer < 0, 'with short presses of four keys his shadow is laid over the hole');
    await P.page.keyboard.down('e'); await P.step(4); await P.page.keyboard.up('e');
    s = await P.until((s) => s.answer > 0.7, 'his arms round it', 3, 1);
    const from = s.seen.head;
    let last = s, turn = 0;
    while (s.answer < 6) { s = await P.step(1); turn = Math.max(turn, Math.hypot(s.eye.x - last.eye.x, s.eye.z - last.eye.z)); last = s; }
    ok(s.seen.shadow.x - s.seen.head.x > 0.08 && s.seen.head.on && s.seen.hole.on && from.on && turn < 0.12, `the view has gone round softly and shows the whole of his shadow (${turn.toFixed(3)} m in a step at most)`);
    await pic('whole');
    await key('a', (s) => s.phi < 0, 'he walks off');
    s = await P.step(30);
    ok(Math.abs(((Math.atan2(s.eye.x, -s.eye.z) * 180) / Math.PI - s.phi - 118 + 540) % 360 - 180) < 2, 'as he walks the view is as it always was');
    return P;
  },

  async plain(b) {
    const P = await seatPage(b, { query: '?tier=phone' }), { ok } = tools(P, 'plain');
    let s = await P.start();
    await P.step(40);
    ok(!s.in && !(await P.page.evaluate(() => document.querySelector('#stage').className.includes('round'))), 'the game begins on the Moon');
    ok((await P.page.evaluate(() => window.__lw.S().p)) !== undefined && !(await P.page.evaluate(() => [...document.querySelectorAll('[data-extra]')].some((e) => e.dataset.extra === 'seat-ask'))), 'and its menu has no row of the trial');
    return P;
  },
};

function tools(P, part) {
  let n = 0;
  return {
    ok: (yes, what) => { if (!yes) throw new Error(`${part}: not so: ${what}`); console.log(`  ${part}  ${P.secs.toFixed(0).padStart(4)} s  ${what}`); },
    pic: async (name) => { if (shots) await P.shot(`${shots}/${part}-${String(++n).padStart(2, '0')}-${name}.png`); },
  };
}
/** Every whole line that stood in the subtitle, in order. */
function listen(P) {
  const list = [], step = P.step;
  P.step = async (...a) => { const s = await step(...a); for (const t of [...SAY, ...ANSWERS]) if (s.sub === t && list[list.length - 1] !== t) list.push(t); return s; };
  return () => list;
}
/** Through the pause menu, as anybody can at any time. */
async function ask(P) {
  await P.until((s) => s.sub === '', 'she is silent', 30);
  await P.step(10);
  await P.page.evaluate(() => document.querySelector('#status').click());
  await P.step(4);
  const on = await P.page.evaluate(() => { const r = document.querySelector('[data-extra="seat-ask"]'); if (!r || r.hidden) return false; r.querySelector('button').click(); return true; });
  if (!on) throw new Error('no 「ミラに聞く」 in the menu');
  const s = await P.until((s) => ANSWERS.includes(s.sub), 'her answer', 12);
  return s.sub;
}

const which = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PARTS), b = await launch();
let bad = 0;
for (const p of which) {
  let P;
  try {
    P = await PARTS[p](b);
    if (P.errors.length) throw new Error('errors in the page: ' + P.errors.join('; '));
    console.log(`OK ${p}: ${P.secs.toFixed(0)} s of play`);
    await P.ctx.close();
  } catch (e) {
    bad++;
    console.log('FAIL ' + e.message.slice(0, 1800));
  }
}
await b.close();
process.exit(bad ? 1 : 0);
