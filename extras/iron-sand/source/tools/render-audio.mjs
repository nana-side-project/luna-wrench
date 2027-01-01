// Renders scripted scenes through the real audio code (mixer, cues, voice, piano and its scheduler) into WAV and MP3, and
// measures them against the loudness targets of docs/ARCHITECTURE.md, "Sound". Nobody has to play the game for it.
//   node tools/render-audio.mjs <out folder> [scene,scene]      (LW_PORT, default 4610; needs ffmpeg and Playwright)
// The scenes are timed like the game (config/tuning.ts gives the numbers); positions and choices are made up.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const PW = process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const run = promisify(execFile);
const out = path.resolve(process.argv[2] || 'audio-check'), only = process.argv[3]?.split(',');
const port = Number(process.env.LW_PORT) || 4610, root = path.resolve(import.meta.dirname, '..');
fs.mkdirSync(out, { recursive: true });

/** Runs in the page: one scene as an OfflineAudioContext. */
async function render(name) {
  let seed = 11;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  Date.now = () => 1700000000005;
  const at = (p) => import('/src/' + p + '.ts');
  const [sfx, mix, music, { note }, { speech }, { TEXT, CONTROL: C, OPENING: O, NIGHT: N, FIRST_WORD: W, TEST_FIRE: F, REWARD_PACE: R, MOVIE: MV }, { HOLDS }, { MENDS }, { clockOf, prepare }, { SPACE_SHOTS }, { LANDING_SHOTS: LD, DOWN }, { LOSS, PICTURE_NOTES }] = await Promise.all(['audio/sfx', 'audio/mixer', 'audio/music', 'audio/synth', 'story/speech', 'config/tuning', 'config/line', 'config/mend', 'story/mend-score', 'config/space', 'config/landing', 'config/memory'].map(at));
  const ev = [], marks = [], st = { place: 'rocket', time: 'dawn', phase: 'play', moving: false, speaking: false, carrying: false };
  let end = 0;
  const on = (t, f, m) => (ev.push([t, f]), m && marks.push([t, m]), (end = Math.max(end, t)));
  const set = (t, o) => on(t, () => Object.assign(st, o));
  /** ui/text.ts, in time only. Returns when the line has gone. */
  const type = (t, text, speed, lv, el = TEXT.ellipsis, pa = TEXT.pause, who = 'mira') => {
    set(t, { speaking: true });
    [...text].forEach((ch, i) => {
      on(t, () => sfx.blip(ch, lv, who, text[i + 1]), i ? '' : text);
      t += (speed / 1000) * (ch === '…' ? el : '、。'.includes(ch) ? pa : 1);
    });
    set(t, { speaking: false });
    return t;
  };
  const say = (t, text, speed, lv) => type(t, text, speed, lv) + TEXT.linger / 1000;
  const opSay = (t, text, speed, hold, who) => type(t, text, speed, 0, TEXT.sayEllipsis, TEXT.sayPause, who) + hold / 1000;
  /** Blocks of words as a machine says them (CONTROL). */
  const order = (t, blocks) => {
    set(t, { speaking: true });
    blocks.forEach((b, i) => on(t + (i * C.beat) / 1000, () => sfx.monotone(b), i ? '' : blocks.join('')));
    t += (blocks.length * C.beat) / 1000;
    set(t, { speaking: false });
    return t;
  };
  let foot = 0;
  const walk = (a, b, ground, every = 0.31) => {
    set(a, { moving: true });
    for (let t = a + 0.1; t < b; t += every * (0.96 + 0.08 * Math.random())) {
      const l = foot++ % 2;
      on(t, () => sfx.cue(ground || (l ? 'stepL' : 'stepR'), { pan: l ? -0.1 : 0.1 }));
    }
    set(b, { moving: false });
  };
  const jump = (t) => (on(t, () => sfx.cue('jump'), 'jump'), on(t + 1.3, () => sfx.cue('land', { level: 0.8 })));
  const dig = (t, then) => {
    on(t, () => (sfx.cue('scoop'), sfx.cue('digTick', { hz: note('A4'), at: 0.06 })), 'dig');
    on(t + HOLDS.pale * HOLDS.second, () => (sfx.cue('scoop'), sfx.cue('digTick', { hz: note('D5'), at: 0.06 })));
    on(t + HOLDS.pale, () => (sfx.cue('dug'), then()));
  };
  const found = () => (sfx.cue('found', { at: 0.12 }), music.cueMusic('found'));
  const install = (t, n) => {
    // Bolt mends her (story/mending.ts; the whole of it with its picture: npm run film:mend)
    const { beats } = MENDS[n], at = clockOf(prepare(n, MENDS[n])).at, last = t + at.at(-1);
    beats.forEach((b, i) => {
      const hz = note(b.note ?? 'D5'), blow = { ton: [['tonk', 0.6], ['tapIron', 0.55]], ten: [['tapIron', 1.6]], kan: [['tapIron', 1.6], ['shipSeat', 1]], tap: [['tapWood', 0.5]], turn: [['tapIron', 0.9], ['ratchet', 1]], heave: [['shipLift', 0.3], ['tapIron', 0.8]], set: [['snapOn', 0.8]] }[b.do] ?? [];
      on(t + at[i], () => blow.forEach(([name, level]) => sfx.cue(name, name.startsWith('tap') ? { hz, level } : { level })), i ? '' : 'install');
    });
    set(t, { phase: 'opening', carrying: false, place: 'rocket' });
    on(last + 0.25, () => {
      sfx.cue('shipHome');
      for (const v of ['D4', 'A3', 'F#4', 'A4'].slice(0, n)) sfx.cue('shipVoice', { hz: note(v), at: 0.34 });
      music.cueMusic('installed', n);
    });
    return last + 2.5;
  };
  const reward = (t, lines, speed, lv) => {
    t += R.before / 1000;
    for (const l of lines) t = type(t, l, speed, lv) + R.between / 1000;
    on(t, () => ((st.phase = 'reward'), music.cueMusic('reward')), 'reward');
    return t;
  };
  let still = null;

  if (name === 'chapter1') {
    walk(1, 9);
    set(3, { place: 'plain' });
    jump(10);
    walk(11.5, 22);
    for (let t = 4, c = 0; t < 40; t += 2.2) on(t, () => sfx.photoPing((c = Math.min(0.95, c + 0.05))));
    walk(24, 30);
    dig(31, () => sfx.cue('digNothing', { at: 0.1 }));
    say(32, '……チガウ……', 140, 0);
    walk(36, 42);
    set(38, { place: 'cold' });
    walk(42, 45, 'stepFrost');
    on(46, () => (sfx.cue('match'), music.cueMusic('match')), 'match');
    say(46.45, '……ココ！', 150, 0);
    set(51, { place: 'plain' });
    walk(51, 58);
    dig(59, () => (found(), (st.carrying = true)));
    say(59.75, '……ソレ……！', 150, 0);
    walk(66, 82, '', 0.36);
    walk(82, 84, 'stepMetal', 0.36);
    const t1 = reward(install(85, 1), ['……ミ……ラ。', 'ワタシ……ミラ。'], 140, 0);
    const t2 = t1 + 14; // reads, then 続ける
    set(t2, { phase: 'play' });
    say(t2 + 0.4, '……アンテナ……ヨンデル……', 130, 1);
    walk(t2 + 6, t2 + 20);
    set(t2 + 8, { place: 'plain' });
    for (let t = t2 + 1; t < t2 + 26; t += 1.15) on(t, () => sfx.sigBeep(0.7, false, 0));
    jump(t2 + 14);
    for (let i = 0; i < 3; i++) on(t2 + 14.3 + i * 0.4, () => sfx.sigBeep(-0.4, true, 0.3 + 0.2 * i));
    on(t2 + 14.35, () => sfx.cue('heard'));
    still = t2 + 27; // from here Bolt stands and looks: only the piano, and silence
    end = 180;
  } else if (name === 'opening') {
    st.phase = 'opening';
    // the ship on her way: only her deepest voices; then she is dark and falls in silence
    on(0, () => sfx.lampChord(2.4, 5), 'her voices');
    let t = SPACE_SHOTS.O1.secs - O.flightOut / 1000;
    on(t, () => sfx.endLampChord(0.5));
    t += (2 * O.flightOut + 120 + O.dark) / 1000;
    on(t, () => sfx.cue('alarm'), 'alarm');
    t = order(t, ['ケイコク……', 'ケイコク……']);
    on(t, () => sfx.burning(LD.L0.burn, 0.6), 'over the plain: her engine');
    for (const [at, , , , level] of LD.L0.gas) on(t + at, () => sfx.cue('gas', { level }));
    t += O.plainFirst / 1000;
    t = order(t, ['ショウトツ ', 'マデ……', 'ザザッ……', '3、', '2……']);
    on(t, () => sfx.impact(), 'crash');
    on(t + N.dark[0] / 1000 + N.dusk[0], () => sfx.cue('nightfall'), 'the night');
    on(t + N.dark[0] / 1000 + N.dawn[0], () => music.cueMusic('dawn'), 'the sun');
    t += (N.dark[0] + N.dark[1]) / 1000 + N.secs + 2;
    on(t, () => sfx.cue('eyesOpen'), 'eyes');
    on(t + 2.82, () => sfx.cue('peep'), 'one line');
    t += (O.peek + O.peekGap + O.lidsOpen + O.afterEyes) / 1000;
    on(t, () => sfx.cue('getUp'), 'gets up');
    t += O.afterSitUp / 1000;
    on(t, () => sfx.cue('huh'));
    t += O.tilt / 1000;
    on(t, () => sfx.swoosh(O.overview.rise / 1000), 'over the plain');
    t += (O.overview.rise + O.overview.hold + O.overview.fall + 100) / 1000;
    walk(t, t + 10);
    jump(t + 5);
    t += 11;
    for (let i = 0; i < 2; i++) on(t + i * 2.5, () => sfx.cue('tonk'), 'whack');
    t += 2.5 + O.strikeHit / 1000;
    on(t, () => sfx.cue('powerOn'), 'power');
    t += (O.hatchOn + O.portOn) / 1000;
    on(t, () => sfx.cue('lamp'));
    t += (O.lampOn + W.ease + W.swellUp + W.swellDown + W.dark) / 1000;
    t = opSay(t, '……ボ……ル……ト？', 150, 500);
    on(t, () => sfx.cue('oh'));
    t = opSay(t + O.afterFirstWord / 1000, '……ウシロ……ミテ……', 140, 600);
    on(t, () => music.cueMusic('earth'), 'Earth');
    t += O.afterTurn / 1000;
    on(t, () => music.cueMusic('title'), 'title');
    t = opSay(t + (O.title + O.afterTitle + O.dip + O.dipHold + O.afterDip) / 1000, '……カエ……リタイ', 160, 900);
    on(t, () => sfx.cue('photo'), 'photo');
    t = opSay(t + (O.photoDelay + O.afterPhoto) / 1000, '……ポンプ……ココ……ドコ？', 150, 700);
    set(t + (O.afterLook + O.end) / 1000, { phase: 'play' });
    end += 22;
  } else if (name === 'signs') {
    // over the dark sand, with the grains at his boots; then the core's screen answers, as in puzzle 3 (no music: to measure them)
    st.phase = 'opening';
    set(0.5, { place: 'plain' });
    walk(1, 9);
    for (let t = 1.2, k = 0; t < 9; t += 1.1) on(t, () => sfx.cue('ironStir', { level: Math.max(0.4, 0.78 ** k++) }), 'iron');
    for (let i = 0; i < 6; i++) on(13 + 3 * i, () => sfx.cue('reply', { level: Math.max(0.45, 0.8 ** i), pan: 0.3 }), 'reply');
    end = 32;
  } else if (name === 'bench') {
    // the bench is put together, then a tool of each stuff, then a last level
    const { BEATS, RAISE, tap } = await at('audio/bench'), { BENCH_FEEL: F } = await at('config/bench');
    st.phase = 'opening'; // no music: to measure them
    const run = (t, s, beats, secs, label) => beats.forEach((u, i) => on(t + u * secs, () => tap(s, i, beats.length), i ? '' : label));
    run(1, 'iron', RAISE, F.raise, 'the bench rises');
    on(1 + F.raise, () => sfx.cue('benchUp'));
    ['iron', 'wood', 'wire', 'light'].forEach((s, k) => {
      const t = 5.5 + 5 * k;
      run(t, s, BEATS[s], F.make, s);
      on(t + F.make, () => (sfx.cue('snapOn'), k === 3 && sfx.cue('toolMax', { at: 0.1 })));
      on(t + F.make + F.show, () => sfx.cue('toolDone'));
    });
    end = 27;
  } else if (name === 'gather') {
    // dark sand: ten scoops to a full back with the lamps' notes, a scoop too many, the way back, a hand-in, a small one, one let go
    const { lampNote, pourNote, pourRun, pourSand } = await at('audio/gather'), { IRON, IRON_FEEL } = await at('config/tuning');
    st.phase = 'opening'; // no music: to measure them
    for (let i = 0; i < 11; i++) {
      const need = HOLDS.dark[i % 3], t = 1 + Math.floor(i / 3) * (HOLDS.dark[0] + HOLDS.dark[1] + HOLDS.dark[2] + 0.99) + [0, HOLDS.dark[0] + 0.03, HOLDS.dark[0] + HOLDS.dark[1] + 0.06][i % 3]; // three in one press
      on(t, () => sfx.cue('ironSift'), i ? '' : 'ten scoops');
      on(t + need, () => sfx.cue('dug', { level: 0.55 }));
      if (i === 10) on(t + need, () => sfx.cue('ironSpill'), 'no room');
      else on(t + need + IRON_FEEL.flight, () => (sfx.cue('ironLand'), i === 9 ? sfx.cue('trayFull') : lampNote(i + 1)));
    }
    walk(11, 17);
    for (let i = 0; i < 9; i++) on(11.1 + i * 0.62, () => sfx.cue('loadSway', { level: Math.max(0.35, 0.9 ** (2 * i)) }));
    const give = (t, share, until = 1) => {
      const secs = HOLDS.give[0] + (HOLDS.give[1] - HOLDS.give[0]) * share, run = pourRun(share), a = IRON.pourRush, k = (x) => (Math.exp(a * Math.max(0, Math.min(1, (x - IRON.pourLead) / (secs - IRON.pourLead)))) - 1) / (Math.exp(a) - 1);
      on(t, () => sfx.cue('intakeOpen'), 'hand-in ' + share + (until < 1 ? ', let go' : ''));
      let n = 0;
      for (let x = IRON.pourLead + 0.01, s = 0; x <= until * secs; x += 1 / 60, s -= 1 / 60) {
        if (s <= 0) on(t + x, () => pourSand(k(x))), (s = 0.12 - 0.05 * k(x));
        const to = Math.min(run.length, Math.floor(k(x) * run.length + 1e-6) + 1);
        if (to > n) (n = to), on(t + x, () => pourNote(run, to - 1));
      }
      on(t + until * secs + IRON_FEEL.run + 0.06, () => (sfx.cue('intakeShut', { at: 0.1 }), until >= 1 && sfx.cue('shipHum', { level: 0.75 + 0.25 * share, at: 0.16 })));
    };
    give(19, 1);
    give(25, 0.25);
    give(31, 1, 0.55);
    end = 36;
  } else if (name === 'throws') {
    // pulling the first rake through dark sand and a wide one, then throws: into the hatch, into the middle twice, one that falls short and is taken up again
    const { lampNote } = await at('audio/gather'), { RAKE_FEEL } = await at('config/throwing');
    st.phase = 'opening';
    const pull = (t, secs, wide, lamps, label) => {
      const calm = (x) => 1 - 0.45 * Math.min(1, x / RAKE_FEEL.calmBy);
      for (let x = 0, i = 0; x < secs; x += 0.1, i++) on(t + x, () => sfx.cue('rakeSand', { hz: sfx.SAND_BANDS[Math.min(2, Math.floor(x / 3))], level: wide * calm(x) * (0.75 + 0.25 * Math.sin(x * 21)) }), i ? '' : label);
      for (let x = 0.05, i = 0; x < secs; x += 0.13 + 0.2 * ((i * 0.37) % 1), i++) on(t + x, () => sfx.cue('rakeGrain', { level: calm(x) * (0.6 + 0.4 * ((i * 0.61) % 1)) }));
      lamps.forEach((n, i) => on(t + 0.7 + (i * secs) / lamps.length, () => (n === 10 ? sfx.cue('trayFull') : lampNote(n))));
    };
    on(1, () => sfx.cue('rakeOpen'), 'the rake springs open');
    walk(3, 7);
    pull(3, 3.4, 0.75, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'raking, 0.8 m');
    walk(9, 23);
    pull(9, 14, 1, [5], 'raking, 2.1 m, long');
    const toss = (t, how, label) => {
      on(t, () => sfx.cue('aimTick'));
      on(t + 0.2, () => sfx.cue('throwDraw'), label);
      on(t + 0.8, () => sfx.cue('throwOff'));
      if (how === 'short') return on(t + 3.8, () => sfx.cue('ballDown', { level: 0.75 })), on(t + 5.4, () => (sfx.cue('ballUp'), sfx.cue('ironLand', { at: 0.4 })));
      on(t + 3.8, () => (sfx.cue('ballIn', { level: 0.75 }), how === 'in' ? sfx.cue('shipHum', { level: 0.52, at: 0.25 }) : sfx.cue('hullBell', { hz: sfx.HULL_NOTES[how], level: 0.87, at: 0.1 })));
      on(t + 4.5, () => sfx.cue('intakeShut'));
    };
    toss(26, 'in', 'a throw');
    toss(33, 0, 'into the middle');
    toss(40, 1, 'again');
    toss(47, 'short', 'too short');
    on(56, () => sfx.cue('ballDown', { level: 0.75 }), 'a ball in the frost');
    on(56, () => sfx.cue('frostUp', { level: 0.87, at: 0.05 }));
    // the small rabbit rock of puzzle 3: the sand runs down, back again, and lies on his back
    on(60, () => sfx.cue('ironSift', { level: 0.8, at: 0.1 }), 'the small rabbit rock');
    on(64, () => sfx.cue('ironSift', { level: 0.5 }));
    on(64.5, () => sfx.cue('ironLand', { level: 0.7, at: 0.45 }));
    end = 68;
  } else if (name === 'radio') {
    // the same lines beside the ship, out on the plain (the small speaker, with its click) and at the edge of the reach
    let t = 2;
    for (const [lv, text, speed] of [[0, '……ウサギ……ミミ……', 140], [2, '着陸の前に、上から見えたの。', 60], [3, '寒い……足元も、きらきらしてる。', 60]])
      for (const place of ['near', 'far', 'edge']) {
        on(t, () => ((speech.place = place), place === 'near' || sfx.radioClick()), `${place}, voice ${lv}`);
        t = say(t + 0.02, text, speed, lv) + 2.5;
      }
    st.place = 'cold';
    end += 6;
  } else if (name === 'movies') {
    // the three short movies one after the other (story/movies), in time only
    st.phase = 'opening';
    let t = 1;
    on(t, () => music.hushMusic(MV.musicFade));
    ['A4', 'D5', 'F#5'].forEach((n, i) => on(t + 2 + i * 0.95, () => sfx.cue('lampOn', { hz: note(n) }), `A: lamp ${i + 4}`));
    say(t + 6.3, '……ダイジ……ナ、ハコ。', 140, 0);
    t += 16;
    on(t, () => sfx.lampChord(2.6), 'B: twelve lamps');
    say(t + 2, 'ボルト。あと3日で、ユイに会えるね。', 90, 3);
    t += 10;
    on(t, () => sfx.cue('hullKnock'), 'B: knock');
    say(t + 2.3, 'ボルト。つかまって。', 80, 3);
    t += 6;
    for (let i = 0; i < 11; i++) on(t + 0.6 + i * 0.5, () => (sfx.lampChordLeft(11 - i), i > 6 && sfx.cue('gas')), i % 5 ? '' : `B: ${11 - i} lamps left`);
    t += 6.6;
    // she brings the ship down (config/landing.ts)
    on(t, () => sfx.burning([[0, 0], [1.6, 0], [1.75, 0.8], [2.6, 0.7], [3.4, 0.9], [4.95, 0.7], [5.05, 0]], 0.55), 'B: she catches the ship');
    t = say(t + 0.7, 'だいじょうぶ。……ちゃんと、着陸してみせるから。', 85, 3);
    for (const n of ['L1', 'L2', 'L3']) {
      const s = LD[n], at = t;
      on(at, () => sfx.burning(s.burn), `B: ${n}`);
      for (const g of s.gas) on(at + g[0], () => sfx.cue('gas', { level: g[4] * 0.9 }));
      t += s.secs;
    }
    on(t + 0.2, () => sfx.cue('creak'), 'B: the column creaks');
    on(t + 0.75, () => sfx.cue('buckle'), 'B: buckle');
    t += 2.25 - LD.L4.from;
    on(t, () => sfx.cue('touchDown'), 'B: touch');
    on(t + DOWN.hop, () => (sfx.cue('touchDown', { level: 0.6 }), sfx.dragging(DOWN.blow - DOWN.hop - 0.1)), 'B: she drags');
    t += DOWN.blow;
    on(t, () => sfx.cue('blow'), 'B: the blow');
    t += 0.7; // the same blow inside: a short, and her pictures go
    on(t + LOSS.short, () => (sfx.cue('short'), sfx.lampChordLeft(0, 1.2)), 'B: the short');
    LOSS.pictures.forEach((at, i) => on(t + Math.max(at, LOSS.near), () => sfx.cue('pictureOut', { hz: PICTURE_NOTES[i], level: 0.8 }), i ? '' : 'B: her pictures'));
    LOSS.catches.forEach(([at], i) => on(t + at, () => sfx.cue('pictureOut', { hz: PICTURE_NOTES[4], level: 0.62 - 0.17 * i }), i ? '' : 'B: the last one slips'));
    on(t + LOSS.dark, () => sfx.cue('relay'));
    t += LOSS.secs - 3.6;
    on(t + 3.6, () => sfx.endLampChord(0.6));
    t = say(t + 14, '……着陸、あまり上手じゃなかったわね。', 100, 2);
    t = say(t + 3.5, '帰り道、だったのね。……わたしたち。', 100, 2);
    t = say(t + 0.8, '……ユイ。……だれ、だったかしら。', 110, 2) + 4;
    on(t, () => sfx.cue('ping', { hz: note('A5') }), 'C: the line to the Earth');
    on(t + 4.5, () => sfx.cue('jump', { level: 0.45 }), 'C: he leaps up');
    on(t + 5.6, () => sfx.cue('tapWood', { hz: note('D4'), level: 0.7 }));
    t += 7.5;
    for (let i = 0; i < 12; i++) on(t + i * 0.36, () => sfx.cue('palmRub'), i ? '' : 'C: he wipes');
    t = say(t + 4.5, '……いま、さわった？', 110, 2);
    ['D5', 'E5', 'F#5', 'A5'].forEach((n, i) => on(t + 1.3 + i * 0.7, () => sfx.cue('lampOn', { hz: note(n) }), i ? '' : 'C: HOME'));
    t = say(t + 9, '下にも、ある。……O、U、T。『外へ』。', 115, 2);
    for (let i = 0; i < 4; i++) on(t + 0.35 + i * 0.4, () => sfx.cue('palmRub'));
    ['F#5', 'E5', 'D5'].forEach((n, i) => on(t + 2.8 + i * 0.64, () => sfx.cue('lampOn', { hz: note(n) }), i ? '' : 'C: OUT'));
    on(t + 5, () => sfx.cue('huh'));
    t = say(t + 6, 'だれが、書きかえたのかしら。', 110, 2);
    on(t, () => sfx.cue('lampOn', { hz: note('A4') }), 'C: the late window');
    end += 3;
  } else {
    let t = install(1, 4) + F.before / 1000;
    for (const b of [['イグナイター、', '接続', '確認。'], ['……点火', 'シーケンス、', '開始。']]) t = order(t, b) + C.beat / 1000;
    on(t, () => sfx.lampChord((2.4 * F.count) / 1000), 'countdown');
    for (let i = 0; i < 3; i++) on(t + (i * F.count) / 1000, () => sfx.countdown(i === 2));
    t += (3 * F.count) / 1000;
    on(t, () => sfx.lampChordLeft(1, (1.6 * F.sink) / 1000), 'the windows sink');
    t += (F.sink + F.breath) / 1000;
    on(t - F.lead / 1000, () => music.cueMusic('fire'));
    on(t, () => sfx.endLampChord(2));
    on(t, () => sfx.roar(F.roar), 'fire');
    t += (F.burn + F.sputter) / 1000;
    on(t, () => sfx.cue('joy'), 'joy');
    for (const l of ['……動いた。', '動いたよ、ボルト！']) t = say(t, l, 60, 3);
    reward(t + F.after / 1000, ['ボルト。わたし、まだ全部は思い出せない。', 'でも……あなたと一緒なら、きっと帰れる。'], 60, 3);
    end += 20;
  }

  const sr = 48000, ctx = new OfflineAudioContext(2, Math.ceil(end * sr), sr);
  // music.ts waits for a running context; while this one stands at a mark it reads 'suspended'
  Object.defineProperty(ctx, 'state', { get: () => 'running' });
  const real = OfflineAudioContext.prototype.decodeAudioData;
  let left = 16, ready;
  const loaded = new Promise((r) => (ready = r));
  OfflineAudioContext.prototype.decodeAudioData = async function (b) {
    const x = await real.call(this, b);
    if (!--left) setTimeout(ready, 50);
    return x;
  };
  sfx.onAudioStart(music.startMusic);
  sfx.startAudioOn(ctx);
  await Promise.all([mix.roomReady, loaded]);
  // as main.ts does every frame: the music's clock and the dip under Mira's voice
  const DT = 0.05;
  for (let t = DT; t < end; t += DT) ev.push([t, () => (mix.duck(sfx.voiceSounding()), music.updateMusic(DT, st))]);
  const by = new Map();
  for (const [t, f] of ev) {
    const q = (Math.max(1, Math.round((t * sr) / 128)) * 128) / sr;
    if (q < end) by.set(q, [...(by.get(q) || []), f]);
  }
  for (const [t, fs] of by) void ctx.suspend(t).then(() => (fs.forEach((f) => f()), ctx.resume()));
  const b = await ctx.startRendering(), L = b.getChannelData(0), Rr = b.getChannelData(1), pcm = new Float32Array(L.length * 2);
  for (let i = 0; i < L.length; i++) (pcm[2 * i] = L[i]), (pcm[2 * i + 1] = Rr[i]);
  const u = new Uint8Array(pcm.buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return { marks, still, pcm: btoa(s) };
}

const server = await createServer({ root, configFile: false, base: '/', cacheDir: path.join(os.tmpdir(), 'lw-render-audio'), logLevel: 'error', server: { port, strictPort: true, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium' });

async function scene(name) {
  const ctx = await browser.newContext(), page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
  await page.goto(`http://localhost:${port}/blank.html`);
  const r = await page.evaluate(render, name);
  await ctx.close();
  const f32 = Buffer.from(r.pcm, 'base64'), raw = path.join(out, name + '.f32');
  fs.writeFileSync(raw, f32);
  const src = ['-hide_banner', '-nostats', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw];
  const [{ stderr }] = await Promise.all([
    run('ffmpeg', [...src, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { maxBuffer: 1e8 }),
    run('ffmpeg', [...src, '-c:a', 'pcm_s24le', path.join(out, name + '.wav')]),
    run('ffmpeg', [...src, '-c:a', 'libmp3lame', '-q:a', '2', path.join(out, name + '.mp3')]),
  ]);
  fs.unlinkSync(raw);
  const lines = [...stderr.matchAll(/t:\s*([\d.]+).*?M:\s*(\S+)\s+S:\s*(\S+)/g)].map((m) => m.slice(1).map((v) => Math.max(-120, Number(v) || -120))); // silence reads 'nan'
  const x = new Float32Array(f32.buffer, f32.byteOffset, f32.length / 4), n = x.length / 2;
  let zero = 0, zeroAfter = 0, step = 0, longest = 0, runLen = 0;
  for (let i = 0; i < n; i++) {
    const z = !x[2 * i] && !x[2 * i + 1];
    zero += +z;
    if (r.still && i > r.still * 48000) zeroAfter += +z;
    runLen = z ? runLen + 1 : 0;
    longest = Math.max(longest, runLen);
    if (i) step = Math.max(step, Math.abs(x[2 * i] - x[2 * i - 2]));
  }
  const top = lines.reduce((a, l) => (l[2] > a[2] ? l : a), [0, 0, -99]);
  const hush = lines.filter((l) => l[1] < -60).length / lines.length;
  const pc = (v) => (100 * v).toFixed(0) + ' %';
  console.log(`\n${name}: ${(n / 48000).toFixed(0)} s, loudest short-term ${top[2]} LUFS at ${top[0].toFixed(1)} s, true peak ${stderr.match(/Peak:\s*(-?[\d.]+)/g)?.pop()?.slice(5).trim()} dBFS, integrated ${stderr.match(/I:\s*(-?[\d.]+)/g)?.pop()?.slice(2).trim()} LUFS`);
  console.log(`  exact digital silence ${pc(zero / n)} of the time, longest ${(longest / 48000).toFixed(1)} s, inaudible (under -60 LUFS) ${pc(hush)}${r.still ? `; while Bolt stands (from ${r.still.toFixed(0)} s) ${pc(zeroAfter / (n - r.still * 48000))}` : ''}; largest sample step ${step.toFixed(4)}`);
  // each mark: the loudest moment before the next one
  r.marks.sort((a, b) => a[0] - b[0]).forEach(([t, m], i) => {
    const to = Math.min(r.marks[i + 1]?.[0] ?? 1e9, t + 14), w = lines.filter((l) => l[0] >= t && l[0] < to);
    if (w.length) console.log(`  ${t.toFixed(1).padStart(6)} s  M ${Math.max(...w.map((l) => l[1])).toFixed(1).padStart(6)}  S ${Math.max(...w.map((l) => l[2])).toFixed(1).padStart(6)}  ${m}`);
  });
}
try {
  for (const n of ['chapter1', 'opening', 'radio', 'signs', 'gather', 'bench', 'throws', 'movies', 'testfire']) if (!only || only.includes(n)) await scene(n);
} finally {
  await browser.close();
  await server.close();
}
