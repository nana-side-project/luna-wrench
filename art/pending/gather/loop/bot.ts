// Autoplay: a player who only uses the stick, the two buttons and the menu's own tiles, steering greedily as the one in
// loop2/sim.mjs does. It drives the real game (movement, camera, colliders, holds), so its times show what the model leaves out.
import { B } from '../actors/bolt';
import { COLLIDERS } from '../world/props';
import { cam } from '../camera/state';
import { G, S } from '../game/state';
import { joy } from '../input/controls';
import { D } from '../ui/dom';
import { L, act, balance, press, release, trace } from './game';
import { bench, benchAt, benchDist, closeBench, working } from './bench';
import { lumpAt } from './comb';
import { density, know, nearDark } from './field';
import { find, mark, mayBurn } from './finds';
import { tileOf } from './menu';
import { V, canBuy, cap, dist, full, offered, price } from './state';
import { KEYS, N, type LineKey } from './table';
import { canThrow, faceError, hand, hasLoad, lying, outside, throwPress, throwRelease } from './throw';

export type Who = 'slow' | 'normal' | 'quick';
export type Order = 'balanced' | 'width' | 'basket' | 'throw' | 'legs' | 'teeth' | 'random' | 'none';
const P = {
  slow: { stick: 0.72, idle: 0.2, noise: 1.1, read: 5, look: 9, head: 0.8, turn: 1.6, err: 9, menu: 1.6 },
  normal: { stick: 0.9, idle: 0.08, noise: 0.5, read: 2.5, look: 12, head: 0.6, turn: 1.0, err: 5.5, menu: 1.0 },
  quick: { stick: 1, idle: 0, noise: 0.15, read: 1, look: 15, head: 0.5, turn: 0.6, err: 3.5, menu: 0.5 },
};
export const bot = { on: false, who: 'normal' as Who, order: 'balanced' as Order, byHand: false, a: 0, busy: 0, headT: 0, hold: 0, aim: 0, seen: 0, go: false, rnd: '' as LineKey | '', visits: 0, aimErr: 0, chose: 0, /** for checks: he carries everything home and hands it in */ walks: false };
export function startBot(who: Who = 'normal', order: Order = 'balanced', byHand = false): void {
  keep = since = 0;
  Object.assign(bot, { on: true, who, order, byHand, a: B.face, busy: 1.5 + P[who].read, headT: 0, hold: 0, aim: 0, seen: 0, go: false, rnd: '', visits: 0, chose: 0 });
}
export function stopBot(): void {
  bot.on = false;
  joy.x = joy.y = 0;
  release();
}
/** Push the stick so that he runs in direction (dx, dz) of the world. */
function go(dx: number, dz: number, k: number): void {
  const l = Math.hypot(dx, dz) || 1, x = dx / l, z = dz / l, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  joy.x = (x * c - z * s) * k;
  joy.y = (-x * s - z * c) * k;
}
let keep = 0, since = 0, from = 0;
const to = (p: { x: number; z: number }, k: number, stop: number): boolean => {
  const dx = p.x - B.pos.x, dz = p.z - B.pos.z, d = Math.hypot(dx, dz);
  if (d < stop) return (joy.x = joy.y = 0), true;
  // round rocks and the ship rather than against them: the first one on the line
  let best = 1e9, side = 0;
  for (const c of COLLIDERS) {
    if (Math.hypot(c.x - p.x, c.z - p.z) < c.r + 0.8) continue; // where he is going
    const ex = c.x - B.pos.x, ez = c.z - B.pos.z, along = (ex * dx + ez * dz) / d, off = (ex * dz - ez * dx) / d;
    if (along > -0.3 && along < Math.min(d, best) && along < 5 && Math.abs(off) < c.r + 0.75) (best = along), (side = off > 0 ? -1 : 1);
  }
  // once he has chosen a way round he keeps to it, unless it leads nowhere
  if (side) {
    if (!keep || L.t - since > 1.2) (keep = side), (from = L.t);
    else if (L.t - from > 7) (keep = -keep), (from = L.t);
    since = L.t;
    go(dx / d + (keep * dz * 2) / d, dz / d - (keep * dx * 2) / d, k);
  }
  else go(dx, dz, Math.min(k, d < 1.6 ? 0.45 : 1));
  return false;
};
const gauss = (): number => Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(6.283 * Math.random());
/** What this player would buy next: its own line whenever it may, else the cheapest. */
function want(): LineKey | '' {
  const on = KEYS.filter(offered);
  if (!on.length || bot.order === 'none') return '';
  if (!L.lv.width) return 'width';
  const cheap = on.reduce((a, b) => (price(b) < price(a) ? b : a));
  if (bot.order === 'random') {
    // he changes his mind when nothing has come of it for two minutes
    if (!bot.rnd || !offered(bot.rnd) || L.t - Math.max(L.log.at(-1)?.t ?? 0, bot.chose) > 120) (bot.chose = L.t), (bot.rnd = on[Math.floor(Math.random() * on.length)]!);
    return bot.rnd;
  }
  const own = bot.order as LineKey;
  return bot.order !== 'balanced' && offered(own) && price(own) < price(cheap) * 6 ? own : cheap;
}
const goal = (): number => Math.min(52, V('throw') + 3);
function steer(p: (typeof P)['slow']): void {
  let best = -1e9, ba = bot.a;
  const w = V('width') || 1, look = p.look + (L.parts.includes('antenna') ? 6 : 0), n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, ca = Math.cos(a), sa = Math.sin(a);
    let s = 0, m = 0;
    for (let l = 1.2; l < look; l += 1.2)
      for (const q of [-0.4, 0, 0.4]) {
        s += density(B.pos.x + ca * l - sa * q * w, B.pos.z + sa * l + ca * q * w) / (1 + l * 0.06);
        m++;
      }
    const da = Math.abs(Math.atan2(Math.sin(a - bot.a), Math.cos(a - bot.a))), d = Math.hypot(B.pos.x + ca * 8, B.pos.z + sa * 8);
    s = s / m - 0.15 * da - 0.02 * Math.max(0, d - goal()) - (d > 80 ? 3 : 0) + p.noise * 0.6 * Math.random();
    if (s > best) (best = s), (ba = a);
  }
  // nothing near: towards the best spot he can see from here (dark soil shows from far)
  if (best < 0.25 + p.noise * 0.6) {
    let bs = 0;
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * 6.283, l = 8 + Math.random() * 55, x = B.pos.x + Math.cos(a) * l, z = B.pos.z + Math.sin(a) * l, d = Math.hypot(x, z);
      if (d > 84 || d < 6) continue;
      let v = 0;
      for (let j = 0; j < 5; j++) v += density(x + (j - 2) * 0.8, z + (((j * 2) % 5) - 2) * 0.8);
      const q = v / (12 + l + Math.max(0, d - goal()) * 0.8);
      if (q > bs) (bs = q), (ba = a);
    }
  }
  bot.a = ba;
}
let stuck = 0, lx = 0, lz = 0, dodge = 0;
export function stepBot(dt: number): void {
  if (!bot.on) return;
  const p = P[bot.who], k = p.stick, still = (): void => void (joy.x = joy.y = 0);
  /* --- at the bench --- */
  if (bench.open) {
    still();
    if ((bot.busy -= dt) > 0) return;
    bot.busy = p.menu;
    let b = want();
    if (b && !canBuy(b)) {
      const cheap = KEYS.filter(canBuy).sort((x, y) => price(x) - price(y))[0];
      const w = b;
      b = cheap && bot.order !== 'random' && price(cheap) < 0.35 * price(b) ? cheap : '';
      if (!b && L.wish !== w) tileOf(w).click();
    }
    if (b) {
      if (bot.byHand && (b === 'aim' || b === 'auto')) (b === 'aim' ? (L.aimOn = false) : (L.autoOn = false));
      return tileOf(b).click();
    }
    if (mayBurn()) return D.bBurn.click();
    if (working() && bot.who === 'slow') return;
    bot.go = false;
    bot.visits++;
    return closeBench();
  }
  if (G.benchLook) return still();
  if (L.log.length > bot.seen) {
    if (!L.log[(bot.seen = L.log.length) - 1]!.paid) bot.busy = p.read;
  }
  if (bot.hold > 0) {
    bot.hold -= dt;
    still();
    if (bot.hold <= 0) release();
    return;
  }
  /* --- a throw: hold, turn with the stick, let go more or less lined up --- */
  if (bot.aim > 0) {
    bot.aim += dt;
    if (!hand.down) return void (bot.aim = 0);
    const e = faceError() - bot.aimErr;
    joy.x = G.aiming ? Math.max(-1, Math.min(1, e * 6)) : 0;
    joy.y = 0;
    if ((G.aiming && Math.abs(e) < 0.03 && bot.aim > p.turn) || bot.aim > 4) {
      still();
      throwRelease();
      bot.aim = 0;
      bot.busy = 0.1;
    }
    return;
  }
  if (bot.busy > 0) {
    bot.busy -= dt;
    return still();
  }
  // caught on a rock: step round it
  stuck = Math.hypot(B.pos.x - lx, B.pos.z - lz) < k * 7.8 * dt * 0.12 ? stuck + dt : 0;
  lx = B.pos.x;
  lz = B.pos.z;
  if (dodge > 0) {
    dodge -= dt;
    return go(Math.cos(bot.a), Math.sin(bot.a), k);
  }
  if (stuck > 0.5) {
    stuck = 0;
    dodge = 0.7;
    bot.a = Math.random() * 6.283;
  }
  const R = dist(), hold = (s: number): void => {
    press();
    bot.hold = s;
    still();
  }, toss = (): void => {
    if (bot.walks && L.benchUp) return bring();
    bot.aimErr = (gauss() * p.err * Math.PI) / 180;
    bot.aim = 0.001;
    still();
    throwPress();
  };
  const home = { x: Math.cos(-0.84) * 5.8, z: Math.sin(-0.84) * 5.8 }, side = { x: 5.3, z: -1.9 };
  /** To the ship's side, and hold until the basket is empty. */
  const bring = (): void => (act.kind === 'give' ? hold(1.35) : void to(side, k, 0.3));
  if (S.carry) return act.kind === 'install' ? hold(N.install + 0.1) : void to(home, k, 0.3);
  if (B.carryMesh) return still();
  const able = canThrow() && R > N.home, self = L.lv.auto > 1 && L.autoOn && R <= V('throw') * V('auto');
  /* --- the first seconds: dig three times, throw, build --- */
  if (!L.benchUp) {
    if (L.delivered >= 12 - 1e-3) return benchDist() < 2.3 ? hold(0.05) : void to(benchAt, k, 0.5);
    if (outside() > 0) return still();
    if (L.bag + L.delivered >= 12 - 1e-3) return able ? toss() : bring();
    const v = nearDark(B.pos.x, B.pos.z, 9);
    if (!v) return void go(-1, 0, k);
    if (to(v, k, 0.9)) hold(N.digPeriod + 0.04), (bot.busy = 0.12 + (1 - k));
    return;
  }
  /* --- off to the bench --- */
  const w = want();
  if (!bot.go && ((w && canBuy(w)) || (mayBurn() && density(B.pos.x, B.pos.z) < 0.5))) {
    if (L.bag > 5 && able && !self && R > 16 && R <= V('throw') + N.hull) return toss();
    bot.go = true;
  }
  if (bot.go) {
    if (benchDist() < 2.2 && act.kind === 'bench') {
      bot.busy = p.menu * 0.6 + 0.4;
      return press();
    }
    to(benchAt, k, 1.2);
    return;
  }
  /* --- a part Mira has found: he follows the light, or the bearing --- */
  const m = find.i >= 0 ? mark() : null;
  if (m) {
    if (full() && bot.walks && !self) return bring();
    if (full() && able && !self && R <= V('throw') + N.hull) return toss();
    if (to(m, k, 1.3)) hold(N.digPeriod + 0.04);
    return;
  }
  const lump = !full() ? lumpAt(B.pos.x, B.pos.z, 6) : null;
  if (lump) {
    if (to(lump, k, 0.9)) hold(N.digPeriod + 0.04);
    return;
  }
  if (L.hand > 0) return able ? toss() : bring();
  const near = full() ? null : lying().find((b) => b.way === 'lie' && Math.hypot(b.p.x, b.p.z) > N.magnet && Math.hypot(b.p.x - B.pos.x, b.p.z - B.pos.z) < 26);
  if (near) return void to(near.p, k, 0.2);
  if (full()) {
    if (self) return go(Math.cos(bot.a), Math.sin(bot.a), k);
    if (able) return toss();
    return bring();
  }
  const need = w ? price(w) : Infinity;
  if (hasLoad() && L.bag > 5 && L.bank + outside() < need && L.bank + outside() + L.bag >= need && (bot.walks || (able && R <= V('throw') + N.hull))) return toss();
  if (Math.random() < p.idle * dt * 0.5) {
    bot.busy = 2 * Math.random() + 0.5;
    return;
  }
  bot.headT -= dt;
  if (bot.headT <= 0) {
    steer(p);
    bot.headT = p.head;
  }
  if (R > 85) bot.a = Math.atan2(-B.pos.z, -B.pos.x);
  go(Math.cos(bot.a), Math.sin(bot.a), k);
}
/** Grains per second of work in the 40 s before and after each buy, as in the model. */
export function report(): { rows: { key: string; t: number; paid: number; before: number; after: number }[]; maxGap: number; done: boolean; t: number; delivered: number; panels: number; throws: number; autos: number; centres: number; shorts: number; wides: number; hits: number; lumps: number; visits: number; benchT: number; homeT: number; burns: number; balance: number; outside: number } {
  const at = (t: number): number => Math.max(0, trace.findIndex((e) => e.t >= t));
  const rows = L.log.map((e) => {
    const i = at(e.t);
    let a = i, b = i;
    while (a > 0 && trace[i]!.work - trace[a]!.work < 40) a--;
    while (b < trace.length - 1 && trace[b]!.work - trace[i]!.work < 40) b++;
    const f = (x: number, y: number): number => (trace[y] && trace[x] ? +((trace[y]!.raw - trace[x]!.raw) / Math.max(1, trace[y]!.work - trace[x]!.work)).toFixed(1) : 0);
    return { key: e.key, t: +e.t.toFixed(1), paid: e.paid, before: f(a, i), after: f(i, b) };
  });
  const gaps = L.log.slice(1).map((e, i) => e.t - L.log[i]!.t);
  return { rows, maxGap: Math.max(0, ...gaps), done: L.done, t: L.t, delivered: L.delivered, panels: L.panels, throws: L.throws, autos: L.autos, centres: L.centres, shorts: L.shorts, wides: L.wides, hits: L.hits, lumps: L.lumps, visits: bot.visits, benchT: L.benchT, homeT: L.homeT, burns: L.burns, balance: balance(), outside: outside() + L.hand };
}
export { know };
